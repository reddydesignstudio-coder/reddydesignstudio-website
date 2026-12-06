// Colours, icons and small visual pieces for the Lead CRM.
// The five stage colours were checked for colour-blind separation (dataviz validator, light mode):
// sky → indigo → amber → fuchsia → emerald. Every colour always comes with a text label.
import type { ReactNode } from 'react'
import { STATUSES, leadCode, needsAttention, type Lead, type LeadSource, type LeadStatus, type Temperature } from './model'

export type LaneId = 'new' | 'talks' | 'visit' | 'proposal' | 'closed'

interface Tone {
  /** Solid fill, e.g. bars and dots. */
  solid: string
  /** Soft background for chips and lane headers. */
  soft: string
  /** Text on the soft background. */
  text: string
  /** Ring/border colour. */
  ring: string
  /** Left accent on cards. */
  accent: string
  /** Gradient for lane headers. */
  grad: string
}

const TONES: Record<LaneId | 'lost', Tone> = {
  new: { solid: 'bg-sky-500', soft: 'bg-sky-50', text: 'text-sky-800', ring: 'ring-sky-200', accent: 'border-l-sky-500', grad: 'from-sky-500 to-cyan-400' },
  talks: { solid: 'bg-indigo-500', soft: 'bg-indigo-50', text: 'text-indigo-800', ring: 'ring-indigo-200', accent: 'border-l-indigo-500', grad: 'from-indigo-500 to-violet-500' },
  visit: { solid: 'bg-amber-500', soft: 'bg-amber-50', text: 'text-amber-900', ring: 'ring-amber-200', accent: 'border-l-amber-500', grad: 'from-amber-500 to-orange-400' },
  proposal: { solid: 'bg-fuchsia-600', soft: 'bg-fuchsia-50', text: 'text-fuchsia-800', ring: 'ring-fuchsia-200', accent: 'border-l-fuchsia-600', grad: 'from-fuchsia-600 to-pink-500' },
  closed: { solid: 'bg-emerald-600', soft: 'bg-emerald-50', text: 'text-emerald-800', ring: 'ring-emerald-200', accent: 'border-l-emerald-600', grad: 'from-emerald-600 to-teal-500' },
  lost: { solid: 'bg-slate-400', soft: 'bg-slate-100', text: 'text-slate-700', ring: 'ring-slate-200', accent: 'border-l-slate-400', grad: 'from-slate-500 to-slate-400' },
}

/** The board's five lanes; each holds one or two statuses so all of them fit on one screen. */
export const LANES: { id: LaneId; label: string; hint: string; statuses: LeadStatus[] }[] = [
  { id: 'new', label: 'New', hint: 'Just arrived, call them', statuses: ['NEW'] },
  { id: 'talks', label: 'In talks', hint: 'Contacted and qualifying', statuses: ['CONTACTED', 'QUALIFIED'] },
  { id: 'visit', label: 'Site visit', hint: 'Visit booked or done', statuses: ['SITE_VISIT_SCHEDULED', 'SITE_VISIT_COMPLETED'] },
  { id: 'proposal', label: 'Proposal', hint: 'Quote sent, negotiating', statuses: ['PROPOSAL_SENT', 'NEGOTIATION'] },
  { id: 'closed', label: 'Closed', hint: 'Won or lost', statuses: ['WON', 'LOST'] },
]

export const laneOf = (s: string): LaneId => LANES.find((l) => (l.statuses as string[]).includes(s))?.id ?? 'new'
export const toneOf = (s: string): Tone => (s === 'LOST' ? TONES.lost : TONES[laneOf(s)])
export const laneTone = (id: LaneId) => TONES[id]

/** Short labels used on chips where space is tight. */
const SHORT: Record<LeadStatus, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  SITE_VISIT_SCHEDULED: 'Visit booked',
  SITE_VISIT_COMPLETED: 'Visit done',
  PROPOSAL_SENT: 'Proposal sent',
  NEGOTIATION: 'Negotiation',
  WON: 'Won',
  LOST: 'Lost',
}
export const shortStatus = (s: string) => SHORT[s as LeadStatus] ?? s

/** The next step forward in the pipeline (none after Won or Lost). */
export function nextStatus(s: LeadStatus): LeadStatus | null {
  if (s === 'WON' || s === 'LOST') return null
  return STATUSES[STATUSES.findIndex((x) => x.id === s) + 1]?.id ?? null
}

export function StatusPill({ status, size = 'sm' }: { status: string; size?: 'sm' | 'xs' }) {
  const t = toneOf(status)
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 ring-inset ${t.soft} ${t.text} ${t.ring} ${size === 'xs' ? 'px-2 py-0.5 text-[0.7rem]' : 'px-2.5 py-0.5 text-xs'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.solid}`} aria-hidden="true" />
      {shortStatus(status)}
    </span>
  )
}

const TEMP: Record<Temperature, { label: string; icon: string; cls: string; on: string }> = {
  HOT: { label: 'Hot', icon: '🔥', cls: 'bg-red-50 text-red-700 ring-red-200', on: 'bg-red-600 text-white ring-red-600' },
  WARM: { label: 'Warm', icon: '☀️', cls: 'bg-orange-50 text-orange-700 ring-orange-200', on: 'bg-orange-500 text-white ring-orange-500' },
  COLD: { label: 'Cold', icon: '❄️', cls: 'bg-blue-50 text-blue-700 ring-blue-200', on: 'bg-blue-600 text-white ring-blue-600' },
}
export const tempStyle = (t: Temperature) => TEMP[t]

export function TempChip({ t }: { t: Temperature | null }) {
  if (!t) return null
  const s = TEMP[t]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-medium ring-1 ring-inset ${s.cls}`}>
      <span aria-hidden="true">{s.icon}</span>{s.label}
    </span>
  )
}

const SOURCE: Record<LeadSource, { short: string; cls: string; icon: ReactNode }> = {
  website: { short: 'Website', cls: 'bg-stone-100 text-stone-700', icon: <Glyph d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9m0-18C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9M3.5 9h17M3.5 15h17" /> },
  facebook: { short: 'Facebook', cls: 'bg-blue-50 text-blue-700', icon: <Glyph d="M14 8h2.5V4.5H14A3.5 3.5 0 0 0 10.5 8v2.5H8V14h2.5v6.5H14V14h2.5l.5-3.5h-3V8Z" /> },
  instagram: { short: 'Instagram', cls: 'bg-pink-50 text-pink-700', icon: <Glyph d="M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4ZM12 8.3a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4ZM17 6.8h.01" /> },
  whatsapp: { short: 'WhatsApp', cls: 'bg-green-50 text-green-700', icon: <Glyph d="M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Zm5-11c0 3.5 2.5 6 6 6l1-1.5-2-1-1 .8c-1-.5-1.8-1.3-2.3-2.3l.8-1-1-2L9 9Z" /> },
  direct: { short: 'Direct', cls: 'bg-teal-50 text-teal-700', icon: <Glyph d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /> },
  referral: { short: 'Referral', cls: 'bg-violet-50 text-violet-700', icon: <Glyph d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-6 9a6 6 0 0 1 12 0M17 8v6m-3-3h6" /> },
}

export function SourceChip({ source }: { source: string }) {
  const s = SOURCE[source as LeadSource] ?? SOURCE.website
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.7rem] font-medium ${s.cls}`}>
      <span className="h-3 w-3">{s.icon}</span>{s.short}
    </span>
  )
}

export function Glyph({ d, className = 'h-full w-full' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export const ICON = {
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  chat: 'M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Z',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4.3-4.3',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 4h4',
  flame: 'M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-3 4.5-3 8a6 6 0 0 0 6 6Z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4m-4 3v4m-4 3h8',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-6 9a6 6 0 0 1 12 0m2-9a3 3 0 1 0 0-6m4 15a5 5 0 0 0-4-5',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4',
  note: 'M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h5',
  check: 'm5 12 5 5 9-10',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4Z',
  plus: 'M12 5v14M5 12h14',
  user: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
  copy: 'M8 8h11v11H8zM5 16V5h11',
}

const AVATARS = [
  'from-sky-400 to-indigo-500', 'from-amber-400 to-orange-500', 'from-fuchsia-500 to-pink-500', 'from-emerald-400 to-teal-600',
  'from-violet-500 to-purple-600', 'from-rose-400 to-red-500', 'from-cyan-400 to-blue-600', 'from-lime-500 to-green-600',
]

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const parts = (name || '?').trim().split(/\s+/)
  const initials = ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
  let h = 0
  for (const c of name || '') h = (h * 31 + c.charCodeAt(0)) >>> 0
  const sz = size === 'lg' ? 'h-16 w-16 text-xl' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm'
  return (
    <span className={`inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white shadow-sm ${AVATARS[h % AVATARS.length]} ${sz}`} aria-hidden="true">
      {initials}
    </span>
  )
}

/** "today", "in 3 days", "2 days ago". */
export function relDay(ms: number | null | undefined, now = Date.now()): string {
  if (!ms) return ''
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  const d = Math.round((day(ms) - day(now)) / 86400000)
  if (d === 0) return 'today'
  if (d === 1) return 'tomorrow'
  if (d === -1) return 'yesterday'
  return d > 0 ? `in ${d} days` : `${-d} days ago`
}

/** Follow-up text with a colour that says whether it is late. */
export function FollowUp({ lead }: { lead: Lead }) {
  if (!lead.followUpAt) return <span className="text-stone/70">No follow-up</span>
  const a = needsAttention(lead)
  const cls = a === 'overdue' ? 'text-red-700 font-semibold' : a === 'today' ? 'text-amber-700 font-semibold' : 'text-stone'
  return (
    <span className={`inline-flex items-center gap-1 ${cls}`}>
      <Glyph d={ICON.calendar} className="h-3.5 w-3.5" />
      {a === 'overdue' ? `Overdue · ${relDay(lead.followUpAt)}` : `Follow up ${relDay(lead.followUpAt)}`}
    </span>
  )
}

export function AttentionDot({ lead }: { lead: Lead }) {
  const a = needsAttention(lead)
  if (!a) return null
  const text = a === 'overdue' ? 'Follow-up overdue' : a === 'today' ? 'Follow up today' : 'Not contacted in 24 h'
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[0.7rem] font-semibold text-red-700 ring-1 ring-inset ring-red-200">
      <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
      </span>
      {text}
    </span>
  )
}

/** WhatsApp chat link for an Indian 10-digit number (opens WhatsApp; nothing is sent automatically). */
export function waLink(phone: string): string | null {
  const d = (phone || '').replace(/\D/g, '')
  if (d.length < 10) return null
  const full = d.length === 10 ? `91${d}` : d.replace(/^0+/, '')
  return `https://wa.me/${full}`
}
export const telLink = (phone: string) => (phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : null)

/** Round icon buttons: call, WhatsApp, email. Clicks do not open the lead. */
export function ContactButtons({ lead, size = 'sm' }: { lead: Lead; size?: 'sm' | 'md' }) {
  const items = [
    { href: telLink(lead.phone), d: ICON.phone, label: `Call ${lead.fullName}`, cls: 'hover:bg-teal-50 hover:text-teal-700' },
    { href: waLink(lead.phone), d: ICON.chat, label: `WhatsApp ${lead.fullName}`, cls: 'hover:bg-green-50 hover:text-green-700', ext: true },
    { href: lead.email ? `mailto:${lead.email}` : null, d: ICON.mail, label: `Email ${lead.fullName}`, cls: 'hover:bg-sky-50 hover:text-sky-700' },
  ].filter((i) => i.href)
  const box = size === 'md' ? 'h-10 w-10' : 'h-7 w-7'
  const ic = size === 'md' ? 'h-[18px] w-[18px]' : 'h-3.5 w-3.5'
  return (
    <span className="inline-flex gap-1">
      {items.map((i) => (
        <a key={i.label} href={i.href!} aria-label={i.label} title={i.label} onClick={(e) => e.stopPropagation()}
          {...(i.ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className={`inline-flex ${box} items-center justify-center rounded-full border border-black/[0.08] bg-white text-stone transition hover:-translate-y-px hover:shadow ${i.cls}`}>
          <Glyph d={i.d} className={ic} />
        </a>
      ))}
    </span>
  )
}

export const codeOf = (l: Lead) => leadCode(l.leadNumber)
