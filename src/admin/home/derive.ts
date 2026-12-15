// Turns the raw data into what each dashboard card shows. Pure functions only (no Firebase), so the same numbers
// come out every time for the same data. Nothing is estimated: a part with no data says so.
import { needsAttention, type Lead, type LeadStatus } from '../marketing/leads/model'
import { FESTIVALS } from '../marketing/social/festivals'
import { CREDIT_INFO } from '../marketing/credits/data'
import { reminders, FORMAT } from '../marketing/plan/data'
import type { HomeData } from './data'

export const DAY = 86400000
export const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0)
const ymd = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Monday 00:00 of the week holding t. */
const weekStart = (t: number) => {
  const d = new Date(dayStart(t))
  return d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
}
const shortDate = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
export const timeOf = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
const open = (l: Lead) => l.status !== 'WON' && l.status !== 'LOST'

/* ---------- Incoming leads (CRM leads + website enquiries not yet in the CRM) ---------- */

export type SourceId = 'website' | 'facebook' | 'whatsapp' | 'instagram' | 'other'
export const SOURCES: { id: SourceId; label: string; color: string; dot: string }[] = [
  // Fixed order, validated for colour-blind separation: sky, indigo, amber, fuchsia, then neutral grey.
  { id: 'website', label: 'Website', color: '#0ea5e9', dot: 'bg-sky-500' },
  { id: 'facebook', label: 'Facebook', color: '#6366f1', dot: 'bg-indigo-500' },
  { id: 'whatsapp', label: 'WhatsApp', color: '#d97706', dot: 'bg-amber-600' },
  { id: 'instagram', label: 'Instagram', color: '#c026d3', dot: 'bg-fuchsia-600' },
  { id: 'other', label: 'Direct & referral', color: '#94a3b8', dot: 'bg-slate-400' },
]

export interface Incoming { at: number; source: SourceId; name: string }
export function incoming(d: HomeData): Incoming[] | null {
  if (!d.leads && !d.enquiries) return null
  const leads = d.leads ?? []
  const linked = new Set(leads.map((l) => l.enquiryId).filter(Boolean))
  const fromLeads = leads.map((l): Incoming => ({
    at: l.createdAt,
    source: (['website', 'facebook', 'whatsapp', 'instagram'] as string[]).includes(l.source) ? (l.source as SourceId) : 'other',
    name: l.fullName,
  }))
  const fromEnquiries = (d.enquiries ?? []).filter((e) => !linked.has(e.id)).map((e): Incoming => ({ at: e.createdAt ?? 0, source: 'website', name: e.fullName }))
  return [...fromLeads, ...fromEnquiries]
}

export type Week = { label: string; from: number } & Record<SourceId, number>
export function weeks(items: Incoming[], now: number, count = 12): Week[] {
  const first = weekStart(now) - (count - 1) * 7 * DAY
  const out: Week[] = Array.from({ length: count }, (_, i) => {
    const from = new Date(first).setDate(new Date(first).getDate() + i * 7)
    return { label: shortDate(from), from, website: 0, facebook: 0, whatsapp: 0, instagram: 0, other: 0 }
  })
  for (const it of items) {
    if (it.at < first) continue
    const i = out.findIndex((w, j) => it.at >= w.from && (j === out.length - 1 || it.at < out[j + 1].from))
    if (i >= 0) out[i][it.source]++
  }
  return out
}

/* ---------- Tiles ---------- */

export interface Kpi { id: string; label: string; value: string | null; sub: string; spark?: number[]; grad: string; icon: string; to: string }
export function kpis(d: HomeData): Kpi[] {
  const inc = incoming(d)
  // Rolling 7-day windows ending now, so Monday morning does not show an empty week.
  const windows = inc ? Array.from({ length: 7 }, (_, k) => {
    const to = d.now - (6 - k) * 7 * DAY
    return inc.filter((x) => x.at > to - 7 * DAY && x.at <= to).length
  }) : null
  const thisWeek = windows ? windows[6] : null
  const lastWeek = windows ? windows[5] : null
  const leads = d.leads
  const active = leads?.filter(open) ?? null
  const attention = active?.filter((l) => needsAttention(l, d.now)).length ?? 0
  const visits = leads?.filter((l) => l.status === 'SITE_VISIT_SCHEDULED') ?? null
  const nextVisit = visits?.filter((l) => l.followUpAt && l.followUpAt >= dayStart(d.now)).sort((a, b) => a.followUpAt! - b.followUpAt!)[0]
  const monthStart = new Date(new Date(d.now).getFullYear(), new Date(d.now).getMonth(), 1).getTime()
  const won = leads?.filter((l) => l.status === 'WON' && l.updatedAt >= monthStart) ?? null
  const proposals = leads?.filter((l) => l.status === 'PROPOSAL_SENT' || l.status === 'NEGOTIATION').length ?? 0
  const diff = thisWeek !== null && lastWeek !== null ? thisWeek - lastWeek : null
  return [
    { id: 'new', label: 'New leads (7 days)', value: thisWeek === null ? null : String(thisWeek), sub: diff === null ? 'Not connected' : `${diff >= 0 ? '+' : ''}${diff} vs the 7 days before`, spark: windows ?? undefined, grad: 'from-sky-500 to-indigo-500', icon: 'users', to: '/admin/marketing/leads' },
    { id: 'active', label: 'Active leads', value: active ? String(active.length) : null, sub: active ? (attention ? `${attention} need you now` : 'All followed up') : 'Not connected', grad: 'from-fuchsia-600 to-pink-500', icon: 'star', to: '/admin/marketing/leads' },
    { id: 'visits', label: 'Site visits booked', value: visits ? String(visits.length) : null, sub: !visits ? 'Not connected' : nextVisit ? `Next: ${new Date(nextVisit.followUpAt!).toLocaleDateString('en-IN', { weekday: 'short' })} ${timeOf(nextVisit.followUpAt!)}, ${nextVisit.fullName}` : 'No date set yet', grad: 'from-amber-500 to-orange-500', icon: 'pin', to: '/admin/marketing/leads' },
    { id: 'won', label: 'Won this month', value: won ? String(won.length) : null, sub: won ? `${proposals} proposal${proposals === 1 ? '' : 's'} open` : 'Not connected', grad: 'from-emerald-500 to-teal-600', icon: 'trophy', to: '/admin/marketing/leads' },
  ]
}

/* ---------- Money ---------- */

export function adBudget(d: HomeData): { cap: number; spent: number | null } {
  const cap = d.budgets?.metaAdsMonthlyInr ?? 2000
  const fromServer = d.spend?.providers.find((p) => p.provider === 'metaAds')?.spentInr
  const fromMeta = d.ads?.monthStats?.spendInr
  return { cap, spent: fromMeta ?? fromServer ?? null }
}

export function credits(d: HomeData) {
  return CREDIT_INFO.map((c) => {
    const x = d.credits?.[c.id]
    const pct = x && x.remaining !== null && x.total ? Math.max(0, Math.min(100, (x.remaining / x.total) * 100)) : x?.level === 'ok' ? 100 : x?.level === 'out' ? 0 : null
    return { id: c.id, name: c.label, level: x?.level ?? 'unknown', text: x?.summary || (x ? 'Checked' : 'Not checked yet'), note: x?.note || c.buy, pct }
  })
}

/* ---------- Today ---------- */

export type TaskKind = 'leads' | 'content' | 'money'
export interface Task { id: string; kind: TaskKind; title: string; detail: string; when: string; urgent?: boolean; to: string }
export function tasks(d: HomeData): Task[] {
  const out: Task[] = []
  for (const l of d.leads ?? []) {
    const a = needsAttention(l, d.now)
    if (!a) continue
    const what = [l.projectType, l.location].filter(Boolean).join(', ')
    if (a === 'uncontacted') out.push({ id: `l-${l.id}`, kind: 'leads', title: `Reply to new lead ${l.fullName}`, detail: what || 'Not contacted yet', when: 'Waiting', urgent: true, to: `/admin/marketing/leads/${l.id}` })
    else out.push({
      id: `l-${l.id}`, kind: 'leads', title: `${l.status === 'SITE_VISIT_SCHEDULED' ? 'Site visit' : 'Follow up'}: ${l.fullName}`, detail: what || 'Follow-up due',
      when: a === 'overdue' ? `Overdue ${Math.max(1, Math.round((dayStart(d.now) - dayStart(l.followUpAt!)) / DAY))}d` : `Today ${timeOf(l.followUpAt!)}`, urgent: a === 'overdue', to: `/admin/marketing/leads/${l.id}`,
    })
  }
  const linked = new Set((d.leads ?? []).map((l) => l.enquiryId).filter(Boolean))
  const fresh = (d.enquiries ?? []).filter((e) => e.status === 'new' && !linked.has(e.id))
  if (fresh.length) out.push({ id: 'enq', kind: 'leads', title: `Reply to ${fresh.length} website ${fresh.length === 1 ? 'enquiry' : 'enquiries'}`, detail: fresh.slice(0, 3).map((e) => e.fullName).join(', '), when: 'Waiting', urgent: true, to: '/admin/enquiries' })
  const unread = (d.whatsapp.threads ?? []).filter((t) => t.unread > 0)
  if (unread.length) out.push({ id: 'wa', kind: 'leads', title: `Reply to ${unread.length} WhatsApp chat${unread.length === 1 ? '' : 's'}`, detail: unread.slice(0, 3).map((t) => t.name || t.phone).join(', '), when: 'Waiting', urgent: true, to: '/admin/marketing/whatsapp' })
  // Content plan: one reminder to create each item (from 2 days before) and one to post it (on its day).
  const plan = reminders(d.plan ?? [], d.posts, d.now, d.planAuto)
  for (const r of plan) out.push({ id: r.id, kind: 'content', title: r.title, detail: r.detail, when: r.when, urgent: r.urgent, to: r.to })
  const planPosts = new Set((d.plan ?? []).map((i) => i.postId).filter(Boolean))
  const review = (d.posts ?? []).filter((p) => p.status === 'review' && !planPosts.has(p.id))
  if (review.length) out.push({ id: 'review', kind: 'content', title: `Approve ${review.length} post${review.length === 1 ? '' : 's'}`, detail: review.slice(0, 2).map((p) => p.title || 'Untitled').join(', '), when: 'Waiting', to: '/admin/marketing/social' })
  for (const p of (d.posts ?? []).filter((p) => p.status === 'failed')) out.push({ id: `pf-${p.id}`, kind: 'content', title: `Post failed: ${p.title || 'Untitled'}`, detail: p.error ?? 'Open it to see why', when: 'Check', urgent: true, to: '/admin/marketing/social' })
  const reels = (d.reels ?? []).filter((r) => r.status === 'ready' && r.createdAt >= d.now - 14 * DAY)
  if (reels.length) out.push({ id: 'reels', kind: 'content', title: `${reels.length} reel${reels.length === 1 ? '' : 's'} ready to post`, detail: reels.slice(0, 2).map((r) => r.title || 'Untitled').join(', '), when: 'This week', to: '/admin/marketing/video' })
  const fest = nextFestival(d)
  // From 14 days out; marked urgent from 5 days out. Opens the Festival studio on that festival.
  if (fest && !fest.hasPost && fest.days <= 14) out.push({ id: 'fest', kind: 'content', title: `Make the ${fest.name} poster`, detail: `${fest.days === 0 ? 'Today' : `In ${fest.days} day${fest.days === 1 ? '' : 's'}`} · in the Festival studio`, when: fest.dateLabel, urgent: fest.days <= 5, to: `/admin/marketing/images?festival=${encodeURIComponent(fest.name)}` })
  for (const c of credits(d).filter((c) => c.level === 'low' || c.level === 'out')) out.push({ id: `c-${c.id}`, kind: 'money', title: `${c.name} credits ${c.level === 'out' ? 'have run out' : 'are low'}`, detail: c.text, when: 'Top up', urgent: c.level === 'out', to: '/admin/marketing/integrations' })
  const ad = adBudget(d)
  if (ad.spent !== null && ad.cap && ad.spent / ad.cap >= (d.spend?.alertAtPercent ?? 80) / 100) out.push({ id: 'ads', kind: 'money', title: `Ad budget ${Math.round((ad.spent / ad.cap) * 100)}% used`, detail: `${inr(ad.spent)} of ${inr(ad.cap)}`, when: 'This month', to: '/admin/marketing/facebook-ads' })
  return out.sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)))
}

/* ---------- Pipeline ---------- */

export const STAGES: { id: string; label: string; statuses: LeadStatus[]; cls: string; soft: string }[] = [
  { id: 'new', label: 'New', statuses: ['NEW'], cls: 'bg-sky-500', soft: 'bg-sky-50 text-sky-900' },
  { id: 'talks', label: 'In talks', statuses: ['CONTACTED', 'QUALIFIED'], cls: 'bg-indigo-500', soft: 'bg-indigo-50 text-indigo-900' },
  { id: 'visit', label: 'Site visit', statuses: ['SITE_VISIT_SCHEDULED', 'SITE_VISIT_COMPLETED'], cls: 'bg-amber-500', soft: 'bg-amber-50 text-amber-900' },
  { id: 'proposal', label: 'Proposal', statuses: ['PROPOSAL_SENT', 'NEGOTIATION'], cls: 'bg-fuchsia-600', soft: 'bg-fuchsia-50 text-fuchsia-900' },
  { id: 'won', label: 'Won', statuses: ['WON'], cls: 'bg-emerald-600', soft: 'bg-emerald-50 text-emerald-900' },
]

/* ---------- This week ---------- */

export type EventKind = 'call' | 'visit' | 'post' | 'festival' | 'event'
export interface DayPlan { from: number; day: string; date: number; today: boolean; items: { kind: EventKind; text: string; time?: string; at?: number; to: string }[] }
export function week(d: HomeData): DayPlan[] {
  const start = dayStart(d.now)
  return Array.from({ length: 7 }, (_, i) => {
    const from = new Date(start).setDate(new Date(start).getDate() + i)
    const to = new Date(from).setDate(new Date(from).getDate() + 1)
    const inDay = (t: number | null | undefined) => Boolean(t && t >= from && t < to)
    const key = ymd(from)
    const items: DayPlan['items'] = []
    for (const l of d.leads ?? []) if (open(l) && inDay(l.followUpAt)) items.push({ kind: l.status === 'SITE_VISIT_SCHEDULED' ? 'visit' : 'call', text: l.fullName, time: timeOf(l.followUpAt!), at: l.followUpAt!, to: `/admin/marketing/leads/${l.id}` })
    for (const p of d.posts ?? []) if (inDay(p.scheduledFor) && p.status !== 'failed') items.push({ kind: 'post', text: p.title || 'Untitled post', time: timeOf(p.scheduledFor!), at: p.scheduledFor!, to: '/admin/marketing/social' })
    const shown = new Set((d.posts ?? []).filter((p) => inDay(p.scheduledFor)).map((p) => p.id))
    for (const i of d.plan ?? []) if (inDay(i.slot) && i.status !== 'skipped' && !(i.postId && shown.has(i.postId))) items.push({ kind: 'post', text: `${FORMAT[i.format].label}: ${i.title}`, time: timeOf(i.slot), at: i.slot, to: i.format === 'ad' ? '/admin/marketing/facebook-ads' : `/admin/marketing/plan?item=${i.id}` })
    items.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
    for (const f of FESTIVALS) if (f.date === key) items.unshift({ kind: 'festival', text: f.name, to: '/admin/marketing/calendar' })
    for (const e of d.events ?? []) if (e.date === key) items.unshift({ kind: 'event', text: e.title, to: '/admin/marketing/calendar' })
    const dt = new Date(from)
    return { from, day: dt.toLocaleDateString('en-IN', { weekday: 'short' }), date: dt.getDate(), today: i === 0, items }
  })
}

export function nextFestival(d: HomeData) {
  const today = ymd(d.now)
  const f = FESTIVALS.find((x) => x.date >= today)
  if (!f) return null
  const at = new Date(`${f.date}T00:00:00`).getTime()
  return {
    ...f,
    days: Math.round((at - dayStart(d.now)) / DAY),
    dateLabel: new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    hasPost: (d.posts ?? []).some((p) => p.festival === f.name),
  }
}

/* ---------- Activity ---------- */

export interface ActivityItem { who: string; what: string; at: number; icon: string; cls: string; to: string }
export function activity(d: HomeData, n = 6): ActivityItem[] {
  const out: ActivityItem[] = []
  for (const e of d.enquiries ?? []) out.push({ who: 'Website', what: `new enquiry from ${e.fullName || 'someone'}${e.location ? ` (${e.location})` : ''}`, at: e.createdAt ?? 0, icon: 'mail', cls: 'bg-sky-100 text-sky-700', to: '/admin/enquiries' })
  for (const l of d.leads ?? []) if (!l.enquiryId) {
    out.push({ who: 'Lead CRM', what: `new ${SOURCES.find((x) => x.id === l.source)?.label ?? 'direct'} lead ${l.fullName}`, at: l.createdAt, icon: 'users', cls: 'bg-indigo-100 text-indigo-700', to: `/admin/marketing/leads/${l.id}` })
  }
  for (const l of d.leads ?? []) if (l.status === 'WON') out.push({ who: 'Lead CRM', what: `${l.fullName} marked Won`, at: l.updatedAt, icon: 'trophy', cls: 'bg-emerald-100 text-emerald-700', to: `/admin/marketing/leads/${l.id}` })
  for (const p of d.posts ?? []) if (p.status === 'published' && p.publishedAt) out.push({ who: 'Social', what: `published “${p.title || 'Untitled'}”`, at: p.publishedAt, icon: 'megaphone', cls: 'bg-fuchsia-100 text-fuchsia-700', to: '/admin/marketing/social' })
  for (const i of d.images ?? []) if (i.status === 'saved') out.push({ who: 'Image studio', what: i.source === 'ai' ? 'saved a new AI image' : 'added an image to the library', at: i.createdAt, icon: 'image', cls: 'bg-violet-100 text-violet-700', to: '/admin/marketing/images' })
  for (const r of d.reels ?? []) if (r.status === 'ready') out.push({ who: 'Reel studio', what: `reel “${r.title || 'Untitled'}” is ready`, at: r.createdAt, icon: 'video', cls: 'bg-amber-100 text-amber-700', to: '/admin/marketing/video' })
  return out.filter((x) => x.at).sort((a, b) => b.at - a.at).slice(0, n)
}

export function ago(t: number, now: number): string {
  const m = Math.round((now - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const days = Math.round((dayStart(now) - dayStart(t)) / DAY)
  if (days <= 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return shortDate(t)
}

/* ---------- Health ---------- */

/** Share of open leads that are on track: no follow-up time already passed, and no new lead left uncontacted for
 *  over a day. A follow-up due later today still counts as on track. Shown as "Follow-ups on track". */
export function onTrack(d: HomeData): { pct: number; open: number; behind: number } | null {
  if (!d.leads) return null
  const o = d.leads.filter(open)
  const behind = o.filter((l) => (l.followUpAt !== null && l.followUpAt < d.now) || needsAttention(l, d.now) === 'uncontacted').length
  return { pct: o.length ? Math.round(((o.length - behind) / o.length) * 100) : 100, open: o.length, behind }
}
