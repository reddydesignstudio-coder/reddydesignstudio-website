import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adSetPayload, campaignPayload, canActivate, committedInr, creativePayload, guardAction, leadFromMeta, parseInsights, toMinor, validateSpec } from './metaCore.js'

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
  assert.equal(a.targeting.geo_locations.custom_locations[0].radius, 30)
})

test('creative links the lead form and Instagram account', () => {
  const { spec } = validateSpec(good, now)
  const c = creativePayload(spec.creatives[0], spec, ids)
  assert.equal(c.object_story_spec.instagram_user_id, '333')
  assert.equal(c.object_story_spec.link_data.call_to_action.value.lead_gen_form_id, '1234567890')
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
