// End-to-end checks for the AI presenter against the Firebase emulators and FAKE Kling, Sarvam and Cloudinary servers.
// Real ffmpeg adds the "AI presenter" badge to a small generated video. Nothing is published and no credits are used.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'presenter-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 300000 })(data).then((r) => r.data)
const fails = async (p, code, re) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); if (re) assert.match(e.message, re); return true }) }
const CLOUD = { cloud: 'prds', preset: 'site_uploads' }
const PHOTO = 'https://res.cloudinary.com/prds/image/upload/v1/presenter/priya.png'

/* ---------- Media made with the real ffmpeg ---------- */
const ffmpeg = createRequire(join(process.cwd(), 'functions/package.json'))('ffmpeg-static')
const dir = mkdtempSync(join(tmpdir(), 'presenter-e2e-'))
const make = (args, name) => { execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...args, join(dir, name)]); return readFileSync(join(dir, name)) }
const TALK = make(['-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=3', '-shortest', '-pix_fmt', 'yuv420p'], 'talk.mp4')
// Sarvam sends 24 kHz WAV: 30 seconds, so the video is 12 units at 720p.
const WAV = make(['-f', 'lavfi', '-i', 'sine=frequency=330:duration=30', '-ar', '24000', '-ac', '1'], 'voice.wav')
const BADGE = make(['-f', 'lavfi', '-i', 'color=c=0x7c3aed:s=400x96', '-frames:v', '1'], 'badge.png').toString('base64')

/* ---------- Fake Kling (Avatar API) ---------- */
const kling = { calls: [], tasks: {} }
const klingServer = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const send = (o, status = 200) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/files/talk.mp4') { res.setHeader('content-type', 'video/mp4'); return res.end(TALK) }
  if (req.headers.authorization !== 'Bearer fake-kling-key') return send({ code: 1002, message: 'Authorization is invalid' }, 401)
  kling.calls.push({ method: req.method, path: url.pathname, body: raw ? JSON.parse(raw) : null })
  const m = url.pathname.match(/^\/v1\/videos\/avatar\/image2video(?:\/(\w+))?$/)
  if (!m) return send({ code: 1201, message: 'no route' }, 404)
  if (req.method === 'POST') {
    const b = JSON.parse(raw)
    if (/NOUNITS/.test(b.prompt)) return send({ code: 1102, message: 'Resource pack exhausted' }, 429)
    const id = `talk${Object.keys(kling.tasks).length + 1}`
    kling.tasks[id] = { polls: 0, fail: /FAIL/.test(b.prompt) }
    return send({ code: 0, data: { task_id: id, task_status: 'submitted' } })
  }
  const t = kling.tasks[m[1]]
  if (!t) return send({ code: 1201, message: 'task not found' }, 404)
  t.polls++
  if (t.polls < 2) return send({ code: 0, data: { task_id: m[1], task_status: 'processing' } })
  if (t.fail) return send({ code: 0, data: { task_id: m[1], task_status: 'failed', task_status_msg: 'Face not detected' } })
  send({ code: 0, data: { task_id: m[1], task_status: 'succeed', final_unit_deduction: '12', task_result: { videos: [{ id: 'v', url: 'https://kling-cdn.test/files/talk.mp4', duration: '30' }] } } })
})

/* ---------- Fake Sarvam ---------- */
const sarvam = { calls: [] }
const sarvamServer = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  res.setHeader('content-type', 'application/json')
  if (req.headers['api-subscription-key'] !== 'fake-sarvam-key') { res.statusCode = 403; return res.end('{"error":{"message":"Invalid key"}}') }
  sarvam.calls.push(JSON.parse(raw))
  res.end(JSON.stringify({ request_id: 'r1', audios: [WAV.toString('base64')] }))
})

/* ---------- Fake Cloudinary ---------- */
const store = new Map()
const cloudServer = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const url = new URL(req.url, 'http://x')
  res.setHeader('content-type', 'application/json')
  if (req.method !== 'POST' || url.pathname !== '/v1_1/prds/video/upload') { res.statusCode = 404; return res.end('{"error":{"message":"nope"}}') }
  const form = await new Request('http://x', { method: 'POST', headers: { 'content-type': req.headers['content-type'] }, body: Buffer.concat(chunks) }).formData()
  const f = form.get('file')
  const bytes = Buffer.from(await f.arrayBuffer())
  const path = `/prds/video/upload/v1/fake/${store.size + 1}.${f.name.split('.').pop() || 'bin'}`
  store.set(path, bytes)
  res.end(JSON.stringify({ secure_url: `https://res.cloudinary.com${path}`, bytes: bytes.length }))
})

/* ---------- Emulator helpers ---------- */
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const value = (v) => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) }
  : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } } : { stringValue: String(v) }
async function seed(path, fields) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }) })
  assert.ok(r.ok, await r.text())
}
const plain = (v) => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
  : 'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)]))
  : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(plain) : v
const read = async (path) => { const r = await fetch(`${base}/${path}`, { headers: H }); return r.ok ? plain({ mapValue: { fields: (await r.json()).fields } }) : null }
async function ledgerFor(purpose) {
  const r = await fetch(`${base}/marketingCostLedger?pageSize=300`, { headers: H })
  return ((await r.json()).documents ?? []).map((d) => plain({ mapValue: { fields: d.fields } })).filter((d) => String(d.purpose ?? '').includes(purpose))
}
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}
// About 30 seconds of speech, so the reservation covers the real voice length.
const SCRIPT = 'Namaste! I am Priya from Prashanth Reddy Design Studio in Hyderabad. We design homes, interiors, gardens and furniture that feel like you, and we build them too, from the first sketch to the day you move in. Every project starts with listening: how you live, what you love and what your plot allows. Visit our studio in Madhapur or message us to book a free first meeting.'
const waitTalk = async (id, badge = BADGE) => {
  for (let i = 0; i < 6; i++) {
    const r = await call('marketingTalkCheck', { id, cloudinary: CLOUD, badge })
    if (r.state !== 'running') return r
  }
  throw new Error('video never finished')
}
let presenterId = ''

before(async () => {
  await new Promise((r) => klingServer.listen(7784, '127.0.0.1', r))
  await new Promise((r) => sarvamServer.listen(7785, '127.0.0.1', r))
  await new Promise((r) => cloudServer.listen(7786, '127.0.0.1', r))
  const owner = await signInAs('presenter-owner@example.com')
  const marketing = await signInAs('presenter-marketing@example.com')
  const viewer = await signInAs('presenter-viewer@example.com')
  await seed(`admins/${owner}`, { email: 'presenter-owner@example.com' })
  await seed(`admins/${marketing}`, { email: 'presenter-marketing@example.com', role: 'marketing' })
  await seed(`admins/${viewer}`, { email: 'presenter-viewer@example.com', role: 'viewer' })
})

after(async () => {
  for (const p of ['marketingSettings/budgets']) await fetch(`${base}/${p}`, { method: 'DELETE', headers: H })
  klingServer.close(); sarvamServer.close(); cloudServer.close(); await deleteApp(app)
})

test('viewers cannot save presenters or start talking videos', async () => {
  await signInAs('presenter-viewer@example.com')
  await fails(call('marketingPresenterSave', { name: 'Priya', imageUrl: PHOTO, speaker: 'priya' }), 'permission-denied')
  await fails(call('marketingTalkStart', { presenterId: 'abcdefghij12', script: SCRIPT, language: 'en-IN', speaker: 'priya', cloudinary: CLOUD }), 'permission-denied')
  assert.equal(sarvam.calls.length + kling.calls.length, 0)
})

test('the team saves a presenter whose photo must come from the image library', async () => {
  await signInAs('presenter-marketing@example.com')
  await fails(call('marketingPresenterSave', { name: 'Priya', imageUrl: 'https://example.com/p.png', speaker: 'priya' }), 'invalid-argument', /image library/)
  presenterId = (await call('marketingPresenterSave', { name: 'Priya', imageUrl: PHOTO, speaker: 'priya', language: 'te-IN' })).id
  const p = await read(`marketingPresenters/${presenterId}`)
  assert.equal(p.name, 'Priya')
  assert.equal(p.language, 'te-IN')
})

test('one press: Sarvam reads the script, Kling animates the photo, the video gets the AI badge and both costs are recorded', async () => {
  await signInAs('presenter-marketing@example.com')
  const r = await call('marketingTalkStart', { presenterId, script: SCRIPT, language: 'te-IN', speaker: 'priya', mode: 'std', title: 'Studio intro', cloudinary: CLOUD })
  assert.equal(r.seconds, 30)
  assert.equal(r.estimateInr, 110.4)
  assert.equal(sarvam.calls.at(-1).language_code, 'te-IN')
  const post = kling.calls.find((c) => c.method === 'POST')
  assert.equal(post.path, '/v1/videos/avatar/image2video')
  assert.equal(post.body.image, PHOTO)
  assert.match(post.body.sound_file, /^https:\/\/res\.cloudinary\.com\/prds\/video\/upload\/.+\.wav$/)
  assert.equal(post.body.mode, 'std')
  await fails(call('marketingTalkCheck', { id: r.id, cloudinary: CLOUD }), 'invalid-argument', /badge/)
  const done = await waitTalk(r.id)
  assert.equal(done.state, 'done')
  assert.match(done.url, /\.mp4$/)
  const t = await read(`marketingTalks/${r.id}`)
  assert.equal(t.status, 'done')
  assert.equal(t.units, 12)
  assert.equal(t.costInr, Math.round((t.voiceCostInr + 110.4) * 100) / 100)
  // The badge step really ran ffmpeg: the saved file is a new MP4, not Kling's original.
  const saved = store.get(new URL(done.url).pathname)
  assert.ok(saved.length > 1000 && !saved.equals(TALK))
  const video = (await ledgerFor('AI presenter: Studio intro'))[0]
  assert.equal(video.provider, 'video')
  assert.equal(video.amountInr, 110.4)
  assert.equal((await ledgerFor('AI presenter voice: Studio intro'))[0].provider, 'voice')
})

test('if Kling fails, the video is not charged; only the voice is', async () => {
  await signInAs('presenter-owner@example.com')
  const id = (await call('marketingPresenterSave', { name: 'Arjun', imageUrl: PHOTO, speaker: 'shubh', style: 'FAIL' })).id
  const r = await call('marketingTalkStart', { presenterId: id, script: SCRIPT, language: 'en-IN', speaker: 'shubh', title: 'Failing talk', cloudinary: CLOUD })
  const out = await waitTalk(r.id)
  assert.equal(out.state, 'failed')
  const t = await read(`marketingTalks/${r.id}`)
  assert.equal(t.costInr, t.voiceCostInr)
  assert.equal((await ledgerFor('AI presenter: Failing talk'))[0].status, 'cancelled')
})

test('over the monthly video limit nothing is spent: Sarvam and Kling are not called', async () => {
  await signInAs('presenter-owner@example.com')
  await seed('marketingSettings/budgets', { videoMonthlyInr: 50, voiceMonthlyInr: 100, alertAtPercent: 80 })
  const before = sarvam.calls.length + kling.calls.filter((c) => c.method === 'POST').length
  await fails(call('marketingTalkStart', { presenterId, script: SCRIPT, language: 'en-IN', speaker: 'priya', cloudinary: CLOUD }), 'resource-exhausted', /Video monthly limit/)
  assert.equal(sarvam.calls.length + kling.calls.filter((c) => c.method === 'POST').length, before)
})
