// End-to-end checks for Phase 6 (AI image studio) against the Firebase emulators and a FAKE Gemini API.
// No request leaves this computer and no Gemini credits are used.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'image-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 120000 })(data).then((r) => r.data)
const fails = async (p, code, re) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); if (re) assert.match(e.message, re); return true }) }

/* ---------- Fake Gemini API ---------- */
const MODEL = 'gemini-nano-banana-2.1'
const requests = []
const PNG = Buffer.from('fake-png-bytes').toString('base64')
const usage = { promptTokenCount: 300, candidatesTokenCount: 1120, thoughtsTokenCount: 100, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }] }
const server = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const send = (status, o) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (req.headers['x-goog-api-key'] !== 'fake-gemini-key') return send(400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } })
  const path = new URL(req.url, 'http://x').pathname
  if (req.method === 'GET' && path === `/v1beta/models/${MODEL}`) return send(200, { name: `models/${MODEL}`, displayName: 'Nano Banana 2.1' })
  if (req.method === 'POST' && path === `/v1beta/models/${MODEL}:generateContent`) {
    const body = JSON.parse(raw)
    requests.push(body)
    const prompt = body.contents[0].parts.at(-1).text
    if (/blocked please/.test(prompt)) return send(200, { candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [] } }], usageMetadata: { promptTokenCount: 300, thoughtsTokenCount: 100 } })
    if (/server error/.test(prompt)) return send(500, { error: { code: 500, message: 'internal' } })
    return send(200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, inlineData: { mimeType: 'image/png', data: 'VEhPVUdIVA==' } }, { inlineData: { mimeType: 'image/png', data: PNG } }] } }], usageMetadata: usage })
  }
  send(404, { error: { code: 404, message: path } })
})

/* ---------- Emulator helpers ---------- */
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const value = (v) => typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }
async function seed(path, fields) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }) })
  assert.ok(r.ok, await r.text())
}
const read = async (path) => { const r = await fetch(`${base}/${path}`, { headers: H }); return r.ok ? (await r.json()).fields : null }
const list = async (path) => { const r = await fetch(`${base}/${path}?pageSize=300`, { headers: H }); return r.ok ? ((await r.json()).documents ?? []) : [] }
const imageLedger = async () => (await list('marketingCostLedger')).filter((d) => d.fields.provider.stringValue === 'images')
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}

before(async () => {
  await new Promise((r) => server.listen(7783, '127.0.0.1', r))
  const viewer = await signInAs('img-viewer@example.com')
  const owner = await signInAs('img-owner@example.com')
  const marketing = await signInAs('img-marketing@example.com')
  await seed(`admins/${owner}`, { email: 'img-owner@example.com' })
  await seed(`admins/${viewer}`, { email: 'img-viewer@example.com', role: 'viewer' })
  await seed(`admins/${marketing}`, { email: 'img-marketing@example.com', role: 'marketing' })
})
after(async () => {
  await fetch(`${base}/marketingIntegrations/imageGeneration`, { method: 'DELETE', headers: H })
  await fetch(`${base}/marketingSettings/budgets`, { method: 'DELETE', headers: H })
  for (const d of await imageLedger()) await fetch(`http://127.0.0.1:8080/v1/${d.name}`, { method: 'DELETE', headers: H })
  server.close(); await deleteApp(app)
})

const req = (o = {}) => ({ kind: 'interior', idea: 'Living room with a teak ceiling and city view', ratio: '4:5', ...o })

test('the Gemini connection test spends nothing', async () => {
  await signInAs('img-owner@example.com')
  const r = await call('marketingGeminiTest')
  assert.equal(r.ok, true, r.message)
  assert.equal(requests.length, 0)
  assert.equal((await read('marketingIntegrations/imageGeneration')).status.stringValue, 'connected')
})

let firstId
test('an image is made only on request, its real cost is recorded, and it waits as "new"', async () => {
  await signInAs('img-marketing@example.com')
  const r = await call('marketingImageGenerate', req())
  assert.equal(r.data, PNG, 'the final image, not the thinking image')
  assert.ok(r.costInr > 0 && r.costInr < 8)
  firstId = r.id
  const sent = requests.at(-1)
  assert.deepEqual(sent.generationConfig.imageConfig, { aspectRatio: '4:5', imageSize: '1K' })
  assert.match(sent.contents[0].parts[0].text, /Do not include any text/)
  const img = await read(`marketingImages/${firstId}`)
  assert.equal(img.status.stringValue, 'new')
  assert.equal(img.url.nullValue, null)
  const led = await imageLedger()
  assert.equal(led.length, 1)
  assert.equal(led[0].fields.status.stringValue, 'settled')
  assert.equal(Number(led[0].fields.amountInr.doubleValue ?? led[0].fields.amountInr.integerValue), r.costInr)
})

test('saving needs a Cloudinary address; discarding is recorded', async () => {
  await fails(call('marketingImageDecide', { id: firstId, decision: 'saved', url: 'https://example.com/x.png' }), 'invalid-argument')
  await call('marketingImageDecide', { id: firstId, decision: 'saved', url: 'https://res.cloudinary.com/prds/image/upload/v1/ai/a.jpg', branded: true })
  const img = await read(`marketingImages/${firstId}`)
  assert.equal(img.status.stringValue, 'saved')
  assert.equal(img.branded.booleanValue, true)
  const r = await call('marketingImageGenerate', req({ kind: 'festival', idea: 'Sankranti morning in a courtyard home', text: 'Happy Sankranti', ratio: '1:1' }))
  assert.match(requests.at(-1).contents[0].parts[0].text, /"Happy Sankranti"/)
  await call('marketingImageDecide', { id: r.id, decision: 'discarded' })
  assert.equal((await read(`marketingImages/${r.id}`)).status.stringValue, 'discarded')
})

test('a refused image still records the tokens Google charged; a server error charges nothing', async () => {
  await fails(call('marketingImageGenerate', req({ idea: 'blocked please' })), 'aborted', /declined/)
  const failed = (await list('marketingImages')).find((d) => d.fields.idea.stringValue === 'blocked please')
  assert.equal(failed.fields.status.stringValue, 'failed')
  await fails(call('marketingImageGenerate', req({ idea: 'server error please' })), 'unavailable')
  const led = await imageLedger()
  assert.equal(led.filter((d) => d.fields.status.stringValue === 'cancelled').length, 1)
  assert.ok(led.every((d) => d.fields.status.stringValue !== 'reserved'))
})

test('the monthly image limit is enforced on the server', async () => {
  await seed('marketingSettings/budgets', { imagesMonthlyInr: 10 })
  await fails(call('marketingImageGenerate', req()), 'resource-exhausted', /monthly limit/)
  await fetch(`${base}/marketingSettings/budgets`, { method: 'DELETE', headers: H })
})

test('viewers cannot make images or decide on them', async () => {
  await signInAs('img-viewer@example.com')
  await fails(call('marketingImageGenerate', req()), 'permission-denied')
  await fails(call('marketingImageDecide', { id: firstId, decision: 'discarded' }), 'permission-denied')
  await fails(call('marketingGeminiTest'), 'permission-denied')
})
