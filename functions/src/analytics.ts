// Phase 10: campaign analytics, reports and the automation centre.
// Analytics are counted on the server from the system's own records (leads, cost ledger, Meta Insights saved
// by the hourly sync, posts, reels, images, WhatsApp). Website visits come from Google Analytics 4 only when
// a property is connected and a test has passed; otherwise they are reported as "not connected", never as 0.
import './init.js'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { logger } from 'firebase-functions'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import type { Role } from './config.js'
import { claudeKey, paidCall } from './assistant.js'
import { QUALIFY_MODEL } from './assistantCore.js'
import { loadAutomation, recordRun } from './jobs.js'
import {
  JOBS, REPORT_SCHEMA, REPORT_SYSTEM, cleanNarrative, compute, ga4Request, isPeriod, parseGa4, period, reportCsv, reportMarkdown, reportsDue,
  type Analytics, type Ga4, type Input, type PeriodId,
} from './analyticsCore.js'

const ALL: Role[] = ['super_admin', 'admin', 'marketing', 'sales', 'viewer']
const TEAM: Role[] = ['super_admin', 'admin', 'marketing']
const ADMINS: Role[] = ['super_admin', 'admin']
/** Reserved against the Claude limit for one report; the real (smaller) cost is recorded afterwards. */
const RESERVE_REPORT_INR = 2
const db = () => getFirestore()
const ms = (v: unknown): number | null => (v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : null)

/* ---------------- Data ---------------- */

async function loadInput(p: ReturnType<typeof period>): Promise<Input> {
  const since = Timestamp.fromMillis(Math.min(p.from, p.prevFrom))
  const [leads, campaigns, ledger, posts, reels, images, threads, broadcasts] = await Promise.all([
    db().collection('marketingLeads').where('createdAt', '>=', since).limit(5000).get(),
    db().collection('marketingCampaigns').limit(500).get(),
    db().collection('marketingCostLedger').where('month', 'in', p.months.slice(0, 30)).get(),
    db().collection('marketingPosts').where('status', '==', 'published').limit(2000).get(),
    db().collection('marketingReels').where('status', '==', 'ready').limit(1000).get(),
    db().collection('marketingImages').where('createdAt', '>=', Timestamp.fromMillis(p.from)).limit(3000).get(),
    db().collection('marketingWaThreads').where('lastInboundAt', '>=', p.from).limit(3000).get(),
    db().collection('marketingWaBroadcasts').where('status', '==', 'sent').limit(500).get(),
  ])
  return {
    leads: leads.docs.map((d) => ({ source: String(d.get('source') ?? 'website'), status: String(d.get('status') ?? 'NEW'), createdAt: ms(d.get('createdAt')) ?? 0, temperature: d.get('temperature') ?? null })),
    campaigns: campaigns.docs.map((d) => ({ name: String(d.get('name') ?? d.id), state: String(d.get('state') ?? ''), insights: d.get('insights') ?? null })),
    ledger: ledger.docs.map((d) => ({ provider: String(d.get('provider')), amountInr: Number(d.get('amountInr')) || 0, month: String(d.get('month')), status: String(d.get('status')) })),
    posts: posts.docs.map((d) => ({ status: 'published', publishedAt: ms(d.get('publishedAt')), platforms: Array.isArray(d.get('platforms')) ? d.get('platforms') : [] })),
    reels: reels.docs.map((d) => ({ status: 'ready', assembledAt: ms(d.get('assembledAt')) })),
    images: images.docs.map((d) => ({ createdAt: ms(d.get('createdAt')) ?? 0, source: String(d.get('source') ?? ''), status: String(d.get('status') ?? '') })),
    threads: threads.docs.map((d) => ({ lastInboundAt: ms(d.get('lastInboundAt')) })),
    broadcasts: broadcasts.docs.map((d) => ({ status: 'sent', sentAt: ms(d.get('sentAt')), sentCount: Number(d.get('sentCount')) || 0, costInr: Number(d.get('costInr')) || 0 })),
  }
}

/* ---------------- Google Analytics 4 ---------------- */

async function gaToken(): Promise<string> {
  // The functions' own service account; the studio adds it as a Viewer on the GA4 property. No key file is stored.
  const url = process.env.GA4_TOKEN_URL || 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/analytics.readonly'
  const r = await fetch(url, { headers: { 'Metadata-Flavor': 'Google' } })
  if (!r.ok) throw new Error(`Could not get a Google access token (${r.status}).`)
  const j = (await r.json()) as { access_token?: string }
  if (!j.access_token) throw new Error('Google did not return an access token.')
  return j.access_token
}

async function propertyId(): Promise<string | null> {
  const id = String((await db().doc('marketingSettings/analytics').get()).get('ga4PropertyId') ?? '')
  return /^\d{5,15}$/.test(id) ? id : null
}

async function runGa4(id: string, p: { from: number; to: number }): Promise<Ga4> {
  const base = process.env.GA4_API_BASE || 'https://analyticsdata.googleapis.com'
  const r = await fetch(`${base}/v1beta/properties/${id}:batchRunReports`, {
    method: 'POST', headers: { Authorization: `Bearer ${await gaToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: ga4Request(p) }),
  })
  const j = (await r.json().catch(() => ({}))) as { reports?: { rows?: [] }[]; error?: { message?: string; status?: string } }
  if (!r.ok) {
    if (r.status === 403) throw new Error('Google Analytics refused access. Add the server account as a Viewer on the property (see the setup guide).')
    throw new Error(`Google Analytics: ${j.error?.message ?? `error ${r.status}`}`.slice(0, 300))
  }
  return parseGa4(j.reports ?? [])
}

/** GA4 figures, only when connected and tested. Errors are returned as text so analytics still load. */
async function ga4For(p: { from: number; to: number }): Promise<{ ga4: Ga4 | null; ga4Status: string }> {
  const id = await propertyId()
  if (!id) return { ga4: null, ga4Status: 'Google Analytics is not connected yet.' }
  const integ = await db().doc('marketingIntegrations/googleAnalytics').get()
  if (integ.get('status') !== 'connected') return { ga4: null, ga4Status: 'Google Analytics has not passed its connection test yet.' }
  try {
    return { ga4: await runGa4(id, p), ga4Status: 'ok' }
  } catch (e) {
    return { ga4: null, ga4Status: (e as Error).message }
  }
}

export async function analyticsFor(id: PeriodId, now = Date.now()) {
  const p = period(id, now)
  const [input, ga] = await Promise.all([loadInput(p), ga4For(p)])
  const integ = await db().doc('marketingIntegrations/facebookAds').get()
  return { ...compute(input, p), ga4: ga.ga4, ga4Status: ga.ga4Status, metaConnected: integ.get('status') === 'connected', generatedAt: now }
}

export const marketingAnalytics = onCall(async (request) => {
  await requireRole(request, ALL)
  const id = (request.data as { period?: unknown })?.period
  if (!isPeriod(id)) throw new HttpsError('invalid-argument', 'Unknown period.')
  return analyticsFor(id)
})

export const marketingGa4SaveSettings = onCall(async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const id = String((request.data as { propertyId?: unknown })?.propertyId ?? '').trim().replace(/^properties\//, '')
  if (id && !/^\d{5,15}$/.test(id)) throw new HttpsError('invalid-argument', 'The GA4 property ID is a number, such as 412345678. It is under Admin, Property details.')
  await db().doc('marketingSettings/analytics').set({ ga4PropertyId: id, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid }, { merge: true })
  // A new property must pass a fresh test before figures are shown.
  await db().doc('marketingIntegrations/googleAnalytics').set({ status: 'not_connected', lastError: id ? 'Not tested yet.' : null, account: null }, { merge: true })
  await audit('analytics.settings', { ga4PropertyId: id }, uid)
  return { ok: true }
})

export async function testGa4(): Promise<{ ok: boolean; message: string }> {
  const ref = db().doc('marketingIntegrations/googleAnalytics')
  const id = await propertyId()
  if (!id) {
    await ref.set({ status: 'not_connected', lastError: 'No GA4 property ID saved.', lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
    return { ok: false, message: 'Save the GA4 property ID first.' }
  }
  try {
    const p = period('last-7-days')
    const g = await runGa4(id, p)
    const message = `Connected. Last 7 days: ${g.sessions} visits from ${g.users} visitors.`
    await ref.set({ status: 'connected', account: `GA4 property ${id}`, lastError: null, lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
    return { ok: true, message }
  } catch (e) {
    const message = (e as Error).message
    await ref.set({ status: 'error', lastError: message, lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
    return { ok: false, message }
  }
}

export const marketingGa4Test = onCall(async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const r = await testGa4()
  await audit('integration.test', { id: 'googleAnalytics', ok: r.ok, message: r.message }, uid)
  return r
})

/* ---------------- Reports ---------------- */

const TITLES: Record<PeriodId, string> = {
  'this-month': 'Marketing report: this month so far', 'last-month': 'Monthly marketing report', 'last-3-months': 'Marketing report: last 3 months',
  'this-year': 'Marketing report: this year so far', 'last-7-days': 'Weekly marketing report',
}

function forModel(a: Analytics & { ga4: Ga4 | null; ga4Status: string; metaConnected: boolean }) {
  const { leads, spend, campaigns, content } = a
  return {
    period: a.period.label, leads: { ...leads, daily: undefined }, spend, campaigns, content,
    adInsights: a.metaConnected ? 'connected' : null,
    website: a.ga4 ?? null,
  }
}

export async function generateReport(id: PeriodId, by: { uid: string; source: 'manual' | 'auto' }, now = Date.now()) {
  const a = await analyticsFor(id, now)
  const { res, cost } = await paidCall({
    model: QUALIFY_MODEL,
    max_tokens: 2000,
    system: REPORT_SYSTEM,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: REPORT_SCHEMA as unknown as Record<string, unknown> } },
    messages: [{ role: 'user', content: `Figures for ${a.period.label} (amounts in Indian rupees):\n${JSON.stringify(forModel(a))}` }],
  }, RESERVE_REPORT_INR, { uid: by.uid, purpose: `report ${id}` })
  const text = res.content.find((b) => b.type === 'text')
  let parsed: unknown = null
  try { parsed = text && text.type === 'text' ? JSON.parse(text.text) : null } catch { parsed = null }
  const n = cleanNarrative(parsed)
  if (!n) throw new HttpsError('internal', 'The report summary could not be read. Nothing was saved.')
  const day = (t: number) => new Date(t + 330 * 60000).toISOString().slice(0, 10)
  const title = `${TITLES[id]} (${day(a.period.from)} to ${day(Math.max(a.period.from, a.period.to - 1))})`
  const ref = await db().collection('marketingReports').add({
    title, period: a.period.label, periodId: id, from: a.period.from, to: a.period.to,
    markdown: reportMarkdown(title, a, n, a.ga4).slice(0, 30000), csv: reportCsv(a).slice(0, 20000), narrative: n,
    metrics: { leads: { ...a.leads, daily: null }, spend: a.spend, content: a.content, ga4: a.ga4 },
    status: 'ready', source: by.source, createdBy: by.uid, costInr: cost, createdAt: FieldValue.serverTimestamp(),
  })
  return { id: ref.id, title, costInr: cost }
}

export const marketingReportGenerate = onCall({ secrets: [claudeKey], timeoutSeconds: 120 }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const id = (request.data as { period?: unknown })?.period
  if (!isPeriod(id)) throw new HttpsError('invalid-argument', 'Unknown period.')
  const r = await generateReport(id, { uid, source: 'manual' })
  await audit('report.generate', { period: id, reportId: r.id, costInr: r.costInr }, uid)
  return r
})

/** Called from the 9 am scheduler: weekly report on Mondays, monthly on the 1st, each only if switched on. */
export async function autoReports(now = Date.now()): Promise<string[]> {
  const due = reportsDue(now)
  if (!due.length) return []
  const on = await loadAutomation()
  const made: string[] = []
  for (const kind of due) {
    const job = kind === 'weekly' ? 'weeklyReport' : 'monthlyReport'
    if (!on[job]) continue
    try {
      const r = await generateReport(kind === 'weekly' ? 'last-7-days' : 'last-month', { uid: 'system', source: 'auto' }, now)
      made.push(r.id)
      await recordRun(job, true, `Saved "${r.title}" (₹${r.costInr.toFixed(2)}).`)
    } catch (e) {
      logger.warn('auto report failed', kind, (e as Error).message)
      await recordRun(job, false, 'Report not made.', (e as Error).message)
    }
  }
  return made
}

/* ---------------- Automation centre ---------------- */

export const marketingAutomationStatus = onCall(async (request) => {
  await requireRole(request, ADMINS)
  const [on, runs] = await Promise.all([loadAutomation(), db().collection('marketingJobRuns').get()])
  const r = Object.fromEntries(runs.docs.map((d) => [d.id, d.data()]))
  return JOBS.map((j) => ({ ...j, on: on[j.id], run: r[j.id] ?? null }))
})

export const marketingAutomationSave = onCall(async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const d = (request.data ?? {}) as { id?: unknown; on?: unknown }
  const job = JOBS.find((j) => j.id === d.id)
  if (!job || typeof d.on !== 'boolean') throw new HttpsError('invalid-argument', 'Unknown job or value.')
  if (job.locked) throw new HttpsError('failed-precondition', `"${job.label}" is a safety job and always stays on.`)
  const on = d.on
  const stamp = { updatedAt: FieldValue.serverTimestamp(), updatedBy: uid }
  if (job.id === 'autoQualify') await db().doc('marketingSettings/assistant').set({ autoQualify: on, ...stamp })
  else if (job.id === 'waThanks' || job.id === 'waAutoAck') {
    const ref = db().doc('marketingSettings/whatsapp')
    const cur = (await ref.get()).data() ?? {}
    const key = job.id === 'waThanks' ? 'enquiryThanks' : 'autoAck'
    if (on && job.id === 'waThanks' && !cur.phoneNumberId) throw new HttpsError('failed-precondition', 'Connect WhatsApp first (WhatsApp, Templates & settings).')
    await ref.set({ [key]: { ...(cur[key] ?? {}), enabled: on }, ...stamp }, { merge: true })
  } else await db().doc('marketingSettings/automation').set({ [job.id]: on, ...stamp }, { merge: true })
  await audit('automation.set', { job: job.id, on }, uid)
  return { ok: true }
})
