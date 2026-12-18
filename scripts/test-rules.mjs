// Automated checks for firestore.rules, run against the local Firestore emulator:
//   npm run test:rules
import { readFileSync } from 'node:fs'
import { test, after, before, beforeEach } from 'node:test'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, addDoc, collection, getDocs, query, where, serverTimestamp, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore'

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

test('the marketing team can save PRDS DNA; viewers and sales can only read or nothing', async () => {
  const dna = (uid, extra = {}) => ({ points: [{ id: 'look-1', group: 'look', text: 'warm Indian soul', on: true }], updatedAt: serverTimestamp(), updatedBy: uid, ...extra })
  await assertSucceeds(setDoc(doc(as('marketing-uid'), 'marketingSettings', 'dna'), dna('marketing-uid')))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingSettings', 'dna')))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingSettings', 'dna'), dna('viewer-uid')))
  await assertFails(setDoc(doc(as('sales-uid'), 'marketingSettings', 'dna'), dna('sales-uid')))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingSettings', 'dna'), dna('someone-else')))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingSettings', 'dna'), dna('marketing-uid', { secret: 1 })))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingSettings', 'dna'), dna('marketing-uid', { points: Array.from({ length: 31 }, () => ({ text: 'x' })) })))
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

// ---------- Enquiry attribution and Lead CRM ----------
const attribution = (extra = {}) => ({
  landingPage: '/projects?utm_source=facebook', referrer: '', utmSource: 'facebook', utmMedium: 'paid', utmCampaign: 'villa-dec',
  utmContent: '', utmTerm: '', fromMetaClick: true, fromGoogleClick: false, firstSeenAt: 1765000000000, sourcePage: '/contact',
  createdAt: serverTimestamp(), ...extra,
})
const lead = (uid, extra = {}) => ({
  leadNumber: 1, fullName: 'Test Lead', phone: '+91 9876543210', phoneKey: '9876543210', email: 'lead@example.com', emailKey: 'lead@example.com',
  location: 'Hyderabad', services: ['Interior Design'], projectType: 'Residential', plotSize: '', constructionArea: '2400 sq. ft.', budget: '',
  startDate: '', message: 'Hello', source: 'website', campaign: '', attribution: null, enquiryId: null, assignedTo: null, assignedName: '',
  followUpAt: null, lastContactAt: null, status: 'NEW', temperature: null, duplicateOf: null,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: uid, updatedBy: uid, ...extra,
})
const seedLead = (id, extra = {}) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'marketingLeads', id), { ...lead('admin-uid'), createdAt: 1, updatedAt: 1, ...extra }))

test('visitors can attach attribution once to an enquiry that exists; only admins read it', async () => {
  await assertSucceeds(setDoc(doc(visitor(), 'enquiryAttribution', 'e1'), attribution()))
  await assertFails(setDoc(doc(visitor(), 'enquiryAttribution', 'e1'), attribution()))
  await assertFails(setDoc(doc(visitor(), 'enquiryAttribution', 'missing'), attribution()))
  await assertFails(setDoc(doc(visitor(), 'enquiryAttribution', 'e1b'), attribution({ extra: 'x' })))
  await assertFails(getDoc(doc(visitor(), 'enquiryAttribution', 'e1')))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'enquiryAttribution', 'e1')))
})

test('lead managers create numbered leads; viewers and strangers cannot touch leads', async () => {
  const db = as('marketing-uid')
  const b = writeBatch(db)
  b.set(doc(db, 'marketingCounters', 'leads'), { next: 2 })
  b.set(doc(db, 'marketingLeads', 'PRDS-L-0001'), lead('marketing-uid'))
  b.set(doc(db, 'marketingLeads', 'PRDS-L-0001', 'activities', 'a1'), { type: 'created', text: 'Added', by: 'marketing-uid', byName: 'M', at: serverTimestamp() })
  await assertSucceeds(b.commit())
  await assertFails(setDoc(doc(db, 'marketingCounters', 'leads'), { next: 5 }))
  await assertSucceeds(updateDoc(doc(db, 'marketingCounters', 'leads'), { next: 3 }))
  await assertFails(setDoc(doc(db, 'marketingLeads', 'bad-status'), lead('marketing-uid', { status: 'REJECTED' })))
  await assertFails(setDoc(doc(db, 'marketingLeads', 'bad-field'), lead('marketing-uid', { score: 99 })))
  await assertFails(setDoc(doc(db, 'marketingLeads', 'other-author'), lead('admin-uid')))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingLeads', 'v'), lead('viewer-uid')))
  await assertFails(getDoc(doc(as('viewer-uid'), 'marketingLeads', 'PRDS-L-0001')))
  await assertFails(getDoc(doc(stranger(), 'marketingLeads', 'PRDS-L-0001')))
  await assertFails(deleteDoc(doc(db, 'marketingLeads', 'PRDS-L-0001')))
  await assertSucceeds(deleteDoc(doc(admin(), 'marketingLeads', 'PRDS-L-0001')))
})

test('lead updates keep the number and creation time; history cannot be edited', async () => {
  await seedLead('L1')
  const db = as('marketing-uid')
  const upd = (extra) => updateDoc(doc(db, 'marketingLeads', 'L1'), { updatedAt: serverTimestamp(), updatedBy: 'marketing-uid', ...extra })
  await assertSucceeds(upd({ status: 'QUALIFIED', temperature: 'HOT' }))
  await assertFails(upd({ leadNumber: 7 }))
  await assertFails(upd({ createdAt: 5 }))
  await assertFails(upd({ temperature: 'LUKEWARM' }))
  await assertFails(updateDoc(doc(db, 'marketingLeads', 'L1'), { status: 'WON' }))
  await assertSucceeds(setDoc(doc(db, 'marketingLeads', 'L1', 'activities', 'n1'), { type: 'note', text: 'Called', by: 'marketing-uid', byName: 'M', at: serverTimestamp() }))
  await assertFails(updateDoc(doc(db, 'marketingLeads', 'L1', 'activities', 'n1'), { text: 'changed' }))
  await assertFails(deleteDoc(doc(admin(), 'marketingLeads', 'L1', 'activities', 'n1')))
  await assertFails(setDoc(doc(db, 'marketingLeads', 'L1', 'activities', 'n2'), { type: 'note', text: 'x', by: 'admin-uid', byName: 'M', at: serverTimestamp() }))
})

test('sales staff see and update only their own leads and cannot reassign them', async () => {
  await seedLead('mine', { assignedTo: 'sales-uid', assignedName: 'S' })
  await seedLead('theirs', { assignedTo: 'marketing-uid' })
  const db = as('sales-uid')
  await assertSucceeds(getDoc(doc(db, 'marketingLeads', 'mine')))
  await assertFails(getDoc(doc(db, 'marketingLeads', 'theirs')))
  await assertSucceeds(getDocs(query(collection(db, 'marketingLeads'), where('assignedTo', '==', 'sales-uid'))))
  await assertFails(getDocs(collection(db, 'marketingLeads')))
  const upd = (id, extra) => updateDoc(doc(db, 'marketingLeads', id), { updatedAt: serverTimestamp(), updatedBy: 'sales-uid', ...extra })
  await assertSucceeds(upd('mine', { status: 'CONTACTED' }))
  await assertFails(upd('mine', { assignedTo: 'marketing-uid' }))
  await assertFails(upd('theirs', { status: 'CONTACTED' }))
  await assertSucceeds(setDoc(doc(db, 'marketingLeads', 'mine', 'activities', 'n1'), { type: 'note', text: 'x', by: 'sales-uid', byName: 'S', at: serverTimestamp() }))
  await assertFails(setDoc(doc(db, 'marketingLeads', 'theirs', 'activities', 'n1'), { type: 'note', text: 'x', by: 'sales-uid', byName: 'S', at: serverTimestamp() }))
  await assertSucceeds(setDoc(doc(db, 'marketingLeads', 'own-new'), lead('sales-uid', { assignedTo: 'sales-uid', leadNumber: 9 })))
  await assertFails(setDoc(doc(db, 'marketingLeads', 'unassigned-new'), lead('sales-uid', { leadNumber: 10 })))
})

test('an enquiry link can only point at a lead made from that enquiry; notifications are server-written', async () => {
  const db = as('marketing-uid')
  const ok = writeBatch(db)
  ok.set(doc(db, 'marketingLeads', 'L2'), lead('marketing-uid', { enquiryId: 'e1', leadNumber: 2 }))
  ok.set(doc(db, 'marketingLeadLinks', 'e1'), { leadId: 'L2', at: serverTimestamp() })
  await assertSucceeds(ok.commit())
  await assertFails(setDoc(doc(db, 'marketingLeadLinks', 'e1'), { leadId: 'L2', at: serverTimestamp() }))
  const bad = writeBatch(db)
  bad.set(doc(db, 'marketingLeads', 'L3'), lead('marketing-uid', { enquiryId: 'other', leadNumber: 3 }))
  bad.set(doc(db, 'marketingLeadLinks', 'e9'), { leadId: 'L3', at: serverTimestamp() })
  await assertFails(bad.commit())
  await assertFails(setDoc(doc(as('sales-uid'), 'marketingLeadLinks', 'e5'), { leadId: 'L2', at: serverTimestamp() }))
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'marketingNotifications', 'n1'), { text: 'Follow up', readAt: null }))
  await assertFails(setDoc(doc(db, 'marketingNotifications', 'n2'), { text: 'x' }))
  await assertFails(updateDoc(doc(db, 'marketingNotifications', 'n1'), { text: 'changed' }))
  await assertSucceeds(updateDoc(doc(db, 'marketingNotifications', 'n1'), { readAt: serverTimestamp() }))
  await assertFails(getDoc(doc(as('viewer-uid'), 'marketingNotifications', 'n1')))
})

test('Meta ad campaigns and spend are readable by the team and viewers, and writable only by the server', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'marketingCampaigns', 'c1'), { name: 'Villa', state: 'READY', spec: { budgetInr: 2000 } })
    await setDoc(doc(ctx.firestore(), 'marketingMetaState', 'summary'), { capInr: 2000 })
  })
  for (const uid of ['admin-uid', 'marketing-uid', 'viewer-uid']) {
    const db = env.authenticatedContext(uid).firestore()
    await assertSucceeds(getDoc(doc(db, 'marketingCampaigns', 'c1')))
    await assertSucceeds(getDoc(doc(db, 'marketingMetaState', 'summary')))
  }
  await assertFails(getDoc(doc(env.authenticatedContext('sales-uid').firestore(), 'marketingCampaigns', 'c1')))
  const owner = env.authenticatedContext('admin-uid').firestore()
  // Not even a super admin can activate or re-budget a campaign from the browser.
  await assertFails(updateDoc(doc(owner, 'marketingCampaigns', 'c1'), { state: 'ACTIVE' }))
  await assertFails(setDoc(doc(owner, 'marketingCampaigns', 'c2'), { name: 'x' }))
  await assertFails(setDoc(doc(owner, 'marketingMetaState', 'summary'), { capInr: 99999 }))
  await assertFails(setDoc(doc(owner, 'marketingSettings', 'meta'), { adAccountId: 'act_1', pageId: '2' }))
})

test('AI ratings on leads are server-only; people can still edit the lead and its temperature', async () => {
  await seedLead('L9')
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'marketingLeads', 'L9'), { ai: { temperature: 'HOT', score: 80, reasons: ['Budget'] } }))
  const db = as('marketing-uid')
  const upd = (extra) => updateDoc(doc(db, 'marketingLeads', 'L9'), { updatedAt: serverTimestamp(), updatedBy: 'marketing-uid', ...extra })
  await assertSucceeds(upd({ temperature: 'COLD' }))
  await assertFails(upd({ ai: { temperature: 'COLD' } }))
  await assertFails(setDoc(doc(db, 'marketingLeads', 'L9', 'activities', 'x1'), { type: 'ai', text: 'fake', by: 'marketing-uid', byName: 'M', at: serverTimestamp() }))
})

test('assistant chats are private; ideas and reports are server-written drafts', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore()
    await setDoc(doc(f, 'marketingAssistantChats', 'chat1'), { uid: 'marketing-uid', title: 'Leads today' })
    await setDoc(doc(f, 'marketingAssistantChats', 'chat1', 'messages', 'm1'), { role: 'user', text: 'hi' })
    await setDoc(doc(f, 'marketingAssistantChats', 'chat1', 'private', 'history'), { messages: [] })
    await setDoc(doc(f, 'marketingIdeas', 'i1'), { title: 'Diwali greeting', status: 'suggested' })
    await setDoc(doc(f, 'marketingReports', 'r1'), { title: 'December', markdown: '#' })
  })
  const mine = as('marketing-uid')
  await assertSucceeds(getDoc(doc(mine, 'marketingAssistantChats', 'chat1')))
  await assertSucceeds(getDoc(doc(mine, 'marketingAssistantChats', 'chat1', 'messages', 'm1')))
  await assertFails(getDoc(doc(mine, 'marketingAssistantChats', 'chat1', 'private', 'history')))
  await assertFails(getDoc(doc(admin(), 'marketingAssistantChats', 'chat1')))
  await assertFails(getDoc(doc(admin(), 'marketingAssistantChats', 'chat1', 'messages', 'm1')))
  await assertFails(setDoc(doc(mine, 'marketingAssistantChats', 'chat2'), { uid: 'marketing-uid' }))
  await assertFails(setDoc(doc(mine, 'marketingAssistantChats', 'chat1', 'messages', 'm2'), { role: 'assistant', text: 'fake' }))
  for (const uid of ['admin-uid', 'marketing-uid', 'viewer-uid']) {
    await assertSucceeds(getDoc(doc(as(uid), 'marketingIdeas', 'i1')))
    await assertSucceeds(getDoc(doc(as(uid), 'marketingReports', 'r1')))
  }
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingIdeas', 'i1')))
  await assertFails(updateDoc(doc(admin(), 'marketingIdeas', 'i1'), { status: 'approved' }))
  await assertFails(setDoc(doc(admin(), 'marketingReports', 'r2'), { title: 'x' }))
  // Automatic lead rating can be switched off by an admin, with a valid value only.
  await assertSucceeds(setDoc(doc(as('site-admin-uid'), 'marketingSettings', 'assistant'), { autoQualify: false, updatedAt: serverTimestamp(), updatedBy: 'site-admin-uid' }))
  await assertFails(setDoc(doc(as('site-admin-uid'), 'marketingSettings', 'assistant'), { autoQualify: 'yes', updatedAt: serverTimestamp(), updatedBy: 'site-admin-uid' }))
  await assertFails(setDoc(doc(mine, 'marketingSettings', 'assistant'), { autoQualify: true, updatedAt: serverTimestamp(), updatedBy: 'marketing-uid' }))
})

test('the image library is read-only for the team and closed to sales', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'marketingImages', 'img1'), { kind: 'interior', status: 'saved', url: 'https://res.cloudinary.com/x/image/upload/a.jpg' })
  })
  for (const uid of ['admin-uid', 'marketing-uid', 'viewer-uid']) await assertSucceeds(getDoc(doc(as(uid), 'marketingImages', 'img1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingImages', 'img1')))
  await assertFails(updateDoc(doc(admin(), 'marketingImages', 'img1'), { status: 'discarded' }))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingImages', 'img2'), { kind: 'interior', status: 'saved' }))
  // The team can add their own photos and designed posts, stored on Cloudinary, at no cost.
  const up = (o = {}) => ({ source: 'upload', kind: 'interior', idea: 'Site photo, Kokapet villa', ratio: '4:5', status: 'saved',
    url: 'https://res.cloudinary.com/prds/image/upload/v1/site.jpg', branded: false, costInr: 0, uid: 'marketing-uid', createdAt: serverTimestamp(), ...o })
  await assertSucceeds(setDoc(doc(as('marketing-uid'), 'marketingImages', 'up1'), up()))
  await assertSucceeds(setDoc(doc(as('marketing-uid'), 'marketingImages', 'up2'), up({ source: 'design', branded: true, fromId: 'up1' })))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingImages', 'up3'), up({ source: 'ai' })))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingImages', 'up4'), up({ url: 'https://evil.example.com/a.jpg' })))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingImages', 'up5'), up({ costInr: 5 })))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingImages', 'up6'), up({ uid: 'someone-else' })))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingImages', 'up7'), up({ uid: 'viewer-uid' })))
  await assertFails(setDoc(doc(as('sales-uid'), 'marketingImages', 'up8'), up({ uid: 'sales-uid' })))
  await assertFails(updateDoc(doc(as('marketing-uid'), 'marketingImages', 'up1'), { idea: 'changed' }))
})

test('prompt builder favourites: the team saves and removes them; viewers read; sales cannot', async () => {
  const m = as('marketing-uid')
  const recipe = { target: 'image', space: 'interior', room: 'living', style: 'indo', palette: 'warm', materials: ['teak', 'kota'], decor: ['urli'],
    light: 'golden', opening: 'balcony', view: 'city', angle: 'corner', zoom: 'wide', mood: 'calm', people: 'none', occasion: 'none',
    move: 'push', pace: 'slow', alive: [], extra: '', home: 'apartment', storeys: 'g1', finish: 'premium', paletteText: '', furniture: ['lsofa'],
    ceiling: 'cove', focus: 'sharp', words: 'none', look: 'photo', avoid: ['clutter', 'tv', 'fans', 'ac', 'wires', 'cars', 'shadows', 'saturated'] }
  const fav = (o = {}) => ({ name: 'Kokapet living room', target: 'image', recipe, uid: 'marketing-uid', createdAt: serverTimestamp(), ...o })
  await assertSucceeds(setDoc(doc(m, 'marketingPromptFavourites', 'f1'), fav()))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingPromptFavourites', 'f1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingPromptFavourites', 'f1')))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingPromptFavourites', 'f2'), fav({ uid: 'viewer-uid' })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f3'), fav({ uid: 'someone-else' })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f4'), fav({ name: 'x'.repeat(41) })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f5'), fav({ target: 'video' })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f6'), fav({ recipe: { ...recipe, extra: 'x'.repeat(201) } })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f7'), fav({ recipe: { ...recipe, sneaky: 'yes' } })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f9'), fav({ recipe: { ...recipe, paletteText: 'x'.repeat(81) } })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f10'), fav({ recipe: { ...recipe, furniture: ['a', 'b', 'c', 'd', 'e'] } })))
  await assertFails(setDoc(doc(m, 'marketingPromptFavourites', 'f8'), fav({ costInr: 0 })))
  await assertFails(updateDoc(doc(m, 'marketingPromptFavourites', 'f1'), { name: 'Renamed' }))
  await assertFails(deleteDoc(doc(as('viewer-uid'), 'marketingPromptFavourites', 'f1')))
  await assertSucceeds(deleteDoc(doc(m, 'marketingPromptFavourites', 'f1')))
})

test('social posts: the team writes drafts; approval and publishing are server-only', async () => {
  const m = as('marketing-uid')
  const draft = (o = {}) => ({ title: 'Villa at dusk', caption: 'Light and stone.', hashtags: ['hyderabad'], platforms: ['facebook', 'instagram'],
    imageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/a.jpg', imageId: 'img1', ratio: '4:5', kind: 'exterior', festival: '',
    scheduledFor: null, status: 'draft', createdBy: 'marketing-uid', createdAt: serverTimestamp(), updatedBy: 'marketing-uid', updatedAt: serverTimestamp(), ...o })
  await assertSucceeds(setDoc(doc(m, 'marketingPosts', 'p1'), draft()))
  await assertSucceeds(updateDoc(doc(m, 'marketingPosts', 'p1'), { status: 'review', caption: 'Better.', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(updateDoc(doc(m, 'marketingPosts', 'p1'), { status: 'scheduled', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(updateDoc(doc(admin(), 'marketingPosts', 'p1'), { status: 'published', updatedBy: 'admin-uid', updatedAt: serverTimestamp() }))
  await assertFails(setDoc(doc(m, 'marketingPosts', 'p2'), draft({ status: 'scheduled' })))
  await assertFails(setDoc(doc(m, 'marketingPosts', 'p3'), draft({ imageUrl: 'https://evil.example.com/a.jpg' })))
  await assertFails(setDoc(doc(m, 'marketingPosts', 'p4'), draft({ platforms: ['twitter'] })))
  await assertFails(setDoc(doc(m, 'marketingPosts', 'p5'), draft({ results: { facebook: { id: 'x' } } })))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingPosts', 'p6'), draft({ createdBy: 'viewer-uid', updatedBy: 'viewer-uid' })))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingPosts', 'p1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingPosts', 'p1')))
  // Once approved (server), the team can no longer edit or delete it.
  await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), 'marketingPosts', 'p1'), { status: 'scheduled' }) })
  await assertFails(updateDoc(doc(m, 'marketingPosts', 'p1'), { caption: 'Sneaky', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(deleteDoc(doc(m, 'marketingPosts', 'p1')))
  // Studio events on the calendar.
  await assertSucceeds(setDoc(doc(m, 'marketingCalendarEvents', 'e1'), { title: 'Studio anniversary', date: '2027-03-01', note: '', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(setDoc(doc(m, 'marketingCalendarEvents', 'e2'), { title: 'Bad date', date: 'March 1', note: '', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingCalendarEvents', 'e3'), { title: 'x', date: '2027-03-01', note: '', updatedBy: 'viewer-uid', updatedAt: serverTimestamp() }))
})

test('reels: the team writes the script; clips, voice, video, cost and status are server-only', async () => {
  const m = as('marketing-uid')
  const reel = (o = {}) => ({ title: 'Kokapet villa', brief: 'A walk through a finished villa', language: 'te-IN', speaker: 'priya',
    scenes: [{ visual: 'Dusk facade', onScreenText: 'Home', voiceover: 'Welcome home.', imageUrl: '' }], caption: '', hashtags: [], musicUrl: '',
    status: 'draft', uid: 'marketing-uid', createdAt: serverTimestamp(), updatedBy: 'marketing-uid', updatedAt: serverTimestamp(), ...o })
  const edit = (o) => ({ ...o, updatedBy: 'marketing-uid', updatedAt: serverTimestamp() })
  await assertSucceeds(setDoc(doc(m, 'marketingReels', 'r1'), reel()))
  await assertSucceeds(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ title: 'Villa reel', musicUrl: 'https://res.cloudinary.com/prds/video/upload/v1/track.mp3' })))
  await assertFails(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ videoUrl: 'https://res.cloudinary.com/prds/video/upload/v1/r.mp4' })))
  await assertFails(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ clips: { 0: { status: 'done', url: 'x' } } })))
  await assertFails(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ status: 'ready' })))
  await assertFails(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ costInr: 0 })))
  await assertFails(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ musicUrl: 'https://evil.example.com/a.mp3' })))
  await assertFails(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ speaker: 'robot' })))
  await assertFails(setDoc(doc(m, 'marketingReels', 'r2'), reel({ status: 'ready' })))
  await assertFails(setDoc(doc(m, 'marketingReels', 'r3'), reel({ uid: 'someone-else' })))
  await assertFails(setDoc(doc(m, 'marketingReels', 'r4'), reel({ busy: false })))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingReels', 'r5'), reel({ uid: 'viewer-uid', updatedBy: 'viewer-uid' })))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingReels', 'r1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingReels', 'r1')))
  // While a paid clip is running the reel cannot be deleted; while assembling it cannot be edited.
  await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), 'marketingReels', 'r1'), { busy: true, status: 'assembling' }) })
  await assertFails(deleteDoc(doc(m, 'marketingReels', 'r1')))
  await assertFails(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ title: 'x' })))
  await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), 'marketingReels', 'r1'), { busy: false, status: 'ready' }) })
  await assertSucceeds(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ title: 'x' })))
  // Photo reels: a free camera-move scene is just part of the script.
  await assertSucceeds(updateDoc(doc(m, 'marketingReels', 'r1'), edit({ scenes: [{ visual: 'Drone rise', onScreenText: '', voiceover: '', imageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/a.jpg', motion: 'still', move: 'rise' }] })))
  await assertSucceeds(deleteDoc(doc(m, 'marketingReels', 'r1')))
})

test('music shelf: the team adds Cloudinary tracks; viewers read; nobody edits', async () => {
  const m = as('marketing-uid')
  const track = (o = {}) => ({ title: 'Calm piano', url: 'https://res.cloudinary.com/prds/video/upload/v1/calm.mp3', uid: 'marketing-uid', createdAt: serverTimestamp(), ...o })
  await assertSucceeds(setDoc(doc(m, 'marketingMusic', 't1'), track()))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingMusic', 't1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingMusic', 't1')))
  await assertFails(setDoc(doc(m, 'marketingMusic', 't2'), track({ url: 'https://evil.example.com/a.mp3' })))
  await assertFails(setDoc(doc(m, 'marketingMusic', 't3'), track({ uid: 'someone-else' })))
  await assertFails(setDoc(doc(m, 'marketingMusic', 't4'), track({ extra: 1 })))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingMusic', 't5'), track({ uid: 'viewer-uid' })))
  await assertFails(updateDoc(doc(m, 'marketingMusic', 't1'), { title: 'Renamed' }))
  await assertSucceeds(deleteDoc(doc(m, 'marketingMusic', 't1')))
})

test('clip library: server-made only; the team can rename, admins can remove finished clips', async () => {
  const m = as('marketing-uid')
  const clip = { status: 'done', label: 'Teak living room', url: 'https://res.cloudinary.com/prds/video/upload/v1/c.mp4', visual: 'Teak living room', imageUrl: '', costInr: 40, source: 'library' }
  await assertFails(setDoc(doc(m, 'marketingClips', 'c0'), clip))
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'marketingClips', 'c1'), clip)
    await setDoc(doc(ctx.firestore(), 'marketingClips', 'c2'), { ...clip, status: 'running' })
  })
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingClips', 'c1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingClips', 'c1')))
  await assertSucceeds(updateDoc(doc(m, 'marketingClips', 'c1'), { label: 'Living room push-in' }))
  await assertFails(updateDoc(doc(m, 'marketingClips', 'c1'), { costInr: 0 }))
  await assertFails(updateDoc(doc(m, 'marketingClips', 'c1'), { url: 'https://evil.example.com/x.mp4' }))
  await assertFails(updateDoc(doc(as('viewer-uid'), 'marketingClips', 'c1'), { label: 'x' }))
  await assertFails(deleteDoc(doc(m, 'marketingClips', 'c1')))
  await assertFails(deleteDoc(doc(admin(), 'marketingClips', 'c2')), 'a clip still being made cannot be removed')
  await assertSucceeds(deleteDoc(doc(admin(), 'marketingClips', 'c1')))
})

test('AI presenter: presenters and talking videos are server-only; admins remove finished videos', async () => {
  const m = as('marketing-uid')
  const talk = { status: 'done', title: 'Studio intro', url: 'https://res.cloudinary.com/prds/video/upload/v1/t.mp4', costInr: 111.6 }
  await assertFails(setDoc(doc(m, 'marketingPresenters', 'p0'), { name: 'Priya', imageUrl: 'https://res.cloudinary.com/prds/image/upload/p.png' }))
  await assertFails(setDoc(doc(m, 'marketingTalks', 't0'), talk))
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'marketingPresenters', 'p1'), { name: 'Priya' })
    await setDoc(doc(ctx.firestore(), 'marketingTalks', 't1'), talk)
    await setDoc(doc(ctx.firestore(), 'marketingTalks', 't2'), { ...talk, status: 'running' })
  })
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingPresenters', 'p1')))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingTalks', 't1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingTalks', 't1')))
  await assertFails(updateDoc(doc(m, 'marketingTalks', 't1'), { costInr: 0 }))
  await assertFails(updateDoc(doc(m, 'marketingPresenters', 'p1'), { name: 'X' }))
  await assertFails(deleteDoc(doc(m, 'marketingTalks', 't1')))
  await assertFails(deleteDoc(doc(admin(), 'marketingTalks', 't2')), 'a video still being made cannot be removed')
  await assertSucceeds(deleteDoc(doc(admin(), 'marketingTalks', 't1')))
  // The team can save its own presenter portrait to the image library.
  await assertSucceeds(setDoc(doc(m, 'marketingImages', 'pp1'), { source: 'upload', kind: 'presenter', idea: 'Presenter', ratio: '9:16', status: 'saved',
    url: 'https://res.cloudinary.com/prds/image/upload/v1/p.png', branded: false, costInr: 0, uid: 'marketing-uid', createdAt: serverTimestamp() }))
})

test('credit alerts: balances and alerts are server-only; admins register their own push token', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'marketingCredits', 'kling'), { level: 'low', remaining: 10 })
    await setDoc(doc(ctx.firestore(), 'marketingAlerts', 'a1'), { credit: 'kling', level: 'low' })
  })
  await assertSucceeds(getDoc(doc(admin(), 'marketingCredits', 'kling')))
  await assertSucceeds(getDoc(doc(admin(), 'marketingAlerts', 'a1')))
  await assertFails(getDoc(doc(as('marketing-uid'), 'marketingCredits', 'kling')))
  await assertFails(setDoc(doc(admin(), 'marketingCredits', 'kling'), { level: 'ok' }))
  await assertFails(setDoc(doc(admin(), 'marketingAlerts', 'a2'), { level: 'ok' }))
  const tok = { token: 'f'.repeat(140), uid: 'admin-uid', device: 'Chrome on Android', createdAt: serverTimestamp() }
  await assertSucceeds(setDoc(doc(admin(), 'marketingPushTokens', 't1'), tok))
  await assertFails(getDoc(doc(admin(), 'marketingPushTokens', 't1')), 'tokens are not readable from browsers')
  await assertFails(setDoc(doc(admin(), 'marketingPushTokens', 't2'), { ...tok, uid: 'someone-else' }))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingPushTokens', 't3'), { ...tok, uid: 'marketing-uid' }))
  await assertFails(setDoc(doc(admin(), 'marketingPushTokens', 't4'), { ...tok, extra: 1 }))
  await assertSucceeds(deleteDoc(doc(admin(), 'marketingPushTokens', 't1')))
})

test('WhatsApp: contacts by the team only; conversations, templates and sending are server-only', async () => {
  const m = as('marketing-uid')
  const c = (o = {}) => ({ name: 'Ravi Kumar', phone: '+91 98480 12345', waId: '919848012345', tags: ['client'], optIn: true, optInNote: 'Agreed at site visit',
    source: 'import', createdAt: serverTimestamp(), createdBy: 'marketing-uid', updatedAt: serverTimestamp(), updatedBy: 'marketing-uid', ...o })
  await assertSucceeds(setDoc(doc(m, 'marketingContacts', '919848012345'), c()))
  await assertFails(setDoc(doc(m, 'marketingContacts', '919848000000'), c()), 'waId must match the document id')
  await assertFails(setDoc(doc(m, 'marketingContacts', 'abc'), c({ waId: 'abc' })))
  await assertFails(setDoc(doc(m, 'marketingContacts', '919848012346'), c({ waId: '919848012346', optedOut: false })))
  await assertFails(setDoc(doc(as('viewer-uid'), 'marketingContacts', '919848012347'), c({ waId: '919848012347', updatedBy: 'viewer-uid' })))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingContacts', '919848012345')))
  await assertFails(getDoc(doc(as('viewer-uid'), 'marketingContacts', '919848012345')))
  await assertFails(setDoc(doc(m, 'marketingWaThreads', '919848012345'), { lastText: 'x' }))
  await assertFails(setDoc(doc(m, 'marketingWaThreads', '919848012345', 'messages', 'x'), { text: 'x' }))
  await assertFails(setDoc(doc(admin(), 'marketingWaTemplates', 'a__en'), { status: 'APPROVED' }))
  await assertFails(deleteDoc(doc(admin(), 'marketingWaOptOuts', '919848012345')))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'whatsapp'), { autoAck: { enabled: true } }))
  await assertSucceeds(getDoc(doc(m, 'marketingWaThreads', '919848012345')))
  const b = (o = {}) => ({ title: 'Sankranti 2027', template: 'prds_festival_greeting', language: 'en', params: ['{name}', 'Sankranti'], headerImageUrl: '',
    tags: ['client'], festival: 'Sankranti', status: 'draft', createdBy: 'marketing-uid', createdAt: serverTimestamp(), updatedBy: 'marketing-uid', updatedAt: serverTimestamp(), ...o })
  await assertSucceeds(setDoc(doc(m, 'marketingWaBroadcasts', 'b1'), b()))
  await assertSucceeds(updateDoc(doc(m, 'marketingWaBroadcasts', 'b1'), { status: 'review', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(updateDoc(doc(m, 'marketingWaBroadcasts', 'b1'), { status: 'sending', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(setDoc(doc(m, 'marketingWaBroadcasts', 'b2'), b({ status: 'sent' })))
  await assertFails(setDoc(doc(m, 'marketingWaBroadcasts', 'b3'), b({ headerImageUrl: 'https://evil.example.com/x.jpg' })))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingWaBroadcasts', 'b1')))
  await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), 'marketingWaBroadcasts', 'b1'), { status: 'sent' }) })
  await assertFails(updateDoc(doc(m, 'marketingWaBroadcasts', 'b1'), { title: 'x', updatedBy: 'marketing-uid', updatedAt: serverTimestamp() }))
  await assertFails(deleteDoc(doc(m, 'marketingWaBroadcasts', 'b1')))
})

test('Analytics and automation: job runs, report and automation settings are server-only', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'marketingJobRuns', 'leadsPoll'), { ok: true, lastRunAt: 1 })
    await setDoc(doc(ctx.firestore(), 'marketingReports', 'r1'), { title: 'Weekly', status: 'ready' })
  })
  await assertSucceeds(getDoc(doc(admin(), 'marketingJobRuns', 'leadsPoll')))
  await assertFails(getDoc(doc(as('marketing-uid'), 'marketingJobRuns', 'leadsPoll')))
  await assertFails(setDoc(doc(admin(), 'marketingJobRuns', 'leadsPoll'), { ok: false }))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'automation'), { metaGuard: false }))
  await assertFails(setDoc(doc(admin(), 'marketingSettings', 'analytics'), { ga4PropertyId: '123456' }))
  await assertSucceeds(getDoc(doc(as('viewer-uid'), 'marketingReports', 'r1')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingReports', 'r1')))
  await assertFails(setDoc(doc(admin(), 'marketingReports', 'r2'), { title: 'Fake', status: 'ready' }))
})

test('content plan: readable by the team and viewers, written only by the server; reel posts need a Cloudinary video', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'marketingPlanItems', 'v1-01'), { title: 'Kitchen reel', status: 'planned', slot: 1 }))
  for (const uid of ['marketing-uid', 'viewer-uid']) await assertSucceeds(getDoc(doc(as(uid), 'marketingPlanItems', 'v1-01')))
  await assertSucceeds(getDoc(doc(admin(), 'marketingPlanItems', 'v1-01')))
  await assertFails(getDoc(doc(as('sales-uid'), 'marketingPlanItems', 'v1-01')))
  await assertFails(getDoc(doc(stranger(), 'marketingPlanItems', 'v1-01')))
  await assertFails(updateDoc(doc(admin(), 'marketingPlanItems', 'v1-01'), { status: 'ready' }))
  await assertFails(setDoc(doc(as('marketing-uid'), 'marketingPlanItems', 'x'), { title: 'Sneaky' }))
  const m = as('marketing-uid')
  const reel = (o = {}) => ({ title: 'Kitchen reel', caption: 'Teak and stone.', hashtags: [], platforms: ['facebook', 'instagram'],
    imageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/poster.jpg', imageId: '', ratio: '9:16', kind: 'interior', festival: '',
    scheduledFor: null, status: 'draft', createdBy: 'marketing-uid', createdAt: serverTimestamp(), updatedBy: 'marketing-uid', updatedAt: serverTimestamp(),
    mediaType: 'reel', videoUrl: 'https://res.cloudinary.com/prds/video/upload/v1/reel.mp4', trial: true, aiMade: true, planItemId: 'v1-01', ...o })
  await assertSucceeds(setDoc(doc(m, 'marketingPosts', 'r1'), reel()))
  await assertFails(setDoc(doc(m, 'marketingPosts', 'r2'), reel({ videoUrl: 'https://evil.example.com/r.mp4' })))
  await assertFails(setDoc(doc(m, 'marketingPosts', 'r3'), reel({ mediaType: 'story' })))
  await assertFails(setDoc(doc(m, 'marketingPosts', 'r4'), reel({ trial: 'yes' })))
})
