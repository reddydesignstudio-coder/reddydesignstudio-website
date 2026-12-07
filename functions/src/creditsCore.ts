// Credit alerts — pure helpers (no network, no database), tested in creditsCore.test.ts.
// Each paid service is checked every hour. A warning is raised when about 20% is left and an alert when it runs out,
// so a person can top up before work stops. Nothing here ever buys credits.
import { USD_TO_INR } from './assistantCore.js'

export type CreditId = 'claude' | 'gemini' | 'kling' | 'sarvam' | 'metaAds'
export type Level = 'ok' | 'low' | 'out' | 'unknown'

/**
 * How each balance is known:
 *  - reading: a person types the balance shown on the provider's page (after each top-up); the server then subtracts
 *    what this app has spent since, from the cost ledger (Claude, Sarvam) or Meta's own spend figure (Meta ads).
 *  - live: read from the provider (Kling's free resource-pack query).
 *  - cap: Gemini is billed monthly to Google Cloud with a ₹500 spend cap, so "left" is the cap minus this month's spend.
 */
export const CREDITS: Record<CreditId, { label: string; unit: 'USD' | 'INR' | 'credits' | 'units'; how: 'reading' | 'live' | 'cap'; ledger?: string; topUp: string }> = {
  claude: { label: 'Claude API', unit: 'USD', how: 'reading', ledger: 'claude', topUp: 'https://platform.claude.com/settings/billing' },
  gemini: { label: 'Gemini images', unit: 'INR', how: 'cap', ledger: 'images', topUp: 'https://aistudio.google.com/spend' },
  kling: { label: 'Kling video', unit: 'units', how: 'live', topUp: 'https://kling.ai/dev/pricing' },
  sarvam: { label: 'Sarvam voiceover', unit: 'credits', how: 'reading', ledger: 'voice', topUp: 'https://indus.sarvam.ai/billing' },
  metaAds: { label: 'Meta ads (prepaid funds)', unit: 'INR', how: 'reading', topUp: 'https://business.facebook.com/billing_hub/payment_settings' },
}
export const CREDIT_IDS = Object.keys(CREDITS) as CreditId[]

/** Below this share of the last reading (or of the pack / cap) the balance counts as low. */
export const LOW_PERCENT = 20
/** A Kling pack that ends within this many days while units are left gets a warning too. */
export const EXPIRY_WARN_DAYS = 5

export function levelFor(remaining: number | null, total: number | null, lowPercent = LOW_PERCENT): Level {
  if (remaining === null || !Number.isFinite(remaining)) return 'unknown'
  if (remaining <= 0) return 'out'
  if (total && total > 0 && remaining <= (total * lowPercent) / 100) return 'low'
  return 'ok'
}

/** Ledger amounts are in rupees; Claude's balance is shown in US dollars and Sarvam's in credits (₹1 = 1 credit). */
export function fromInr(id: CreditId, inr: number): number {
  return CREDITS[id].unit === 'USD' ? inr / USD_TO_INR : inr
}

export const round2 = (n: number) => Math.round(n * 100) / 100

export interface KlingPacks { remaining: number; total: number; expiring: { units: number; at: number } | null; packs: number; newestPurchase: number }

/** Sums the active Kling resource packs. Kling says the remaining figure can be up to 12 hours behind. */
export function klingPacks(json: unknown, now = Date.now()): KlingPacks | null {
  const data = (json as { data?: { resource_pack_subscribe_infos?: unknown } })?.data
  const list = Array.isArray(data?.resource_pack_subscribe_infos) ? (data.resource_pack_subscribe_infos as Record<string, unknown>[]) : null
  if (!list) return null
  let remaining = 0
  let total = 0
  let packs = 0
  let expiring: KlingPacks['expiring'] = null
  let newestPurchase = 0
  for (const p of list) {
    newestPurchase = Math.max(newestPurchase, Number(p.purchase_time) || 0)
    if (p.status !== 'online') continue
    const left = Number(p.remaining_quantity) || 0
    const end = Number(p.invalid_time) || 0
    if (end && end <= now) continue
    packs++
    remaining += left
    total += Number(p.total_quantity) || 0
    if (left > 0 && end && end - now <= EXPIRY_WARN_DAYS * 86400000 && (!expiring || end < expiring.at)) expiring = { units: left, at: end }
  }
  return { remaining: round2(remaining), total: round2(total), expiring, packs, newestPurchase }
}

/** True when a provider's error means the prepaid balance or spend cap is used up (not a short busy spell). */
export function outOfCredit(id: CreditId, status: number, body: unknown): boolean {
  const text = JSON.stringify(body ?? '').toLowerCase()
  switch (id) {
    case 'claude': return (status === 400 || status === 402) && /credit balance|insufficient credits|billing_error|purchase credits/.test(text)
    case 'sarvam': return status === 402 || /insufficient_quota_error|no credits available/.test(text)
    case 'kling': { const code = Number((body as { code?: unknown })?.code); return code >= 1100 && code <= 1103 }
    case 'gemini': return status === 429 && /spend cap|spending cap|billing|prepay|credits/.test(text)
    default: return false
  }
}

export interface CreditState {
  level: Level
  remaining: number | null
  total: number | null
  unit: string
  note: string
}

/** Message for a person, e.g. "Claude API: about $1.20 left (of $40.00)". */
export function describe(id: CreditId, s: Pick<CreditState, 'level' | 'remaining' | 'total'>): string {
  const c = CREDITS[id]
  const fmt = (n: number) => (c.unit === 'USD' ? `$${n.toFixed(2)}` : c.unit === 'INR' ? `₹${Math.round(n).toLocaleString('en-IN')}` : `${Math.round(n * 10) / 10} ${c.unit}`)
  if (s.level === 'unknown' || s.remaining === null) return `${c.label}: balance not known yet`
  if (s.level === 'out') return `${c.label}: used up. Top up to keep it working.`
  return `${c.label}: about ${fmt(s.remaining)} left${s.total ? ` (of ${fmt(s.total)})` : ''}`
}

/** An alert goes out only when things get worse (ok → low → out), once per step, and again after a top-up. */
export function shouldAlert(previous: Level | undefined, next: Level): boolean {
  const rank: Record<Level, number> = { unknown: 0, ok: 0, low: 1, out: 2 }
  return rank[next] > rank[previous ?? 'ok']
}

// ---------- Cost check before a paid action ----------

/** The kinds of paid action, named after the monthly limits in the cost ledger. */
export type SpendArea = 'claude' | 'images' | 'video' | 'voice' | 'metaAds' | 'whatsapp'
export const SPEND_AREAS: SpendArea[] = ['claude', 'images', 'video', 'voice', 'metaAds', 'whatsapp']
/** Which prepaid balance each area draws on. WhatsApp is billed by Meta afterwards, so it has only the monthly limit. */
export const AREA_CREDIT: Record<SpendArea, CreditId | null> = { claude: 'claude', images: 'gemini', video: 'kling', voice: 'sarvam', metaAds: 'metaAds', whatsapp: null }
/** Kling charges in units, not rupees. A 5 second standard (720p) Kling 3.0 clip is 3 units on its Dec 2026 price list. */
export const KLING_UNITS_PER_CLIP = 3

/** One action's cost in the balance's own unit (US$ for Claude, credits for Sarvam, units for Kling, ₹ otherwise). */
export function costInBalanceUnit(area: SpendArea, costInr: number, clips: number, unitsPerClip = KLING_UNITS_PER_CLIP, units: number | null = null): number | null {
  const id = AREA_CREDIT[area]
  if (!id) return null
  if (id === 'kling') return units !== null && units > 0 ? round2(units) : Math.max(1, Math.round(clips)) * unitsPerClip
  return round2(fromInr(id, Math.max(0, costInr)))
}

export interface SpendCheck {
  area: SpendArea
  costInr: number
  limit: { capInr: number; spentInr: number; leftInr: number; afterInr: number; enough: boolean }
  balance: { id: CreditId; label: string; unit: string; now: number; cost: number; after: number; enough: boolean; checkedAt: number; note: string } | null
}

/** Puts the numbers together: what is there now, what this action uses, and what is left after it. */
export function spendCheck(area: SpendArea, costInr: number, clips: number, cap: number, spent: number,
  balance: { remaining: number | null; checkedAt: number; note: string } | null, unitsPerClip = KLING_UNITS_PER_CLIP, units: number | null = null): SpendCheck {
  const cost = round2(Math.max(0, costInr))
  const leftInr = round2(Math.max(0, cap - spent))
  const id = AREA_CREDIT[area]
  let b: SpendCheck['balance'] = null
  if (id && balance && typeof balance.remaining === 'number' && Number.isFinite(balance.remaining)) {
    const c = costInBalanceUnit(area, cost, clips, unitsPerClip, units) ?? 0
    const after = round2(balance.remaining - c)
    b = { id, label: CREDITS[id].label, unit: CREDITS[id].unit, now: round2(balance.remaining), cost: c, after, enough: after >= 0, checkedAt: balance.checkedAt, note: balance.note }
  }
  return { area, costInr: cost, limit: { capInr: cap, spentInr: round2(spent), leftInr, afterInr: round2(leftInr - cost), enough: leftInr - cost >= 0 }, balance: b }
}
