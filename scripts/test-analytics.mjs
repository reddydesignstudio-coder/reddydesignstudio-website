// End-to-end checks for Phase 10 (analytics, reports, automation centre) against the Firebase emulators,
// a FAKE Claude API (port 7782) and a FAKE Google Analytics Data API (port 7787). Nothing leaves this computer.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'analytics-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 120000 })(data).then((r) => r.data)
const fails = async (p, code) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); return true }) }

/* ---------- Fake Claude ---------- */
const claudeRequests = []
const claude = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const send = (status, o) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (req.headers.authorization !== 'Bearer fake-claude-key' && req.headers['x-api-key'] !== 'fake-claude-key') return send(401, { type: 'error', error: { type: 'authentication_error', message: 'bad key' } })
  const body = JSON.parse(raw || '{}')
  claudeRequests.push(body)
  const narrative = { headline: 'A steady week with three new enquiries.', highlights: ['Three new leads came in.'], problems: ['No posts were published.'], recommendations: ['Call the new leads today.'] }
  send(200, {
    id: `msg_${claudeRequests.length}`, type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null,
    content: [{ type: 'text', text: JSON.stringify(narrative) }],
    usage: { input_tokens: 3000, output_tokens: 250, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  })
})

/* ---------- Fake Google (token + GA4 Data API) ---------- */
const gaRequests = []
const google = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const send = (status, o) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/token') {
    assert.equal(req.headers['metadata-flavor'], 'Google')
    return send(200, { access_token: 'fake-ga-token', expires_in: 3600, token_type: 'Bearer' })
  }
  const m = url.pathname.match(/^\/v1beta\/properties\/(\d+):batchRunReports$/)
  if (req.method === 'POST' && m) {
    if (req.headers.authorization !== 'Bearer fake-ga-token') return send(401, { error: { message: 'bad token' } })
    if (m[1] !== '412345678') return send(403, { error: { code: 403, message: 'User does not have sufficient permissions for this property.', status: 'PERMISSION_DENIED' } })
    const body = JSON.parse(raw)
    gaRequests.push(body)
    assert.equal(body.requests.length, 3)
    return send(200, {
      reports: [
        { rows: [{ metricValues: [{ value: '120' }, { value: '90' }, { value: '410' }, { value: '6' }] }] },
        { rows: [{ dimensionValues: [{ value: 'Organic Search' }], metricValues: [{ value: '70' }] }, { dimensionValues: [{ value: 'Direct' }], metricValues: [{ value: '50' }] }] },
        { rows: [{ dimensionValues: [{ value: '/' }], metricValues: [{ value: '200' }] }] },
      ],
    })
  }
  send(404, { error: { message: url.pathname } })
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
const del = (path) => fetch(`${base}/${path}`, { method: 'DELETE', headers: H })
const waitFor = async (fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 300)) } }
const signInAs = async (email) => (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
const month = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7)

before(async () => {
  await new Promise((r) => claude.listen(7782, '127.0.0.1', r))
  await new Promise((r) => google.listen(7787, '127.0.0.1', r))
  const viewer = await signInAs('an-viewer@example.com')
  const marketing = await signInAs('an-marketing@example.com')
  const owner = await signInAs('an-owner@example.com')
  await seed(`admins/${owner}`, { email: 'an-owner@example.com', name: 'Prashanth' })
  await seed(`admins/${marketing}`, { email: 'an-marketing@example.com', role: 'marketing', name: 'Meena' })
  await seed(`admins/${viewer}`, { email: 'an-viewer@example.com', role: 'viewer' })
  // Seeded leads must not trigger AI rating in this file.
  await seed('marketingSettings/assistant', { autoQualify: false })
})
after(async () => {
  for (const p of ['marketingSettings/assistant', 'marketingSettings/automation', 'marketingSettings/analytics', 'marketingIntegrations/googleAnalytics']) await del(p)
  claude.close(); google.close(); await deleteApp(app)
})

let start
test('analytics: every admin role can read them; nothing is invented when sources are not connected', async () => {
  await signInAs('an-viewer@example.com')
  await fails(call('marketingAnalytics', { period: 'forever' }), 'invalid-argument')
  start = await call('marketingAnalytics', { period: 'this-month' })
  assert.equal(start.ga4, null)
  assert.match(start.ga4Status, /not connected/)
  assert.equal(start.period.id, 'this-month')
  assert.ok(Array.isArray(start.leads.funnel) && start.leads.funnel.length === 8)
  await signInAs('an-stranger@example.com')
  await fails(call('marketingAnalytics', { period: 'this-month' }), 'permission-denied')
})

test('analytics count new leads, spend and campaign results from real records', async () => {
  const now = new Date(Date.now() - 60000)
  await seed('marketingLeads/PRDS-L-7001', { leadNumber: 7001, fullName: 'A', status: 'WON', source: 'facebook', temperature: 'HOT', createdAt: now, phone: '9848012345' })
  await seed('marketingLeads/PRDS-L-7002', { leadNumber: 7002, fullName: 'B', status: 'QUALIFIED', source: 'instagram', temperature: null, createdAt: now })
  await seed('marketingLeads/PRDS-L-7003', { leadNumber: 7003, fullName: 'C', status: 'LOST', source: 'website', temperature: null, createdAt: now })
  await seed('marketingCostLedger/an-test-1', { provider: 'metaAds', amountInr: 600, month, status: 'settled', purpose: 'analytics test' })
  await seed('marketingCostLedger/an-test-2', { provider: 'claude', amountInr: 99, month, status: 'cancelled', purpose: 'analytics test' })
  await signInAs('an-marketing@example.com')
  const a = await call('marketingAnalytics', { period: 'this-month' })
  assert.equal(a.leads.total - start.leads.total, 3)
  assert.equal(a.leads.bySource.facebook - start.leads.bySource.facebook, 1)
  assert.equal(a.leads.won - start.leads.won, 1)
  assert.equal(a.leads.lost - start.leads.lost, 1)
  assert.equal(Math.round((a.spend.adSpendInr - start.spend.adSpendInr) * 100) / 100, 600)
  assert.equal(Math.round(((a.spend.byProvider.claude ?? 0) - (start.spend.byProvider.claude ?? 0)) * 100) / 100, 0, 'cancelled reservations are not spending')
  assert.doesNotMatch(JSON.stringify(a), /9848012345/, 'no contact details in analytics')
})

test('Google Analytics: admins connect a property; a real test must pass before figures show', async () => {
  await signInAs('an-marketing@example.com')
  await fails(call('marketingGa4SaveSettings', { propertyId: '412345678' }), 'permission-denied')
  await signInAs('an-owner@example.com')
  await fails(call('marketingGa4SaveSettings', { propertyId: 'G-ABC123' }), 'invalid-argument')
  await call('marketingGa4SaveSettings', { propertyId: '999999' })
  let r = await call('marketingGa4Test')
  assert.equal(r.ok, false)
  assert.match(r.message, /Viewer/)
  assert.equal((await read('marketingIntegrations/googleAnalytics')).status.stringValue, 'error')
  await call('marketingGa4SaveSettings', { propertyId: 'properties/412345678' })
  let a = await call('marketingAnalytics', { period: 'last-7-days' })
  assert.equal(a.ga4, null, 'no figures before the test passes')
  r = await call('marketingGa4Test')
  assert.equal(r.ok, true, r.message)
  assert.match(r.message, /120 visits from 90 visitors/)
  assert.equal((await read('marketingIntegrations/googleAnalytics')).status.stringValue, 'connected')
  a = await call('marketingAnalytics', { period: 'last-7-days' })
  assert.equal(a.ga4.sessions, 120)
  assert.equal(a.ga4.channels[0].name, 'Organic Search')
  assert.match(gaRequests.at(-1).requests[0].dateRanges[0].startDate, /^\d{4}-\d{2}-\d{2}$/)
})

test('reports: Claude writes the summary from the figures only; tables come straight from the data', async () => {
  await signInAs('an-viewer@example.com')
  await fails(call('marketingReportGenerate', { period: 'this-month' }), 'permission-denied')
  await signInAs('an-marketing@example.com')
  const before = claudeRequests.length
  const r = await call('marketingReportGenerate', { period: 'this-month' })
  assert.equal(claudeRequests.length, before + 1)
  const req = claudeRequests.at(-1)
  assert.equal(req.model, 'claude-haiku-5-5')
  assert.equal(req.output_config.format.type, 'json_schema')
  assert.match(req.system, /Use only those figures/)
  assert.match(req.messages[0].content, /"total":\d+/)
  assert.doesNotMatch(JSON.stringify(req), /9848012345/, 'no contact details go to Claude')
  const doc = await read(`marketingReports/${r.id}`)
  assert.equal(doc.source.stringValue, 'manual')
  assert.equal(doc.status.stringValue, 'ready')
  const md = doc.markdown.stringValue
  assert.match(md, /A steady week with three new enquiries/)
  assert.match(md, /\| New leads \| \d+/)
  assert.match(md, /Visits \(sessions\) \| 120/)
  assert.match(doc.csv.stringValue, /^"Period","This month"/)
  assert.ok(r.costInr > 0)
  const ledger = await list('marketingCostLedger')
  assert.ok(ledger.some((d) => d.fields.purpose?.stringValue === 'report this-month' && d.fields.status.stringValue === 'settled'))
})

test('automation centre: admins only; safety jobs cannot be switched off; switches land where each job reads them', async () => {
  await signInAs('an-marketing@example.com')
  await fails(call('marketingAutomationStatus'), 'permission-denied')
  await fails(call('marketingAutomationSave', { id: 'weeklyReport', on: true }), 'permission-denied')
  await signInAs('an-owner@example.com')
  const jobs = await call('marketingAutomationStatus')
  assert.equal(jobs.length, 12)
  assert.equal(jobs.find((j) => j.id === 'contentPlan').on, true)
  assert.equal(jobs.find((j) => j.id === 'creditAlerts').on, true)
  assert.equal(jobs.find((j) => j.id === 'metaGuard').on, true)
  assert.equal(jobs.find((j) => j.id === 'weeklyReport').on, false)
  assert.equal(jobs.find((j) => j.id === 'autoQualify').on, false, 'read from the assistant setting')
  await fails(call('marketingAutomationSave', { id: 'metaGuard', on: false }), 'failed-precondition')
  await fails(call('marketingAutomationSave', { id: 'nope', on: true }), 'invalid-argument')
  await call('marketingAutomationSave', { id: 'weeklyReport', on: true })
  assert.equal((await read('marketingSettings/automation')).weeklyReport.booleanValue, true)
  await call('marketingAutomationSave', { id: 'autoQualify', on: true })
  assert.equal((await read('marketingSettings/assistant')).autoQualify.booleanValue, true)
  await call('marketingAutomationSave', { id: 'autoQualify', on: false })
  await fails(call('marketingAutomationSave', { id: 'waThanks', on: true }), 'failed-precondition')
  const after = await call('marketingAutomationStatus')
  assert.equal(after.find((j) => j.id === 'weeklyReport').on, true)
  const audits = await list('marketingAuditLogs')
  assert.ok(audits.some((d) => d.fields.action?.stringValue === 'automation.set'))
})

test('job runs are recorded: a website enquiry becoming a lead shows in the automation centre', async () => {
  await seed('enquiries/an-enq-1', { fullName: 'Kiran', phone: '9000077701', email: 'kiran-an@example.com', services: ['Interiors'], createdAt: new Date() })
  const run = await waitFor(async () => (await read('marketingJobRuns/enquiryToLead')) ?? null)
  assert.ok(run, 'run recorded')
  assert.equal(run.ok.booleanValue, true)
  await signInAs('an-owner@example.com')
  const jobs = await call('marketingAutomationStatus')
  assert.ok(jobs.find((j) => j.id === 'enquiryToLead').run.lastRunAt > 0)
})
