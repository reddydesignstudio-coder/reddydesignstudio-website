// Spending caps. A paid call is allowed only if it fits inside the provider's monthly cap.
// The pure functions are tested in budget.test.ts; reserveSpend() is what every paid call uses.
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { DEFAULT_BUDGETS, PROVIDERS, type Provider } from './config.js'

/** Month key in India time, e.g. "2026-12". Ledger entries and caps reset on the 1st, IST. */
export function monthKeyIst(date: Date = new Date()): string {
  const ist = new Date(date.getTime() + 330 * 60 * 1000)
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}`
}

export interface CapCheck {
  allowed: boolean
  spentInr: number
  capInr: number
  remainingInr: number
  /** True once spending (including this call) reaches the alert percentage. */
  warn: boolean
  reason?: string
}

export function checkCap(spentInr: number, estimateInr: number, capInr: number, alertAtPercent = 80): CapCheck {
  if (!(estimateInr >= 0) || !Number.isFinite(estimateInr)) {
    return { allowed: false, spentInr, capInr, remainingInr: Math.max(0, capInr - spentInr), warn: false, reason: 'The cost estimate is not a valid number.' }
  }
  const after = spentInr + estimateInr
  const remainingInr = Math.max(0, capInr - spentInr)
  const warn = capInr > 0 && after >= (capInr * alertAtPercent) / 100
  if (capInr <= 0) return { allowed: false, spentInr, capInr, remainingInr: 0, warn: true, reason: 'This service has no monthly budget. A super admin must set one first.' }
  if (after > capInr) {
    return { allowed: false, spentInr, capInr, remainingInr, warn: true, reason: `This would exceed the monthly limit of ₹${capInr}. ₹${remainingInr.toFixed(2)} is left this month.` }
  }
  return { allowed: true, spentInr, capInr, remainingInr: capInr - after, warn }
}

export async function loadBudgets(): Promise<Record<string, number>> {
  const snap = await getFirestore().doc('marketingSettings/budgets').get()
  return { ...DEFAULT_BUDGETS, ...(snap.exists ? (snap.data() as Record<string, number>) : {}) }
}

/** Month-to-date spend per provider, from the cost ledger. */
export async function spentThisMonth(month = monthKeyIst()): Promise<Record<Provider, number>> {
  const totals = Object.fromEntries(Object.keys(PROVIDERS).map((p) => [p, 0])) as Record<Provider, number>
  const snap = await getFirestore().collection('marketingCostLedger').where('month', '==', month).get()
  for (const d of snap.docs) {
    const { provider, amountInr, status } = d.data() as { provider: Provider; amountInr: number; status: string }
    if (provider in totals && status !== 'cancelled') totals[provider] += Number(amountInr) || 0
  }
  return totals
}

/**
 * Reserves the estimated cost of a paid call before it is made. Throws if it would break the cap.
 * After the call, settleSpend() records the real cost (or cancels the reservation if it failed).
 */
export async function reserveSpend(provider: Provider, estimateInr: number, meta: { uid: string; purpose: string }): Promise<{ id: string; check: CapCheck }> {
  const db = getFirestore()
  const month = monthKeyIst()
  const budgets = await loadBudgets()
  const capInr = Number(budgets[PROVIDERS[provider].capField]) || 0
  const ref = db.collection('marketingCostLedger').doc()
  const lock = db.doc(`marketingCostLocks/${provider}-${month}`)
  const check = await db.runTransaction(async (tx) => {
    // Reading the lock document makes two reservations for the same provider run one after the other.
    await tx.get(lock)
    const entries = await tx.get(db.collection('marketingCostLedger').where('month', '==', month).where('provider', '==', provider))
    const spent = entries.docs.reduce((s, d) => s + (d.data().status === 'cancelled' ? 0 : Number(d.data().amountInr) || 0), 0)
    const c = checkCap(spent, estimateInr, capInr, budgets.alertAtPercent)
    if (!c.allowed) return c
    tx.set(lock, { provider, month, updatedAt: FieldValue.serverTimestamp() })
    tx.set(ref, { provider, month, amountInr: estimateInr, status: 'reserved', purpose: meta.purpose, uid: meta.uid, createdAt: FieldValue.serverTimestamp() })
    return c
  })
  if (!check.allowed) throw new Error(check.reason)
  return { id: ref.id, check }
}

export async function settleSpend(id: string, actualInr: number | null): Promise<void> {
  const ref = getFirestore().doc(`marketingCostLedger/${id}`)
  if (actualInr === null) await ref.update({ status: 'cancelled', settledAt: FieldValue.serverTimestamp() })
  else await ref.update({ status: 'settled', amountInr: actualInr, settledAt: FieldValue.serverTimestamp() })
}
