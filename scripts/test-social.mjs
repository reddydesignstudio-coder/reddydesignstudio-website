// End-to-end checks for Phase 7 (social posts) against the Firebase emulators and a FAKE Meta Graph API and Claude API.
// Nothing is posted anywhere and no credits are used.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createHmac } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'social-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 120000 })(data).then((r) => r.data)
const fails = async (p, code, re) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); if (re) assert.match(e.message, re); return true }) }

/* ---------- Fake Meta ---------- */
const PAGE = '212012665627475', IG = '17841403749342546'
const calls = []
let igFails = false
const meta = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  let body = ''
  for await (const c of req) body += c
  const p = Object.fromEntries(req.method === 'GET' ? url.searchParams : new URLSearchParams(body))
  const path = url.pathname.replace(/^\/v27\.0\//, '')
  const send = (o, status = 200) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (p.appsecret_proof !== createHmac('sha256', 'fake-test-secret').update(p.access_token ?? '').digest('hex')) return send({ error: { message: 'Invalid appsecret_proof' } }, 400)
  calls.push({ method: req.method, path, p })
  if (path === PAGE && p.fields === 'access_token') return send({ access_token: 'fake-page-token' })
  if (p.access_token !== 'fake-page-token') return send({ error: { message: 'Publishing needs the Page token.' } }, 400)
  if (path === `${PAGE}/photos`) return send({ id: 'photo1', post_id: `${PAGE}_post1` })
  if (path === `${IG}/media`) return igFails ? send({ error: { message: 'Only photo or video can be accepted as media type.', code: 9004 } }, 400) : send({ id: 'container1' })
  if (path === 'container1') return send({ status_code: 'FINISHED' })
  if (path === `${IG}/media_publish`) return send({ id: 'igmedia1' })
  send({ error: { message: `no route ${req.method} ${path}` } }, 404)
})

/* ---------- Fake Claude ---------- */
const claude = http.createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  res.setHeader('content-type', 'application/json')
  const b = JSON.parse(raw || '{}')
  res.end(JSON.stringify({ id: 'msg_c', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', stop_sequence: null,
    content: [{ type: 'text', text: JSON.stringify({ caption: 'Golden light on stone and timber. Planning your home? DM us or call +91 88860 23222.', hashtags: ['#HyderabadHomes', 'villadesign'] }) }],
    usage: { input_tokens: 400, output_tokens: 120, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }))
})

/* ---------- Emulator helpers ---------- */
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const value = (v) => v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : v instanceof Date ? { timestampValue: v.toISOString() }
  : Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : { stringValue: String(v) }
async function seed(path, fields) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }) })
  assert.ok(r.ok, await r.text())
}
const read = async (path) => { const r = await fetch(`${base}/${path}`, { headers: H }); return r.ok ? (await r.json()).fields : null }
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}
const post = (o = {}) => ({
  title: 'Villa at dusk', caption: 'Light and stone.', hashtags: ['hyderabad', 'villa'], platforms: ['facebook', 'instagram'],
  imageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/villa.png', imageId: 'img1', ratio: '4:5', kind: 'exterior', festival: '',
  scheduledFor: new Date(Date.now() + 86400000), status: 'review', createdBy: 'x', updatedBy: 'x', ...o,
})

before(async () => {
  await new Promise((r) => meta.listen(7781, '127.0.0.1', r))
  await new Promise((r) => claude.listen(7782, '127.0.0.1', r))
  const owner = await signInAs('social-owner@example.com')
  const marketing = await signInAs('social-marketing@example.com')
  await seed(`admins/${owner}`, { email: 'social-owner@example.com' })
  await seed(`admins/${marketing}`, { email: 'social-marketing@example.com', role: 'marketing' })
  await seed('marketingSettings/meta', { adAccountId: 'act_575313325867816', pageId: PAGE, instagramUserId: IG })
})
after(async () => {
  await fetch(`${base}/marketingSettings/budgets`, { method: 'DELETE', headers: H })
  meta.close(); claude.close(); await deleteApp(app)
})

test('the marketing team cannot approve or publish; nothing reaches Meta', async () => {
  await seed('marketingPosts/post00000001', post())
  await signInAs('social-marketing@example.com')
  await fails(call('marketingPostApprove', { id: 'post00000001', publishNow: true }), 'permission-denied')
  assert.equal(calls.filter((c) => /photos|media/.test(c.path)).length, 0)
})

test('approving with a future time only schedules; nothing is posted yet', async () => {
  await signInAs('social-owner@example.com')
  const r = await call('marketingPostApprove', { id: 'post00000001' })
  assert.equal(r.status, 'scheduled')
  assert.equal((await read('marketingPosts/post00000001')).status.stringValue, 'scheduled')
  assert.equal(calls.filter((c) => /photos|media/.test(c.path)).length, 0)
  await fails(call('marketingPostApprove', { id: 'post00000001' }), 'failed-precondition', /already approved/)
  await signInAs('social-marketing@example.com')
  await call('marketingPostUnschedule', { id: 'post00000001' })
  assert.equal((await read('marketingPosts/post00000001')).status.stringValue, 'draft')
})

test('problems are explained before approval (9:16 on Instagram, no caption)', async () => {
  await seed('marketingPosts/post00000002', post({ ratio: '9:16', caption: '' }))
  await signInAs('social-owner@example.com')
  await fails(call('marketingPostApprove', { id: 'post00000002', publishNow: true }), 'failed-precondition', /caption.*4:5|4:5.*caption/s)
})

test('publish now posts the photo to the Page and to Instagram, with caption and hashtags', async () => {
  await seed('marketingPosts/post00000003', post({ scheduledFor: null }))
  await signInAs('social-owner@example.com')
  const r = await call('marketingPostApprove', { id: 'post00000003', publishNow: true })
  assert.equal(r.status, 'published')
  const fb = calls.find((c) => c.path === `${PAGE}/photos`)
  assert.equal(fb.p.url, 'https://res.cloudinary.com/prds/image/upload/v1/villa.png')
  assert.equal(fb.p.message, 'Light and stone.\n\n#hyderabad #villa')
  assert.equal(fb.p.published, 'true')
  const ig = calls.find((c) => c.path === `${IG}/media`)
  assert.equal(ig.p.image_url, 'https://res.cloudinary.com/prds/image/upload/f_jpg,q_90/v1/villa.png')
  assert.ok(calls.some((c) => c.path === `${IG}/media_publish` && c.p.creation_id === 'container1'))
  const saved = await read('marketingPosts/post00000003')
  assert.equal(saved.status.stringValue, 'published')
  assert.equal(saved.results.mapValue.fields.facebook.mapValue.fields.id.stringValue, `${PAGE}_post1`)
  assert.equal(saved.results.mapValue.fields.instagram.mapValue.fields.id.stringValue, 'igmedia1')
})

test('if Instagram fails, Facebook is kept and a retry publishes only Instagram', async () => {
  igFails = true
  await seed('marketingPosts/post00000004', post({ scheduledFor: null }))
  await signInAs('social-owner@example.com')
  await fails(call('marketingPostApprove', { id: 'post00000004', publishNow: true }), 'unavailable', /Instagram/)
  const failed = await read('marketingPosts/post00000004')
  assert.equal(failed.status.stringValue, 'failed')
  assert.ok(failed.results.mapValue.fields.facebook)
  igFails = false
  const before = calls.filter((c) => c.path === `${PAGE}/photos`).length
  await call('marketingPostApprove', { id: 'post00000004', publishNow: true })
  assert.equal(calls.filter((c) => c.path === `${PAGE}/photos`).length, before, 'Facebook was not posted twice')
  assert.equal((await read('marketingPosts/post00000004')).status.stringValue, 'published')
})

test('Claude suggests a caption and hashtags, inside the Claude limit', async () => {
  await signInAs('social-marketing@example.com')
  const r = await call('marketingPostCaption', { about: 'Villa facade at dusk with stone and timber', kind: 'Architecture', platforms: ['instagram'] })
  assert.match(r.caption, /Golden light/)
  assert.deepEqual(r.hashtags, ['HyderabadHomes', 'villadesign'])
  assert.ok(r.costInr > 0)
})
