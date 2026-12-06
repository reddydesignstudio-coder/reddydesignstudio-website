import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { listEnquiries } from '../api'
import type { Enquiry } from '../../lib/types'
import { useAuth } from '../../context/AuthContext'
import { Badge, PageTitle, Spinner, errorText, useToast } from '../components/ui'
import { callServer, type BudgetStatus } from './server'
import { BUDGET_FIELDS, loadBudgets } from './Integrations'
import { inr } from './format'
import { isLeadManager, listLeads } from './leads/data'
import { STATUSES, type Lead } from './leads/model'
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

  return (
    <>
      <PageTitle
        title="Marketing dashboard"
        intro="Only real, connected data is shown. Anything not connected yet says so, with the phase that connects it."
        actions={
          <>
            <label className="sr-only" htmlFor="range">Period</label>
            <select id="range" className="a-input w-auto" value={range} onChange={(e) => setRange(e.target.value as Range)}>
              {RANGES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <button type="button" className="a-btn" onClick={download}>Download CSV</button>
          </>
        }
      />
      {sections.map((s) => (
        <section key={s.title} className="mb-8">
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-stone">{s.title}</h2>
            {s.note && <p className="text-xs text-stone">{s.note}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {s.metrics.map((m) => (
              <div key={m.label} className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <p className="text-xs text-stone">{m.label}</p>
                {m.value !== null ? (
                  <p className="mt-1 font-display text-2xl">{m.value}</p>
                ) : (
                  <p className="mt-2"><Badge>Not connected{m.pending ? ` · ${m.pending}` : ''}</Badge></p>
                )}
                {m.change && <p className="mt-1 text-xs text-stone">{m.change}</p>}
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="text-sm text-stone">
        Spending limits and connections: <Link className="underline" to="/admin/marketing/integrations">Integrations &amp; settings</Link>
      </p>
    </>
  )
}
