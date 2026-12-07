// End-to-end checks for the content plan and reel publishing against the Firebase emulators, with FAKE Gemini, Claude,
// Cloudinary and Meta servers. Nothing is made, uploaded or posted for real and no credits are used.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createHmac } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'plan-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 300000 })(data).then((r) => r.data)
const fails = async (p, code, re) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); if (re) assert.match(e.message, re); return true }) }
const listen = (s, port) => new Promise((r) => s.listen(port, '127.0.0.1', r))
const body = async (req) => { let b = ''; for await (const c of req) b += c; return b }
const json = (res, o, status = 200) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }

/* ---------- Fakes ---------- */
const PNG = Buffer.from('fake-png-bytes').toString('base64')
const gemini = http.createServer(async (req, res) => {
  await body(req)
  if (req.headers['x-goog-api-key'] !== 'fake-gemini-key') return json(res, { error: { message: 'bad key' } }, 400)
  json(res, { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }],
    usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 1120, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }] } })
})
const claude = http.createServer(async (req, res) => {
  const b = JSON.parse((await body(req)) || '{}')
  json(res, { id: 'msg_p', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', stop_sequence: null,
    content: [{ type: 'text', text: JSON.stringify({ caption: 'A calm bedroom in teak and linen. Planning your home? Call +91 88860 23222.', hashtags: ['#HyderabadHomes'] }) }],
    usage: { input_tokens: 400, output_tokens: 120, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } })
})
const uploads = []
const cloudinary = http.createServer(async (req, res) => {
  await body(req)
  const m = /^\/v1_1\/([^/]+)\/image\/upload$/.exec(new URL(req.url, 'http://x').pathname)
  if (!m) return json(res, { error: { message: 'no route' } }, 404)
  uploads.push(m[1])
  json(res, { secure_url: `https://res.cloudinary.com/${m[1]}/image/upload/v1/plan/${uploads.length}.png` })
})
const PAGE = '212012665627475', IG = '17841403749342546'
const metaCalls = []
const meta = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const raw = await body(req)
  if (url.pathname.startsWith('/rupload/')) {
    metaCalls.push({ path: url.pathname, auth: req.headers.authorization, fileUrl: req.headers.file_url })
    return json(res, { success: true })
  }
  const p = Object.fromEntries(req.method === 'GET' ? url.searchParams : new URLSearchParams(raw))
  const path = url.pathname.replace(/^\/v27\.0\//, '')
  if (p.appsecret_proof !== createHmac('sha256', 'fake-test-secret').update(p.access_token ?? '').digest('hex')) return json(res, { error: { message: 'Invalid appsecret_proof' } }, 400)
  metaCalls.push({ method: req.method, path, p })
  if (path === PAGE && p.fields === 'access_token') return json(res, { access_token: 'fake-page-token' })
  if (path === `${IG}/media`) return json(res, { id: 'reelcontainer1' })
  if (path === 'reelcontainer1') return json(res, { status_code: 'FINISHED' })
  if (path === `${IG}/media_publish`) return json(res, { id: 'igreel1' })
  if (path === `${PAGE}/video_reels` && p.upload_phase === 'start') return json(res, { video_id: 'fbvid1' })
  if (path === 'fbvid1') return json(res, { status: { video_status: 'processing', uploading_phase: { status: 'complete' } } })
  if (path === `${PAGE}/video_reels` && p.upload_phase === 'finish') return json(res, { success: true })
  json(res, { error: { message: `no route ${req.method} ${path}` } }, 404)
})

/* ---------- Emulator helpers ---------- */
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const value = (v) => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) }
  : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : { stringValue: String(v) }
async function seed(path, fields) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }) })
  assert.ok(r.ok, await r.text())
}
const read = async (path) => { const r = await fetch(`${base}/${path}`, { headers: H }); return r.ok ? (await r.json()).fields : null }
const list = async (path) => { const r = await fetch(`${base}/${path}?pageSize=300`, { headers: H }); return r.ok ? ((await r.json()).documents ?? []) : [] }
const del = (name) => fetch(`http://127.0.0.1:8080/v1/${name}`, { method: 'DELETE', headers: H })
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}

before(async () => {
  await Promise.all([listen(gemini, 7783), listen(claude, 7782), listen(cloudinary, 7786), listen(meta, 7781)])
  const viewer = await signInAs('plan-viewer@example.com')
  const marketing = await signInAs('plan-marketing@example.com')
  const owner = await signInAs('plan-owner@example.com')
  await seed(`admins/${owner}`, { email: 'plan-owner@example.com' })
  await seed(`admins/${marketing}`, { email: 'plan-marketing@example.com', role: 'marketing' })
  await seed(`admins/${viewer}`, { email: 'plan-viewer@example.com', role: 'viewer' })
  await seed('marketingSettings/meta', { adAccountId: 'act_575313325867816', pageId: PAGE, instagramUserId: IG })
})
after(async () => {
  for (const c of ['marketingPlanItems', 'marketingPosts', 'marketingImages']) for (const d of await list(c)) await del(d.name)
  for (const d of ['marketingSettings/plan', 'marketingSettings/meta']) await fetch(`${base}/${d}`, { method: 'DELETE', headers: H })
  for (const s of [gemini, claude, cloudinary, meta]) s.close()
  await deleteApp(app)
})

const END_CARD = 'https://res.cloudinary.com/prds/image/upload/v1/brand/endcard.png'

test('only admins load the plan; loading twice adds nothing; viewers cannot change it', async () => {
  await signInAs('plan-viewer@example.com')
  await fails(call('marketingPlanLoad'), 'permission-denied')
  await signInAs('plan-owner@example.com')
  const r = await call('marketingPlanLoad')
  assert.ok(r.added >= 17 && r.added === r.total)
  assert.equal((await call('marketingPlanLoad')).added, 0)
  const first = await read('marketingPlanItems/v1-00')
  assert.equal(first.status.stringValue, 'planned')
  await signInAs('plan-marketing@example.com')
  await fails(call('marketingPlanLoad'), 'permission-denied')
})

test('auto-make cannot be switched on without upload settings and the end card', async () => {
  await signInAs('plan-owner@example.com')
  await fails(call('marketingPlanSettings', { autoMake: true }), 'failed-precondition')
  const s = await call('marketingPlanSettings', { autoMake: true, monthlyLimitInr: 300, cloudinary: { cloud: 'prds', preset: 'site_uploads' }, endCardUrl: END_CARD })
  assert.equal(s.autoMake, true)
  assert.equal(s.monthlyLimitInr, 300)
  await signInAs('plan-marketing@example.com')
  await fails(call('marketingPlanSettings', { autoMake: false }), 'permission-denied')
})

let photoId
test('the team adds and edits items; bad items get a friendly message', async () => {
  await signInAs('plan-marketing@example.com')
  await fails(call('marketingPlanSave', { item: { slot: Date.now() + 86400000, format: 'photo', title: 'x', brief: 'A calm bedroom' } }), 'invalid-argument', /title/)
  const r = await call('marketingPlanSave', { item: { slot: Date.now() + 26 * 3600000, format: 'photo', area: 'Kondapur · Madhapur', title: 'Calm teak bedroom', brief: 'A calm bedroom with teak panelling and linen, morning light.' } })
  photoId = r.id
  await call('marketingPlanSave', { id: photoId, item: { slot: Date.now() + 26 * 3600000, format: 'photo', area: 'Kondapur · Madhapur', title: 'Calm teak bedroom (edited)', brief: 'A calm bedroom with teak panelling and linen, morning light.' } })
  assert.equal((await read(`marketingPlanItems/${photoId}`)).title.stringValue, 'Calm teak bedroom (edited)')
  await signInAs('plan-viewer@example.com')
  await fails(call('marketingPlanSave', { item: { slot: Date.now() + 86400000, format: 'ad', title: 'Ad check' } }), 'permission-denied')
})

test('make now: an AI photo is made, saved to Cloudinary, captioned, and waits for approval as a post', async () => {
  await signInAs('plan-owner@example.com')
  const r = await call('marketingPlanMakeNow', { id: photoId })
  assert.equal(r.status, 'ready')
  const item = await read(`marketingPlanItems/${photoId}`)
  assert.ok(Number(item.costInr.doubleValue ?? item.costInr.integerValue) > 0)
  const post = await read(`marketingPosts/${item.postId.stringValue}`)
  assert.equal(post.status.stringValue, 'review', 'never posted without approval')
  assert.equal(post.aiMade.booleanValue, true)
  assert.match(post.caption.stringValue, /Design concept, created with AI\.$/)
  assert.match(post.imageUrl.stringValue, /^https:\/\/res\.cloudinary\.com\/prds\/image\/upload\//)
  assert.equal(post.planItemId.stringValue, photoId)
  // A made item cannot be edited from the plan any more.
  await fails(call('marketingPlanSave', { id: photoId, item: { slot: Date.now() + 86400000, format: 'photo', title: 'Changed', brief: 'Something else entirely.' } }), 'failed-precondition')
})

test('the monthly plan limit stops making more', async () => {
  await signInAs('plan-owner@example.com')
  await call('marketingPlanSettings', { monthlyLimitInr: 0 })
  const r = await call('marketingPlanSave', { item: { slot: Date.now() + 30 * 3600000, format: 'photo', title: 'Second photo', brief: 'A sunny balcony garden with planters.' } })
  await fails(call('marketingPlanMakeNow', { id: r.id }), 'resource-exhausted', /monthly content plan limit/)
  assert.equal((await read(`marketingPlanItems/${r.id}`)).status.stringValue, 'planned')
})

test('skip, restore and tick off an ad reminder', async () => {
  await signInAs('plan-marketing@example.com')
  assert.equal((await call('marketingPlanAction', { id: 'v1-01', action: 'skip' })).status, 'skipped')
  assert.equal((await call('marketingPlanAction', { id: 'v1-01', action: 'restore' })).status, 'planned')
  const ad = (await list('marketingPlanItems')).find((d) => d.fields.format.stringValue === 'ad')
  const id = ad.name.split('/').pop()
  assert.equal((await call('marketingPlanAction', { id, action: 'done' })).status, 'done')
  await fails(call('marketingPlanAction', { id, action: 'skip' }), 'failed-precondition')
})

test('run now adds next week only when the plan runs short (no week is added twice)', async () => {
  await signInAs('plan-owner@example.com')
  const before = (await list('marketingPlanItems')).length
  await call('marketingPlanRunNow')
  const after1 = (await list('marketingPlanItems')).length
  assert.equal(after1, before, 'the 4-week plan has more than 10 days left')
  await call('marketingPlanRunNow')
  assert.equal((await list('marketingPlanItems')).length, after1)
})

test('an approved reel is published to Instagram (trial) and Facebook Reels with the AI label', async () => {
  const id = 'reelpost0001'
  await seed(`marketingPosts/${id}`, {
    title: 'Kitchen reel', caption: 'Teak and stone.', hashtags: ['hyderabad'], platforms: ['facebook', 'instagram'], imageUrl: '', imageId: '', ratio: '9:16',
    kind: 'reel', festival: '', scheduledFor: new Date(Date.now() + 86400000), status: 'review', createdBy: 'x', updatedBy: 'x',
    mediaType: 'reel', videoUrl: 'https://res.cloudinary.com/prds/video/upload/v1/reels/k.mp4', trial: true, aiMade: true,
  })
  await signInAs('plan-owner@example.com')
  const r = await call('marketingPostApprove', { id, publishNow: true })
  assert.equal(r.ok, true, r.error)
  const p = await read(`marketingPosts/${id}`)
  assert.equal(p.status.stringValue, 'published')
  const container = metaCalls.find((c) => c.path === `${IG}/media`)
  assert.equal(container.p.media_type, 'REELS')
  assert.match(container.p.trial_params, /SS_PERFORMANCE/)
  const up = metaCalls.find((c) => c.path?.startsWith('/rupload/'))
  assert.equal(up.path, '/rupload/video-upload/v27.0/fbvid1')
  assert.equal(up.auth, 'OAuth fake-page-token')
  assert.equal(up.fileUrl, 'https://res.cloudinary.com/prds/video/upload/v1/reels/k.mp4')
  const finish = metaCalls.find((c) => c.p?.upload_phase === 'finish')
  assert.equal(finish.p.is_ai_generated, 'true')
  assert.equal(finish.p.video_state, 'PUBLISHED')
})
