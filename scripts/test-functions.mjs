// End-to-end checks for the marketing Cloud Functions, against the local Firebase emulators:
//   npm run test:functions
// Signs in test accounts on the Auth emulator and calls each function as a browser would.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider, signOut } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'
import { getFirestore, connectFirestoreEmulator, doc, setDoc, addDoc, collection, serverTimestamp, terminate } from 'firebase/firestore'

const projectId = process.env.GCLOUD_PROJECT || 'demo-prds-functions'
const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' })
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const fns = getFunctions(app, 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const db = getFirestore(app)
connectFirestoreEmulator(db, '127.0.0.1', 8080)

const call = (name, data) => httpsCallable(fns, name)(data).then((r) => r.data)

/** Writes a document with security rules bypassed (emulator "owner" access). */
async function seed(path, fields) {
  const body = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) }
  const res = await fetch(`http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/${path}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  assert.equal(res.ok, true, await res.text())
}

async function signInAs(email) {
  const cred = await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))
  return cred.user.uid
}

let ownerUid, marketingUid, strangerUid
before(async () => {
  marketingUid = await signInAs('marketing@example.com')
  strangerUid = await signInAs('stranger@example.com')
  ownerUid = await signInAs('owner@example.com')
  await seed(`admins/${ownerUid}`, { email: 'owner@example.com' })
  await seed(`admins/${marketingUid}`, { email: 'marketing@example.com', role: 'marketing' })
  await seed('marketingCostLedger/l1', { provider: 'claude', month: monthKeyIst(), amountInr: 12, status: 'settled' })
})

after(async () => {
  await terminate(db)
  await deleteApp(app)
})

function monthKeyIst(date = new Date()) {
  const ist = new Date(date.getTime() + 330 * 60000)
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}`
}

test('signed-out callers and non-admins are refused', async () => {
  await signOut(auth)
  await assert.rejects(call('marketingIntegrationStatus'), /sign in/i)
  await signInAs('stranger@example.com')
  await assert.rejects(call('marketingIntegrationStatus'), /role does not allow/i)
  assert.ok(strangerUid)
})

test('every integration starts as not connected', async () => {
  await signInAs('owner@example.com')
  const list = await call('marketingIntegrationStatus')
  assert.equal(list.length, 11)
  assert.ok(list.every((i) => i.status === 'not_connected'))
})

test('the Firebase server test really reads and writes, then shows as connected', async () => {
  const r = await call('marketingTestIntegration', { id: 'firebase' })
  assert.equal(r.ok, true)
  const list = await call('marketingIntegrationStatus')
  assert.equal(list.find((i) => i.id === 'firebase').status, 'connected')
  assert.equal(list.find((i) => i.id === 'claude').status, 'not_connected')
})

test('later integrations cannot be marked connected yet', async () => {
  const r = await call('marketingTestIntegration', { id: 'claude' })
  assert.equal(r.ok, false)
})

test('the marketing role can see status but cannot run tests', async () => {
  await signInAs('marketing@example.com')
  await call('marketingIntegrationStatus')
  await assert.rejects(call('marketingTestIntegration', { id: 'firebase' }), /role does not allow/i)
  await assert.rejects(call('marketingBudgetStatus'), /role does not allow/i)
})

test('budget status shows month-to-date spend from the ledger and the default limits', async () => {
  await signInAs('owner@example.com')
  const s = await call('marketingBudgetStatus')
  assert.equal(s.month, monthKeyIst())
  const claude = s.providers.find((p) => p.provider === 'claude')
  assert.equal(claude.spentInr, 12)
  assert.equal(claude.capInr, 500)
  assert.equal(s.providers.find((p) => p.provider === 'metaAds').capInr, 2000)
})

test('saving spending limits is written to the audit log', async () => {
  await setDoc(doc(db, 'marketingSettings', 'budgets'), {
    metaAdsMonthlyInr: 2000, claudeMonthlyInr: 400, imagesMonthlyInr: 400, videoMonthlyInr: 2000, voiceMonthlyInr: 100,
    whatsappMonthlyInr: 200, otherMonthlyInr: 100, alertAtPercent: 80, updatedAt: serverTimestamp(), updatedBy: ownerUid,
  })
  let found = false
  for (let i = 0; i < 20 && !found; i++) {
    await new Promise((r) => setTimeout(r, 500))
    const res = await fetch(`http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/marketingAuditLogs`, { headers: { Authorization: 'Bearer owner' } })
    const json = await res.json()
    found = (json.documents ?? []).some((d) => d.fields?.action?.stringValue === 'budgets.changed')
  }
  assert.equal(found, true)
  const s = await call('marketingBudgetStatus')
  assert.equal(s.providers.find((p) => p.provider === 'claude').capInr, 400)
})

/** Reads a document as the emulator owner; waits up to ~10 s for a trigger to write it. */
async function waitFor(path, check = () => true) {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } })
    if (res.ok) {
      const json = await res.json()
      if (check(json.fields ?? {})) return json.fields
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  assert.fail(`Timed out waiting for ${path}`)
}

const enquiry = (extra = {}) => ({
  fullName: 'Asha Rao', email: 'asha@example.com', phone: '+91 98765 43210', preferredContact: 'Phone', projectType: 'Residential',
  services: ['Interior Design'], location: 'Hyderabad', propertyStage: '', area: '2400', areaUnit: 'sq. ft.', budget: '',
  timeline: 'Within 3 months', message: 'New villa interiors.', consent: true, status: 'new', createdAt: serverTimestamp(), ...extra,
})

test('a website enquiry becomes one numbered lead with its campaign source, plus a new-lead reminder', async () => {
  const ref = await addDoc(collection(db, 'enquiries'), enquiry())
  await setDoc(doc(db, 'enquiryAttribution', ref.id), {
    landingPage: '/?utm_source=facebook', referrer: '', utmSource: 'facebook', utmMedium: 'paid', utmCampaign: 'villa-dec', utmContent: '', utmTerm: '',
    fromMetaClick: true, fromGoogleClick: false, firstSeenAt: Date.now(), sourcePage: '/contact', createdAt: serverTimestamp(),
  })
  const link = await waitFor(`marketingLeadLinks/${ref.id}`)
  const leadId = link.leadId.stringValue
  assert.match(leadId, /^PRDS-L-\d{4}$/)
  const lead = await waitFor(`marketingLeads/${leadId}`, (f) => f.source?.stringValue === 'facebook')
  assert.equal(lead.status.stringValue, 'NEW')
  assert.equal(lead.phoneKey.stringValue, '9876543210')
  assert.equal(lead.campaign.stringValue, 'villa-dec')
  assert.equal(lead.createdBy.stringValue, 'system')
  await waitFor(`marketingNotifications/new-${leadId}`)
})

test('a second enquiry with the same phone is a separate lead flagged as a possible duplicate', async () => {
  const first = await addDoc(collection(db, 'enquiries'), enquiry({ fullName: 'Ravi', email: 'ravi@example.com', phone: '9000011111' }))
  const firstLead = (await waitFor(`marketingLeadLinks/${first.id}`)).leadId.stringValue
  const again = await addDoc(collection(db, 'enquiries'), enquiry({ fullName: 'Ravi K', email: 'other@example.com', phone: '+91 90000 11111' }))
  const secondLead = (await waitFor(`marketingLeadLinks/${again.id}`)).leadId.stringValue
  assert.notEqual(secondLead, firstLead)
  const lead = await waitFor(`marketingLeads/${secondLead}`)
  assert.equal(lead.duplicateOf.stringValue, firstLead)
  assert.equal(lead.source.stringValue, 'website')
})
