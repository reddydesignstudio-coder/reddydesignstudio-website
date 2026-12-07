// "Before you spend": shown inside every paid confirm step (and as a small line on the AI chat). It asks the server
// for the balance now, works out what this action uses, and shows what is left after it, for the prepaid balance
// and for this month's limit. Reading it is free; if the server is not running yet, only the cost is shown.
import { useEffect, useState } from 'react'
import { callServer } from '../server'
import { CREDIT_INFO, type CreditId } from './data'

export type SpendArea = 'claude' | 'images' | 'video' | 'voice' | 'metaAds' | 'whatsapp'
export interface SpendCheck {
  area: SpendArea
  costInr: number
  limit: { capInr: number; spentInr: number; leftInr: number; afterInr: number; enough: boolean }
  balance: { id: CreditId; label: string; unit: string; now: number; cost: number; after: number; enough: boolean; checkedAt: number; note: string } | null
}

const AREA_LABEL: Record<SpendArea, string> = {
  claude: 'Claude', images: 'image', video: 'video', voice: 'voiceover', metaAds: 'ad', whatsapp: 'WhatsApp',
}
const AREA_TONE: Record<SpendArea, string> = {
  claude: 'from-orange-400 to-amber-600', images: 'from-sky-500 to-indigo-600', video: 'from-fuchsia-500 to-pink-600',
  voice: 'from-emerald-500 to-teal-600', metaAds: 'from-blue-500 to-blue-700', whatsapp: 'from-green-600 to-emerald-700',
}

const num = (n: number, d = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? d : 0, maximumFractionDigits: d })
export const rupee = (n: number) => `${n < 0 ? '−' : ''}₹${num(Math.abs(n), Math.abs(n) < 10 ? 2 : 0)}`
/** A balance in its own unit: US$ for Claude, credits for Sarvam, units for Kling, ₹ otherwise. */
export function money(n: number, unit: string): string {
  const sign = n < 0 ? '−' : ''
  const a = Math.abs(n)
  if (unit === 'USD') return `${sign}US$${num(a, 2)}`
  if (unit === 'credits') return `${sign}${num(a, 2)} credits`
  if (unit === 'units') return `${sign}${num(a, 0)} units`
  return `${sign}₹${num(a, a < 10 ? 2 : 0)}`
}
const ago = (t: number) => {
  if (!t) return 'not yet'
  const m = Math.round((Date.now() - t) / 60000)
  return m < 2 ? 'just now' : m < 90 ? `${m} min ago` : `${Math.round(m / 60)} h ago`
}

export function useSpendCheck(area: SpendArea, costInr: number, clips = 1, units?: number) {
  const [state, setState] = useState<{ key: string; data: SpendCheck | null; error: boolean }>({ key: '', data: null, error: false })
  const key = `${area}|${costInr}|${clips}|${units ?? ''}`
  useEffect(() => {
    let live = true
    callServer<{ area: SpendArea; costInr: number; clips: number; units?: number }, SpendCheck>('marketingSpendPreview', { area, costInr, clips, ...(units ? { units } : {}) })
      .then((data) => { if (live) setState({ key, data, error: false }) })
      .catch(() => { if (live) setState({ key, data: null, error: true }) })
    return () => { live = false }
  }, [area, costInr, clips, units, key])
  return state.key === key ? state : { key, data: null, error: false }
}

function Flow({ now, cost, after, ok }: { now: string; cost: string; after: string; ok: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 text-center">
      <div className="rounded-lg bg-white px-1.5 py-2 ring-1 ring-black/5">
        <span className="block text-[0.65rem] uppercase tracking-wide text-stone">Now</span>
        <span className="block break-words text-sm font-semibold text-ink">{now}</span>
      </div>
      <div className="rounded-lg bg-white px-1.5 py-2 ring-1 ring-black/5">
        <span className="block text-[0.65rem] uppercase tracking-wide text-stone">This uses</span>
        <span className="block break-words text-sm font-semibold text-ink">− {cost}</span>
      </div>
      <div className={`rounded-lg px-1.5 py-2 ring-1 ${ok ? 'bg-emerald-50 ring-emerald-200' : 'bg-rose-50 ring-rose-300'}`}>
        <span className="block text-[0.65rem] uppercase tracking-wide text-stone">Left after</span>
        <span className={`block break-words text-sm font-semibold ${ok ? 'text-emerald-800' : 'text-rose-800'}`}>{after}</span>
      </div>
    </div>
  )
}

/** The full panel, for confirm dialogs. */
export default function CostCheck({ area, costInr, clips = 1, units, what }: { area: SpendArea; costInr: number; clips?: number; units?: number; what?: string }) {
  const { data, error } = useSpendCheck(area, costInr, clips, units)
  // Gemini has no prepaid balance: its "balance" is the monthly image limit, shown once below.
  const b = data?.balance && data.balance.id !== 'gemini' ? data.balance : null
  const info = b ? CREDIT_INFO.find((c) => c.id === b.id) : null
  return (
    <section aria-label="Balance and cost" className="mt-4 overflow-hidden rounded-xl ring-1 ring-black/10">
      <div className={`bg-gradient-to-r ${AREA_TONE[area]} px-3 py-2 text-sm font-medium text-white`}>
        Before you spend{what ? `: ${what}` : ''} · about {rupee(costInr)}
      </div>
      <div className="space-y-3 bg-neutral-50 p-3 text-sm">
        {!data && !error && <p className="animate-pulse text-stone">Checking the balance…</p>}
        {error && <p className="text-stone">The balance can’t be read yet (the marketing server isn’t running). This costs about {rupee(costInr)}.</p>}
        {data && (
          <>
            {b ? (
              <div>
                <p className="mb-1.5 font-medium text-ink">{b.label} balance</p>
                <Flow now={money(b.now, b.unit)} cost={money(b.cost, b.unit)} after={money(b.after, b.unit)} ok={b.enough} />
                <p className="mt-1 text-xs text-stone">{b.unit === 'units' ? 'Kling charges in units (per clip, or per second for talking videos), and its figure can be up to 12 hours behind. ' : ''}Checked {ago(b.checkedAt)}.</p>
              </div>
            ) : area === 'whatsapp' || area === 'images'
              ? <p className="text-xs text-stone">{area === 'whatsapp' ? 'WhatsApp messages are billed by Meta afterwards' : 'Gemini is billed to Google Cloud afterwards'}, so there is no prepaid balance. Only the monthly limit applies.</p>
              : <p className="text-xs text-stone">The prepaid balance isn’t known yet. An admin can enter it in Integrations → Credits &amp; alerts.</p>}
            <div>
              <p className="mb-1.5 font-medium text-ink">This month’s {AREA_LABEL[area]} limit</p>
              <Flow now={rupee(data.limit.leftInr)} cost={rupee(data.costInr)} after={rupee(data.limit.afterInr)} ok={data.limit.enough} />
            </div>
            {(!data.limit.enough || (b && !b.enough)) && (
              <p role="alert" className="rounded-lg bg-rose-100 px-3 py-2 text-xs text-rose-900">
                {b && !b.enough
                  ? <>There isn’t enough {b.label} credit for this. {info && <a className="font-medium underline" href={info.topUp} target="_blank" rel="noreferrer">Top up first ↗</a>}</>
                  : 'This would go over the monthly limit, so the server will refuse it.'}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}

/** One line, for places that spend a few paise at a time (the AI chat). */
export function CostLine({ area, costInr, each }: { area: SpendArea; costInr: number; each: string }) {
  const { data } = useSpendCheck(area, costInr)
  if (!data) return null
  const b = data.balance
  return (
    <p className="text-xs text-stone">
      {b ? <>{b.label} balance <b className="text-ink">{money(b.now, b.unit)}</b> · {each} about {money(b.cost, b.unit)} · </> : null}
      this month’s limit left <b className="text-ink">{rupee(data.limit.leftInr)}</b>
    </p>
  )
}
