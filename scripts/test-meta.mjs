// End-to-end checks for Phase 4 (Meta ads) against the Firebase emulators and a FAKE Meta server.
// No request leaves this computer: no real money, no real ads, no real customers.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createHmac } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'meta-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 120000 })(data).then((r) => r.data)

/* ---------- Fake Meta Graph API ---------- */
const calls = []
const fake = { monthSpend: '0', campaigns: [], leads: [], next: 100 }
const newId = () => String(++fake.next) + '000000'
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  let body = ''
  for await (const chunk of req) body += chunk
  const p = Object.fromEntries(req.method === 'GET' ? url.searchParams : new URLSearchParams(body))
  const path = url.pathname.replace(/^\/v27\.0\//, '')
  calls.push({ method: req.method, path, p })
  const send = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (p.access_token !== 'fake-test-token' && p.access_token !== 'fake-page-token') { res.statusCode = 400; return send({ error: { message: 'Invalid OAuth access token.' } }) }
  if (p.appsecret_proof !== createHmac('sha256', 'fake-test-secret').update(p.access_token).digest('hex')) { res.statusCode = 400; return send({ error: { message: 'Invalid appsecret_proof' } }) }
  if (path === 'me') return send({ id: '61597281360823', name: 'prds-server' })
  if (path === 'act_575313325867816' && req.method === 'GET') return send({ name: 'PRDS ads', currency: 'INR', account_status: 1, amount_spent: '0', spend_cap: '0', timezone_name: 'Asia/Kolkata' })
  if (path === '212012665627475' && p.fields === 'access_token') return send({ access_token: 'fake-page-token' })
  if (path === '212012665627475') return send({ name: 'Prashanth Reddy Design Studio' })
  if (path === '17841403749342546') return send({ username: 'reddydesignstudio' })
  if (path === '212012665627475/leadgen_forms' && req.method === 'GET') return send({ data: [{ id: '900001', name: 'PRDS form', status: 'ACTIVE', leads_count: fake.leads.length }] })
  if (path === '212012665627475/leadgen_forms' && req.method === 'POST') return send({ id: '900002' })
  if (path === '900001/leads') return send({ data: fake.leads })
  if (path === 'act_575313325867816/campaigns' && req.method === 'GET') return send({ data: fake.campaigns })
  if (path === 'act_575313325867816/campaigns') { const id = newId(); fake.campaigns.push({ id, name: p.name, status: p.status, effective_status: p.status, objective: p.objective }); return send({ id }) }
  if (path === 'act_575313325867816/adsets' && req.method === 'GET') return send({ data: fake.campaigns.map((c) => ({ id: `as-${c.id}`, campaign_id: c.id, lifetime_budget: '200000' })) })
  if (path === 'act_575313325867816/adsets' || path === 'act_575313325867816/adcreatives' || path === 'act_575313325867816/ads') return send({ id: newId() })
  if (path === 'act_575313325867816/insights') return send({ data: p.date_preset === 'this_month' ? [{ spend: fake.monthSpend, impressions: '1000', reach: '800', clicks: '20', actions: [{ action_type: 'lead', value: '2' }] }] : [] })
  if (path === 'act_575313325867816/adimages') return send({ images: { [p.name]: { hash: 'hash-' + p.name, url: 'https://scontent.example/img.jpg' } } })
  if (path === 'act_575313325867816/generatepreviews') return send({ data: [{ body: '<iframe src="https://www.facebook.com/ads/api/preview_iframe.php?d=abc&amp;t=1" width="540"></iframe>' }] })
  if (req.method === 'POST' && /^\d+$/.test(path)) { const c = fake.campaigns.find((x) => x.id === path); if (c && p.status) { c.status = p.status; c.effective_status = p.status } return send({ success: true }) }
  res.statusCode = 404
  send({ error: { message: `Fake Meta has no route for ${req.method} ${path}` } })
})

async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}
async function seed(path, fields) {
  const body = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { stringValue: v }])) }
  await fetch(`http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}
async function read(path) {
  const r = await fetch(`http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } })
  return r.ok ? (await r.json()).fields : null
}

let ownerUid, marketingUid
before(async () => {
  await new Promise((r) => server.listen(7781, '127.0.0.1', r))
  marketingUid = await signInAs('meta-marketing@example.com')
  ownerUid = await signInAs('meta-owner@example.com')
  await seed(`admins/${ownerUid}`, { email: 'meta-owner@example.com' })
  await seed(`admins/${marketingUid}`, { email: 'meta-marketing@example.com', role: 'marketing' })
})
after(async () => { server.close(); await deleteApp(app) })

const day = 86400000
const spec = () => ({
  name: 'PRDS – Luxury Villa Architecture – Hyderabad',
  areas: [{ name: 'Hyderabad', latitude: 17.385, longitude: 78.4867, radiusKm: 30 }],
  ageMin: 30, ageMax: 60, facebook: true, instagram: true, budgetInr: 2000,
  startAt: Date.now() + day, endAt: Date.now() + 30 * day, leadFormId: '900001', leadFormName: 'PRDS form',
  creatives: [
    { name: 'Villa elevation', imageHash: 'h1', imageUrl: '', primaryText: 'Planning to build your dream villa in Hyderabad?', headline: 'Design consultation', description: '', cta: 'GET_QUOTE' },
    { name: 'Sketch to villa', imageHash: 'h2', imageUrl: '', primaryText: 'From sketch to reality.', headline: 'Get a quote', description: '', cta: 'GET_QUOTE' },
  ],
})

test('only a super admin stores the Meta IDs; the connection test checks token, account, Page and Instagram', async () => {
  await signInAs('meta-marketing@example.com')
  await assert.rejects(call('marketingMetaSaveSettings', { adAccountId: '575313325867816', pageId: '212012665627475' }), /role does not allow/i)
  await signInAs('meta-owner@example.com')
  await assert.rejects(call('marketingMetaSaveSettings', { adAccountId: 'abc', pageId: '1' }), /ad account ID/)
  await call('marketingMetaSaveSettings', { adAccountId: 'act_575313325867816', pageId: '212012665627475', instagramUserId: '17841403749342546' })
  const r = await call('marketingMetaTest')
  assert.equal(r.ok, true, JSON.stringify(r.checks))
  assert.ok(r.checks.some((c) => /@reddydesignstudio/.test(c.detail)))
  assert.equal((await read('marketingIntegrations/facebookAds')).status.stringValue, 'connected')
})

let id
test('a draft is sent to Meta with every object PAUSED, and waits for approval', async () => {
  await signInAs('meta-marketing@example.com')
  const saved = await call('marketingMetaSaveDraft', { spec: spec() })
  id = saved.id
  assert.deepEqual(saved.problems, [])
  calls.length = 0
  const r = await call('marketingMetaPush', { id })
  assert.equal(r.ads, 2)
  const creates = calls.filter((c) => c.method === 'POST' && /\/(campaigns|adsets|ads)$/.test(c.path))
  assert.equal(creates.length, 4)
  assert.ok(creates.every((c) => c.p.status === 'PAUSED'))
  const adset = calls.find((c) => c.path.endsWith('/adsets'))
  assert.equal(adset.p.lifetime_budget, '200000')
  assert.equal(JSON.parse(adset.p.targeting).targeting_automation.advantage_audience, 0)
  assert.ok(!calls.some((c) => c.p.status === 'ACTIVE'))
  assert.equal((await read(`marketingCampaigns/${id}`)).state.stringValue, 'READY')
  assert.equal((await read(`marketingApprovals/activate-${id}`)).status.stringValue, 'pending')
})

test('only a super admin can approve, and only inside the monthly ad budget', async () => {
  await assert.rejects(call('marketingMetaApprove', { id, confirmBudgetInr: 2000 }), /role does not allow/i)
  await signInAs('meta-owner@example.com')
  await assert.rejects(call('marketingMetaApprove', { id, confirmBudgetInr: 1500 }), /budget changed/)
  fake.monthSpend = '600'
  calls.length = 0
  await assert.rejects(call('marketingMetaApprove', { id, confirmBudgetInr: 2000 }), /more than the ₹1400 left/)
  assert.ok(!calls.some((c) => c.p.status === 'ACTIVE'), 'nothing was activated')
  fake.monthSpend = '0'
  const ok = await call('marketingMetaApprove', { id, confirmBudgetInr: 2000 })
  assert.equal(ok.ok, true)
  assert.equal(ok.remainingInr, 0)
  assert.equal(calls.filter((c) => c.p.status === 'ACTIVE').length, 4)
  assert.equal((await read(`marketingCampaigns/${id}`)).state.stringValue, 'ACTIVE')
})

test('a second campaign cannot be activated while the first holds the whole budget', async () => {
  await signInAs('meta-marketing@example.com')
  const second = (await call('marketingMetaDuplicate', { id })).id
  await call('marketingMetaPush', { id: second })
  await signInAs('meta-owner@example.com')
  await assert.rejects(call('marketingMetaApprove', { id: second, confirmBudgetInr: 2000 }), /left in this month/)
})

test('the guard pauses live campaigns when the month reaches the limit', async () => {
  fake.monthSpend = '1995'
  calls.length = 0
  const s = await call('marketingMetaSync')
  assert.equal(s.guard, 'pause_all')
  assert.ok(s.paused >= 1)
  assert.ok(calls.some((c) => c.method === 'POST' && c.p.status === 'PAUSED'))
  assert.equal((await read(`marketingCampaigns/${id}`)).state.stringValue, 'PAUSED')
  const ledger = await read(`marketingCostLedger/metaAds-${new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7)}`)
  assert.equal(Number(ledger.amountInr.integerValue ?? ledger.amountInr.doubleValue), 1995)
})

test('images upload to Meta and previews come from Meta', async () => {
  const img = await call('marketingMetaUploadImage', { fileName: 'villa.jpg', base64: Buffer.from('fake image').toString('base64') })
  assert.equal(img.hash, 'hash-villa.jpg')
  const pv = await call('marketingMetaPreview', { id, index: 1, format: 'INSTAGRAM_STANDARD' })
  assert.match(pv.src, /^https:\/\/www\.facebook\.com\/ads\/api\/preview_iframe\.php\?d=abc&t=1$/)
})

test('Facebook and Instagram form leads enter the CRM once each', async () => {
  fake.leads = [
    { id: 'L-1', created_time: new Date().toISOString(), platform: 'ig', campaign_name: 'PRDS villa', ad_name: 'Sketch to villa', field_data: [{ name: 'full_name', values: ['Meta Lead One'] }, { name: 'phone_number', values: ['+919811122233'] }] },
    { id: 'L-2', created_time: new Date().toISOString(), platform: 'fb', field_data: [{ name: 'full_name', values: ['Meta Lead Two'] }, { name: 'email', values: ['two@example.com'] }] },
  ]
  const r = await call('marketingMetaLeadsNow')
  assert.equal(r.added, 2)
  const again = await call('marketingMetaLeadsNow')
  assert.equal(again.added, 0)
  const link = await read('marketingLeadLinks/meta-L-1')
  const lead = await read(`marketingLeads/${link.leadId.stringValue}`)
  assert.equal(lead.source.stringValue, 'instagram')
  assert.equal(lead.campaign.stringValue, 'PRDS villa')
  assert.equal(lead.status.stringValue, 'NEW')
})

test('pausing and archiving work; the marketing role cannot archive', async () => {
  await signInAs('meta-marketing@example.com')
  await assert.rejects(call('marketingMetaArchive', { id }), /role does not allow/i)
  await signInAs('meta-owner@example.com')
  await call('marketingMetaArchive', { id })
  assert.equal((await read(`marketingCampaigns/${id}`)).state.stringValue, 'ARCHIVED')
})
