// Phase 4: Facebook and Instagram ads through the official Meta Marketing API.
// Rules this file enforces on the server (the browser cannot get round them):
//  - everything is created on Meta PAUSED; only a super admin can activate, and only inside the monthly ad budget;
//  - budgets are never raised automatically; the hourly guard pauses every live campaign when the month's spend
//    reaches the limit;
//  - the Meta token and app secret live in Secret Manager and never reach the browser.
import './init.js'
import { createHmac } from 'node:crypto'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/https'
import { onSchedule } from 'firebase-functions/scheduler'
import { klingKey } from './reels.js'
import { defineSecret } from 'firebase-functions/params'
import { logger } from 'firebase-functions'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { loadBudgets, monthKeyIst } from './budget.js'
import { findDuplicate, nextNumber } from './leads.js'
import { leadCode } from './leadsCore.js'
import { jobOn, recordRun } from './jobs.js'
import {
  GRAPH_VERSION, LIVE_STATUSES, adPayload, adSetPayload, campaignPayload, canActivate, creativePayload, fromMinor, guardAction,
  isCloudinaryVideo, leadFormPayload, targetingPart, TARGET_KINDS, type TargetKind, leadFromMeta, parseInsights, validateSpec, type CampaignSpec, type MetaIds, type MetaLead,
} from './metaCore.js'

const TOKEN = defineSecret('META_SYSTEM_USER_TOKEN')
const APP_SECRET = defineSecret('META_APP_SECRET')
export const secrets = [TOKEN, APP_SECRET]
export const appSecret = () => APP_SECRET.value()

const TEAM = ['super_admin', 'admin', 'marketing'] as const
const db = () => getFirestore()

/* ---------------- Graph API ---------------- */

export class MetaError extends Error {
  constructor(message: string, readonly code?: number) { super(message) }
}

export function graphBase(): string {
  // Tests point this at a fake Meta server. In production it is always the real Graph API.
  return (process.env.META_GRAPH_BASE || 'https://graph.facebook.com').replace(/\/$/, '')
}

export function token(): string {
  const t = TOKEN.value()
  if (!t) throw new HttpsError('failed-precondition', 'The Meta access token has not been stored on the server yet. See docs/MARKETING-SETUP.md.')
  return t
}

export async function graph<T = Record<string, unknown>>(method: 'GET' | 'POST' | 'DELETE', path: string, params: Record<string, unknown> = {}, accessToken = token()): Promise<T> {
  const all: Record<string, string> = { access_token: accessToken }
  const secret = APP_SECRET.value()
  if (secret) all.appsecret_proof = createHmac('sha256', secret).update(accessToken).digest('hex')
  for (const [k, v] of Object.entries(params)) if (v !== undefined) all[k] = typeof v === 'string' ? v : JSON.stringify(v)
  const url = `${graphBase()}/${GRAPH_VERSION}/${path.replace(/^\//, '')}`
  const body = new URLSearchParams(all)
  const res = method === 'GET' ? await fetch(`${url}?${body}`) : await fetch(url, { method, body })
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; error_user_msg?: string; code?: number } }
  if (!res.ok || json.error) {
    const e = json.error ?? {}
    throw new MetaError(e.error_user_msg || e.message || `Meta returned HTTP ${res.status}.`, e.code)
  }
  return json as T
}

export async function pageToken(pageId: string): Promise<string> {
  const r = await graph<{ access_token?: string }>('GET', pageId, { fields: 'access_token' })
  if (!r.access_token) throw new MetaError('The system user cannot act for the Facebook Page. Give it access to the Page in Business Settings.')
  return r.access_token
}

/** Turns any failure into a message the Admin Panel can show. */
function fail(e: unknown): never {
  if (e instanceof HttpsError) throw e
  const msg = (e as Error)?.message || 'Unknown error.'
  logger.warn('Meta call failed', msg)
  throw new HttpsError('aborted', `Meta: ${msg}`)
}

/* ---------------- Settings ---------------- */

export async function loadIds(): Promise<MetaIds> {
  const s = (await db().doc('marketingSettings/meta').get()).data() ?? {}
  const ids = { adAccountId: String(s.adAccountId ?? ''), pageId: String(s.pageId ?? ''), instagramUserId: String(s.instagramUserId ?? '') }
  if (!ids.adAccountId || !ids.pageId) throw new HttpsError('failed-precondition', 'Enter the Meta ad account and Page IDs in Integrations & settings first.')
  return ids
}

export const marketingMetaSaveSettings = onCall(async (request) => {
  const { uid } = await requireRole(request, ['super_admin'])
  const d = (request.data ?? {}) as Record<string, unknown>
  const digits = (v: unknown) => String(v ?? '').replace(/^act_/, '').trim()
  const ad = digits(d.adAccountId)
  const page = digits(d.pageId)
  const ig = digits(d.instagramUserId)
  if (!/^\d{5,25}$/.test(ad)) throw new HttpsError('invalid-argument', 'The ad account ID should be a number like 575313325867816.')
  if (!/^\d{5,25}$/.test(page)) throw new HttpsError('invalid-argument', 'The Page ID should be a number.')
  if (ig && !/^\d{5,25}$/.test(ig)) throw new HttpsError('invalid-argument', 'The Instagram account ID should be a number.')
  const value = { adAccountId: `act_${ad}`, pageId: page, instagramUserId: ig, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid }
  await db().doc('marketingSettings/meta').set(value)
  await audit('meta.settings', { adAccountId: value.adAccountId, pageId: page, instagramUserId: ig }, uid)
  return { ok: true }
})

/* ---------------- Connection test ---------------- */

export const marketingMetaTest = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  const checks: { label: string; ok: boolean; detail: string }[] = []
  const note = async (id: string, ok: boolean, account: string | null, err: string | null) =>
    db().doc(`marketingIntegrations/${id}`).set({ status: ok ? 'connected' : 'error', account, lastError: err, lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
  try {
    const ids = await loadIds()
    const me = await graph<{ id: string; name: string }>('GET', 'me', { fields: 'id,name' })
    checks.push({ label: 'Access token', ok: true, detail: `Works for ${me.name}.` })
    const acct = await graph<Record<string, unknown>>('GET', ids.adAccountId, { fields: 'name,currency,account_status,disable_reason,amount_spent,spend_cap,timezone_name' })
    const active = Number(acct.account_status) === 1
    checks.push({ label: 'Ad account', ok: active, detail: `${acct.name} (${acct.currency}, ${acct.timezone_name})${active ? '' : `: not active (status ${acct.account_status})`}.` })
    const cap = Number(acct.spend_cap) ? fromMinor(acct.spend_cap) : null
    checks.push({ label: 'Account spending limit in Meta', ok: true, detail: cap ? `₹${cap} lifetime limit is set in Meta.` : 'None set in Meta. The Admin Panel still enforces the monthly limit.' })
    const pt = await pageToken(ids.pageId)
    const page = await graph<{ name: string }>('GET', ids.pageId, { fields: 'name' }, pt)
    checks.push({ label: 'Facebook Page', ok: true, detail: `${page.name}: the server can create lead forms and ads for it.` })
    const forms = await graph<{ data: unknown[] }>('GET', `${ids.pageId}/leadgen_forms`, { fields: 'id', limit: 100 }, pt)
    checks.push({ label: 'Lead forms', ok: true, detail: `${forms.data.length} found on the Page.` })
    if (ids.instagramUserId) {
      const ig = await graph<{ username?: string }>('GET', ids.instagramUserId, { fields: 'username' })
      checks.push({ label: 'Instagram account', ok: true, detail: `@${ig.username ?? 'unknown'} can be used in ads.` })
    }
    const allOk = checks.every((c) => c.ok)
    await note('metaBusiness', allOk, `${page.name} · ${acct.name}`, allOk ? null : 'See the failed check.')
    await note('facebookAds', active, `${acct.name} (${acct.currency})`, active ? null : 'Ad account is not active.')
    await audit('integration.test', { id: 'meta', ok: allOk }, uid)
    return { ok: allOk, checks }
  } catch (e) {
    const message = (e as Error).message
    checks.push({ label: 'Stopped', ok: false, detail: message })
    await note('metaBusiness', false, null, message)
    await note('facebookAds', false, null, message)
    await audit('integration.test', { id: 'meta', ok: false, message }, uid)
    return { ok: false, checks }
  }
})

/* ---------------- Sync, results and the budget guard ---------------- */

interface Row { id: string; name: string; status: string; effective_status: string; objective?: string; start_time?: string; stop_time?: string; created_time?: string }

/** Reads campaigns and results from Meta, stores them, and pauses everything if the month's limit is reached. */
export async function syncAll(by: string): Promise<Record<string, unknown>> {
  const ids = await loadIds()
  const month = monthKeyIst()
  const budgets = await loadBudgets()
  const capInr = Number(budgets.metaAdsMonthlyInr) || 0
  const [camps, adsets, life, monthRow] = await Promise.all([
    graph<{ data: Row[] }>('GET', `${ids.adAccountId}/campaigns`, { fields: 'id,name,status,effective_status,objective,start_time,stop_time,created_time', limit: 100 }),
    graph<{ data: { id: string; campaign_id: string; lifetime_budget?: string; daily_budget?: string; end_time?: string }[] }>('GET', `${ids.adAccountId}/adsets`, { fields: 'id,campaign_id,lifetime_budget,daily_budget,end_time', limit: 200 }),
    graph<{ data: Record<string, unknown>[] }>('GET', `${ids.adAccountId}/insights`, { level: 'campaign', date_preset: 'maximum', fields: 'campaign_id,spend,impressions,reach,clicks,actions', limit: 200 }),
    graph<{ data: Record<string, unknown>[] }>('GET', `${ids.adAccountId}/insights`, { date_preset: 'this_month', fields: 'spend,impressions,reach,clicks,actions' }),
  ])
  const monthStats = parseInsights(monthRow.data[0])
  const lifeBy = new Map(life.data.map((r) => [String(r.campaign_id), parseInsights(r)]))
  const budgetBy = new Map<string, number>()
  for (const a of adsets.data) budgetBy.set(a.campaign_id, (budgetBy.get(a.campaign_id) ?? 0) + fromMinor(a.lifetime_budget ?? 0))

  const ours = await db().collection('marketingCampaigns').where('meta.campaignId', '!=', null).get()
  const byMetaId = new Map(ours.docs.map((d) => [String(d.get('meta.campaignId')), d.ref]))
  const batch = db().batch()
  const live: { budgetInr: number; spentInr: number }[] = []
  for (const c of camps.data) {
    const stats = lifeBy.get(c.id) ?? parseInsights(undefined)
    const isLive = LIVE_STATUSES.includes(c.effective_status)
    if (isLive) live.push({ budgetInr: budgetBy.get(c.id) ?? 0, spentInr: stats.spendInr })
    const metaPart = { campaignId: c.id, status: c.status, effectiveStatus: c.effective_status, budgetInr: budgetBy.get(c.id) ?? null, syncedAt: Date.now() }
    const ref = byMetaId.get(c.id)
    if (ref) {
      const patch: FirebaseFirestore.DocumentData = { 'meta.status': c.status, 'meta.effectiveStatus': c.effective_status, 'meta.syncedAt': Date.now(), insights: stats, updatedAt: FieldValue.serverTimestamp() }
      if (c.status === 'ACTIVE') patch.state = 'ACTIVE'
      else if (c.status === 'ARCHIVED' || c.status === 'DELETED') patch.state = 'ARCHIVED'
      batch.update(ref, patch)
    } else {
      // Campaigns made in Ads Manager are shown read-only, so spend and results are complete.
      batch.set(db().doc(`marketingCampaigns/ext-${c.id}`), {
        external: true, name: c.name, objective: c.objective ?? null, state: c.status === 'ACTIVE' ? 'ACTIVE' : c.status === 'ARCHIVED' || c.status === 'DELETED' ? 'ARCHIVED' : 'PAUSED',
        meta: metaPart, insights: stats, startAt: c.start_time ? Date.parse(c.start_time) : null, endAt: c.stop_time ? Date.parse(c.stop_time) : null,
        createdAt: c.created_time ? Date.parse(c.created_time) : null, updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true })
    }
  }
  const committed = canActivate({ monthSpendInr: monthStats.spendInr, live }, 0, capInr).committedInr
  batch.set(db().doc('marketingMetaState/summary'), { month, monthStats, capInr, committedInr: committed, liveCount: live.length, syncedAt: Date.now(), syncedBy: by })
  // The cost ledger holds Meta's own figure for the month (not an estimate).
  batch.set(db().doc(`marketingCostLedger/metaAds-${month}`), { provider: 'metaAds', month, amountInr: monthStats.spendInr, status: 'settled', purpose: 'Meta ads spend this month (from Meta Insights)', uid: by, createdAt: FieldValue.serverTimestamp() })
  await batch.commit()

  const action = guardAction(monthStats.spendInr, capInr, Number(budgets.alertAtPercent) || 80)
  let paused = 0
  if (action === 'pause_all') {
    for (const c of camps.data.filter((x) => x.status === 'ACTIVE')) {
      await graph('POST', c.id, { status: 'PAUSED' })
      const ref = byMetaId.get(c.id)
      if (ref) await ref.update({ state: 'PAUSED', 'meta.status': 'PAUSED', pausedReason: 'Monthly ad budget reached.' })
      paused++
    }
    if (paused) await audit('meta.guard.paused', { month, spendInr: monthStats.spendInr, capInr, paused }, 'system')
  }
  if (action !== 'ok') {
    await db().doc(`marketingNotifications/adbudget-${month}-${action}`).set({
      kind: 'budget', text: action === 'pause_all'
        ? `Meta ads reached the monthly limit (₹${monthStats.spendInr} of ₹${capInr}). ${paused} live campaign(s) were paused.`
        : `Meta ads have spent ₹${monthStats.spendInr} of the ₹${capInr} monthly limit.`,
      at: FieldValue.serverTimestamp(), readAt: null,
    })
  }
  return { month, monthStats, capInr, committedInr: committed, liveCount: live.length, campaigns: camps.data.length, guard: action, paused }
}

export const marketingMetaSync = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, [...TEAM, 'viewer'])
  try { return await syncAll(uid) } catch (e) { fail(e) }
})

/** Every hour: fresh spend figures and the budget guard. */
export const marketingMetaGuard = onSchedule({ schedule: 'every 60 minutes', timeZone: 'Asia/Kolkata', retryCount: 0, secrets: [...secrets, klingKey], timeoutSeconds: 300 }, async () => {
  try {
    const r = await syncAll('system')
    logger.info('Meta guard', r)
    await recordRun('metaGuard', true, 'Ad figures refreshed and spending checked against the monthly limit.')
  } catch (e) {
    logger.warn('Meta guard could not run', (e as Error).message)
    await recordRun('metaGuard', false, 'Could not reach Meta.', (e as Error).message)
  }
  // Credit alerts ride on this hourly run, so no extra scheduler job is needed (the free tier allows three).
  try {
    const { checkCredits } = await import('./credits.js')
    const r = await checkCredits()
    const failed = Object.entries(r).filter(([, v]) => v !== 'checked')
    await recordRun('creditAlerts', failed.length === 0, failed.length ? `${failed.length} balance(s) could not be read.` : 'All balances checked.', failed.map(([k, v]) => `${k}: ${v}`).join('; ') || null)
  } catch (e) {
    await recordRun('creditAlerts', false, 'Balances not checked.', (e as Error).message)
  }
})

/* ---------------- Drafts ---------------- */

async function campaignDoc(id: unknown) {
  const ref = db().doc(`marketingCampaigns/${String(id ?? '').replace(/\//g, '')}`)
  const snap = await ref.get()
  if (!snap.exists || !String(id ?? '')) throw new HttpsError('not-found', 'Campaign not found.')
  if (snap.get('external')) throw new HttpsError('failed-precondition', 'This campaign was made in Meta Ads Manager. Change it there.')
  return { ref, data: snap.data() as Record<string, unknown> & { spec: CampaignSpec; state: string; meta?: Record<string, unknown> } }
}

export const marketingMetaSaveDraft = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: string; spec?: unknown }
  const { spec, problems } = validateSpec(d.spec)
  if (!spec.name) throw new HttpsError('invalid-argument', 'Give the campaign a name.')
  if (d.id) {
    const { ref, data } = await campaignDoc(d.id)
    if (data.state === 'ACTIVE') throw new HttpsError('failed-precondition', 'Pause the campaign before changing it.')
    if (data.state === 'ARCHIVED') throw new HttpsError('failed-precondition', 'This campaign is archived. Duplicate it to make a new one.')
    await ref.update({ spec, problems, name: spec.name, state: 'DRAFT', updatedAt: FieldValue.serverTimestamp(), updatedBy: uid })
    return { id: d.id, problems }
  }
  const ref = await db().collection('marketingCampaigns').add({
    spec, problems, name: spec.name, state: 'DRAFT', meta: { campaignId: null }, insights: null, external: false,
    createdAt: FieldValue.serverTimestamp(), createdBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid,
  })
  await audit('meta.draft.created', { id: ref.id, name: spec.name, budgetInr: spec.budgetInr }, uid)
  return { id: ref.id, problems }
})

export const marketingMetaDuplicate = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const { data } = await campaignDoc((request.data as { id?: string })?.id)
  const spec = { ...data.spec, name: `Copy of ${data.spec.name}`.slice(0, 200) }
  const ref = await db().collection('marketingCampaigns').add({
    spec, problems: validateSpec(spec).problems, name: spec.name, state: 'DRAFT', meta: { campaignId: null }, insights: null, external: false,
    createdAt: FieldValue.serverTimestamp(), createdBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid,
  })
  return { id: ref.id }
})

/* ---------------- Send to Meta (paused) ---------------- */

export const marketingMetaPush = onCall({ secrets, timeoutSeconds: 120 }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const { ref, data } = await campaignDoc((request.data as { id?: string })?.id)
  if (data.state === 'ACTIVE') throw new HttpsError('failed-precondition', 'Pause the campaign before sending changes.')
  const { spec, problems } = validateSpec(data.spec)
  if (problems.length) throw new HttpsError('invalid-argument', problems.join(' '))
  try {
    const ids = await loadIds()
    const meta = (data.meta ?? {}) as { campaignId?: string | null; adSetId?: string; ads?: { adId: string; creativeId: string }[] }
    let campaignId = meta.campaignId ?? null
    let adSetId = meta.adSetId ?? null
    if (!campaignId) {
      campaignId = (await graph<{ id: string }>('POST', `${ids.adAccountId}/campaigns`, campaignPayload(spec))).id
      await ref.update({ 'meta.campaignId': campaignId })
    } else {
      await graph('POST', campaignId, { name: spec.name, status: 'PAUSED' })
    }
    const adSet = adSetPayload(spec, campaignId, ids)
    if (!adSetId) {
      adSetId = (await graph<{ id: string }>('POST', `${ids.adAccountId}/adsets`, adSet)).id
      await ref.update({ 'meta.adSetId': adSetId })
    } else {
      const { campaign_id: _c, destination_type: _d, promoted_object: _p, optimization_goal: _o, billing_event: _b, ...changeable } = adSet
      void _c; void _d; void _p; void _o; void _b
      await graph('POST', adSetId, changeable)
    }
    // Replace the ads so they always match the draft (old ones are deleted on Meta, never run).
    for (const old of meta.ads ?? []) await graph('POST', old.adId, { status: 'DELETED' }).catch(() => undefined)
    const ads: { adId: string; creativeId: string }[] = []
    for (const c of spec.creatives) {
      if (c.videoId && !(await videoReady(c.videoId, 30_000)).ready) throw new MetaError(`Meta is still processing the video for "${c.name}". Try again in a few minutes.`)
      const creativeId = (await graph<{ id: string }>('POST', `${ids.adAccountId}/adcreatives`, creativePayload(c, spec, ids))).id
      const adId = (await graph<{ id: string }>('POST', `${ids.adAccountId}/ads`, adPayload(`${spec.name} · ${c.name}`, adSetId, creativeId))).id
      ads.push({ adId, creativeId })
    }
    await ref.update({ state: 'READY', 'meta.ads': ads, 'meta.status': 'PAUSED', 'meta.pushedAt': Date.now(), problems: [], updatedAt: FieldValue.serverTimestamp(), updatedBy: uid })
    await db().doc(`marketingApprovals/activate-${ref.id}`).set({
      kind: 'ad_activation', campaignId: ref.id, name: spec.name, amountInr: spec.budgetInr, startAt: spec.startAt, endAt: spec.endAt,
      status: 'pending', requestedBy: uid, requestedAt: FieldValue.serverTimestamp(),
    })
    await audit('meta.pushed', { id: ref.id, campaignId, adSetId, ads: ads.length, budgetInr: spec.budgetInr }, uid)
    return { ok: true, campaignId, adSetId, ads: ads.length }
  } catch (e) {
    await ref.update({ lastError: (e as Error).message, updatedAt: FieldValue.serverTimestamp() })
    fail(e)
  }
})

/* ---------------- Approve, pause, archive ---------------- */

/** Super admin only. Re-reads this month's spend from Meta, then activates only if the budget fits. */
export const marketingMetaApprove = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin'])
  const d = (request.data ?? {}) as { id?: string; confirmBudgetInr?: number }
  const { ref, data } = await campaignDoc(d.id)
  if (!['READY', 'PAUSED'].includes(data.state)) throw new HttpsError('failed-precondition', 'Only a campaign that is on Meta and paused can be approved. Send the draft to Meta first.')
  const spec = data.spec
  if (Number(d.confirmBudgetInr) !== spec.budgetInr) throw new HttpsError('failed-precondition', 'The budget changed since you opened this page. Reload and check it again.')
  if (spec.endAt < Date.now()) throw new HttpsError('failed-precondition', 'The end date has passed. Change the dates first.')
  try {
    // Fresh figures from Meta first. This campaign is paused, so its budget is not yet in the committed total.
    const summary = await syncAll(uid) as { committedInr: number; capInr: number }
    const spent = Number(((await ref.get()).get('insights') as { spendInr?: number } | null)?.spendInr ?? 0)
    const check = canActivate({ monthSpendInr: summary.committedInr, live: [] }, Math.max(0, spec.budgetInr - spent), summary.capInr)
    if (!check.ok) {
      await audit('meta.approve.refused', { id: ref.id, reason: check.reason }, uid)
      throw new HttpsError('failed-precondition', check.reason!)
    }
    const meta = data.meta as { campaignId: string; adSetId: string; ads: { adId: string }[] }
    for (const a of meta.ads) await graph('POST', a.adId, { status: 'ACTIVE' })
    await graph('POST', meta.adSetId, { status: 'ACTIVE' })
    await graph('POST', meta.campaignId, { status: 'ACTIVE' })
    await ref.update({ state: 'ACTIVE', 'meta.status': 'ACTIVE', approvedBy: uid, approvedAt: Date.now(), pausedReason: null, updatedAt: FieldValue.serverTimestamp() })
    await db().doc(`marketingApprovals/activate-${ref.id}`).set({ status: 'approved', decidedBy: uid, decidedAt: FieldValue.serverTimestamp() }, { merge: true })
    await audit('meta.approved', { id: ref.id, budgetInr: spec.budgetInr, committedBeforeInr: check.committedInr, remainingAfterInr: check.remainingInr }, uid)
    return { ok: true, remainingInr: check.remainingInr }
  } catch (e) { fail(e) }
})

export const marketingMetaPause = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const { ref, data } = await campaignDoc((request.data as { id?: string })?.id)
  const id = (data.meta as { campaignId?: string } | undefined)?.campaignId
  if (!id) throw new HttpsError('failed-precondition', 'This draft is not on Meta, so nothing is running.')
  try {
    await graph('POST', id, { status: 'PAUSED' })
    await ref.update({ state: 'PAUSED', 'meta.status': 'PAUSED', pausedReason: 'Paused from the Admin Panel.', updatedAt: FieldValue.serverTimestamp() })
    await audit('meta.paused', { id: ref.id }, uid)
    return { ok: true }
  } catch (e) { fail(e) }
})

export const marketingMetaArchive = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  const { ref, data } = await campaignDoc((request.data as { id?: string })?.id)
  const id = (data.meta as { campaignId?: string } | undefined)?.campaignId
  try {
    if (id) await graph('POST', id, { status: 'ARCHIVED' })
    await ref.update({ state: 'ARCHIVED', 'meta.status': id ? 'ARCHIVED' : null, updatedAt: FieldValue.serverTimestamp() })
    await db().doc(`marketingApprovals/activate-${ref.id}`).set({ status: 'withdrawn' }, { merge: true })
    await audit('meta.archived', { id: ref.id }, uid)
    return { ok: true }
  } catch (e) { fail(e) }
})

/* ---------------- Images, lead forms, previews ---------------- */

export const marketingMetaUploadImage = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { fileName?: string; base64?: string }
  const b64 = String(d.base64 ?? '').replace(/^data:[^,]+,/, '')
  if (!b64 || b64.length > 11_000_000) throw new HttpsError('invalid-argument', 'Choose a JPG or PNG image under 8 MB.')
  try {
    const ids = await loadIds()
    const name = String(d.fileName ?? 'image.jpg').replace(/[^\w.-]/g, '_').slice(0, 80)
    const r = await graph<{ images: Record<string, { hash: string; url: string }> }>('POST', `${ids.adAccountId}/adimages`, { bytes: b64, name })
    const img = Object.values(r.images ?? {})[0]
    if (!img) throw new MetaError('Meta did not return the uploaded image.')
    await audit('meta.image.uploaded', { name, hash: img.hash }, uid)
    return { hash: img.hash, url: img.url }
  } catch (e) { fail(e) }
})

/** Waits (up to about 90 seconds) until Meta has finished processing a video, then returns its best cover picture. */
async function videoReady(videoId: string, waitMs = 90_000): Promise<{ ready: boolean; status: string; thumbnailUrl: string }> {
  const until = Date.now() + waitMs
  for (;;) {
    const v = await graph<{ status?: { video_status?: string }; thumbnails?: { data?: { uri: string; is_preferred?: boolean }[] } }>(
      'GET', videoId, { fields: 'status,thumbnails{uri,is_preferred}' })
    const status = v.status?.video_status ?? 'unknown'
    const thumbs = v.thumbnails?.data ?? []
    const thumbnailUrl = (thumbs.find((t) => t.is_preferred) ?? thumbs[0])?.uri ?? ''
    if (status === 'error') throw new MetaError('Meta could not process this video. Check it is an MP4 under 4 GB and try again.')
    if (status === 'ready' || Date.now() > until) return { ready: status === 'ready', status, thumbnailUrl }
    await new Promise((r) => setTimeout(r, 5000))
  }
}

/** Sends a reel from the Cloudinary library to the Meta ad account (Meta downloads it itself). Free. */
export const marketingMetaUploadVideo = onCall({ secrets, timeoutSeconds: 180 }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const url = String((request.data as { url?: string })?.url ?? '').trim()
  if (!isCloudinaryVideo(url)) throw new HttpsError('invalid-argument', 'Paste a Cloudinary video link ending in .mp4 (from the reel studio or the media library).')
  try {
    const ids = await loadIds()
    const name = decodeURIComponent(url.split('/').pop() ?? 'reel.mp4').replace(/[^\w.-]/g, '_').slice(0, 80)
    const { id } = await graph<{ id: string }>('POST', `${ids.adAccountId}/advideos`, { file_url: url, name })
    const v = await videoReady(id)
    await audit('meta.video.uploaded', { id, url, ready: v.ready }, uid)
    return { videoId: id, ready: v.ready, thumbnailUrl: v.thumbnailUrl }
  } catch (e) { fail(e) }
})

/**
 * Meta's own targeting search, so the Audience step can only offer options Meta really has:
 * behaviours (such as "Lived in India"), interests and languages. With action "reach" it returns Meta's
 * estimate of how many people the current audience covers.
 */
export const marketingMetaTargeting = onCall({ secrets }, async (request) => {
  await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { action?: string; kind?: string; q?: string; spec?: unknown }
  try {
    if (d.action === 'reach') {
      const ids = await loadIds()
      const { spec } = validateSpec(d.spec)
      const platforms = [spec.facebook && 'facebook', spec.instagram && 'instagram'].filter(Boolean)
      const targeting = { age_min: spec.ageMin, age_max: spec.ageMax, ...targetingPart(spec), publisher_platforms: platforms }
      const r = await graph<{ data: { users_lower_bound?: number; users_upper_bound?: number } | { users_lower_bound?: number; users_upper_bound?: number }[] }>(
        'GET', `${ids.adAccountId}/reachestimate`, { targeting_spec: JSON.stringify(targeting) })
        .catch((e: Error) => {
          // Meta answers retired interests with a long list of ids; name them instead.
          const gone = [...String(e.message).matchAll(/deprecated_interest_id"?:"?(\d+)/g)].map((m) => m[1])
          const names = spec.targets.filter((t) => gone.includes(t.id)).map((t) => t.name)
          if (names.length) throw new HttpsError('failed-precondition', `Meta no longer offers these interests: ${names.join(', ')}. Remove them and ask again.`)
          throw e
        })
      const e = Array.isArray(r.data) ? r.data[0] : r.data
      return { lower: e?.users_lower_bound ?? null, upper: e?.users_upper_bound ?? null }
    }
    const kind = String(d.kind) as TargetKind
    if (!(TARGET_KINDS as readonly string[]).includes(kind)) throw new HttpsError('invalid-argument', 'Unknown kind of targeting.')
    const q = String(d.q ?? '').trim().slice(0, 60)
    type Hit = { id: string | number; name: string; key?: number; audience_size_lower_bound?: number; audience_size_upper_bound?: number; path?: string[]; description?: string }
    let hits: Hit[]
    if (kind === 'behaviors') {
      // Behaviours are a fixed list: fetch it and filter by the words typed.
      const r = await graph<{ data: Hit[] }>('GET', 'search', { type: 'adTargetingCategory', class: 'behaviors', limit: 1000 })
      const words = q.toLowerCase().split(/\s+/).filter(Boolean)
      hits = r.data.filter((h) => words.every((w) => `${h.name} ${(h.path ?? []).join(' ')}`.toLowerCase().includes(w)))
    } else {
      if (q.length < 2) return { options: [] }
      const r = await graph<{ data: Hit[] }>('GET', 'search', { type: kind === 'locales' ? 'adlocale' : 'adinterest', q, limit: 25 })
      hits = r.data
      if (kind === 'interests' && hits.length) {
        // Meta still lists many interests it has retired; drop any it would refuse in an ad set.
        const v = await graph<{ data: { id?: string | number; valid?: boolean }[] }>('GET', 'search', { type: 'adinterestvalid', interest_fbid_list: JSON.stringify(hits.map((h) => String(h.id))) })
        const ok = new Set(v.data.filter((x) => x.valid !== false).map((x) => String(x.id)))
        hits = hits.filter((h) => ok.has(String(h.id)))
      }
    }
    return {
      options: hits.slice(0, 25).map((h) => ({
        kind,
        id: String(kind === 'locales' ? h.key ?? h.id : h.id),
        name: h.name,
        size: h.audience_size_upper_bound ?? null,
        path: (h.path ?? []).join(' › ') || null,
      })),
    }
  } catch (e) { fail(e) }
})

export const marketingMetaLeadForms = onCall({ secrets }, async (request) => {
  const { uid, role } = await requireRole(request, TEAM)
  const create = Boolean((request.data as { create?: boolean })?.create)
  try {
    const ids = await loadIds()
    const pt = await pageToken(ids.pageId)
    if (create) {
      if (role === 'marketing') throw new HttpsError('permission-denied', 'Only an admin can create lead forms.')
      const r = await graph<{ id: string }>('POST', `${ids.pageId}/leadgen_forms`, leadFormPayload(), pt)
      await audit('meta.leadform.created', { id: r.id }, uid)
    }
    const r = await graph<{ data: { id: string; name: string; status: string; leads_count?: number; created_time?: string }[] }>(
      'GET', `${ids.pageId}/leadgen_forms`, { fields: 'id,name,status,leads_count,created_time', limit: 100 }, pt)
    return { forms: r.data.map((f) => ({ id: f.id, name: f.name, status: f.status, leads: f.leads_count ?? 0, createdAt: f.created_time ? Date.parse(f.created_time) : null })) }
  } catch (e) { fail(e) }
})

const FORMATS = ['MOBILE_FEED_STANDARD', 'DESKTOP_FEED_STANDARD', 'INSTAGRAM_STANDARD', 'INSTAGRAM_STORY', 'FACEBOOK_STORY_MOBILE'] as const

/** Meta's own preview of an ad, before anything goes live. Returns the address of Meta's preview frame. */
export const marketingMetaPreview = onCall({ secrets }, async (request) => {
  await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: string; index?: number; format?: string; spec?: unknown }
  const format = (FORMATS as readonly string[]).includes(String(d.format)) ? String(d.format) : 'MOBILE_FEED_STANDARD'
  try {
    const ids = await loadIds()
    const spec = d.id ? (await campaignDoc(d.id)).data.spec : validateSpec(d.spec).spec
    const c = spec.creatives[Math.max(0, Math.min(spec.creatives.length - 1, Number(d.index) || 0))]
    if (!c?.imageHash && !c?.videoId) throw new HttpsError('failed-precondition', 'Upload the image or video first.')
    const creative = creativePayload(c, { ...spec, leadFormId: spec.leadFormId || '0' }, ids)
    const r = await graph<{ data: { body: string }[] }>('GET', `${ids.adAccountId}/generatepreviews`, { creative: { object_story_spec: creative.object_story_spec }, ad_format: format })
    const src = /src="([^"]+)"/.exec(r.data[0]?.body ?? '')?.[1]?.replace(/&amp;/g, '&') ?? ''
    if (!/^https:\/\/([a-z0-9-]+\.)*facebook\.com\//.test(src)) throw new MetaError('Meta did not return a preview.')
    return { src, format }
  } catch (e) { fail(e) }
})

/* ---------------- Leads from Meta forms into the CRM ---------------- */

async function createLeadFromMeta(l: MetaLead): Promise<string | null> {
  const fields = leadFromMeta(l)
  const duplicateOf = await findDuplicate(fields.phoneKey, fields.emailKey)
  return db().runTransaction(async (tx) => {
    const link = db().doc(`marketingLeadLinks/meta-${l.id}`)
    if ((await tx.get(link)).exists) return null
    const n = await nextNumber(tx)
    const id = leadCode(n)
    const lead = db().doc(`marketingLeads/${id}`)
    const created = l.created_time ? Date.parse(l.created_time) : NaN
    const who = { by: 'system', byName: fields.source === 'instagram' ? 'Instagram' : 'Facebook' }
    tx.set(lead, {
      ...fields, leadNumber: n, status: 'NEW', temperature: null, duplicateOf, assignedTo: null, assignedName: '', followUpAt: null, lastContactAt: null,
      createdAt: Number.isFinite(created) ? new Date(created) : FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: 'system', updatedBy: 'system',
    })
    tx.set(link, { leadId: id, at: FieldValue.serverTimestamp() })
    tx.set(lead.collection('activities').doc(), { type: 'created', text: `${who.byName} lead form filled in${l.ad_name ? ` from the ad "${l.ad_name}"` : ''}.`, ...who, at: FieldValue.serverTimestamp() })
    if (duplicateOf) tx.set(lead.collection('activities').doc(), { type: 'duplicate', text: `Same phone or email as ${duplicateOf}. Kept as a separate lead for review.`, ...who, at: FieldValue.serverTimestamp() })
    tx.set(db().doc(`marketingNotifications/new-${id}`), { kind: 'new', leadId: id, text: `New ${who.byName} lead: ${fields.fullName} (${id}).`, at: FieldValue.serverTimestamp(), readAt: null })
    return id
  })
}

/** Fetches new leads from every lead form on the Page. Idempotent: each Meta lead becomes one CRM lead. */
export async function pullLeads(): Promise<{ added: number; forms: number }> {
  const ids = await loadIds()
  const pt = await pageToken(ids.pageId)
  const stateRef = db().doc('marketingMetaState/leads')
  const since = Number((await stateRef.get()).get('since')) || Math.floor(Date.now() / 1000) - 90 * 86400
  const startedAt = Math.floor(Date.now() / 1000)
  const forms = await graph<{ data: { id: string }[] }>('GET', `${ids.pageId}/leadgen_forms`, { fields: 'id', limit: 100 }, pt)
  let added = 0
  for (const f of forms.data) {
    let after: string | undefined
    for (let page = 0; page < 20; page++) {
      const r = await graph<{ data: MetaLead[]; paging?: { cursors?: { after?: string }; next?: string } }>('GET', `${f.id}/leads`, {
        fields: 'id,created_time,field_data,ad_id,ad_name,campaign_id,campaign_name,form_id,platform,is_organic',
        filtering: [{ field: 'time_created', operator: 'GREATER_THAN', value: since - 600 }], limit: 100, after,
      }, pt)
      for (const l of r.data) if (await createLeadFromMeta({ ...l, form_id: l.form_id ?? f.id })) added++
      after = r.paging?.next ? r.paging.cursors?.after : undefined
      if (!after) break
    }
  }
  await stateRef.set({ since: startedAt, lastRunAt: Date.now(), lastAdded: added })
  return { added, forms: forms.data.length }
}

export const marketingMetaLeadsNow = onCall({ secrets }, async (request: CallableRequest) => {
  await requireRole(request, TEAM)
  try { return await pullLeads() } catch (e) { fail(e) }
})

/** Every 15 minutes: new Facebook and Instagram form leads into the CRM. */
/** Keys the content plan needs inside this job (named here, not imported, to avoid a module import cycle). */
const PLAN_SECRET_NAMES = ['ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'KLING_API_KEY', 'SARVAM_API_KEY']

export const marketingMetaLeadsPoll = onSchedule({ schedule: 'every 15 minutes', timeZone: 'Asia/Kolkata', retryCount: 0, secrets: [...secrets, ...PLAN_SECRET_NAMES], timeoutSeconds: 540, memory: '1GiB' }, async () => {
  if (await jobOn('leadsPoll')) {
    try {
      const r = await pullLeads()
      if (r.added) logger.info(`Added ${r.added} Meta leads.`)
      await recordRun('leadsPoll', true, `${r.added} new lead${r.added === 1 ? '' : 's'} from ${r.forms} form${r.forms === 1 ? '' : 's'}.`)
    } catch (e) {
      logger.warn('Meta leads could not be fetched', (e as Error).message)
      await recordRun('leadsPoll', false, 'Could not fetch form leads.', (e as Error).message)
    }
  }
  // Phase 7: approved posts whose time has come are published here too (one scheduler job keeps within the free tier).
  if (await jobOn('scheduledPosts')) await publishDue()
  // Content plan: make due items, check on reels being made, add next week (same job, same free tier).
  if (!(await jobOn('contentPlan'))) return
  try {
    const { runPlan } = await import('./plan.js')
    const r = await runPlan()
    await recordRun('contentPlan', true, `${r.started} started, ${r.advanced} checked, ${r.added} added for next week${r.skippedForLimit ? `, ${r.skippedForLimit} over the monthly limit` : ''}.`)
  } catch (e) {
    logger.warn('Content plan could not run', (e as Error).message)
    await recordRun('contentPlan', false, 'The content plan could not run.', (e as Error).message)
  }
})

async function publishDue() {
  try {
    const { publishDuePosts } = await import('./social.js')
    const n = await publishDuePosts()
    if (n) logger.info(`Published ${n} scheduled posts.`)
    await recordRun('scheduledPosts', true, n ? `Published ${n} post${n === 1 ? '' : 's'}.` : 'No posts were due.')
  } catch (e) {
    logger.warn('Scheduled posts could not be published', (e as Error).message)
    await recordRun('scheduledPosts', false, 'Posts could not be published.', (e as Error).message)
  }
}
