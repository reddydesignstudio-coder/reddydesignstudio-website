// End-to-end checks for Phase 5 (AI marketing assistant) against the Firebase emulators and a FAKE Claude API.
// No request leaves this computer and no Claude credits are used.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'assistant-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 120000 })(data).then((r) => r.data)
const fails = async (p, code) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); return true }) }

/* ---------- Fake Claude API ---------- */
const requests = []
const usage = { input_tokens: 4000, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const msg = (model, content, stop_reason) => ({ id: `msg_${requests.length}`, type: 'message', role: 'assistant', model, content, stop_reason, stop_sequence: null, usage })
const text = (t) => ({ type: 'text', text: t })
const toolUse = (name, input) => ({ type: 'tool_use', id: `toolu_${requests.length}`, name, input })

function answer(body) {
  if (body.model === 'claude-haiku-5-5') {
    assert.equal(body.output_config?.format?.type, 'json_schema')
    return msg(body.model, [text(JSON.stringify({ temperature: 'HOT', score: 82, reasons: ['Budget 2 crore fits a villa', 'Starts next month'], askNext: ['Plot facing?'] }))], 'end_turn')
  }
  const last = body.messages.at(-1)
  const firstUser = body.messages.findLast((m) => m.role === 'user' && typeof m.content === 'string')?.content ?? ''
  const results = Array.isArray(last.content) ? last.content.filter((b) => b.type === 'tool_result') : []
  if (body.tool_choice?.type === 'none') return msg(body.model, [text('Stopped after several steps; here is what I found.')], 'end_turn')
  if (/new leads today/.test(firstUser)) {
    if (!results.length) return msg(body.model, [toolUse('find_leads', { createdWithinDays: 0 })], 'tool_use')
    const r = JSON.parse(results[0].content)
    return msg(body.model, [text(`You have ${r.count} new lead(s) today: ${r.leads.map((l) => l.name).join(', ')}.`)], 'end_turn')
  }
  if (/campaign for premium interiors/.test(firstUser)) {
    if (!results.length) return msg(body.model, [toolUse('create_campaign_draft', { name: 'PRDS – Premium Interiors – Hyderabad', budgetInr: 1500, days: 20, areas: ['Jubilee Hills · Banjara Hills'], ads: [{ name: 'Living room', headline: 'Interiors that feel like you', primaryText: 'Premium interiors in Hyderabad.' }] })], 'tool_use')
    return msg(body.model, [text(`Saved as a draft. ${results[0].content}`)], 'end_turn')
  }
  if (/five Instagram posts/.test(firstUser)) {
    if (!results.length) return msg(body.model, [toolUse('save_content_ideas', { ideas: [{ kind: 'post', title: 'Kokapet villa facade', platforms: ['instagram'], caption: 'Light, stone and shadow.', hashtags: ['villa'] }, { kind: 'festival', title: 'Sankranti greeting', platforms: ['instagram', 'facebook', 'whatsapp'] }] })], 'tool_use')
    return msg(body.model, [text('Saved 2 ideas for approval.')], 'end_turn')
  }
  if (/keep checking/.test(firstUser)) return msg(body.model, [toolUse('budget_status', {})], 'tool_use')
  return msg(body.model, [text('Hello from fake Claude.')], 'end_turn')
}

const server = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const send = (status, o) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (req.headers['x-api-key'] !== 'fake-claude-key' && req.headers.authorization !== 'Bearer fake-claude-key') return send(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } })
  const url = new URL(req.url, 'http://x')
  if (req.method === 'GET' && url.pathname === '/v1/models') return send(200, { data: [{ id: 'claude-sonnet-5-5', type: 'model' }, { id: 'claude-haiku-5-5', type: 'model' }], has_more: false, first_id: null, last_id: null })
  if (req.method === 'POST' && url.pathname === '/v1/messages') {
    const body = JSON.parse(raw)
    requests.push(body)
    try { return send(200, answer(body)) } catch (e) { return send(400, { type: 'error', error: { type: 'invalid_request_error', message: e.message } }) }
  }
  send(404, { type: 'error', error: { type: 'not_found_error', message: url.pathname } })
})

/* ---------- Emulator helpers ---------- */
const value = (v) => typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === 'boolean' ? { booleanValue: v } : v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() }
    : Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : { stringValue: String(v) }
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
async function seed(path, fields) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }) })
  assert.ok(r.ok, await r.text())
}
const read = async (path) => { const r = await fetch(`${base}/${path}`, { headers: H }); return r.ok ? (await r.json()).fields : null }
const list = async (path) => { const r = await fetch(`${base}/${path}?pageSize=300`, { headers: H }); return r.ok ? ((await r.json()).documents ?? []) : [] }
const waitFor = async (fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 300)) } }
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}

let ownerUid, marketingUid, viewerUid
before(async () => {
  await new Promise((r) => server.listen(7782, '127.0.0.1', r))
  viewerUid = await signInAs('ai-viewer@example.com')
  ownerUid = await signInAs('ai-owner@example.com')
  marketingUid = await signInAs('ai-marketing@example.com')
  await seed(`admins/${ownerUid}`, { email: 'ai-owner@example.com', name: 'Prashanth' })
  await seed(`admins/${viewerUid}`, { email: 'ai-viewer@example.com', role: 'viewer' })
  await seed(`admins/${marketingUid}`, { email: 'ai-marketing@example.com', role: 'marketing', name: 'Meena' })
})
after(async () => {
  // Leave the shared emulator as the other test files expect it (Claude shows as not connected there).
  await fetch(`${base}/marketingIntegrations/claude`, { method: 'DELETE', headers: H })
  await fetch(`${base}/marketingSettings/budgets`, { method: 'DELETE', headers: H })
  for (const d of await list('marketingCostLedger')) {
    if (d.fields.provider?.stringValue === 'claude' && d.fields.purpose) await fetch(`http://127.0.0.1:8080/v1/${d.name}`, { method: 'DELETE', headers: H })
  }
  server.close(); await deleteApp(app)
})

test('the Claude connection test uses the stored key and spends nothing', async () => {
  await signInAs('ai-owner@example.com')
  const before = requests.length
  const r = await call('marketingClaudeTest')
  assert.equal(r.ok, true, r.message)
  assert.equal(requests.length, before, 'listing models is free; no message was sent')
  assert.equal((await read('marketingIntegrations/claude')).status.stringValue, 'connected')
})

test('a new lead is rated automatically (HOT, with reasons) and the cost is recorded', async () => {
  await seed('marketingLeads/PRDS-L-0901', {
    leadNumber: 901, fullName: 'Asha Rao', phone: '9876543210', email: 'asha@example.com', status: 'NEW', source: 'website', temperature: null,
    services: ['Architecture'], location: 'Kokapet', budget: '2 crore', startDate: 'Next month', createdAt: new Date(), message: 'Villa on 500 sq yd, call 98765 43210',
  })
  const lead = await waitFor(async () => { const l = await read('marketingLeads/PRDS-L-0901'); return l?.ai ? l : null })
  assert.ok(lead, 'the lead was rated')
  assert.equal(lead.temperature.stringValue, 'HOT')
  assert.equal(lead.ai.mapValue.fields.applied.booleanValue, true)
  const acts = await list('marketingLeads/PRDS-L-0901/activities')
  assert.ok(acts.some((a) => a.fields.type.stringValue === 'ai' && /HOT/.test(a.fields.text.stringValue)))
  const q = requests.find((r) => r.model === 'claude-haiku-5-5')
  assert.match(q.messages[0].content, /Budget: 2 crore/)
  assert.doesNotMatch(JSON.stringify(q), /9876543210|asha@example\.com/, 'contact details never go to Claude')
})

test('a person\'s own rating is kept; the AI only adds a suggestion', async () => {
  await seed('marketingLeads/PRDS-L-0902', { leadNumber: 902, fullName: 'Ravi', status: 'CONTACTED', source: 'direct', temperature: 'COLD', createdAt: new Date() })
  await waitFor(async () => (await read('marketingLeads/PRDS-L-0902'))?.ai)
  await signInAs('ai-marketing@example.com')
  const r = await call('marketingLeadQualify', { id: 'PRDS-L-0902' })
  assert.equal(r.applied, false)
  const l = await read('marketingLeads/PRDS-L-0902')
  assert.equal(l.temperature.stringValue, 'COLD')
  assert.equal(l.ai.mapValue.fields.temperature.stringValue, 'HOT')
})

let chatId
test('the assistant answers from real CRM data, and the chat is saved', async () => {
  await signInAs('ai-marketing@example.com')
  const r = await call('marketingAssistantChat', { message: 'Show all new leads today' })
  assert.match(r.reply, /Asha Rao/)
  assert.ok(r.actions.some((a) => /Looked at/.test(a.label)))
  assert.ok(r.costInr > 0)
  chatId = r.chatId
  const sent = requests.filter((x) => x.model === 'claude-sonnet-5-5').at(-1)
  assert.equal(sent.thinking.type, 'between_tools')
  assert.match(sent.messages[0].content, /India time\. Asked by Meena \(marketing\)/)
  const toolResult = JSON.stringify(sent.messages.at(-1))
  assert.doesNotMatch(toolResult, /9876543210|asha@example\.com/, 'phone and email are not sent to Claude')
  const chat = await read(`marketingAssistantChats/${chatId}`)
  assert.equal(chat.uid.stringValue, marketingUid)
  assert.equal(chat.turns.integerValue, '1')
  assert.equal((await list(`marketingAssistantChats/${chatId}/messages`)).length, 2)
  const hist = await read(`marketingAssistantChats/${chatId}/private/history`)
  assert.equal(hist.messages.arrayValue.values.length, 4) // user, tool_use, tool_result, answer
  const ledger = (await list('marketingCostLedger')).filter((d) => d.fields.provider.stringValue === 'claude' && /assistant chat/.test(d.fields.purpose.stringValue))
  assert.ok(ledger.length >= 2 && ledger.every((d) => d.fields.status.stringValue === 'settled'))
})

test('only the person who started a chat can continue it; viewers cannot chat', async () => {
  await signInAs('ai-owner@example.com')
  await fails(call('marketingAssistantChat', { chatId, message: 'hello' }), 'permission-denied')
  await signInAs('ai-viewer@example.com')
  await fails(call('marketingAssistantChat', { message: 'hello' }), 'permission-denied')
})

test('a campaign asked for in chat is saved as a DRAFT only, never sent to Meta', async () => {
  await signInAs('ai-marketing@example.com')
  const r = await call('marketingAssistantChat', { message: 'Create a campaign for premium interiors' })
  const link = r.actions.find((a) => a.link?.startsWith('/admin/marketing/facebook-ads/'))
  assert.ok(link, JSON.stringify(r.actions))
  const c = await read(`marketingCampaigns/${link.link.split('/').at(-1)}`)
  assert.equal(c.state.stringValue, 'DRAFT')
  assert.equal(c.meta.mapValue.fields.campaignId.nullValue, null)
  assert.ok(c.problems.arrayValue.values.some((p) => /image/.test(p.stringValue)))
})

test('content ideas go to the idea library for approval', async () => {
  const r = await call('marketingAssistantChat', { message: 'Prepare five Instagram posts for next week' })
  assert.ok(r.actions.some((a) => /Saved 2 ideas/.test(a.label)))
  const ideas = (await list('marketingIdeas')).filter((d) => d.fields.source.stringValue === 'assistant')
  assert.equal(ideas.length, 2)
  assert.ok(ideas.every((d) => d.fields.status.stringValue === 'suggested'))
  const id = ideas[0].name.split('/').at(-1)
  await call('marketingIdeaDecide', { id, decision: 'approved' })
  assert.equal((await read(`marketingIdeas/${id}`)).status.stringValue, 'approved')
  await signInAs('ai-viewer@example.com')
  await fails(call('marketingIdeaDecide', { id, decision: 'rejected' }), 'permission-denied')
})

test('a runaway tool loop stops after a fixed number of steps', async () => {
  await signInAs('ai-marketing@example.com')
  const before = requests.length
  const r = await call('marketingAssistantChat', { message: 'keep checking the budget' })
  const made = requests.slice(before).filter((x) => x.model === 'claude-sonnet-5-5')
  assert.equal(made.length, 6)
  assert.equal(made.at(-1).tool_choice.type, 'none')
  assert.match(r.reply, /Stopped after several steps/)
})

test('nothing is sent to Claude once the monthly Claude limit is used up', async () => {
  await seed('marketingSettings/budgets', { claudeMonthlyInr: 1, metaAdsMonthlyInr: 2000, alertAtPercent: 80 })
  const before = requests.length
  await fails(call('marketingAssistantChat', { message: 'hello' }), 'resource-exhausted')
  assert.equal(requests.length, before)
  await seed('marketingSettings/budgets', { claudeMonthlyInr: 500, metaAdsMonthlyInr: 2000, alertAtPercent: 80 })
})
