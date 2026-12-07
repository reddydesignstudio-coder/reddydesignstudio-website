// Content plan: dated posts, reels and ad reminders. Items are written only by the marketing server
// (marketingPlan* functions); the browser reads them and asks the server to change them.
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { cloudinarySettings, uploadImage } from '../../../lib/images'
import { callServer } from '../server'
import type { SocialPost } from '../social/data'

export type PlanFormat = 'reel' | 'trial' | 'photo' | 'festival' | 'ad'
export type PlanMake = 'ai-reel' | 'presenter' | 'image' | 'manual'
export type PlanStatus = 'planned' | 'making' | 'waiting' | 'assemble' | 'ready' | 'needs_you' | 'failed' | 'skipped' | 'done'

export interface PlanItem {
  id: string; slot: number; format: PlanFormat; make: PlanMake; area: string; title: string; hook: string; brief: string; script: string
  language: 'en-IN' | 'te-IN' | 'hi-IN'; imageKind: string; festival: string; photoUrls: string[]; status: PlanStatus; postId: string
  reelId: string; talkId: string; costInr: number; madeMonth: string; error: string | null; source: string
}
export type ItemDraft = Omit<PlanItem, 'id' | 'status' | 'postId' | 'reelId' | 'talkId' | 'costInr' | 'madeMonth' | 'error' | 'source'>

export interface PlanSettings { autoMake: boolean; autoPlan: boolean; monthlyLimitInr: number; presenterId: string; endCardUrl: string; badgeUrl: string }

export const AREAS = ['Gachibowli · Kokapet', 'Kondapur · Madhapur', 'Jubilee · Banjara Hills', 'Tellapur · Kollur', 'Secunderabad · Kompally', 'Shamshabad · Tukkuguda', 'NRIs · All Hyderabad', 'All Hyderabad']

export const FORMAT: Record<PlanFormat, { label: string; cls: string; dot: string }> = {
  reel: { label: 'Reel', cls: 'bg-pink-600 text-white', dot: 'bg-pink-600' },
  trial: { label: 'Trial reel', cls: 'bg-rose-900 text-white', dot: 'bg-rose-900' },
  photo: { label: 'Photo post', cls: 'bg-teal-700 text-white', dot: 'bg-teal-700' },
  festival: { label: 'Festival post', cls: 'bg-orange-600 text-white', dot: 'bg-orange-600' },
  ad: { label: 'Ad', cls: 'bg-indigo-700 text-white', dot: 'bg-indigo-700' },
}
export const STATUS: Record<PlanStatus, { label: string; cls: string }> = {
  planned: { label: 'Planned', cls: 'bg-stone-100 text-stone-700' },
  making: { label: 'Being made', cls: 'bg-violet-100 text-violet-800' },
  waiting: { label: 'Being made', cls: 'bg-violet-100 text-violet-800' },
  assemble: { label: 'Being made', cls: 'bg-violet-100 text-violet-800' },
  ready: { label: 'Made · see its post', cls: 'bg-sky-100 text-sky-900' },
  needs_you: { label: 'Needs you', cls: 'bg-amber-100 text-amber-900' },
  failed: { label: 'Could not be made', cls: 'bg-red-100 text-red-800' },
  skipped: { label: 'Skipped', cls: 'bg-stone-100 text-stone-500 line-through' },
  done: { label: 'Done', cls: 'bg-emerald-100 text-emerald-800' },
}
export const MAKE_LABEL: Record<PlanMake, string> = { 'ai-reel': 'AI reel: 3 clips + voiceover', presenter: 'AI presenter + voice', image: 'AI image (or your photo)', manual: 'You do it (reminder only)' }
export const estimateInr = (i: Pick<PlanItem, 'make' | 'photoUrls'>) => (i.make === 'manual' ? 0 : i.make === 'image' ? (i.photoUrls.length ? 0.5 : 13) : i.make === 'presenter' ? 80 : 125)

function db() { const d = getDb(); if (!d) throw new Error('Firebase is not set up yet.'); return d }
const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : Number(v) || 0)

export function toItem(id: string, x: Record<string, unknown>): PlanItem {
  return {
    id, slot: millis(x.slot), format: (x.format as PlanFormat) ?? 'photo', make: (x.make as PlanMake) ?? 'image', area: String(x.area ?? ''), title: String(x.title ?? ''),
    hook: String(x.hook ?? ''), brief: String(x.brief ?? ''), script: String(x.script ?? ''), language: (x.language as PlanItem['language']) ?? 'en-IN',
    imageKind: String(x.imageKind ?? 'interior'), festival: String(x.festival ?? ''), photoUrls: Array.isArray(x.photoUrls) ? (x.photoUrls as string[]) : [],
    status: (x.status as PlanStatus) ?? 'planned', postId: String(x.postId ?? ''), reelId: String(x.reelId ?? ''), talkId: String(x.talkId ?? ''),
    costInr: Number(x.costInr) || 0, madeMonth: String(x.madeMonth ?? ''), error: (x.error as string) ?? null, source: String(x.source ?? ''),
  }
}

export async function listPlan(): Promise<PlanItem[]> {
  const snap = await getDocs(query(collection(db(), 'marketingPlanItems'), orderBy('slot', 'asc'), limit(400)))
  return snap.docs.map((d) => toItem(d.id, d.data()))
}

export async function getPlanSettings(): Promise<PlanSettings> {
  const s = (await getDoc(doc(db(), 'marketingSettings', 'plan'))).data() ?? {}
  return { autoMake: s.autoMake === true, autoPlan: s.autoPlan !== false, monthlyLimitInr: Number(s.monthlyLimitInr) || 1500, presenterId: String(s.presenterId ?? ''), endCardUrl: String(s.endCardUrl ?? ''), badgeUrl: String(s.badgeUrl ?? '') }
}

/** The end card and "AI presenter" badge are drawn here (same as the reel studio) and saved once, so the server can use them. */
export async function saveBrandAssets(): Promise<{ endCardUrl: string; badgeUrl: string }> {
  const { endCardPng, drawPresenterBadge } = await import('../video/draw')
  const toFile = (b64: string, name: string) => new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type: 'image/png' })
  const [end, badge] = await Promise.all([endCardPng(), drawPresenterBadge()])
  const [e, b] = await Promise.all([uploadImage(toFile(end, 'end-card.png')), uploadImage(toFile(badge, 'ai-presenter-badge.png'))])
  return { endCardUrl: e.src, badgeUrl: b.src }
}

export const api = {
  load: () => callServer<void, { added: number; total: number }>('marketingPlanLoad'),
  settings: (s: Partial<PlanSettings> & { cloudinary?: { cloud: string; preset: string } }) => callServer<object, PlanSettings>('marketingPlanSettings', s),
  save: (id: string | null, item: ItemDraft) => callServer<object, { id: string }>('marketingPlanSave', { id, item }),
  action: (id: string, action: 'skip' | 'restore' | 'done' | 'undone') => callServer<object, { status: PlanStatus }>('marketingPlanAction', { id, action }),
  makeNow: (id: string) => callServer<object, { status: PlanStatus }>('marketingPlanMakeNow', { id }),
  runNow: () => callServer<void, { added: number; started: number; advanced: number; skippedForLimit: number }>('marketingPlanRunNow'),
}
export const uploadSettings = () => cloudinarySettings()

/* ---------- Times (always Hyderabad time) ---------- */

const IST = 330 * 60_000
export const istDay = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10)
export const timeText = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
export const dayText = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
/** Monday of the item's week (IST), as YYYY-MM-DD. */
export function weekOf(ms: number): string {
  const d = new Date(ms + IST)
  const back = (d.getUTCDay() + 6) % 7
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString().slice(0, 10)
}

/* ---------- Reminders: one to create each item, one to post it ---------- */

export interface Reminder {
  id: string; itemId: string; step: 'create' | 'post'; title: string; detail: string; when: string; urgent: boolean; at: number; to: string; format: PlanFormat
}

const DAY = 86_400_000
const planLink = (id: string) => `/admin/marketing/plan?item=${encodeURIComponent(id)}`

/** Reminders that are due now: "create" from 2 days before the item's time, "post" on its day (and if it was missed).
 *  An item that is posted, done or skipped has no reminders. Ads link to the ads page. */
export function reminders(items: PlanItem[], posts: SocialPost[] | null, now: number, autoMake: boolean): Reminder[] {
  const byId = new Map((posts ?? []).map((p) => [p.id, p]))
  const out: Reminder[] = []
  for (const i of items) {
    if (i.status === 'skipped' || i.status === 'done') continue
    const post = i.postId ? byId.get(i.postId) : undefined
    if (post?.status === 'published') continue
    const label = FORMAT[i.format].label.toLowerCase()
    const at = timeText(i.slot)
    const ad = i.format === 'ad'
    const createFrom = i.slot - 2 * DAY
    // 1. Create it.
    if (now >= createFrom && now < i.slot + DAY && !post && i.status !== 'ready') {
      const making = ['making', 'waiting', 'assemble'].includes(i.status)
      const auto = autoMake && !ad && i.status === 'planned'
      out.push({
        id: `pc-${i.id}`, itemId: i.id, step: 'create', format: i.format, at: createFrom,
        title: ad ? `Create the ad: ${i.title}` : making || auto ? `Being made: ${i.title}` : `Create the ${label}: ${i.title}`,
        detail: i.error ?? (making || auto ? `Made automatically, then waits for your approval · ${i.area}` : `${i.area} · goes out ${dayText(i.slot)}, ${at}`),
        when: making || auto ? 'Automatic' : now > i.slot ? 'Late' : `By ${dayText(i.slot)}`,
        urgent: !(making || auto) && (now > i.slot - DAY || i.status === 'failed' || i.status === 'needs_you'),
        to: ad ? '/admin/marketing/facebook-ads' : planLink(i.id),
      })
    }
    // 2. Post it (on its day; and for a day after if it was missed).
    const dayStart = Date.parse(`${istDay(i.slot)}T00:00:00+05:30`)
    if (now >= dayStart && now < i.slot + DAY) {
      const scheduled = post?.status === 'scheduled' || post?.status === 'publishing'
      const missed = now > i.slot + 15 * 60_000 && !scheduled
      out.push({
        id: `pp-${i.id}`, itemId: i.id, step: 'post', format: i.format, at: i.slot,
        title: ad ? `Approve and start the ad: ${i.title}` : missed ? `Missed: ${i.title}` : scheduled ? `Goes live at ${at}: ${i.title}` : `Approve to post at ${at}: ${i.title}`,
        detail: ad ? 'Ads stay paused until you approve them.' : scheduled ? 'Approved. It posts by itself.' : post ? 'Open it, check it and approve.' : 'It is not made yet.',
        when: missed ? 'Missed' : `Today ${at}`, urgent: !scheduled, to: ad ? '/admin/marketing/facebook-ads' : planLink(i.id),
      })
    }
  }
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.at - b.at)
}
