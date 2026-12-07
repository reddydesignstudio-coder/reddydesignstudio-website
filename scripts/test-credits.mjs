// End-to-end checks for credit alerts against the Firebase emulators, a FAKE Kling, a FAKE Meta and a FAKE mail server.
// Push notifications are recorded instead of sent (PUSH_TEST_MODE). Nothing real is contacted and nothing is bought.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, 'credits-tests')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const call = (name, data) => httpsCallable(fns, name, { timeout: 120000 })(data).then((r) => r.data)
const fails = async (p, code) => { await assert.rejects(p, (e) => { assert.equal(e.code, `functions/${code}`, e.message); return true }) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ---------- Fake Kling ---------- */
const kling = { remaining: 15, total: 100, status: 'online', startCode: 1102 }
const klingServer = http.createServer(async (req, res) => {
  for await (const _ of req) { /* drain */ }
  res.setHeader('content-type', 'application/json')
  if (req.headers.authorization !== 'Bearer fake-kling-key') { res.statusCode = 401; return res.end(JSON.stringify({ code: 1002 })) }
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/account/costs') {
    return res.end(JSON.stringify({ code: 0, data: { resource_pack_subscribe_infos: [
      { resource_pack_name: 'Advanced trial', status: kling.status, remaining_quantity: kling.remaining, total_quantity: kling.total, invalid_time: Date.now() + 20 * 86400000 },
    ] } }))
  }
  if (req.method === 'POST') return res.end(JSON.stringify({ code: kling.startCode, message: 'Account balance not enough' }))
  res.statusCode = 404; res.end('{}')
})

/* ---------- Fake Meta ---------- */
const meta = { amountSpentPaise: 10000 }
const metaServer = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json')
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/v27.0/act_123') return res.end(JSON.stringify({ id: 'act_123', amount_spent: String(meta.amountSpentPaise) }))
  res.end(JSON.stringify({ data: [] }))
})

/* ---------- Fake mail server (just enough SMTP for nodemailer) ---------- */
const mails = []
const smtp = net.createServer((sock) => {
  let data = false
  let buf = ''
  let msg = { auth: false, from: '', to: [], body: '' }
  const say = (l) => sock.write(`${l}\r\n`)
  say('220 fake.smtp ESMTP')
  sock.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    let i
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i)
      buf = buf.slice(i + 2)
      if (data) {
        if (line === '.') { data = false; mails.push(msg); msg = { auth: msg.auth, from: '', to: [], body: '' }; say('250 OK queued') } else msg.body += `${line.replace(/^\.\./, '.')}\n`
        continue
      }
      const cmd = line.toUpperCase()
      if (cmd.startsWith('EHLO') || cmd.startsWith('HELO')) { sock.write('250-fake.smtp\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n') }
      else if (cmd.startsWith('AUTH PLAIN')) {
        const [, user, pass] = Buffer.from(line.split(' ')[2] ?? '', 'base64').toString().split('\u0000')
        msg.auth = user === 'studio@example.com' && pass === 'fakegmailpass'
        say(msg.auth ? '235 OK' : '535 bad')
      } else if (cmd.startsWith('MAIL FROM')) { msg.from = line; say('250 OK') }
      else if (cmd.startsWith('RCPT TO')) { msg.to.push(line); say('250 OK') }
      else if (cmd === 'DATA') { data = true; say('354 go') }
      else if (cmd === 'QUIT') { say('221 bye'); sock.end() }
      else say('250 OK')
    }
  })
})
/** nodemailer sends quoted-printable; join soft line breaks and decode =XX so the text can be checked. */
const decode = (s) => Buffer.from(s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8')
const waitMail = async (re, from = 0) => {
  for (let i = 0; i < 40; i++) {
    const m = mails.slice(from).find((x) => re.test(decode(x.body)))
    if (m) return decode(m.body)
    await sleep(500)
  }
  throw new Error(`no mail matching ${re}`)
}

/* ---------- Emulator helpers ---------- */
const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const value = (v) => v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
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
const list = async (col) => { const r = await fetch(`${base}/${col}?pageSize=100`, { headers: H }); return ((await r.json()).documents ?? []).map((d) => plain({ mapValue: { fields: d.fields } })) }
async function signInAs(email) {
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user.uid
}

before(async () => {
  await new Promise((r) => klingServer.listen(7784, '127.0.0.1', r))
  await new Promise((r) => metaServer.listen(7781, '127.0.0.1', r))
  await new Promise((r) => smtp.listen(2525, '127.0.0.1', r))
  const owner = await signInAs('credits-owner@example.com')
  const marketing = await signInAs('credits-marketing@example.com')
  await seed(`admins/${owner}`, { email: 'credits-owner@example.com' })
  await seed(`admins/${marketing}`, { email: 'credits-marketing@example.com', role: 'marketing' })
  await seed('marketingSettings/meta', { adAccountId: 'act_123', pageId: '1' })
  await seed('marketingPushTokens/t1', { token: 'fake-device-token-'.padEnd(150, 'x'), uid: owner, device: 'Chrome on Android' })
})

after(async () => {
  for (const p of ['marketingSettings/meta', 'marketingSettings/alerts', 'marketingCostLedger/voice-test-1', 'marketingPushTokens/t1']) await fetch(`${base}/${p}`, { method: 'DELETE', headers: H })
  klingServer.close(); metaServer.close(); smtp.close(); await deleteApp(app)
})

test('only admins see and change balances; only the super admin sets where alerts go', async () => {
  await signInAs('credits-marketing@example.com')
  await fails(call('marketingCreditsSetBalance', { id: 'sarvam', amount: 100 }), 'permission-denied')
  await fails(call('marketingCreditsSettings', { to: 'a@b.co', from: 'c@d.co' }), 'permission-denied')
  await signInAs('credits-owner@example.com')
  await fails(call('marketingCreditsSettings', { to: 'not-an-email', from: 'studio@example.com' }), 'invalid-argument')
  await call('marketingCreditsSettings', { to: 'owner@example.com', from: 'studio@example.com', logins: { kling: 'Google sign-in (studio Gmail)', sarvam: 'studio Gmail' } })
  await fails(call('marketingCreditsSetBalance', { id: 'kling', amount: 5 }), 'invalid-argument')
})

test('a test alert arrives by email (with where to go, what to buy and the login) and by push', async () => {
  await signInAs('credits-owner@example.com')
  const from = mails.length
  const r = await call('marketingCreditsTestAlert', {})
  assert.equal(r.emailOk, true, r.emailError)
  assert.equal(r.pushSent, 1)
  const body = await waitMail(/This is a test alert/, from)
  assert.match(body, /Subject: \[Test\] PRDS: Kling video is running low/)
  assert.match(body, /Where to go: Kling API/)
  assert.match(body, /What to buy: Advanced Trial Package: US\$9\.80/)
  assert.match(body, /Account login: Google sign-in \(studio Gmail\)/)
  assert.ok(mails.at(-1).auth, 'signed in with the app password')
  assert.ok((await list('marketingPushTest')).some((p) => /Kling video is running low/.test(p.title)))
})

test('hourly-style check: low Kling units and a typed Sarvam balance minus spending raise one alert each', async () => {
  await signInAs('credits-owner@example.com')
  const from = mails.length
  await call('marketingCreditsSetBalance', { id: 'sarvam', amount: 1100 })
  await seed('marketingCostLedger/voice-test-1', { provider: 'voice', month: '2026-12', amountInr: 900, status: 'settled', purpose: 'test', uid: 'x', createdAt: new Date(Date.now() + 1000) })
  await sleep(1500)
  await call('marketingCreditsCheck', {})
  const k = await read('marketingCredits/kling')
  assert.equal(k.level, 'low')
  assert.equal(k.remaining, 15)
  const s = await read('marketingCredits/sarvam')
  assert.equal(s.level, 'low')
  assert.equal(s.remaining, 200)
  assert.match(await waitMail(/Kling video is running low/, from), /Everything still works/)
  assert.match(await waitMail(/Sarvam voiceover is running low/, from), /Add ₹1,000 of credits/)
  // Checking again does not send the same alert twice.
  const n = mails.length
  await call('marketingCreditsCheck', {})
  await sleep(2500)
  assert.equal(mails.length, n)
})

test('before a paid action the team sees the balance now, this cost and what is left after', async () => {
  await signInAs('credits-marketing@example.com')
  // Sarvam: typed 1,100 credits minus ₹900 spent since = 200; this voiceover uses 3.
  const v = await call('marketingSpendPreview', { area: 'voice', costInr: 3 })
  assert.equal(v.balance.id, 'sarvam')
  assert.equal(v.balance.now, 200)
  assert.equal(v.balance.after, 197)
  assert.equal(v.balance.enough, true)
  // The ₹900 also used up this month's ₹100 voiceover limit, so the limit side warns.
  assert.equal(v.limit.capInr, 100)
  assert.equal(v.limit.leftInr, 0)
  assert.equal(v.limit.enough, false)
  // Kling counts units: two clips at 3 units each from the 15 left; a talking video passes its own units.
  const k = await call('marketingSpendPreview', { area: 'video', costInr: 80, clips: 2 })
  assert.equal(k.balance.unit, 'units')
  assert.equal(k.balance.cost, 6)
  assert.equal(k.balance.after, 9)
  assert.equal((await call('marketingSpendPreview', { area: 'video', costInr: 110, units: 12 })).balance.after, 3)
  // WhatsApp has no prepaid balance, only the monthly limit.
  const w = await call('marketingSpendPreview', { area: 'whatsapp', costInr: 1.1 })
  assert.equal(w.balance, null)
  assert.equal(w.limit.afterInr, Math.round((w.limit.leftInr - 1.1) * 100) / 100)
  await fails(call('marketingSpendPreview', { area: 'lottery', costInr: 1 }), 'invalid-argument')
})

test('Meta prepaid funds count down from Meta’s own spend figure', async () => {
  await signInAs('credits-owner@example.com')
  meta.amountSpentPaise = 10000
  await call('marketingCreditsSetBalance', { id: 'metaAds', amount: 2820 })
  assert.equal((await read('marketingCredits/metaAds')).level, 'ok')
  meta.amountSpentPaise = 10000 + 280000
  await call('marketingCreditsCheck', {})
  const m = await read('marketingCredits/metaAds')
  assert.equal(m.remaining, 20)
  assert.equal(m.level, 'low')
})

test('when Kling refuses a clip for lack of units, the owner is told at once that it ran out', async () => {
  await signInAs('credits-marketing@example.com')
  const from = mails.length
  await fails(call('marketingClipMake', { visual: 'Slow push-in on a teak living room at golden hour' }), 'failed-precondition')
  const k = await read('marketingCredits/kling')
  assert.equal(k.level, 'out')
  const body = await waitMail(/Kling video has run out/, from)
  assert.match(body, /Until it is topped up/)
  // The hourly check keeps it "out" (Kling's own figure can lag 12 hours) until a person tops up.
  await signInAs('credits-owner@example.com')
  await call('marketingCreditsCheck', {})
  assert.equal((await read('marketingCredits/kling')).level, 'out')
  const alerts = await list('marketingAlerts')
  assert.ok(alerts.some((a) => a.credit === 'kling' && a.level === 'out' && a.email.ok === true && a.push.sent === 1))
})
