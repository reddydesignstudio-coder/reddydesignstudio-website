import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AREAS, CHAT_MODEL, QUALIFY_MODEL, SYSTEM_PROMPT, TOOLS, chatTitle, cleanIdeas, cleanQualification, costInr, filterLeads, istDayStart,
  leadForModel, qualifyPrompt, redact, specFromAssistant, summarise, type LeadRow,
} from './assistantCore.js'
import { validateSpec } from './metaCore.js'

const now = Date.UTC(2026, 11, 7, 6, 30) // 7 Dec 2026, 12:00 India time
const day = 86400000
const lead = (o: Partial<LeadRow>): LeadRow => ({
  id: 'PRDS-L-0001', fullName: 'Asha Rao', status: 'NEW', source: 'website', temperature: null, services: ['Architecture'], projectType: 'Villa',
  location: 'Kokapet', budget: '2 crore', plotSize: '500 sq yd', constructionArea: '', startDate: 'Next month', campaign: '', createdAt: now - 3600000,
  lastContactAt: null, followUpAt: null, assignedName: '', ...o,
})

test('costs follow token usage and model prices', () => {
  // 10,000 input + 1,000 output on Sonnet 5.5: (10000*2 + 1000*10)/1e6 = $0.03 → ₹2.76
  assert.equal(costInr(CHAT_MODEL, { input_tokens: 10000, output_tokens: 1000 }), 2.76)
  // Cache reads are much cheaper than fresh input.
  assert.ok(costInr(CHAT_MODEL, { cache_read_input_tokens: 10000 }) < costInr(CHAT_MODEL, { input_tokens: 10000 }) / 10 + 0.0001)
  assert.ok(costInr(QUALIFY_MODEL, { input_tokens: 800, output_tokens: 200 }) < 0.02)
  assert.throws(() => costInr('unknown-model', { input_tokens: 1 }))
})

test('the assistant has no tool that publishes, spends, sends or deletes', () => {
  const names = TOOLS.map((t) => t.name)
  for (const n of names) assert.doesNotMatch(n, /publish|activate|approve|send|delete|budget_set|pause|resume|whatsapp/)
  assert.ok(names.includes('create_campaign_draft') && names.includes('save_content_ideas'))
  for (const t of TOOLS) assert.equal(t.input_schema.additionalProperties, false)
  // Prompt-cache friendly: no dates or ids in the system prompt.
  assert.doesNotMatch(SYSTEM_PROMPT, /\d{4}-\d{2}-\d{2}/)
})

test('lead filters: today, not contacted, follow-ups, text, temperature', () => {
  const rows = [
    lead({ id: 'PRDS-L-0001' }),
    lead({ id: 'PRDS-L-0002', createdAt: now - 3 * day, status: 'CONTACTED', lastContactAt: now - 2 * day, followUpAt: now - day, temperature: 'HOT' }),
    lead({ id: 'PRDS-L-0003', createdAt: now - 40 * day, source: 'facebook', location: 'Gachibowli', followUpAt: now + 5 * day }),
    lead({ id: 'PRDS-L-0004', createdAt: now - 2 * day, status: 'WON', followUpAt: now - day }),
  ]
  assert.deepEqual(filterLeads(rows, { createdWithinDays: 0 }, now).map((l) => l.id), ['PRDS-L-0001'])
  assert.deepEqual(filterLeads(rows, { notContacted: true }, now).map((l) => l.id), ['PRDS-L-0001', 'PRDS-L-0003'])
  assert.deepEqual(filterLeads(rows, { followUpDue: true }, now).map((l) => l.id), ['PRDS-L-0002'])
  assert.deepEqual(filterLeads(rows, { text: 'gachi' }, now).map((l) => l.id), ['PRDS-L-0003'])
  assert.deepEqual(filterLeads(rows, { temperature: ['NONE'], source: ['facebook'] }, now).map((l) => l.id), ['PRDS-L-0003'])
  assert.equal(filterLeads(rows, { limit: 2 }, now).length, 2)
  const s = summarise(rows, now)
  assert.equal(s.total, 4); assert.equal(s.won, 1); assert.equal(s.followUpsDue, 1); assert.equal(s.bySource.facebook, 1)
  assert.equal(istDayStart(now), Date.UTC(2026, 11, 6, 18, 30))
})

test('Claude never sees phone numbers or email addresses', () => {
  const out = JSON.stringify(leadForModel({ ...lead({}), phone: '9876543210', email: 'a@b.com' } as LeadRow))
  assert.doesNotMatch(out, /9876543210|a@b\.com/)
})

test('campaign drafts from the assistant are valid but cannot reach Meta without images and a form', () => {
  const spec = specFromAssistant({
    name: 'PRDS – Premium Interiors – Hyderabad', budgetInr: 2000, days: 30, areas: ['Jubilee Hills · Banjara Hills', 'Mars'],
    ads: [{ name: 'Living room', headline: 'Interiors that feel like you', primaryText: 'Premium interiors in Hyderabad.' }],
  }, now)
  assert.equal(spec.areas.length, 1); assert.equal(spec.areas[0].name, 'Jubilee Hills · Banjara Hills')
  assert.equal(spec.endAt - spec.startAt, 30 * day); assert.equal(spec.creatives[0].cta, 'GET_QUOTE')
  const { problems } = validateSpec(spec, now)
  assert.deepEqual(problems, ['Ad 1 needs an image or video uploaded to Meta.', 'Choose the lead form people fill in.'])
  assert.equal(specFromAssistant({ name: 'x', budgetInr: 500, days: 7, ads: [] }, now).areas[0].name, AREAS[0].name)
})

test('ideas and qualifications are cleaned', () => {
  const [i] = cleanIdeas({ ideas: [{ kind: 'reel', title: 'Sketch to villa', hashtags: ['villa', '#hyderabad', ''], platforms: ['instagram', 'tiktok'], suggestedDate: 'soon' }] })
  assert.equal(i.aspectRatio, '9:16'); assert.deepEqual(i.hashtags, ['#villa', '#hyderabad']); assert.deepEqual(i.platforms, ['instagram']); assert.equal(i.suggestedDate, '')
  assert.equal(cleanIdeas({ ideas: [{ kind: 'spam', title: '' }] })[0].kind, 'post')
  assert.equal(cleanQualification({ temperature: 'REJECT' }), null)
  assert.deepEqual(cleanQualification({ temperature: 'HOT', score: 140, reasons: ['Budget 2 crore'], askNext: [] }), { temperature: 'HOT', score: 100, reasons: ['Budget 2 crore'], askNext: [] })
  assert.match(qualifyPrompt(lead({}), now), /Budget: 2 crore/)
  assert.equal(chatTitle('  Show   all new leads  '), 'Show all new leads')
  assert.equal(chatTitle('x'.repeat(80)).length, 58)
})

test('phone numbers and emails typed into messages are removed before Claude sees them', () => {
  assert.equal(redact('Call me on +91 98765 43210 or asha.rao@gmail.com, plot 500 sq yd, budget 2 crore'), 'Call me on [phone removed] or [email removed], plot 500 sq yd, budget 2 crore')
  assert.equal(redact('G+2 house, 3200 sq ft, 2026'), 'G+2 house, 3200 sq ft, 2026')
  assert.doesNotMatch(qualifyPrompt({ ...lead({}), message: 'ph 9876543210' } as LeadRow & { message: string }, now), /9876543210/)
})
