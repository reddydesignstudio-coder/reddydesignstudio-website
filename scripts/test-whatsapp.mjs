// End-to-end checks for Phase 9 (WhatsApp) against the Firebase emulators and a FAKE WhatsApp Cloud API (Meta Graph).
// No real messages are sent and nothing is charged.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createHmac } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'wa-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 120000 })(data).then((r) => r.data)
const fails = async (p, code, re) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); if (re) assert.match(e.message, re); return true }) }
const WEBHOOK = `http://127.0.0.1:5001/${projectId}/asia-south1/marketingWaWebhook`

/* ---------- Fake Meta Graph (WhatsApp Cloud API) ---------- */
const PHONE = '106540352242922', WABA = '102290129340398', APPID = '4644628152463384'
const sent = []
const submitted = []
const templates = [
  { name: 'prds_enquiry_thanks', language: 'en', status: 'APPROVED', category: 'UTILITY', components: [{ type: 'BODY', text: 'Hi {{1}}, thank you for your enquiry with Prashanth Reddy Design Studio.' }] },
  { name: 'prds_festival_greeting', language: 'en', status: 'APPROVED', category: 'MARKETING', components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Dear {{1}}, warm wishes on {{2}}.' }] },
  { name: 'prds_pending', language: 'en', status: 'PENDING', category: 'MARKETING', components: [{ type: 'BODY', text: 'Hello' }] },
]
let failNext = null
const graph = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const chunks = []
  for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks)
  const send = (o, status = 200) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (url.pathname === '/sample.jpg') { res.setHeader('content-type', 'image/jpeg'); return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9])) }
  const path = url.pathname.replace(/^\/v27\.0\//, '')
  if (path.startsWith('upload:')) return req.headers.authorization === 'OAuth fake-test-token' ? send({ h: '4::sample-handle' }) : send({ error: { message: 'bad auth' } }, 401)
  if (req.headers.authorization !== 'Bearer fake-test-token') return send({ error: { message: 'Invalid OAuth access token', code: 190 } }, 401)
  if (url.searchParams.get('appsecret_proof') !== createHmac('sha256', 'fake-test-secret').update('fake-test-token').digest('hex')) return send({ error: { message: 'Invalid appsecret_proof' } }, 400)
  const body = raw.length ? JSON.parse(raw.toString()) : null
  if (req.method === 'GET' && path === PHONE) return send({ display_phone_number: '+91 88860 23222', verified_name: 'Prashanth Reddy Design Studio', quality_rating: 'GREEN' })
  if (req.method === 'GET' && path === WABA) return send({ name: 'PRDS', currency: 'INR' })
  if (req.method === 'GET' && path === `${WABA}/message_templates`) return send({ data: templates })
  if (req.method === 'POST' && path === `${WABA}/message_templates`) { submitted.push(body); return send({ id: `t${submitted.length}`, status: 'PENDING', category: body.category }) }
  if (req.method === 'POST' && path === `${APPID}/uploads`) return send({ id: 'upload:sess1' })
  if (req.method === 'POST' && path === `${PHONE}/messages`) {
    if (failNext) { const e = failNext; failNext = null; return send({ error: e }, 400) }
    sent.push(body)
    return send({ messaging_product: 'whatsapp', contacts: [{ input: body.to, wa_id: body.to }], messages: [{ id: `wamid.out${sent.length}` }] })
  }
  send({ error: { message: `no route ${req.method} ${path}` } }, 404)
})

/* ---------- Emulator helpers ---------- */
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const value = (v) => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } }
  : { stringValue: String(v) }
async function seed(path, fields) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }) })
  assert.ok(r.ok, await r.text())
}
const plain = (v) => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
  : 'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null : 'timestampValue' in v ? v.timestampValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)]))
  : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(plain) : v
const read = async (path) => { const r = await fetch(`${base}/${path}`, { headers: H }); return r.ok ? plain({ mapValue: { fields: (await r.json()).fields ?? {} } }) : null }
const list = async (path) => { const r = await fetch(`${base}/${path}?pageSize=300`, { headers: H }); return ((await r.json()).documents ?? []).map((d) => ({ id: d.name.split('/').pop(), ...plain({ mapValue: { fields: d.fields ?? {} } }) })) }
const ledger = async () => (await list('marketingCostLedger')).filter((e) => e.provider === 'whatsapp')
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}
async function hook(body, secret = 'fake-test-secret') {
  const raw = JSON.stringify(body)
  return fetch(WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}` }, body: raw })
}
const inbound = (from, id, text, name = 'Ravi Kumar') => ({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: {
  metadata: { phone_number_id: PHONE }, contacts: [{ wa_id: from, profile: { name } }], messages: [{ from, id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } }] } }] }] })
const status = (id, s) => ({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: PHONE }, statuses: [{ id, status: s, timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: '91', ...(s === 'failed' ? { errors: [{ title: 'Message undeliverable', code: 131026 }] } : {}) }] } }] }] })
const contact = (waId, o = {}) => ({ name: 'Client', phone: `+${waId}`, waId, tags: ['client'], optIn: true, optInNote: 'Agreed at handover', source: 'import', createdBy: 'x', updatedBy: 'x', ...o })

before(async () => {
  await new Promise((r) => graph.listen(7781, '127.0.0.1', r))
  const owner = await signInAs('wa-owner@example.com')
  const marketing = await signInAs('wa-marketing@example.com')
  const sales = await signInAs('wa-sales@example.com')
  await seed(`admins/${owner}`, { email: 'wa-owner@example.com' })
  await seed(`admins/${marketing}`, { email: 'wa-marketing@example.com', role: 'marketing' })
  await seed(`admins/${sales}`, { email: 'wa-sales@example.com', role: 'sales' })
})
after(async () => {
  for (const p of ['marketingSettings/whatsapp', 'marketingSettings/budgets']) await fetch(`${base}/${p}`, { method: 'DELETE', headers: H })
  graph.close(); await deleteApp(app)
})

test('settings, connection test and templates (only admins change settings)', async () => {
  await signInAs('wa-marketing@example.com')
  await fails(call('marketingWaSaveSettings', { phoneNumberId: PHONE }), 'permission-denied')
  await signInAs('wa-owner@example.com')
  await fails(call('marketingWaSaveSettings', { phoneNumberId: 'abc' }), 'invalid-argument')
  await call('marketingWaSaveSettings', { phoneNumberId: PHONE, wabaId: WABA, appId: APPID })
  const t = await call('marketingWaTest', {})
  assert.equal(t.ok, true, t.message)
  assert.match(t.message, /Prashanth Reddy Design Studio.*billed in INR/)
  assert.equal((await read('marketingIntegrations/whatsapp')).status, 'connected')
  assert.equal((await call('marketingWaSyncTemplates', {})).count, 3)
  // Starter templates that do not exist yet are submitted to Meta (free), the image one with a sample upload.
  const r = await call('marketingWaSubmitStarters', {})
  assert.deepEqual(r.submitted, ['prds_follow_up'])
  assert.equal(submitted[0].category, 'UTILITY')
  assert.equal(sent.length, 0, 'nothing was sent to anyone')
})

test('an incoming message (signed) opens a conversation, creates a WhatsApp lead, and allows a free reply', async () => {
  const bad = await hook(inbound('919848012345', 'wamid.in1', 'Hi'), 'wrong-secret')
  assert.equal(bad.status, 401)
  const verify = await fetch(`${WEBHOOK}?hub.mode=subscribe&hub.verify_token=fake-verify-token&hub.challenge=12345`)
  assert.equal(await verify.text(), '12345')
  assert.equal((await fetch(`${WEBHOOK}?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1`)).status, 403)
  const ok = await hook(inbound('919848012345', 'wamid.in1', 'Hi, I want to design my villa in Kokapet'))
  assert.equal(ok.status, 200)
  await hook(inbound('919848012345', 'wamid.in1', 'Hi, I want to design my villa in Kokapet')) // duplicate delivery
  const th = await read('marketingWaThreads/919848012345')
  assert.equal(th.unread, 1)
  assert.equal(th.name, 'Ravi Kumar')
  assert.ok(th.leadId)
  const lead = await read(`marketingLeads/${th.leadId}`)
  assert.equal(lead.source, 'whatsapp')
  assert.equal(lead.phone, '+91 98480 12345')
  await signInAs('wa-marketing@example.com')
  const before = (await ledger()).length
  const r = await call('marketingWaSend', { to: '9848012345', text: 'Thank you Ravi! When can we call you?' })
  assert.equal(r.costInr, 0)
  assert.equal(sent.at(-1).type, 'text')
  assert.equal((await ledger()).length, before, 'free replies are not in the ledger')
  const msgs = await list('marketingWaThreads/919848012345/messages')
  assert.equal(msgs.length, 2)
})

test('outside the 24-hour window only templates go; utility to a lead is charged and recorded', async () => {
  await seed('marketingWaThreads/919000000001', { waId: '919000000001', lastInboundAt: Date.now() - 30 * 3600_000 })
  await signInAs('wa-marketing@example.com')
  await fails(call('marketingWaSend', { to: '919000000001', text: 'Hello' }), 'failed-precondition', /24 hours/)
  // Not a lead and not a contact: refused.
  await fails(call('marketingWaSend', { to: '919000000001', template: 'prds_enquiry_thanks', language: 'en', params: ['Sita'] }), 'failed-precondition', /neither a lead nor a contact/)
  // A lead (asked to be contacted): allowed, ₹0.25.
  await seed('marketingLeads/PRDS-L-9001', { fullName: 'Sita', phone: '9000000001', phoneKey: '9000000001', leadNumber: 9001, status: 'NEW', source: 'website' })
  const r = await call('marketingWaSend', { to: '919000000001', template: 'prds_enquiry_thanks', language: 'en', params: ['Sita'] })
  assert.equal(r.costInr, 0.25)
  assert.equal(sent.at(-1).template.name, 'prds_enquiry_thanks')
  assert.ok((await ledger()).some((e) => e.status === 'settled' && e.amountInr === 0.25))
  // Pending templates cannot be used.
  await fails(call('marketingWaSend', { to: '919000000001', template: 'prds_pending', language: 'en' }), 'failed-precondition', /not approved/)
  // Marketing to a lead who never agreed: refused.
  await fails(call('marketingWaSend', { to: '919000000001', template: 'prds_festival_greeting', language: 'en', params: ['Sita', 'Ugadi'], headerImageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/g.jpg' }), 'failed-precondition', /agreed/)
})

test('a failed delivery releases its charge; delivery updates never go backwards', async () => {
  const msgs = await list('marketingWaThreads/919000000001/messages')
  const m = msgs.find((x) => x.template === 'prds_enquiry_thanks')
  await hook(status(m.id, 'delivered'))
  await hook(status(m.id, 'sent'))
  assert.equal((await read(`marketingWaThreads/919000000001/messages/${m.id}`)).status, 'delivered')
  await hook(status(m.id, 'failed'))
  const after = await read(`marketingWaThreads/919000000001/messages/${m.id}`)
  assert.equal(after.status, 'failed')
  assert.equal(after.refunded, true)
  assert.equal((await read(`marketingCostLedger/${m.ledgerId}`)).status, 'cancelled')
})

test('STOP opts a person out of everything; START opts them back in', async () => {
  await seed('marketingContacts/919111111111', contact('919111111111', { name: 'Anil' }))
  await hook(inbound('919111111111', 'wamid.stop', 'STOP', 'Anil'))
  assert.ok(await read('marketingWaOptOuts/919111111111'))
  assert.match(sent.at(-1).text.body, /will not get more messages/)
  await signInAs('wa-marketing@example.com')
  await fails(call('marketingWaSend', { to: '919111111111', template: 'prds_festival_greeting', language: 'en', params: ['x', 'y'], headerImageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/g.jpg' }), 'failed-precondition', /STOP/)
  await hook(inbound('919111111111', 'wamid.start', 'start', 'Anil'))
  assert.equal(await read('marketingWaOptOuts/919111111111'), null)
})

test('festival greeting: team drafts, only an admin sends, to agreed contacts only, at the confirmed count and cost', async () => {
  await seed('marketingContacts/919222222221', contact('919222222221', { name: 'Kiran Rao' }))
  await seed('marketingContacts/919222222222', contact('919222222222', { name: 'Meena' }))
  await seed('marketingContacts/919222222223', contact('919222222223', { name: 'No consent', optIn: false }))
  await seed('marketingContacts/919222222224', contact('919222222224', { name: 'Vendor', tags: ['vendor'] }))
  await seed('marketingContacts/919333333333', contact('919333333333', { name: 'Stopped' }))
  await hook(inbound('919333333333', 'wamid.stop2', 'unsubscribe', 'Stopped'))
  await seed('marketingWaBroadcasts/bcast0000001', { title: 'Sankranti 2027', template: 'prds_festival_greeting', language: 'en', params: ['{name}', 'Sankranti'],
    headerImageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/sankranti.jpg', tags: ['client'], festival: 'Sankranti', status: 'draft', createdBy: 'x', updatedBy: 'x' })
  await signInAs('wa-owner@example.com')
  await fails(call('marketingWaBroadcastSend', { id: 'bcast0000001', expectCount: 0, expectInr: 0 }), 'failed-precondition', /approval first/)
  await seed('marketingWaBroadcasts/bcast0000001', { title: 'Sankranti 2027', template: 'prds_festival_greeting', language: 'en', params: ['{name}', 'Sankranti'],
    headerImageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/sankranti.jpg', tags: ['client'], festival: 'Sankranti', status: 'review', createdBy: 'x', updatedBy: 'x' })
  await signInAs('wa-marketing@example.com')
  const p = await call('marketingWaBroadcastPreview', { id: 'bcast0000001' })
  // Agreed clients: Ravi? no (not a contact). Kiran, Meena, Anil (re-started), not "No consent", not the vendor, not "Stopped".
  assert.equal(p.count, 3)
  assert.equal(p.estimateInr, 3.3)
  await fails(call('marketingWaBroadcastSend', { id: 'bcast0000001', expectCount: 3, expectInr: 3.3 }), 'permission-denied')
  await signInAs('wa-owner@example.com')
  await fails(call('marketingWaBroadcastSend', { id: 'bcast0000001', expectCount: 2, expectInr: 2.2 }), 'aborted', /changed/)
  const n = sent.length
  const r = await call('marketingWaBroadcastSend', { id: 'bcast0000001', expectCount: 3, expectInr: 3.3 })
  assert.deepEqual(r, { sent: 3, failed: 0, costInr: 3.3 })
  const out = sent.slice(n)
  assert.deepEqual(out.map((m) => m.to).sort(), ['919111111111', '919222222221', '919222222222'])
  assert.equal(out.find((m) => m.to === '919222222221').template.components[1].parameters[0].text, 'Kiran')
  assert.equal(out[0].template.components[0].parameters[0].image.link, 'https://res.cloudinary.com/prds/image/upload/v1/sankranti.jpg')
  const b = await read('marketingWaBroadcasts/bcast0000001')
  assert.equal(b.status, 'sent')
  assert.ok((await ledger()).some((e) => e.status === 'settled' && Math.abs(e.amountInr - 3.3) < 1e-9))
  // It cannot be sent twice.
  await fails(call('marketingWaBroadcastSend', { id: 'bcast0000001', expectCount: 3, expectInr: 3.3 }), 'failed-precondition')
})

test('the WhatsApp monthly cap stops a greeting before anything is sent', async () => {
  await seed('marketingSettings/budgets', { whatsappMonthlyInr: 1 })
  await seed('marketingWaBroadcasts/bcast0000002', { title: 'Ugadi', template: 'prds_festival_greeting', language: 'en', params: ['{name}', 'Ugadi'],
    headerImageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/u.jpg', tags: [], festival: 'Ugadi', status: 'review', createdBy: 'x', updatedBy: 'x' })
  await signInAs('wa-owner@example.com')
  const p = await call('marketingWaBroadcastPreview', { id: 'bcast0000002' })
  const n = sent.length
  await fails(call('marketingWaBroadcastSend', { id: 'bcast0000002', expectCount: p.count, expectInr: p.estimateInr }), 'resource-exhausted', /WhatsApp monthly limit/)
  assert.equal(sent.length, n)
  assert.equal((await read('marketingWaBroadcasts/bcast0000002')).status, 'review')
  await fetch(`${base}/marketingSettings/budgets`, { method: 'DELETE', headers: H })
})

test('enquiry thank-you is off by default, and when on sends one utility message to the new lead', async () => {
  const n = sent.length
  await seed('marketingLeads/PRDS-L-9101', { fullName: 'Lakshmi Devi', phone: '98765 43210', phoneKey: '9876543210', leadNumber: 9101, status: 'NEW', source: 'website' })
  await new Promise((r) => setTimeout(r, 2500))
  assert.equal(sent.length, n, 'nothing sent while switched off')
  await signInAs('wa-owner@example.com')
  await call('marketingWaSaveSettings', { enquiryThanks: { enabled: true, template: 'prds_enquiry_thanks', language: 'en' } })
  await fetch(`${base}/marketingLeads/PRDS-L-9102`, { method: 'DELETE', headers: H })
  await seed('marketingLeads/PRDS-L-9102', { fullName: 'Lakshmi Devi', phone: '98765 43211', phoneKey: '9876543211', leadNumber: 9102, status: 'NEW', source: 'website' })
  for (let i = 0; i < 20 && sent.length === n; i++) await new Promise((r) => setTimeout(r, 500))
  assert.equal(sent.length, n + 1)
  assert.equal(sent.at(-1).to, '919876543211')
  assert.equal(sent.at(-1).template.components[0].parameters[0].text, 'Lakshmi')
  // The note is written after Meta answers, so it can land a moment after the fake server counts the message.
  let acts = []
  for (let i = 0; i < 20 && !acts.some((a) => /thank-you sent/.test(a.text)); i++) {
    acts = await list('marketingLeads/PRDS-L-9102/activities')
    if (!acts.some((a) => /thank-you sent/.test(a.text))) await new Promise((r) => setTimeout(r, 250))
  }
  assert.ok(acts.some((a) => /thank-you sent/.test(a.text)))
  await call('marketingWaSaveSettings', { enquiryThanks: { enabled: false } })
})

test('sales staff can message only their own leads, and never send marketing', async () => {
  const salesUid = await signInAs('wa-sales@example.com')
  await fails(call('marketingWaSend', { to: '919848012345', text: 'hi' }), 'permission-denied', /assigned to you/)
  await seed('marketingLeads/PRDS-L-9201', { fullName: 'Ravi', phone: '9848012345', phoneKey: '9848012345', leadNumber: 9201, status: 'NEW', source: 'whatsapp', assignedTo: salesUid })
  const r = await call('marketingWaSend', { to: '919848012345', text: 'Hi Ravi, this is the sales team.' })
  assert.equal(r.costInr, 0)
  await fails(call('marketingWaSend', { to: '919848012345', template: 'prds_festival_greeting', language: 'en', params: ['a', 'b'], headerImageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/g.jpg' }), 'permission-denied')
})
