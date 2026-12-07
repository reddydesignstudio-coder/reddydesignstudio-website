// Credit balances: checked every hour inside the existing ad-spending guard (no extra scheduler), and on demand.
// Only free calls are made: Kling's resource-pack query and Meta's ad-account figures. Claude and Sarvam do not show
// a balance to apps, so a person types the balance after each top-up and the cost ledger subtracts what was spent since.
import './init.js'
import { getFirestore } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { logger } from 'firebase-functions'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { loadBudgets, monthKeyIst, spentThisMonth } from './budget.js'
import { secrets as metaSecrets, graph, loadIds } from './meta.js'
import { klingAccountCosts, klingKey } from './reels.js'
import { cleanAlertSettings, gmailAppPassword, notify, recordCredit } from './alerts.js'
import { AREA_CREDIT, CREDITS, CREDIT_IDS, KLING_UNITS_PER_CLIP, SPEND_AREAS, fromInr, klingPacks, levelFor, outOfCredit, round2, spendCheck, type CreditId, type Level, type SpendArea } from './creditsCore.js'
import { PROVIDERS } from './config.js'

const db = () => getFirestore()
const ADMINS = ['super_admin', 'admin'] as const

interface Reading { amount: number; at: number; metaSpent?: number }

/** Rupees this app recorded for a provider since a moment, from the cost ledger (cancelled reservations excluded). */
async function ledgerSince(provider: string, since: number): Promise<number> {
  const snap = await db().collection('marketingCostLedger').where('provider', '==', provider).get()
  return snap.docs.reduce((s, d) => {
    const x = d.data()
    const at = x.createdAt?.toMillis?.() ?? 0
    return at >= since && x.status !== 'cancelled' ? s + (Number(x.amountInr) || 0) : s
  }, 0)
}

/** Meta's lifetime spend for the ad account, in rupees (Meta reports it in paise). */
async function metaSpentInr(): Promise<{ spent: number; adAccountId: string }> {
  const ids = await loadIds()
  const a = await graph<{ amount_spent?: string }>('GET', ids.adAccountId, { fields: 'amount_spent' })
  return { spent: (Number(a.amount_spent) || 0) / 100, adAccountId: ids.adAccountId }
}

async function clearOut(id: CreditId) {
  await db().doc(`marketingCredits/${id}`).set({ outAt: 0, outMessage: null, alertedLevel: 'ok' }, { merge: true })
}

async function checkOne(id: CreditId, doc: Record<string, unknown>, budgets: Record<string, number>, month: Record<string, number>) {
  const c = CREDITS[id]
  const reading = doc.reading as Reading | undefined
  const outAt = Number(doc.outAt) || 0
  // A provider said "no credit" after the last top-up reading: it stays out until someone enters a new balance
  // (Claude, Sarvam, Meta), a new Kling pack is bought, or a new month starts (Gemini's monthly cap).
  if (outAt && id === 'gemini' && monthKeyIst(new Date(outAt)) !== monthKeyIst()) await clearOut(id)
  else if (outAt && id === 'kling') {
    const r = await klingAccountCosts()
    const p = r.status === 200 ? klingPacks(r.json) : null
    if (p && p.newestPurchase > outAt && p.remaining > 0) await clearOut(id)
    else return recordCredit(id, { level: 'out', remaining: 0, total: p?.total ?? null, note: String(doc.outMessage ?? 'Kling said no units are left.') })
  } else if (outAt && (!reading || outAt > reading.at)) return recordCredit(id, { level: 'out', remaining: 0, total: reading?.amount ?? null, note: String(doc.outMessage ?? 'The provider said no credit is left.') })

  if (c.how === 'cap') {
    const cap = Number(budgets.imagesMonthlyInr) || 0
    const left = round2(Math.max(0, cap - (month.images ?? 0)))
    return recordCredit(id, { level: cap > 0 ? levelFor(left, cap) : 'unknown', remaining: cap > 0 ? left : null, total: cap || null, note: 'Monthly limit for image generation; resets on the 1st.' })
  }
  if (c.how === 'live') {
    const r = await klingAccountCosts()
    if (outOfCredit('kling', r.status, r.json)) return recordCredit(id, { level: 'out', remaining: 0, total: null, note: 'Kling says no units are left.' })
    const p = r.status === 200 ? klingPacks(r.json) : null
    if (!p) return recordCredit(id, { level: 'unknown', remaining: null, total: null, note: `Kling did not return the balance (${r.status}).` })
    if (!p.packs) return recordCredit(id, { level: 'out', remaining: 0, total: 0, note: 'No active Kling resource pack.' })
    const level: Level = levelFor(p.remaining, p.total) === 'ok' && p.expiring ? 'low' : levelFor(p.remaining, p.total)
    const note = p.expiring ? `${p.expiring.units} units expire on ${new Date(p.expiring.at + 330 * 60000).toISOString().slice(0, 10)}; use them in the Clip library first. Kling's figure can be up to 12 hours behind.`
      : 'Kling’s figure can be up to 12 hours behind.'
    return recordCredit(id, { level, remaining: p.remaining, total: p.total, note })
  }
  // Typed balance minus spending since.
  if (!reading) return recordCredit(id, { level: 'unknown', remaining: null, total: null, note: 'Enter the balance shown on the provider’s page.' })
  if (id === 'metaAds') {
    const m = await metaSpentInr()
    const left = round2(reading.amount - Math.max(0, m.spent - (reading.metaSpent ?? m.spent)))
    return recordCredit(id, { level: levelFor(left, reading.amount), remaining: left, total: reading.amount, note: 'From Meta’s spend figure since the balance was entered.' }, { adAccountId: m.adAccountId })
  }
  const spent = fromInr(id, await ledgerSince(c.ledger!, reading.at))
  const left = round2(reading.amount - spent)
  return recordCredit(id, { level: levelFor(left, reading.amount), remaining: left, total: reading.amount, note: 'Estimated: the balance you entered minus what this app has spent since.' })
}

/** Runs every check; one failing provider never stops the others. */
export async function checkCredits(only?: CreditId[]): Promise<Record<string, string>> {
  const [budgets, month, snap] = await Promise.all([loadBudgets(), spentThisMonth(), db().collection('marketingCredits').get()])
  const docs = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))
  const out: Record<string, string> = {}
  for (const id of only ?? CREDIT_IDS) {
    try {
      await checkOne(id, docs[id] ?? {}, budgets, month)
      out[id] = 'checked'
    } catch (e) {
      logger.warn(`Credit check ${id} failed`, (e as Error).message)
      out[id] = (e as Error).message.slice(0, 200)
    }
  }
  return out
}
export const creditSecrets = [...metaSecrets, klingKey]

/** After a top-up: the balance exactly as the provider's page shows it (US$ for Claude, credits for Sarvam, ₹ for Meta). */
export const marketingCreditsSetBalance = onCall({ secrets: creditSecrets }, async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const d = (request.data ?? {}) as { id?: unknown; amount?: unknown }
  const id = String(d.id) as CreditId
  if (!(id in CREDITS) || CREDITS[id].how !== 'reading') throw new HttpsError('invalid-argument', 'This service reads its balance by itself.')
  const amount = Number(d.amount)
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) throw new HttpsError('invalid-argument', 'Enter the balance as a number.')
  const reading: Reading = { amount: round2(amount), at: Date.now() }
  if (id === 'metaAds') {
    try { reading.metaSpent = (await metaSpentInr()).spent } catch (e) { throw new HttpsError('failed-precondition', `Could not read Meta's spend figure: ${(e as Error).message}`) }
  }
  // A new balance means it was topped up: clear "out" and let the next drop alert again.
  await db().doc(`marketingCredits/${id}`).set({ reading, outAt: 0, outMessage: null, alertedLevel: 'ok', readingBy: uid }, { merge: true })
  await audit('credits.balance', { id, amount: reading.amount }, uid)
  await checkCredits([id])
  return { ok: true }
})

export const marketingCreditsCheck = onCall({ secrets: creditSecrets, timeoutSeconds: 120 }, async (request) => {
  await requireRole(request, ADMINS)
  return { results: await checkCredits() }
})

/** Where alerts go and which login each account uses. Super admin only. */
export const marketingCreditsSettings = onCall(async (request) => {
  const { uid } = await requireRole(request, ['super_admin'])
  const s = cleanAlertSettings(request.data)
  if (!s.to || !s.from) throw new HttpsError('invalid-argument', 'Enter both email addresses.')
  await db().doc('marketingSettings/alerts').set({ ...s, updatedBy: uid, updatedAt: Date.now() })
  await audit('credits.settings', { to: s.to, from: s.from }, uid)
  return { ok: true }
})

/** Sends a test alert by email and push, so the owner can see it works before a real one is needed. Free. */
export const marketingCreditsTestAlert = onCall({ secrets: [gmailAppPassword] }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin'])
  const r = await notify('kling', 'low', 'This is a test alert. Nothing needs doing', {}, true)
  await audit('credits.testAlert', { email: r.emailError ?? 'ok', push: r.push.sent }, uid)
  return { emailOk: !r.emailError, emailError: r.emailError, pushSent: r.push.sent, pushError: r.push.error }
})

/**
 * Before a paid action: the balance now, what this action uses, and what is left after it, for both the prepaid
 * balance and this month's limit. Free (no provider calls): Claude and Sarvam use the last typed balance minus the
 * ledger since, Gemini its monthly cap, Kling and Meta the last hourly reading.
 */
export const marketingSpendPreview = onCall(async (request) => {
  await requireRole(request, ['super_admin', 'admin', 'marketing'])
  const d = (request.data ?? {}) as { area?: unknown; costInr?: unknown; clips?: unknown; units?: unknown }
  const area = String(d.area) as SpendArea
  if (!SPEND_AREAS.includes(area)) throw new HttpsError('invalid-argument', 'Unknown kind of spending.')
  const costInr = Number(d.costInr)
  if (!Number.isFinite(costInr) || costInr < 0 || costInr > 1_000_000) throw new HttpsError('invalid-argument', 'Cost must be a number.')
  const clips = Math.min(50, Math.max(1, Math.round(Number(d.clips) || 1)))
  const units = Number(d.units) > 0 && Number(d.units) <= 1000 ? Number(d.units) : null
  const [budgets, month] = await Promise.all([loadBudgets(), spentThisMonth()])
  const cap = Number(budgets[PROVIDERS[area].capField]) || 0
  const id = AREA_CREDIT[area]
  let balance: { remaining: number | null; checkedAt: number; note: string } | null = null
  if (id) {
    const doc = (await db().doc(`marketingCredits/${id}`).get()).data() ?? {}
    const reading = doc.reading as Reading | undefined
    const outAt = Number(doc.outAt) || 0
    const stored = { remaining: typeof doc.remaining === 'number' ? doc.remaining : null, checkedAt: Number(doc.checkedAt) || 0, note: String(doc.note ?? '') }
    if (outAt && doc.level === 'out') balance = stored
    else if (id === 'gemini') balance = { remaining: cap > 0 ? round2(Math.max(0, cap - (month.images ?? 0))) : null, checkedAt: Date.now(), note: 'Monthly limit for image generation; resets on the 1st.' }
    else if ((id === 'claude' || id === 'sarvam') && reading) {
      balance = { remaining: round2(reading.amount - fromInr(id, await ledgerSince(CREDITS[id].ledger!, reading.at))), checkedAt: Date.now(), note: 'Estimated: the balance you entered minus what this app has spent since.' }
    } else balance = stored
  }
  const perClip = area === 'video' ? Number((await db().doc('marketingSettings/video').get()).get('unitsPerClip')) : NaN
  return spendCheck(area, costInr, clips, cap, month[area] ?? 0, balance, Number.isFinite(perClip) && perClip > 0 && perClip <= 100 ? perClip : KLING_UNITS_PER_CLIP, units)
})
