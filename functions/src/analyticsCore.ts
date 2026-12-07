// Phase 10: campaign analytics and reports — pure helpers (no network, no database), tested in analyticsCore.test.ts.
// Everything here is counted from data the system really holds. Nothing is estimated or invented; a source that is not
// connected yet is reported as null, never as zero.

export type PeriodId = 'this-month' | 'last-month' | 'last-3-months' | 'this-year' | 'last-7-days'
export interface Period { id: PeriodId; label: string; from: number; to: number; months: string[]; prevFrom: number; prevTo: number }

const IST = 330 * 60000
const monthKey = (ms: number) => new Date(ms + IST).toISOString().slice(0, 7)
/** Midnight IST on the 1st of the month that is `offset` months from the month containing `ms`. */
function monthStart(ms: number, offset = 0): number {
  const d = new Date(ms + IST)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1) - IST
}
function monthsBetween(from: number, to: number): string[] {
  const out: string[] = []
  for (let m = monthStart(from); m < to; m = monthStart(m, 1)) out.push(monthKey(m))
  return out
}

export function period(id: PeriodId, now = Date.now()): Period {
  const make = (label: string, from: number, to: number, prevFrom: number, prevTo: number): Period => ({ id, label, from, to, months: monthsBetween(from, to), prevFrom, prevTo })
  switch (id) {
    case 'last-month': return make('Last month', monthStart(now, -1), monthStart(now), monthStart(now, -2), monthStart(now, -1))
    case 'last-3-months': return make('Last 3 months', monthStart(now, -2), now, monthStart(now, -5), monthStart(now, -2))
    case 'this-year': {
      const d = new Date(now + IST)
      const from = Date.UTC(d.getUTCFullYear(), 0, 1) - IST
      return make('This year', from, now, Date.UTC(d.getUTCFullYear() - 1, 0, 1) - IST, from)
    }
    case 'last-7-days': {
      const to = Date.UTC(new Date(now + IST).getUTCFullYear(), new Date(now + IST).getUTCMonth(), new Date(now + IST).getUTCDate()) - IST
      return make('Last 7 days', to - 7 * 86400000, to, to - 14 * 86400000, to - 7 * 86400000)
    }
    default: return make('This month', monthStart(now), now, monthStart(now, -1), monthStart(now, -1) + (now - monthStart(now)))
  }
}
export const PERIODS: PeriodId[] = ['this-month', 'last-month', 'last-3-months', 'this-year', 'last-7-days']
export const isPeriod = (v: unknown): v is PeriodId => PERIODS.includes(v as PeriodId)

export const FUNNEL = [
  { id: 'NEW', label: 'New' }, { id: 'CONTACTED', label: 'Contacted' }, { id: 'QUALIFIED', label: 'Qualified' },
  { id: 'SITE_VISIT_SCHEDULED', label: 'Site visit booked' }, { id: 'SITE_VISIT_COMPLETED', label: 'Site visit done' },
  { id: 'PROPOSAL_SENT', label: 'Proposal sent' }, { id: 'NEGOTIATION', label: 'Negotiation' }, { id: 'WON', label: 'Won' },
] as const
export const SOURCES = ['website', 'facebook', 'instagram', 'whatsapp', 'direct', 'referral'] as const

export interface Input {
  leads: { source: string; status: string; createdAt: number; temperature: string | null }[]
  campaigns: { name: string; state: string; insights: { spendInr: number; impressions: number; clicks: number; leads: number } | null }[]
  ledger: { provider: string; amountInr: number; month: string; status: string }[]
  posts: { status: string; publishedAt: number | null; platforms: string[] }[]
  reels: { status: string; assembledAt: number | null }[]
  images: { createdAt: number; source: string; status: string }[]
  threads: { lastInboundAt: number | null }[]
  broadcasts: { status: string; sentAt: number | null; sentCount: number; costInr: number }[]
}

const round = (n: number) => Math.round(n * 100) / 100
const within = (t: number | null | undefined, from: number, to: number) => typeof t === 'number' && t >= from && t < to
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null)
const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null)

export function compute(input: Input, p: Period) {
  const inP = input.leads.filter((l) => within(l.createdAt, p.from, p.to))
  const prev = input.leads.filter((l) => within(l.createdAt, p.prevFrom, p.prevTo))
  const bySource = Object.fromEntries(SOURCES.map((s) => [s, inP.filter((l) => l.source === s).length])) as Record<string, number>
  const order = (s: string) => FUNNEL.findIndex((f) => f.id === s)
  const funnel = FUNNEL.map((f) => ({ id: f.id, label: f.label, count: inP.filter((l) => l.status !== 'LOST' && order(l.status) >= order(f.id)).length }))
  const won = inP.filter((l) => l.status === 'WON').length
  const lost = inP.filter((l) => l.status === 'LOST').length
  const days = Math.max(1, Math.min(400, Math.ceil((p.to - p.from) / 86400000)))
  const daily = Array.from({ length: days }, (_, i) => {
    const s = p.from + i * 86400000
    return { day: new Date(s + IST).toISOString().slice(0, 10), count: inP.filter((l) => within(l.createdAt, s, s + 86400000)).length }
  })

  const ledger = input.ledger.filter((e) => e.status !== 'cancelled' && p.months.includes(e.month))
  const spend: Record<string, number> = {}
  for (const e of ledger) spend[e.provider] = round((spend[e.provider] ?? 0) + (Number(e.amountInr) || 0))
  const total = round(Object.values(spend).reduce((s, v) => s + v, 0))
  const metaLeads = bySource.facebook + bySource.instagram
  const adSpend = spend.metaAds ?? 0

  const camps = input.campaigns.filter((c) => c.insights && c.insights.spendInr > 0)
    .map((c) => ({ name: c.name, state: c.state, ...c.insights!, costPerLeadInr: c.insights!.leads ? round(c.insights!.spendInr / c.insights!.leads) : null }))
    .sort((a, b) => b.spendInr - a.spendInr).slice(0, 10)

  const published = input.posts.filter((x) => x.status === 'published' && within(x.publishedAt, p.from, p.to))
  const greetings = input.broadcasts.filter((b) => b.status === 'sent' && within(b.sentAt, p.from, p.to))
  return {
    period: { id: p.id, label: p.label, from: p.from, to: p.to, months: p.months },
    leads: {
      total: inP.length, previous: prev.length, changePct: change(inP.length, prev.length), bySource, funnel, won, lost,
      winRatePct: pct(won, inP.length), hot: inP.filter((l) => l.temperature === 'HOT').length, daily,
    },
    spend: {
      byProvider: spend, totalInr: total,
      /** Meta ad spend in the calendar months covered, divided by Facebook and Instagram leads in the period. */
      adSpendInr: adSpend, costPerAdLeadInr: metaLeads && adSpend ? round(adSpend / metaLeads) : null,
      costPerWonLeadInr: won && total ? round(total / won) : null,
    },
    campaigns: camps,
    content: {
      postsPublished: published.length,
      facebookPosts: published.filter((x) => x.platforms.includes('facebook')).length,
      instagramPosts: published.filter((x) => x.platforms.includes('instagram')).length,
      reelsMade: input.reels.filter((r) => r.status === 'ready' && within(r.assembledAt, p.from, p.to)).length,
      imagesAdded: input.images.filter((i) => i.status === 'saved' && within(i.createdAt, p.from, p.to)).length,
      whatsappConversations: input.threads.filter((t) => within(t.lastInboundAt, p.from, p.to)).length,
      greetingsSent: greetings.length, greetingPeople: greetings.reduce((s, b) => s + (Number(b.sentCount) || 0), 0),
    },
  }
}
export type Analytics = ReturnType<typeof compute>

// ---------- Google Analytics 4 ----------

export function ga4Request(p: Pick<Period, 'from' | 'to'>) {
  const day = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10)
  const range = [{ startDate: day(p.from), endDate: day(Math.max(p.from, p.to - 1)) }]
  return [
    { dateRanges: range, metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'screenPageViews' }, { name: 'keyEvents' }] },
    { dateRanges: range, dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 8 },
    { dateRanges: range, dimensions: [{ name: 'pagePath' }], metrics: [{ name: 'screenPageViews' }], orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }], limit: 8 },
  ]
}

interface GaRow { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }
export function parseGa4(reports: { rows?: GaRow[] }[]) {
  const num = (r: GaRow | undefined, i: number) => Number(r?.metricValues?.[i]?.value) || 0
  const t = reports[0]?.rows?.[0]
  const list = (r: { rows?: GaRow[] } | undefined) => (r?.rows ?? []).map((x) => ({ name: String(x.dimensionValues?.[0]?.value ?? ''), value: num(x, 0) }))
  return { sessions: num(t, 0), users: num(t, 1), pageViews: num(t, 2), keyEvents: num(t, 3), channels: list(reports[1]), pages: list(reports[2]) }
}
export type Ga4 = ReturnType<typeof parseGa4>

// ---------- Reports ----------

export const REPORT_SYSTEM = `You write short marketing reports for Prashanth Reddy Design Studio (PRDS), an architecture and interior design studio in Hyderabad.
You are given the studio's real figures as JSON. Use only those figures. Never invent numbers, names, causes or comparisons that are not in the data; when something is missing or zero, say so plainly. Where a figure is null the source is not connected yet: say that, do not guess.
Write in plain, warm English for the owner, who is busy. Keep each point to one sentence. Recommendations must be practical next steps the studio can take this week, and must never suggest spending more money automatically.`

export const REPORT_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string', description: 'One sentence summary of the period.' },
    highlights: { type: 'array', items: { type: 'string' }, description: '2 to 5 things that went well, each backed by a figure.' },
    problems: { type: 'array', items: { type: 'string' }, description: '0 to 4 problems found, each backed by a figure.' },
    recommendations: { type: 'array', items: { type: 'string' }, description: '2 to 4 next steps.' },
  },
  required: ['headline', 'highlights', 'problems', 'recommendations'],
  additionalProperties: false,
} as const

const clip = (v: unknown, n: number) => String(v ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, n)
export function cleanNarrative(v: unknown): { headline: string; highlights: string[]; problems: string[]; recommendations: string[] } | null {
  const o = v as Record<string, unknown> | null
  if (!o || typeof o.headline !== 'string') return null
  const list = (x: unknown) => (Array.isArray(x) ? x : []).map((s) => clip(s, 400)).filter(Boolean).slice(0, 6)
  return { headline: clip(o.headline, 300), highlights: list(o.highlights), problems: list(o.problems), recommendations: list(o.recommendations) }
}

const money = (n: number | null | undefined) => (n == null ? 'not available' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`)
const LABEL: Record<string, string> = { metaAds: 'Meta ads', claude: 'Claude AI', images: 'AI images', video: 'AI video', voice: 'Voiceover', whatsapp: 'WhatsApp', other: 'Other' }

/** The report's markdown: the narrative from Claude, then tables built straight from the figures. */
export function reportMarkdown(title: string, a: Analytics, n: NonNullable<ReturnType<typeof cleanNarrative>>, ga: Ga4 | null): string {
  const L = a.leads
  const lines = [
    `# ${title}`, '', `**${n.headline}**`, '',
    '## Highlights', ...n.highlights.map((x) => `- ${x}`), '',
    ...(n.problems.length ? ['## Problems found', ...n.problems.map((x) => `- ${x}`), ''] : []),
    '## Recommendations', ...n.recommendations.map((x) => `- ${x}`), '',
    '## Leads', '', '| Measure | Figure |', '| --- | --- |',
    `| New leads | ${L.total}${L.changePct == null ? '' : ` (${L.changePct > 0 ? '+' : ''}${L.changePct}% on the period before)`} |`,
    ...Object.entries(L.bySource).filter(([, v]) => v).map(([k, v]) => `| From ${k} | ${v} |`),
    `| Won | ${L.won} |`, `| Lost | ${L.lost} |`, `| Rated hot by AI | ${L.hot} |`, '',
    '## Funnel', '', '| Stage | Leads at or past it |', '| --- | --- |', ...L.funnel.map((f) => `| ${f.label} | ${f.count} |`), '',
    '## Spending', '', '| Service | Spent |', '| --- | --- |',
    ...Object.entries(a.spend.byProvider).map(([k, v]) => `| ${LABEL[k] ?? k} | ${money(v)} |`),
    `| **Total** | **${money(a.spend.totalInr)}** |`, `| Cost per Facebook/Instagram lead | ${money(a.spend.costPerAdLeadInr)} |`, `| Marketing cost per won lead | ${money(a.spend.costPerWonLeadInr)} |`, '',
    '## Content', '', '| Measure | Figure |', '| --- | --- |',
    `| Posts published | ${a.content.postsPublished} |`, `| Reels made | ${a.content.reelsMade} |`, `| Images added | ${a.content.imagesAdded} |`,
    `| WhatsApp conversations | ${a.content.whatsappConversations} |`, `| Festival greetings sent | ${a.content.greetingsSent} (${a.content.greetingPeople} people) |`, '',
  ]
  if (ga) {
    lines.push('## Website (Google Analytics)', '', '| Measure | Figure |', '| --- | --- |', `| Visits (sessions) | ${ga.sessions} |`, `| Visitors | ${ga.users} |`, `| Page views | ${ga.pageViews} |`, `| Key events | ${ga.keyEvents} |`,
      ...ga.channels.slice(0, 5).map((c) => `| From ${c.name} | ${c.value} visits |`), '')
  } else lines.push('_Website visits: Google Analytics is not connected yet._', '')
  if (a.campaigns.length) {
    lines.push('## Ad campaigns (lifetime)', '', '| Campaign | Spent | Leads | Cost per lead |', '| --- | --- | --- | --- |',
      ...a.campaigns.map((c) => `| ${c.name.replace(/\|/g, '/')} | ${money(c.spendInr)} | ${c.leads} | ${money(c.costPerLeadInr)} |`), '')
  }
  lines.push('_Figures come from the PRDS Admin Panel, Meta Insights and Google Analytics. The summary was written by Claude from these figures only._')
  return lines.join('\n')
}

/** CSV of the main figures, for Excel. */
export function reportCsv(a: Analytics): string {
  const rows: [string, string | number][] = [
    ['Period', a.period.label], ['New leads', a.leads.total], ...Object.entries(a.leads.bySource).map(([k, v]) => [`Leads from ${k}`, v] as [string, number]),
    ['Won', a.leads.won], ['Lost', a.leads.lost], ...a.leads.funnel.map((f) => [`Funnel: ${f.label}`, f.count] as [string, number]),
    ...Object.entries(a.spend.byProvider).map(([k, v]) => [`Spent: ${LABEL[k] ?? k} (INR)`, v] as [string, number]), ['Spent total (INR)', a.spend.totalInr],
    ['Cost per ad lead (INR)', a.spend.costPerAdLeadInr ?? ''], ['Posts published', a.content.postsPublished], ['Reels made', a.content.reelsMade],
    ['WhatsApp conversations', a.content.whatsappConversations], ['Greetings sent', a.content.greetingsSent],
  ]
  return rows.map(([k, v]) => `"${String(k).replace(/"/g, '""')}",${typeof v === 'number' ? v : `"${String(v).replace(/"/g, '""')}"`}`).join('\n')
}

// ---------- Automation ----------

export const JOBS = [
  { id: 'enquiryToLead', label: 'Website enquiries become leads', locked: true, default: true, where: 'Every new enquiry' },
  { id: 'leadsPoll', label: 'Fetch Facebook and Instagram form leads', locked: false, default: true, where: 'Every 15 minutes' },
  { id: 'leadReminders', label: 'Follow-up reminders', locked: false, default: true, where: 'Daily, 9 am' },
  { id: 'metaGuard', label: 'Ad spending guard (pauses ads at the monthly limit)', locked: true, default: true, where: 'Every hour' },
  { id: 'creditAlerts', label: 'Credit alerts (email and phone when a balance is low or used up)', locked: true, default: true, where: 'Every hour' },
  { id: 'scheduledPosts', label: 'Publish approved posts at their time', locked: false, default: true, where: 'Every 15 minutes' },
  { id: 'contentPlan', label: 'Content plan: make posts and reels 2 days ahead (when switched on) and add next week', locked: false, default: true, where: 'Every 15 minutes' },
  { id: 'autoQualify', label: 'AI rates new leads (about ₹0.10 each)', locked: false, default: true, where: 'Each new lead' },
  { id: 'waThanks', label: 'WhatsApp thank-you to new enquiries (about ₹0.25 each)', locked: false, default: false, where: 'Each new lead' },
  { id: 'waAutoAck', label: 'WhatsApp auto-reply (free)', locked: false, default: false, where: 'When someone writes first' },
  { id: 'weeklyReport', label: 'Weekly report (about ₹0.50)', locked: false, default: false, where: 'Mondays, 9 am' },
  { id: 'monthlyReport', label: 'Monthly report (about ₹0.50)', locked: false, default: false, where: '1st of the month, 9 am' },
] as const
export type JobId = (typeof JOBS)[number]['id']

export function automation(raw: unknown): Record<JobId, boolean> {
  const s = (raw ?? {}) as Record<string, unknown>
  return Object.fromEntries(JOBS.map((j) => [j.id, j.locked ? true : typeof s[j.id] === 'boolean' ? (s[j.id] as boolean) : j.default])) as Record<JobId, boolean>
}

/** Which reports are due at 9 am IST on this day. */
export function reportsDue(now: number): ('weekly' | 'monthly')[] {
  const d = new Date(now + IST)
  const out: ('weekly' | 'monthly')[] = []
  if (d.getUTCDay() === 1) out.push('weekly')
  if (d.getUTCDate() === 1) out.push('monthly')
  return out
}
