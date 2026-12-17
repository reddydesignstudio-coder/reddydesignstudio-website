import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adSetPayload, campaignPayload, canActivate, committedInr, creativePayload, guardAction, isCloudinaryVideo, leadFromMeta, parseInsights, toMinor, validateSpec } from './metaCore.js'

const now = Date.UTC(2026, 11, 6, 6)
const good = {
  name: 'PRDS – Luxury Villa Architecture – Hyderabad',
  areas: [{ name: 'Hyderabad', latitude: 17.385, longitude: 78.4867, radiusKm: 30 }],
  ageMin: 30, ageMax: 60, facebook: true, instagram: true, budgetInr: 2000,
  startAt: now + 86400000, endAt: now + 31 * 86400000,
  creatives: [{ name: 'Villa elevation', imageHash: 'abc123', imageUrl: 'https://x/y.jpg', primaryText: 'Planning to build your dream villa in Hyderabad?', headline: 'Design consultation', description: '', cta: 'GET_QUOTE' }],
  leadFormId: '1234567890', leadFormName: 'PRDS form',
}
const ids = { adAccountId: 'act_1', pageId: '222', instagramUserId: '333' }

test('a complete campaign passes and keeps its values', () => {
  const { spec, problems } = validateSpec(good, now)
  assert.deepEqual(problems, [])
  assert.equal(spec.budgetInr, 2000)
  assert.equal(spec.creatives[0].cta, 'GET_QUOTE')
})

test('problems are listed in plain words', () => {
  const { problems } = validateSpec({ ...good, name: '', areas: [], ageMin: 15, budgetInr: 50, creatives: [{ name: 'x' }], leadFormId: '' }, now)
  assert.ok(problems.some((p) => /name/.test(p)))
  assert.ok(problems.some((p) => /area/.test(p)))
  assert.ok(problems.some((p) => /youngest age/.test(p)))
  assert.ok(problems.some((p) => /at least ₹100/.test(p)))
  assert.ok(problems.some((p) => /image/.test(p)))
  assert.ok(problems.some((p) => /lead form/.test(p)))
})

test('unknown call-to-action falls back to Get Quote', () => {
  const { spec } = validateSpec({ ...good, creatives: [{ ...good.creatives[0], cta: 'BUY_NOW_HACK' }] }, now)
  assert.equal(spec.creatives[0].cta, 'GET_QUOTE')
})

test('everything is created paused, with the budget in paise and exact targeting', () => {
  const { spec } = validateSpec(good, now)
  assert.equal(campaignPayload(spec).status, 'PAUSED')
  assert.equal(campaignPayload(spec).objective, 'OUTCOME_LEADS')
  const a = adSetPayload(spec, 'c1', ids)
  assert.equal(a.status, 'PAUSED')
  assert.equal(a.lifetime_budget, '200000')
  assert.equal(toMinor(67.5), '6750')
  assert.equal(a.targeting.age_min, 30)
  assert.equal(a.targeting.age_max, 60)
  assert.equal(a.targeting.targeting_automation.advantage_audience, 0)
  assert.deepEqual(a.targeting.publisher_platforms, ['facebook', 'instagram'])
  assert.equal(a.targeting.geo_locations.custom_locations?.[0]?.radius, 30)
})

test('creative links the lead form and Instagram account', () => {
  const { spec } = validateSpec(good, now)
  const c = creativePayload(spec.creatives[0], spec, ids)
  assert.equal(c.object_story_spec.instagram_user_id, '333')
  assert.equal(c.object_story_spec.link_data!.call_to_action.value.lead_gen_form_id, '1234567890')
  const fbOnly = creativePayload(spec.creatives[0], { ...spec, instagram: false }, ids)
  assert.equal('instagram_user_id' in fbOnly.object_story_spec, false)
})

test('budget guard: unspent budgets of live campaigns count in full', () => {
  assert.equal(committedInr({ monthSpendInr: 300, live: [{ budgetInr: 1000, spentInr: 200 }] }), 1100)
  assert.equal(canActivate({ monthSpendInr: 300, live: [{ budgetInr: 1000, spentInr: 200 }] }, 900, 2000).ok, true)
  const no = canActivate({ monthSpendInr: 300, live: [{ budgetInr: 1000, spentInr: 200 }] }, 901, 2000)
  assert.equal(no.ok, false)
  assert.match(no.reason!, /₹900 left/)
  assert.equal(canActivate({ monthSpendInr: 0, live: [] }, 10, 0).ok, false)
})

test('guard pauses at the limit and warns at the alert level', () => {
  assert.equal(guardAction(1990, 2000, 80), 'pause_all')
  assert.equal(guardAction(1700, 2000, 80), 'warn')
  assert.equal(guardAction(100, 2000, 80), 'ok')
})

test('insights: leads and cost per lead come from Meta, never invented', () => {
  const r = parseInsights({ spend: '450.5', impressions: '12000', reach: '8000', clicks: '210', actions: [{ action_type: 'lead', value: '9' }] })
  assert.equal(r.leads, 9)
  assert.equal(r.costPerLeadInr, 50.06)
  assert.equal(parseInsights(undefined).costPerLeadInr, null)
})

test('a Meta lead becomes a CRM lead with the right source', () => {
  const l = leadFromMeta({
    id: 'L1', platform: 'ig', campaign_name: 'Villa Dec', ad_name: 'Sketch to villa',
    field_data: [{ name: 'full_name', values: ['Anita Rao'] }, { name: 'phone_number', values: ['+91 98765 43210'] }, { name: 'email', values: ['A@X.com'] },
      { name: 'budget', values: ['₹1 – 2 crore'] }, { name: 'favourite_style', values: ['Contemporary'] }],
  })
  assert.equal(l.source, 'instagram')
  assert.equal(l.phoneKey, '9876543210')
  assert.equal(l.emailKey, 'a@x.com')
  assert.equal(l.budget, '₹1 – 2 crore')
  assert.match(l.message, /favourite style: Contemporary/)
  assert.equal(leadFromMeta({ id: 'L2', platform: 'fb' }).source, 'facebook')
})

test('a WhatsApp campaign needs no lead form and opens a chat with the pre-filled message', () => {
  const { spec, problems } = validateSpec({ ...good, destination: 'whatsapp', leadFormId: '' }, now)
  assert.deepEqual(problems, [])
  assert.equal(campaignPayload(spec).objective, 'OUTCOME_ENGAGEMENT')
  const a = adSetPayload(spec, 'c1', ids)
  assert.equal(a.destination_type, 'WHATSAPP')
  assert.equal(a.optimization_goal, 'CONVERSATIONS')
  assert.equal(a.billing_event, 'IMPRESSIONS')
  const c = creativePayload(spec.creatives[0], spec, ids).object_story_spec.link_data!
  assert.deepEqual(c.call_to_action, { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP' } })
  const w = JSON.parse(c.page_welcome_message!)
  assert.equal(w.text_format.customer_action_type, 'autofill_message')
  assert.equal(w.text_format.message.autofill_message.content, "Hi, I'd like to discuss my house plan")
})

test('a video ad uses video_data with a cover picture', () => {
  const v = { ...good.creatives[0], imageHash: '', imageUrl: 'https://scontent.example/cover.jpg', videoId: '1234567890123', videoUrl: 'https://res.cloudinary.com/vsptbzu1/video/upload/v1/reel.mp4' }
  const { spec, problems } = validateSpec({ ...good, destination: 'whatsapp', creatives: [v] }, now)
  assert.deepEqual(problems, [])
  const c = creativePayload(spec.creatives[0], spec, ids).object_story_spec
  assert.equal(c.link_data, undefined)
  assert.equal(c.video_data!.video_id, '1234567890123')
  assert.equal(c.video_data!.image_url, 'https://scontent.example/cover.jpg')
  assert.equal(c.video_data!.call_to_action.type, 'WHATSAPP_MESSAGE')
  const noCover = validateSpec({ ...good, creatives: [{ ...v, imageUrl: '' }] }, now).problems
  assert.ok(noCover.some((p) => /cover picture/.test(p)))
})

test('form campaigns keep the lead form and only Cloudinary videos are accepted', () => {
  const { spec } = validateSpec(good, now)
  assert.equal(spec.destination, 'form')
  assert.equal(adSetPayload(spec, 'c1', ids).destination_type, 'ON_AD')
  assert.ok(isCloudinaryVideo('https://res.cloudinary.com/vsptbzu1/video/upload/v17/abc.mp4'))
  assert.ok(!isCloudinaryVideo('https://evil.example/video/upload/abc.mp4'))
  assert.ok(!isCloudinaryVideo('https://res.cloudinary.com/vsptbzu1/image/upload/abc.jpg'))
})

test('WhatsApp chats started count as leads', () => {
  const s = parseInsights({ spend: '300', actions: [{ action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '6' }] })
  assert.equal(s.chats, 6)
  assert.equal(s.leads, 6)
  assert.equal(s.costPerLeadInr, 50)
})

test('an NRI campaign targets whole countries, a behaviour, interests and a language', () => {
  const { spec, problems } = validateSpec({
    ...good, geo: 'countries', countries: ['us', 'XX', 'US'],
    targets: [
      { kind: 'behaviors', id: '6016916298983', name: 'Lived in India' },
      { kind: 'interests', id: '6003107902433', name: 'Real estate' },
      { kind: 'interests', id: '6003107902433', name: 'dup' },
      { kind: 'locales', id: '47', name: 'Telugu' },
      { kind: 'hobbies', id: '1', name: 'bad' },
      { kind: 'interests', id: 'abc', name: 'bad id' },
    ],
  }, now)
  assert.deepEqual(problems, [])
  assert.deepEqual(spec.countries, ['US'])
  assert.deepEqual(spec.areas, [])
  assert.equal(spec.targets.length, 3)
  const t = adSetPayload(spec, 'c1', ids).targeting as Record<string, unknown>
  assert.deepEqual(t.geo_locations, { countries: ['US'], location_types: ['home'] })
  assert.deepEqual(t.flexible_spec, [
    { behaviors: [{ id: '6016916298983', name: 'Lived in India' }] },
    { interests: [{ id: '6003107902433', name: 'Real estate' }] },
  ])
  assert.deepEqual(t.locales, [47])
})

test('a country campaign needs a country; area campaigns are unchanged', () => {
  assert.ok(validateSpec({ ...good, geo: 'countries', countries: [] }, now).problems.includes('Choose at least one country to show the ads in.'))
  const t = adSetPayload(validateSpec(good, now).spec, 'c1', ids).targeting as Record<string, unknown>
  assert.equal('flexible_spec' in t, false)
  assert.equal('locales' in t, false)
  assert.deepEqual((t.geo_locations as { location_types: string[] }).location_types, ['home', 'recent'])
})
