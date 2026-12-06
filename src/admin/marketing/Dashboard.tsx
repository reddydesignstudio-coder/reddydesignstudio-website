import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { listEnquiries } from '../api'
import type { Enquiry } from '../../lib/types'
import { useAuth } from '../../context/AuthContext'
import { PageTitle, Spinner, errorText, useToast } from '../components/ui'
import { callServer, type BudgetStatus } from './server'
import { BUDGET_FIELDS, loadBudgets } from './Integrations'
import { inr } from './format'
import { isLeadManager, listLeads } from './leads/data'
import { STATUSES, needsAttention, type Lead } from './leads/model'
import { Glyph, ICON } from './leads/look'
import { useActor } from './leads/shared'

/** Leads currently at this stage or further along (Lost leads are not counted). */
const reached = (leads: Lead[], status: string) => {
  const at = STATUSES.findIndex((s) => s.id === status)
  return leads.filter((l) => l.status !== 'LOST' && STATUSES.findIndex((s) => s.id === l.status) >= at).length
}

type Range = 'month' | '30' | '90' | 'all'
const RANGES: { id: Range; label: string }[] = [
  { id: 'month', label: 'This month' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
  { id: 'all', label: 'All time' },
]

/** Start and end of the chosen period, and of the period before it (for comparison). */
function periods(range: Range, now = new Date()): { from: number; prevFrom: number; prevTo: number } | null {
  if (range === 'all') return null
  if (range === 'month') {
    const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    const prevFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime()
    return { from, prevFrom, prevTo: from }
  }
  const days = Number(range) * 86400000
  return { from: now.getTime() - days, prevFrom: now.getTime() - 2 * days, prevTo: now.getTime() - days }
}

interface Metric {
  label: string
  value: string | null
  /** Shown instead of a number when the data source is not connected yet. */
  pending?: string
  change?: string
}

export default function MarketingDashboard() {
  const toast = useToast()
  const { role } = useAuth()
  const [enquiries, setEnquiries] = useState<Enquiry[] | null>(null)
  const [budgets, setBudgets] = useState<Record<string, number> | null>(null)
  const [spend, setSpend] = useState<BudgetStatus | null>(null)
  const [range, setRange] = useState<Range>('month')
  const actor = useActor()
  const [crm, setCrm] = useState<Lead[] | null>(null)

  useEffect(() => {
    listEnquiries<Enquiry>().then(setEnquiries).catch((e) => { toast(errorText(e), 'error'); setEnquiries([]) })
    loadBudgets().then((b) => setBudgets(b.values)).catch(() => setBudgets({}))
    if (role !== 'marketing' && role !== 'sales') callServer<void, BudgetStatus>('marketingBudgetStatus').then(setSpend).catch(() => setSpend(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (actor && isLeadManager(actor.role)) listLeads(actor).then(setCrm).catch(() => setCrm(null))
  }, [actor])

  const leads = useMemo(() => {
    if (!enquiries) return null
    const p = periods(range)
    const inRange = p ? enquiries.filter((e) => (e.createdAt ?? 0) >= p.from) : enquiries
    const before = p ? enquiries.filter((e) => (e.createdAt ?? 0) >= p.prevFrom && (e.createdAt ?? 0) < p.prevTo).length : null
    const diff = before === null ? undefined : inRange.length - before
    const crmIn = crm ? (p ? crm.filter((l) => l.createdAt >= p.from) : crm) : null
    return {
      crm: crmIn,
      total: inRange.length,
      fresh: inRange.filter((e) => e.status === 'new').length,
      change: diff === undefined ? undefined : `${diff >= 0 ? '+' : ''}${diff} vs previous period`,
    }
  }, [enquiries, range, crm])

  if (!enquiries || !budgets || !leads) return <Spinner />

  const crmNote = isLeadManager(role) ? 'CRM not reachable' : 'not in your role'
  const adsBudget = budgets.metaAdsMonthlyInr ?? 0
  const totalBudget = BUDGET_FIELDS.reduce((s, f) => s + (Number(budgets[f.key]) || 0), 0)
  const totalSpent = spend ? spend.providers.reduce((s, p) => s + p.spentInr, 0) : null
  const spentOf = (id: string) => (spend ? inr(spend.providers.find((p) => p.provider === id)?.spentInr ?? 0) : null)

  const sections: { title: string; note?: string; metrics: Metric[] }[] = [
    {
      title: 'Leads',
      note: 'Website enquiries and the Lead CRM are live. Stage counts are leads received in this period that are now at that stage.',
      metrics: [
        { label: 'Website enquiries', value: String(leads.total), change: leads.change },
        { label: 'Not yet replied (status New)', value: String(leads.fresh) },
        { label: 'Facebook leads', value: null, pending: 'Phase 4' },
        { label: 'Instagram leads', value: null, pending: 'Phase 4' },
        { label: 'WhatsApp enquiries', value: null, pending: 'Phase 9' },
        { label: 'Leads in the CRM', value: leads.crm ? String(leads.crm.length) : null, pending: crmNote },
        { label: 'Qualified or further', value: leads.crm ? String(reached(leads.crm, 'QUALIFIED')) : null, pending: crmNote },
        { label: 'Site visit stage or further', value: leads.crm ? String(reached(leads.crm, 'SITE_VISIT_SCHEDULED')) : null, pending: crmNote },
        { label: 'Proposal sent or further', value: leads.crm ? String(reached(leads.crm, 'PROPOSAL_SENT')) : null, pending: crmNote },
        { label: 'Won (converted clients)', value: leads.crm ? String(leads.crm.filter((l) => l.status === 'WON').length) : null, pending: crmNote },
      ],
    },
    {
      title: 'Advertising',
      metrics: [
        { label: 'Monthly ad budget', value: inr(adsBudget) },
        { label: 'Ad spend this month', value: spentOf('metaAds') },
        { label: 'Remaining ad budget', value: spend ? inr(Math.max(0, adsBudget - (spend.providers.find((p) => p.provider === 'metaAds')?.spentInr ?? 0))) : null },
        { label: 'Impressions', value: null, pending: 'Phase 4' },
        { label: 'Reach', value: null, pending: 'Phase 4' },
        { label: 'Clicks', value: null, pending: 'Phase 4' },
        { label: 'Cost per lead', value: null, pending: 'Phase 4' },
        { label: 'Cost per qualified lead', value: null, pending: 'Phase 4' },
      ],
    },
    {
      title: 'Social media',
      metrics: [
        { label: 'Instagram followers', value: null, pending: 'Phase 7' },
        { label: 'Facebook followers', value: null, pending: 'Phase 7' },
        { label: 'Engagement', value: null, pending: 'Phase 7' },
        { label: 'Profile visits', value: null, pending: 'Phase 7' },
        { label: 'Website clicks', value: null, pending: 'Phase 7' },
      ],
    },
    {
      title: 'Creative production',
      metrics: [
        { label: 'Images generated', value: null, pending: 'Phase 6' },
        { label: 'Videos and reels', value: null, pending: 'Phase 8' },
        { label: 'Pending approvals', value: null, pending: 'Phase 4' },
        { label: 'Published posts', value: null, pending: 'Phase 7' },
      ],
    },
    {
      title: 'Spending this month',
      note: spend ? `Recorded by the server for ${spend.month}.` : 'Spending is recorded once the marketing server is deployed.',
      metrics: [
        { label: 'Total monthly limits', value: inr(totalBudget) },
        { label: 'Total spent', value: totalSpent === null ? null : inr(totalSpent) },
        { label: 'Claude API', value: spentOf('claude') },
        { label: 'Image generation', value: spentOf('images') },
        { label: 'Video generation', value: spentOf('video') },
        { label: 'WhatsApp', value: spentOf('whatsapp') },
      ],
    },
  ]

  const download = () => {
    const rows = [['Section', 'Metric', 'Value']]
    for (const s of sections) for (const m of s.metrics) rows.push([s.title, m.label, m.value ?? `Not connected (${m.pending ?? 'server'})`])
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `marketing-dashboard-${RANGES.find((r) => r.id === range)!.label.toLowerCase().replace(/ /g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const inCrm = leads.crm
  const hero = [
    { label: 'Website enquiries', value: String(leads.total), sub: leads.change ?? 'All time', d: ICON.users, cls: 'from-sky-500 to-indigo-500', to: '/admin/enquiries' },
    { label: 'Not yet replied', value: String(leads.fresh), sub: leads.fresh ? 'Enquiries still marked New' : 'All replied', d: ICON.bell, cls: leads.fresh ? 'from-rose-500 to-red-600' : 'from-emerald-500 to-teal-500', to: '/admin/enquiries' },
    { label: 'Leads in the CRM', value: inCrm ? String(inCrm.length) : '—', sub: inCrm ? `${inCrm.filter((l) => needsAttention(l)).length} need attention` : crmNote, d: ICON.star, cls: 'from-fuchsia-600 to-pink-500', to: '/admin/marketing/leads' },
    { label: 'Won clients', value: inCrm ? String(inCrm.filter((l) => l.status === 'WON').length) : '—', sub: 'Leads marked Won in this period', d: ICON.trophy, cls: 'from-emerald-500 to-green-600', to: '/admin/marketing/leads' },
  ]
  const funnel = inCrm ? [
    { label: 'All leads', n: inCrm.length, cls: 'bg-sky-500' },
    { label: 'Qualified or further', n: reached(inCrm, 'QUALIFIED'), cls: 'bg-indigo-500' },
    { label: 'Site visit stage or further', n: reached(inCrm, 'SITE_VISIT_SCHEDULED'), cls: 'bg-amber-500' },
    { label: 'Proposal sent or further', n: reached(inCrm, 'PROPOSAL_SENT'), cls: 'bg-fuchsia-600' },
    { label: 'Won', n: inCrm.filter((l) => l.status === 'WON').length, cls: 'bg-emerald-600' },
  ] : null
  const top = Math.max(1, funnel?.[0].n ?? 1)

  // Everything not connected yet, grouped by the phase that connects it (keeps the page short).
  const pending = new Map<string, string[]>()
  for (const sec of sections) for (const m of sec.metrics) if (m.value === null && m.pending?.startsWith('Phase')) pending.set(m.pending, [...(pending.get(m.pending) ?? []), m.label])
  const phases = [...pending.entries()].sort((a, b) => Number(a[0].slice(6)) - Number(b[0].slice(6)))
  const PHASE_NAME: Record<string, string> = { 'Phase 4': 'Meta ads', 'Phase 6': 'AI images', 'Phase 7': 'Social media', 'Phase 8': 'Reels and video', 'Phase 9': 'WhatsApp' }
  const PHASE_CLS = ['from-blue-500 to-indigo-500', 'from-amber-500 to-orange-500', 'from-pink-500 to-fuchsia-600', 'from-violet-500 to-purple-600', 'from-green-500 to-emerald-600']

  const providers = spend?.providers ?? BUDGET_FIELDS.map((f) => ({ provider: f.key, label: f.label, capInr: Number(budgets[f.key]) || 0, spentInr: 0 }))
  const adsSpent = spend ? spend.providers.find((p) => p.provider === 'metaAds')?.spentInr ?? 0 : null

  return (
    <>
      <PageTitle
        title="Marketing dashboard"
        intro="Only real, connected data is shown. Anything not connected yet says which phase connects it."
        actions={
          <>
            <div className="inline-flex flex-wrap rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/[0.06]" role="group" aria-label="Period">
              {RANGES.map((r) => (
                <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${range === r.id ? 'bg-gradient-to-r from-ink to-charcoal text-white shadow' : 'text-stone hover:text-ink'}`}>
                  {r.label}
                </button>
              ))}
            </div>
            <button type="button" className="a-btn" onClick={download}>Download CSV</button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {hero.map((t) => (
          <Link key={t.label} to={t.to}
            className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-xl ${t.cls}`}>
            <span className="absolute -right-5 -top-5 h-24 w-24 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" aria-hidden="true" />
            <span className="relative flex items-center gap-2 text-xs font-medium text-white/90"><Glyph d={t.d} className="h-4 w-4" />{t.label}</span>
            <span className="relative mt-2 block font-display text-4xl font-medium leading-none">{t.value}</span>
            <span className="relative mt-2 block truncate text-xs text-white/85">{t.sub}</span>
          </Link>
        ))}
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="font-semibold">Lead pipeline</h2>
            <p className="text-xs text-stone">Leads received in this period, by how far they have got</p>
          </div>
          {funnel ? (
            <ul className="space-y-3">
              {funnel.map((f) => (
                <li key={f.label} title={`${f.label}: ${f.n} (${Math.round((f.n / top) * 100)}%)`}>
                  <div className="mb-1 flex items-baseline justify-between text-sm">
                    <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${f.cls}`} aria-hidden="true" />{f.label}</span>
                    <span><strong className="font-semibold">{f.n}</strong><span className="ml-1.5 text-xs text-stone">{inCrm!.length ? `${Math.round((f.n / top) * 100)}%` : ''}</span></span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-neutral-100">
                    <div className={`h-full rounded-full transition-[width] duration-700 ease-out ${f.cls}`} style={{ width: `${(f.n / top) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone">Lead stages are {crmNote}.</p>
          )}
          {inCrm && !inCrm.length && <p className="mt-4 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">No leads in this period yet. The bars fill in as leads move through the stages.</p>}
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6">
          <h2 className="mb-4 font-semibold">Ad budget this month</h2>
          <div className="rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 p-4">
            <p className="text-xs font-medium text-indigo-900/70">Facebook and Instagram ads</p>
            <p className="mt-1 font-display text-3xl">{inr(adsBudget)}<span className="ml-1 text-sm text-stone">limit</span></p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500" style={{ width: `${adsSpent === null || !adsBudget ? 0 : Math.min(100, (adsSpent / adsBudget) * 100)}%` }} />
            </div>
            <p className="mt-2 text-xs text-stone">
              {adsSpent === null ? 'Spend appears here once Meta ads are connected (Phase 4). Ads never start without your approval.' : `${inr(adsSpent)} spent · ${inr(Math.max(0, adsBudget - adsSpent))} left`}
            </p>
          </div>
          <p className="mt-4 text-xs text-stone">Change limits in <Link className="font-medium text-clay underline" to="/admin/marketing/integrations">Integrations &amp; settings</Link>.</p>
        </section>
      </div>

      <section className="mb-6 rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Spending this month</h2>
          <p className="text-xs text-stone">{spend ? `Recorded by the server for ${spend.month}.` : 'Spending is recorded once the marketing server is deployed.'} Total limit {inr(totalBudget)}{totalSpent !== null ? ` · spent ${inr(totalSpent)}` : ''}</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {providers.filter((p) => p.capInr > 0).map((p) => {
            const pct = p.capInr ? Math.min(100, (p.spentInr / p.capInr) * 100) : 0
            const bar = pct >= (spend?.alertAtPercent ?? 80) ? 'bg-red-500' : pct >= 50 ? 'bg-amber-500' : 'bg-emerald-500'
            return (
              <li key={p.provider} className="rounded-2xl bg-neutral-50 p-3">
                <p className="truncate text-xs text-stone">{p.label}</p>
                <p className="mt-0.5 text-sm"><strong className="font-semibold">{spend ? inr(p.spentInr) : '—'}</strong><span className="text-stone"> of {inr(p.capInr)}</span></p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} /></div>
              </li>
            )
          })}
        </ul>
      </section>

      {phases.length > 0 && (
        <section className="rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6">
          <h2 className="font-semibold">Coming in later phases</h2>
          <p className="mb-4 text-xs text-stone">These numbers appear here automatically once each connection is built, tested and approved by you.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {phases.map(([phase, labels], i) => (
              <div key={phase} className="overflow-hidden rounded-2xl ring-1 ring-black/[0.06]">
                <p className={`bg-gradient-to-r px-3 py-2 text-xs font-semibold text-white ${PHASE_CLS[i % PHASE_CLS.length]}`}>{phase} · {PHASE_NAME[phase] ?? ''}</p>
                <ul className="flex flex-wrap gap-1 p-3">
                  {labels.map((l) => <li key={l} className="rounded-full bg-neutral-100 px-2 py-0.5 text-[0.7rem] text-stone">{l}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
