// Automated checks for firestore.rules, run against the local Firestore emulator:
//   npm run test:rules
import { readFileSync } from 'node:fs'
import { test, after, before, beforeEach } from 'node:test'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, addDoc, collection, getDocs, query, where, serverTimestamp, updateDoc, deleteDoc } from 'firebase/firestore'

let env

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-prds-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
after(async () => env.cleanup())

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'admins', 'admin-uid'), { email: 'admin@example.com' })
    await setDoc(doc(db, 'admins', 'site-admin-uid'), { email: 'site@example.com', role: 'admin' })
    await setDoc(doc(db, 'admins', 'marketing-uid'), { email: 'mkt@example.com', role: 'marketing' })
    await setDoc(doc(db, 'admins', 'sales-uid'), { email: 'sales@example.com', role: 'sales' })
    await setDoc(doc(db, 'admins', 'viewer-uid'), { email: 'viewer@example.com', role: 'viewer' })
    await setDoc(doc(db, 'admins', 'typo-uid'), { email: 'typo@example.com', role: 'superadmin' })
    await setDoc(doc(db, 'marketingIntegrations', 'claude'), { status: 'not_connected' })
    await setDoc(doc(db, 'marketingCostLedger', 'c1'), { provider: 'claude', amountInr: 1 })
    await setDoc(doc(db, 'marketingAuditLogs', 'a1'), { action: 'test' })
    await setDoc(doc(db, 'settings', 'site'), { studioName: 'Prashanth Reddy Design Studio' })
    await setDoc(doc(db, 'settings', 'secret'), { note: 'admin only' })
    await setDoc(doc(db, 'settings', 'pages'), { visible: { projects: true, team: false, about: true } })
    await setDoc(doc(db, 'projects', 'pub'), { title: 'Published', status: 'published' })
    await setDoc(doc(db, 'projects', 'draft'), { title: 'Draft', status: 'draft' })
    await setDoc(doc(db, 'team', 'm1'), { name: 'Member', visible: true })
    await setDoc(doc(db, 'content', 'about'), { heading: 'About' })
    await setDoc(doc(db, 'content', 'home'), { heroIntro: 'Hi' })
    await setDoc(doc(db, 'testimonials', 't1'), { name: 'A', visible: false })
    await setDoc(doc(db, 'locations', 'location-1'), { label: 'L1', visible: true })
    await setDoc(doc(db, 'enquiries', 'e1'), { fullName: 'Someone', status: 'new' })
  })
})

const visitor = () => env.unauthenticatedContext().firestore()
const stranger = () => env.authenticatedContext('random-uid', { email: 'random@example.com' }).firestore()
const admin = () => env.authenticatedContext('admin-uid', { email: 'admin@example.com' }).firestore()
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore()
const budgets = (uid, extra = {}) => ({
  metaAdsMonthlyInr: 2000,
  claudeMonthlyInr: 500,
  imagesMonthlyInr: 400,
  videoMonthlyInr: 2000,
  voiceMonthlyInr: 100,
  whatsappMonthlyInr: 200,
  otherMonthlyInr: 100,
  alertAtPercent: 80,
  updatedAt: serverTimestamp(),
  updatedBy: uid,
  ...extra,
})

const enquiry = (extra = {}) => ({
  fullName: 'Test Person',
  email: 'test@example.com',
  phone: '+91 9876543210',
  preferredContact: 'Email',
  projectType: 'Residential',
  services: ['Interior Design'],
  location: 'Hyderabad',
  propertyStage: '',
  area: '2400',
  areaUnit: 'sq. ft.',
  budget: '',
  timeline: 'Within 3 months',
  message: 'We would like to discuss a new home.',
  consent: true,
  status: 'new',
  createdAt: serverTimestamp(),
  ...extra,
})

test('visitors can read public settings but not other settings', async () => {
  await assertSucceeds(getDoc(doc(visitor(), 'settings', 'site')))
  await assertSucceeds(getDoc(doc(visitor(), 'settings', 'pages')))
  await assertFails(getDoc(doc(visitor(), 'settings', 'secret')))
})

test('visitors see published projects only', async () => {
  await assertSucceeds(getDoc(doc(visitor(), 'projects', 'pub')))
  await assertFails(getDoc(doc(visitor(), 'projects', 'draft')))
  await assertSucceeds(getDocs(query(collection(visitor(), 'projects'), where('status', '==', 'published'))))
  await assertFails(getDocs(collection(visitor(), 'projects')))
})

test('switching the Projects page Off hides projects from visitors but not admins', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'settings', 'pages'), { visible: { projects: false } }))
  await assertFails(getDoc(doc(visitor(), 'projects', 'pub')))
  await assertSucceeds(getDoc(doc(admin(), 'projects', 'pub')))
})

test('hidden pages: Team is Off, About is On, Home is always readable', async () => {
  await assertFails(getDoc(doc(visitor(), 'team', 'm1')))
  await assertSucceeds(getDoc(doc(visitor(), 'content', 'about')))
  await assertSucceeds(getDoc(doc(visitor(), 'content', 'home')))
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'settings', 'pages'), { visible: { about: false } }))
  await assertFails(getDoc(doc(visitor(), 'content', 'about')))
  await assertSucceeds(getDoc(doc(visitor(), 'content', 'home')))
})

test('hidden testimonials and visible locations', async () => {
  await assertFails(getDoc(doc(visitor(), 'testimonials', 't1')))
  await assertSucceeds(getDoc(doc(visitor(), 'locations', 'location-1')))
})

test('visitors can send a valid enquiry', async () => {
  await assertSucceeds(addDoc(collection(visitor(), 'enquiries'), enquiry()))
})

test('invalid enquiries are rejected', async () => {
  await assertFails(addDoc(collection(visitor(), 'enquiries'), enquiry({ consent: false })))
  await assertFails(addDoc(collection(visitor(), 'enquiries'), enquiry({ email: 'not-an-email' })))
  await assertFails(addDoc(collection(visitor(), 'enquiries'), enquiry({ status: 'closed' })))
  await assertFails(addDoc(collection(visitor(), 'enquiries'), enquiry({ isAdmin: true })))
  await assertFails(addDoc(collection(visitor(), 'enquiries'), enquiry({ services: ['Free money'] })))
  await assertFails(addDoc(collection(visitor(), 'enquiries'), enquiry({ message: 'short' })))
  await assertFails(addDoc(collection(visitor(), 'enquiries'), enquiry({ createdAt: new Date('2020-01-01') })))
})

test('nobody but an admin can read, edit or delete enquiries', async () => {
  await assertFails(getDoc(doc(visitor(), 'enquiries', 'e1')))
  await assertFails(getDoc(doc(stranger(), 'enquiries', 'e1')))
  await assertFails(getDocs(collection(stranger(), 'enquiries')))
  await assertFails(updateDoc(doc(stranger(), 'enquiries', 'e1'), { status: 'closed' }))
  await assertSucceeds(getDocs(collection(admin(), 'enquiries')))
  await assertSucceeds(updateDoc(doc(admin(), 'enquiries', 'e1'), { status: 'closed' }))
  await assertSucceeds(deleteDoc(doc(admin(), 'enquiries', 'e1')))
})

test('signed-in non-admins cannot change content or make themselves admin', async () => {
  await assertFails(setDoc(doc(stranger(), 'projects', 'x'), { title: 'Hack', status: 'published' }))
  await assertFails(setDoc(doc(stranger(), 'settings', 'site'), { studioName: 'Hack' }))
  await assertFails(setDoc(doc(stranger(), 'admins', 'random-uid'), { email: 'random@example.com' }))
  await assertFails(getDoc(doc(stranger(), 'projects', 'draft')))
  await assertSucceeds(getDoc(doc(stranger(), 'admins', 'random-uid')))
  await assertFails(getDocs(collection(stranger(), 'admins')))
})

test('admins can manage content but cannot add admins from the website', async () => {
  await assertSucceeds(getDoc(doc(admin(), 'projects', 'draft')))
  await assertSucceeds(setDoc(doc(admin(), 'projects', 'new'), { title: 'New', status: 'draft' }))
  await assertSucceeds(setDoc(doc(admin(), 'settings', 'site'), { studioName: 'Prashanth Reddy Design Studio' }))
  await assertSucceeds(getDocs(collection(admin(), 'admins')))
  await assertFails(setDoc(doc(admin(), 'admins', 'someone-else'), { email: 'x@example.com' }))
})

test('unknown collections are closed', async () => {
  await assertFails(setDoc(doc(admin(), 'random', 'x'), { a: 1 }))
  await assertFails(getDoc(doc(visitor(), 'random', 'x')))
})

// ---------- Roles and the PRDS AI Marketing Manager ----------

test('admins without a role keep full access; role "admin" edits the website too', async () => {
  await assertSucceeds(setDoc(doc(admin(), 'projects', 'r1'), { title: 'R1', status: 'draft' }))
  await assertSucceeds(setDoc(doc(as('site-admin-uid'), 'projects', 'r2'), { title: 'R2', status: 'draft' }))
  await assertSucceeds(getDoc(doc(as('site-admin-uid'), 'projects', 'draft')))
})

test('marketing, sales and viewer roles cannot edit the public website', async () => {
  for (const uid of ['marketing-uid', 'sales-uid', 'viewer-uid']) {
    await assertFails(setDoc(doc(as(uid), 'projects', 'x'), { title: 'X', status: 'published' }))
    await assertFails(setDoc(doc(as(uid), 'settings', 'site'), { studioName: 'X' }))
    await assertFails(getDoc(doc(as(uid), 'projects', 'draft')))
    await assertFails(getDocs(collection(as(uid), 'admins')))
  }
})

test('every admin role can read enquiries; only sales and website admins can change them', async () => {
  for (const uid of ['marketing-uid', 'sales-uid', 'viewer-uid']) await assertSucceeds(getDoc(doc(as(uid), 'enquiries', 'e1')))
  await assertFails(updateDoc(doc(as('viewer-uid'), 'enquiries', 'e1'), { status: 'closed' }))
  await assertFails(updateDoc(doc(as('marketing-uid'), 'enquiries', 'e1'), { status: 'closed' }))
  await assertSucceeds(updateDoc(doc(as('sales-uid'), 'enquiries', 'e1'), { status: 'in-progress' }))
})

test('only a super admin can change spending limits, and only with valid values', async () => {
  await assertSucceeds(setDoc(doc(admin(), 'marketingSettings', 'budgets'), budgets('admin-uid')))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingSettings', 'budgets')))
  await assertFails(setDoc(doc(as('site-admin-uid'), 'marketingSettings', 'budgets'), budgets('site-admin-uid')))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingSettings', 'budgets'), budgets('marketing-uid')))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'budgets'), budgets('admin-uid', { metaAdsMonthlyInr: -5 })))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'budgets'), budgets('admin-uid', { metaAdsMonthlyInr: '2000' })))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'budgets'), budgets('admin-uid', { autoIncrease: true })))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'budgets'), budgets('someone-else')))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'other'), { a: 1 }))
  await assertFails(getDoc(doc(stranger(), 'marketingSettings', 'budgets')))
})

test('integrations, cost ledger, audit log and approvals are never written from a browser', async () => {
  for (const col of ['marketingIntegrations', 'marketingCostLedger', 'marketingAuditLogs', 'marketingApprovals']) {
    await assertFails(setDoc(doc(admin(), col, 'x'), { a: 1 }))
  }
  await assertSucceeds(getDoc(doc(as('marketing-uid'), 'marketingIntegrations', 'claude')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingIntegrations', 'claude')))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingCostLedger', 'c1')))
  await assertFails(getDoc(doc(as('marketing-uid'), 'marketingAuditLogs', 'a1')))
  await assertSucceeds(getDoc(doc(admin(), 'marketingAuditLogs', 'a1')))
  await assertFails(getDoc(doc(stranger(), 'marketingCostLedger', 'c1')))
})

test('an admin with an unknown role value gets no access at all', async () => {
  await assertFails(getDoc(doc(as('typo-uid'), 'enquiries', 'e1')))
  await assertFails(getDoc(doc(as('typo-uid'), 'marketingSettings', 'budgets')))
  await assertFails(setDoc(doc(as('typo-uid'), 'projects', 'x'), { title: 'X', status: 'draft' }))
})
