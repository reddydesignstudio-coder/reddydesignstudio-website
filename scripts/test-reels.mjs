// End-to-end checks for Phase 8 (AI reels) against the Firebase emulators and FAKE Kling, Sarvam, Claude and Cloudinary servers.
// Real ffmpeg puts a real reel together from small generated clips. Nothing is published and no credits are used.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createHmac } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'reels-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 300000 })(data).then((r) => r.data)
const fails = async (p, code, re) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); if (re) assert.match(e.message, re); return true }) }
const CLOUD = { cloud: 'prds', preset: 'site_uploads' }

/* ---------- Media made with the real ffmpeg ---------- */
const ffmpeg = createRequire(join(process.cwd(), 'functions/package.json'))('ffmpeg-static')
const dir = mkdtempSync(join(tmpdir(), 'reels-e2e-'))
const make = (args, name) => { execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...args, join(dir, name)]); return readFileSync(join(dir, name)) }
const CLIP = make(['-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=5', '-pix_fmt', 'yuv420p'], 'clip.mp4')
const WAV = make(['-f', 'lavfi', '-i', 'sine=frequency=330:duration=6'], 'voice.wav')
const PNG = make(['-f', 'lavfi', '-i', 'color=c=0x1C1B19:s=1080x1920', '-frames:v', '1'], 'end.png').toString('base64')
const OVERLAY = make(['-f', 'lavfi', '-i', 'color=c=white@0.0:s=1080x1920,format=rgba,drawbox=x=80:y=1500:w=920:h=180:color=white@0.85:t=fill', '-frames:v', '1'], 'ov.png').toString('base64')

/* ---------- Fake Kling ---------- */
const kling = { calls: [], tasks: {} }
const jwtOk = (h) => {
  const [a, b, s] = String(h ?? '').replace(/^Bearer /, '').split('.')
  if (!a || !b || s !== createHmac('sha256', 'fake-kling-sk').update(`${a}.${b}`).digest('base64url')) return false
  const p = JSON.parse(Buffer.from(b, 'base64url').toString())
  return p.iss === 'fake-kling-ak' && p.exp > Date.now() / 1000
}
const klingServer = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const send = (o, status = 200) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/files/clip.mp4') { res.setHeader('content-type', 'video/mp4'); return res.end(CLIP) }
  if (!jwtOk(req.headers.authorization)) return send({ code: 1002, message: 'Authorization is invalid' }, 401)
  kling.calls.push({ method: req.method, path: url.pathname, body: raw ? JSON.parse(raw) : null })
  if (req.method === 'GET' && url.pathname === '/v1/videos/text2video' && url.searchParams.get('pageSize')) return send({ code: 0, data: [] })
  const m = url.pathname.match(/^\/v1\/videos\/(text2video|image2video)(?:\/(\w+))?$/)
  if (!m) return send({ code: 1201, message: 'no route' }, 404)
  if (req.method === 'POST') {
    const b = JSON.parse(raw)
    const id = `task${Object.keys(kling.tasks).length + 1}`
    kling.tasks[id] = { polls: 0, fail: /FAIL/.test(b.prompt) }
    return send({ code: 0, message: 'SUCCEED', data: { task_id: id, task_status: 'submitted' } })
  }
  const t = kling.tasks[m[2]]
  if (!t) return send({ code: 1201, message: 'task not found' }, 404)
  t.polls++
  if (t.polls < 2) return send({ code: 0, data: { task_id: m[2], task_status: 'processing' } })
  if (t.fail) return send({ code: 0, data: { task_id: m[2], task_status: 'failed', task_status_msg: 'Failure to pass the risk control system' } })
  send({ code: 0, data: { task_id: m[2], task_status: 'succeed', task_result: { videos: [{ id: 'v', url: 'https://kling-cdn.test/files/clip.mp4', duration: '5' }] } } })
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

/* ---------- Fake Claude ---------- */
const claudeServer = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const b = JSON.parse(raw || '{}')
  const n = Number(String(b.messages?.[0]?.content ?? '').match(/exactly (\d+) scenes/)?.[1] ?? 3)
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ id: 'msg_r', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', stop_sequence: null,
    content: [{ type: 'text', text: JSON.stringify({ title: 'Kokapet villa reveal',
      scenes: Array.from({ length: n }, (_, i) => ({ visual: `Slow dolly through scene ${i + 1} of a stone and teak villa at dusk`, onScreenText: `Scene ${i + 1}`, voiceover: `Line ${i + 1}, warm light on stone.` })),
      caption: 'A calm home in Kokapet.', hashtags: ['#HyderabadHomes', 'villa'] }) }],
    usage: { input_tokens: 600, output_tokens: 400, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }))
})

/* ---------- Fake Cloudinary (upload API and delivery) ---------- */
const store = new Map()
const cloudServer = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const url = new URL(req.url, 'http://x')
  if (req.method === 'GET' && store.has(url.pathname)) { res.setHeader('content-type', 'application/octet-stream'); return res.end(store.get(url.pathname)) }
  res.setHeader('content-type', 'application/json')
  if (req.method !== 'POST' || url.pathname !== '/v1_1/prds/video/upload') { res.statusCode = 404; return res.end('{"error":{"message":"nope"}}') }
  const form = await new Request('http://x', { method: 'POST', headers: { 'content-type': req.headers['content-type'] }, body: Buffer.concat(chunks) }).formData()
  if (form.get('upload_preset') !== 'site_uploads') { res.statusCode = 400; return res.end('{"error":{"message":"Upload preset not found"}}') }
  const f = form.get('file')
  const bytes = typeof f === 'string' ? Buffer.from(await (await fetch(f.replace('https://kling-cdn.test', 'http://127.0.0.1:7784'))).arrayBuffer()) : Buffer.from(await f.arrayBuffer())
  const path = `/prds/video/upload/v1/fake/${store.size + 1}.${typeof f === 'string' ? 'mp4' : (f.name.split('.').pop() || 'bin')}`
  store.set(path, bytes)
  res.end(JSON.stringify({ secure_url: `https://res.cloudinary.com${path}`, bytes: bytes.length }))
})

/* ---------- Emulator helpers ---------- */
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const value = (v) => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) }
  : Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } }
  : { stringValue: String(v) }
async function seed(path, fields) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }) })
  assert.ok(r.ok, await r.text())
}
const plain = (v) => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
  : 'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)]))
  : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(plain) : v
const read = async (path) => { const r = await fetch(`${base}/${path}`, { headers: H }); return r.ok ? plain({ mapValue: { fields: (await r.json()).fields } }) : null }
async function ledger(provider) {
  const r = await fetch(`${base}/marketingCostLedger?pageSize=300`, { headers: H })
  return ((await r.json()).documents ?? []).map((d) => plain({ mapValue: { fields: d.fields } })).filter((d) => d.provider === provider)
}
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}
const scene = (i, o = {}) => ({ visual: `Slow dolly through room ${i} of a teak villa at dusk`, onScreenText: `Room ${i}`, voiceover: `Room ${i}, warm light.`, imageUrl: '', ...o })
const reel = (o = {}) => ({ title: 'Villa reel', brief: 'A villa reveal', language: 'en-IN', speaker: 'shubh', scenes: [scene(1), scene(2)], caption: '', hashtags: [],
  musicUrl: '', status: 'draft', uid: 'x', updatedBy: 'x', ...o })
const waitClip = async (id, index) => {
  for (let i = 0; i < 6; i++) {
    const r = await call('marketingReelClipCheck', { id, index, cloudinary: CLOUD })
    if (r.state !== 'running') return r
  }
  throw new Error('clip never finished')
}

before(async () => {
  await new Promise((r) => klingServer.listen(7784, '127.0.0.1', r))
  await new Promise((r) => sarvamServer.listen(7785, '127.0.0.1', r))
  await new Promise((r) => cloudServer.listen(7786, '127.0.0.1', r))
  await new Promise((r) => claudeServer.listen(7782, '127.0.0.1', r))
  const owner = await signInAs('reels-owner@example.com')
  const marketing = await signInAs('reels-marketing@example.com')
  const viewer = await signInAs('reels-viewer@example.com')
  await seed(`admins/${owner}`, { email: 'reels-owner@example.com' })
  await seed(`admins/${marketing}`, { email: 'reels-marketing@example.com', role: 'marketing' })
  await seed(`admins/${viewer}`, { email: 'reels-viewer@example.com', role: 'viewer' })
})

after(async () => {
  for (const p of ['marketingSettings/budgets', 'marketingSettings/video']) await fetch(`${base}/${p}`, { method: 'DELETE', headers: H })
  klingServer.close(); sarvamServer.close(); cloudServer.close(); claudeServer.close(); await deleteApp(app)
})

test('viewers cannot start paid steps; nothing reaches Kling or Sarvam', async () => {
  await seed('marketingReels/reel0000000v', reel())
  await signInAs('reels-viewer@example.com')
  await fails(call('marketingReelClip', { id: 'reel0000000v', index: 0 }), 'permission-denied')
  await fails(call('marketingReelVoice', { id: 'reel0000000v', cloudinary: CLOUD }), 'permission-denied')
  await fails(call('marketingReelStoryboard', { brief: 'A villa reveal in Kokapet' }), 'permission-denied')
  assert.equal(kling.calls.length, 0)
  assert.equal(sarvam.calls.length, 0)
})

test('Claude writes a storyboard with the asked number of scenes', async () => {
  await signInAs('reels-marketing@example.com')
  const s = await call('marketingReelStoryboard', { brief: 'A finished villa in Kokapet, stone and teak', scenes: 3, language: 'te-IN', photos: ['facade at dusk'] })
  assert.equal(s.scenes.length, 3)
  assert.deepEqual(s.hashtags, ['HyderabadHomes', 'villa'])
  assert.ok(s.costInr > 0)
  await fails(call('marketingReelStoryboard', { brief: 'short' }), 'invalid-argument')
})

test('one clip per press: Kling is called with a signed request, the clip is copied to Cloudinary and its cost recorded', async () => {
  await seed('marketingReels/reel00000001', reel({ scenes: [scene(1), scene(2, { imageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/site/villa.jpg' })] }))
  await signInAs('reels-marketing@example.com')
  const before = kling.calls.length
  const r = await call('marketingReelClip', { id: 'reel00000001', index: 0 })
  assert.equal(r.estimateInr, 40)
  assert.equal(kling.calls.length, before + 1, 'exactly one Kling request per press')
  const sent = kling.calls.at(-1)
  assert.equal(sent.path, '/v1/videos/text2video')
  assert.equal(sent.body.aspect_ratio, '9:16')
  assert.equal(sent.body.mode, 'std')
  // Pressing again while it runs does not start a second paid clip.
  await fails(call('marketingReelClip', { id: 'reel00000001', index: 0 }), 'failed-precondition', /already being made/)
  const running = await read('marketingReels/reel00000001')
  assert.equal(running.clips['0'].status, 'running')
  assert.equal(running.busy, true)
  const done = await waitClip('reel00000001', 0)
  assert.equal(done.state, 'done')
  assert.match(done.url, /^https:\/\/res\.cloudinary\.com\/prds\/video\/upload\//)
  const after = await read('marketingReels/reel00000001')
  assert.equal(after.clips['0'].costInr, 40)
  assert.equal(after.costInr, 40)
  assert.equal(after.busy, false)
  const v = await ledger('video')
  assert.ok(v.some((e) => e.status === 'settled' && e.amountInr === 40))
  // The same shot cannot be paid for twice.
  await fails(call('marketingReelClip', { id: 'reel00000001', index: 0 }), 'failed-precondition', /already has a clip/)
  // A library photo becomes image-to-video with a 9:16 start frame.
  await call('marketingReelClip', { id: 'reel00000001', index: 1 })
  const img = kling.calls.at(-1)
  assert.equal(img.path, '/v1/videos/image2video')
  assert.match(img.body.image, /c_fill,g_auto,ar_9:16/)
  assert.equal((await waitClip('reel00000001', 1)).state, 'done')
})

test('a clip Kling cannot make is not charged', async () => {
  await seed('marketingReels/reel00000002', reel({ scenes: [scene(1, { visual: 'FAIL this shot please, a villa' }), scene(2)] }))
  await signInAs('reels-marketing@example.com')
  await call('marketingReelClip', { id: 'reel00000002', index: 0 })
  const r = await waitClip('reel00000002', 0)
  assert.equal(r.state, 'failed')
  assert.match(r.error, /risk control/)
  const d = await read('marketingReels/reel00000002')
  assert.equal(d.clips['0'].costInr, 0)
  assert.equal(d.costInr, 0)
  assert.ok((await ledger('video')).some((e) => e.status === 'cancelled'))
})

test('the video monthly cap is enforced on the server', async () => {
  await seed('marketingSettings/budgets', { videoMonthlyInr: 100 })
  await seed('marketingReels/reel00000003', reel({ scenes: [scene(7), scene(8)] }))
  await signInAs('reels-marketing@example.com')
  const before = kling.calls.length
  // 40 (reel 1 clip 1) + 40 (clip 2) are already spent this month; another 40 would pass ₹100.
  await fails(call('marketingReelClip', { id: 'reel00000003', index: 0 }), 'resource-exhausted', /Video monthly limit/)
  assert.equal(kling.calls.length, before, 'Kling was not called')
  await fetch(`${base}/marketingSettings/budgets`, { method: 'DELETE', headers: H })
})

test('voiceover: Sarvam reads the lines once; unchanged lines are reused for free', async () => {
  await signInAs('reels-marketing@example.com')
  const v = await call('marketingReelVoice', { id: 'reel00000001', cloudinary: CLOUD })
  assert.equal(v.reused, false)
  assert.ok(v.costInr > 0)
  const sent = sarvam.calls.at(-1)
  assert.equal(sent.model, 'bulbul:v3')
  assert.equal(sent.language_code, 'en-IN')
  assert.equal(sent.text, 'Room 1, warm light. Room 2, warm light.')
  const again = await call('marketingReelVoice', { id: 'reel00000001', cloudinary: CLOUD })
  assert.equal(again.reused, true)
  assert.equal(sarvam.calls.filter((c) => c.text === sent.text).length, 1)
})

test('assembly: real ffmpeg makes a 1080x1920 reel with captions, end card and voice, saved to Cloudinary', async () => {
  await signInAs('reels-marketing@example.com')
  await fails(call('marketingReelAssemble', { id: 'reel00000002', cloudinary: CLOUD, endCard: PNG }), 'failed-precondition', /Still needed/)
  await fails(call('marketingReelAssemble', { id: 'reel00000001', cloudinary: CLOUD, endCard: 'bm90IGEgcG5n' }), 'invalid-argument', /end card/)
  const r = await call('marketingReelAssemble', { id: 'reel00000001', cloudinary: CLOUD, overlays: [OVERLAY, null], endCard: PNG, useVoice: true })
  assert.match(r.url, /^https:\/\/res\.cloudinary\.com\/prds\/video\/upload\//)
  const file = join(dir, 'out.mp4')
  const bytes = store.get(new URL(r.url).pathname)
  writeFileSync(file, bytes)
  let info = ''
  try { execFileSync(ffmpeg, ['-hide_banner', '-i', file], { stdio: 'pipe' }) } catch (e) { info = String(e.stderr) }
  assert.match(info, /1080x1920/)
  assert.match(info, /Audio: aac/)
  const [, mm, ss] = info.match(/Duration: \d+:(\d+):([\d.]+)/)
  assert.ok(Math.abs(Number(mm) * 60 + Number(ss) - 13) < 0.3, info)
  const d = await read('marketingReels/reel00000001')
  assert.equal(d.status, 'ready')
  assert.equal(d.withVoice, true)
  assert.equal(d.busy, false)
})

test('clip library: clips made ahead are kept on Cloudinary and go into a reel for free', async () => {
  const list = async () => {
    const r = await fetch(`${base}/marketingClips?pageSize=100`, { headers: H })
    return ((await r.json()).documents ?? []).map((d) => ({ id: d.name.split('/').pop(), ...plain({ mapValue: { fields: d.fields } }) }))
  }
  // Clips finished inside reels are already in the library.
  assert.ok((await list()).filter((c) => c.source === 'reel' && c.status === 'done').length >= 2)
  await signInAs('reels-viewer@example.com')
  await fails(call('marketingClipMake', { visual: 'Slow push-in on a teak living room at golden hour' }), 'permission-denied')
  await signInAs('reels-marketing@example.com')
  await fails(call('marketingClipMake', { visual: 'short' }), 'invalid-argument')
  await fails(call('marketingClipMake', { visual: 'Slow push-in on a teak living room', imageUrl: 'https://evil.test/x.jpg' }), 'invalid-argument')
  const before = kling.calls.length
  const m = await call('marketingClipMake', { visual: 'Slow push-in on a teak living room at golden hour' })
  assert.equal(m.estimateInr, 40)
  assert.equal(kling.calls.length, before + 1)
  let r
  for (let i = 0; i < 6 && (!r || r.state === 'running'); i++) r = await call('marketingClipCheck', { id: m.id, cloudinary: CLOUD })
  assert.equal(r.state, 'done')
  const saved = await read(`marketingClips/${m.id}`)
  assert.equal(saved.status, 'done')
  assert.equal(saved.source, 'library')
  assert.equal(saved.costInr, 40)
  assert.match(saved.url, /^https:\/\/res\.cloudinary\.com\/prds\/video\/upload\//)
  // A clip Kling cannot make is not charged.
  const f = await call('marketingClipMake', { visual: 'FAIL this library shot, a villa garden' })
  let fr
  for (let i = 0; i < 6 && (!fr || fr.state === 'running'); i++) fr = await call('marketingClipCheck', { id: f.id, cloudinary: CLOUD })
  assert.equal(fr.state, 'failed')
  assert.equal((await read(`marketingClips/${f.id}`)).costInr, 0)
  // Using a saved clip in a reel costs nothing and does not call Kling.
  await seed('marketingReels/reel00000004', reel({ scenes: [scene(4), scene(5)] }))
  const calls = kling.calls.length
  await fails(call('marketingReelUseClip', { id: 'reel00000004', index: 0, clipId: f.id }), 'failed-precondition', /not ready/)
  const u = await call('marketingReelUseClip', { id: 'reel00000004', index: 0, clipId: m.id })
  assert.equal(u.url, saved.url)
  assert.equal(kling.calls.length, calls)
  const d = await read('marketingReels/reel00000004')
  assert.equal(d.clips['0'].status, 'done')
  assert.equal(d.clips['0'].costInr, 0)
  assert.equal(d.clips['0'].libraryClipId, m.id)
  assert.equal(d.costInr, 0)
  await fails(call('marketingReelAssemble', { id: 'reel00000004', cloudinary: CLOUD, endCard: PNG }), 'failed-precondition', /scene 2/)
})

test('connection tests: Kling uses a free list call', async () => {
  await signInAs('reels-owner@example.com')
  const before = Object.keys(kling.tasks).length
  const r = await call('marketingKlingTest', {})
  assert.equal(r.ok, true, r.message)
  assert.equal(Object.keys(kling.tasks).length, before, 'no clip was made')
  assert.equal((await read('marketingIntegrations/videoGeneration')).status, 'connected')
  const s = await call('marketingSarvamTest', {})
  assert.equal(s.ok, true, s.message)
  assert.equal((await read('marketingIntegrations/voiceover')).status, 'connected')
  await signInAs('reels-marketing@example.com')
  await fails(call('marketingKlingTest', {}), 'permission-denied')
})
