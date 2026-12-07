// Facebook and Instagram ads: budget meter, this month's real results, and every campaign with the actions
// its state allows. Nothing here can spend money without a super admin's approval on the server.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { inr } from '../format'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { api, getSummary, listCampaigns, type Campaign, type State, type Summary } from './data'
import CostCheck from '../credits/CostCheck'

const STATE: Record<State | 'EXTERNAL', { label: string; cls: string; dot: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  READY: { label: 'Waiting for approval', cls: 'bg-amber-50 text-amber-900 ring-amber-200', dot: 'bg-amber-500' },
  ACTIVE: { label: 'Live', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-500 animate-pulse' },
  PAUSED: { label: 'Paused', cls: 'bg-sky-50 text-sky-800 ring-sky-200', dot: 'bg-sky-500' },
  ARCHIVED: { label: 'Archived', cls: 'bg-neutral-100 text-neutral-500 ring-neutral-200', dot: 'bg-neutral-300' },
  EXTERNAL: { label: 'Made in Ads Manager', cls: 'bg-blue-50 text-blue-800 ring-blue-200', dot: 'bg-blue-500' },
}

const TABS: { id: string; label: string; match: (c: Campaign) => boolean }[] = [
  { id: 'all', label: 'All', match: (c) => c.state !== 'ARCHIVED' },
  { id: 'draft', label: 'Drafts', match: (c) => !c.external && c.state === 'DRAFT' },
  { id: 'ready', label: 'Waiting for approval', match: (c) => !c.external && c.state === 'READY' },
  { id: 'live', label: 'Live', match: (c) => c.state === 'ACTIVE' },
  { id: 'paused', label: 'Paused', match: (c) => c.state === 'PAUSED' },
  { id: 'archived', label: 'Archived', match: (c) => c.state === 'ARCHIVED' },
]

const fmt = (n: number) => n.toLocaleString('en-IN')
const day = (ms?: number | null) => (ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—')

export default function AdsPage({ instagram = false }: { instagram?: boolean }) {
  const { role } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [list, setList] = useState<Campaign[] | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [tab, setTab] = useState('all')
  const [busy, setBusy] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const team = role === 'super_admin' || role === 'admin' || role === 'marketing'
  const owner = role === 'super_admin'

  const load = useCallback(async () => {
    const [l, s] = await Promise.all([listCampaigns(), getSummary()])
    setList(l)
    setSummary(s)
  }, [])

  useEffect(() => { load().catch((e) => { toast(errorText(e), 'error'); setList([]) }) }, [load, toast])

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key)
    try {
      await fn()
      if (done) toast(done)
      await load()
    } catch (e) {
      if (serverMissing(e)) { setOffline(true); toast('The marketing server is not deployed yet (it needs the Blaze plan).', 'error') }
      else toast(errorText(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  const sync = () => run('sync', api.sync, 'Updated from Meta.')
  const leads = () => run('leads', async () => { const r = await api.leadsNow(); toast(r.added ? `${r.added} new form lead(s) added to the CRM.` : 'No new form leads.') })

  const approve = async (c: Campaign) => {
    const s = c.spec!
    const ok = await confirm({
      title: `Activate "${c.name}"?`,
      body: `Meta can spend up to ${inr(s.budgetInr)} on this campaign between ${day(s.startAt)} and ${day(s.endAt)}. The server re-checks this month's spend first and refuses if it would go over the ${inr(summary?.capInr ?? 2000)} monthly limit. You can pause it at any time.`,
      confirmLabel: `Approve and spend up to ${inr(s.budgetInr)}`,
      extra: <CostCheck area="metaAds" costInr={s.budgetInr} what="this campaign's full budget" />,
    })
    if (ok) run(c.id, () => api.approve(c.id, s.budgetInr), 'Approved. Meta will review the ads before they start showing.')
  }

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, (list ?? []).filter(t.match).length])), [list])
  if (!list) return <Spinner />
  const shown = list.filter(TABS.find((t) => t.id === tab)!.match)
  const waiting = list.filter((c) => !c.external && c.state === 'READY')

  const cap = summary?.capInr ?? 2000
  const spent = summary?.monthStats.spendInr ?? 0
  const committed = Math.max(summary?.committedInr ?? 0, spent)
  const pct = (n: number) => `${Math.min(100, (n / (cap || 1)) * 100)}%`
  const m = summary?.monthStats

  return (
    <>
      <PageTitle
        title={instagram ? 'Instagram ads' : 'Facebook & Instagram ads'}
        intro={instagram
          ? 'Instagram ads run inside the same Meta campaigns as Facebook ads. Choose Instagram, Facebook or both on each campaign.'
          : 'Every campaign is created paused. Only a super admin can activate one, and only inside the monthly ad budget.'}
        actions={
          <>
            {team && <button type="button" className="a-btn-primary" onClick={() => navigate('/admin/marketing/facebook-ads/new')}><Glyph d={ICON.plus} className="h-4 w-4" />New campaign</button>}
            <button type="button" className="a-btn" disabled={busy === 'sync'} onClick={sync}><span className={busy === 'sync' ? 'animate-spin' : ''} aria-hidden="true">↻</span>Refresh from Meta</button>
            {team && <button type="button" className="a-btn" disabled={busy === 'leads'} onClick={leads}>Bring in form leads</button>}
          </>
        }
      />

      {offline && (
        <div role="status" className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          The marketing server is not deployed yet, so Meta cannot be reached. It goes live after the Blaze upgrade; see <Link className="font-medium underline" to="/admin/marketing/integrations">Integrations &amp; settings</Link>.
        </div>
      )}

      {owner && waiting.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-4 text-white shadow-md">
          <p className="font-medium">{waiting.length} campaign{waiting.length > 1 ? 's are' : ' is'} on Meta, paused, waiting for your approval.</p>
          <button type="button" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-orange-700 shadow hover:bg-orange-50" onClick={() => setTab('ready')}>Review</button>
        </div>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-[1.1fr_1.9fr]">
        <section className="rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05]">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Ad budget · {summary?.month ?? 'this month'}</h2>
            <span className="text-xs text-stone">{summary ? `Updated ${new Date(summary.syncedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet'}</span>
          </div>
          <p className="mt-2 font-display text-3xl">{inr(Math.max(0, cap - committed))}<span className="ml-1.5 text-sm text-stone">free to approve</span></p>
          <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-neutral-100" role="img" aria-label={`Spent ${inr(spent)}, committed ${inr(committed)}, limit ${inr(cap)}`}>
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-blue-300 to-indigo-300" style={{ width: pct(committed) }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600" style={{ width: pct(spent) }} />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><dt className="flex items-center gap-1 text-stone"><span className="h-2 w-2 rounded-full bg-indigo-600" />Spent</dt><dd className="font-semibold">{inr(spent)}</dd></div>
            <div><dt className="flex items-center gap-1 text-stone"><span className="h-2 w-2 rounded-full bg-indigo-300" />Committed</dt><dd className="font-semibold">{inr(committed)}</dd></div>
            <div><dt className="text-stone">Monthly limit</dt><dd className="font-semibold">{inr(cap)}</dd></div>
          </dl>
          <p className="mt-3 text-[0.72rem] text-stone">Committed counts the full unspent budget of every live campaign. Live campaigns pause automatically when spend reaches the limit; budgets are never raised automatically.</p>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Impressions', v: m ? fmt(m.impressions) : null, cls: 'from-sky-500 to-blue-600' },
            { label: 'Reach', v: m ? fmt(m.reach) : null, cls: 'from-indigo-500 to-violet-600' },
            { label: 'Clicks', v: m ? fmt(m.clicks) : null, cls: 'from-fuchsia-500 to-pink-600' },
            { label: 'Leads', v: m ? fmt(m.leads) : null, cls: 'from-emerald-500 to-teal-600' },
            { label: 'Cost per lead', v: m ? (m.costPerLeadInr === null ? '—' : inr(m.costPerLeadInr)) : null, cls: 'from-amber-500 to-orange-600' },
          ].map((t) => (
            <div key={t.label} className={`relative flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-md ${t.cls}`}>
              <span className="absolute -right-4 -top-4 h-16 w-16 rounded-full bg-white/15" aria-hidden="true" />
              <p className="relative text-xs text-white/90">{t.label}</p>
              <p className="relative mt-1 font-display text-2xl leading-tight lg:mt-auto lg:text-4xl">{t.v ?? '—'}</p>
              <p className="relative text-[0.68rem] text-white/80">{t.v === null ? 'Refresh from Meta' : 'This month, from Meta'}</p>
            </div>
          ))}
        </section>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Campaign filter">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${tab === t.id ? 'bg-gradient-to-r from-ink to-charcoal text-white shadow' : 'bg-white text-stone ring-1 ring-black/[0.06] hover:text-ink'}`}>
            {t.label} <span className="opacity-60">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      {!shown.length ? (
        <div className="rounded-3xl bg-gradient-to-br from-blue-50 via-white to-fuchsia-50 px-6 py-12 text-center ring-1 ring-black/[0.05]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-fuchsia-500 text-white shadow-lg"><Glyph d={ICON.star} className="h-7 w-7" /></div>
          <p className="font-display text-xl">{list.length ? 'Nothing in this list' : 'No campaigns yet'}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone">Start with the brief's campaign: Luxury Villa Architecture in Hyderabad, ₹2,000, two creatives and an instant lead form. It is saved as a draft until you send it to Meta.</p>
          {team && <button type="button" className="a-btn-primary mt-5" onClick={() => navigate('/admin/marketing/facebook-ads/new')}><Glyph d={ICON.plus} className="h-4 w-4" />Create the first campaign</button>}
        </div>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {shown.map((c) => {
            const st = STATE[c.external ? 'EXTERNAL' : c.state] ?? STATE.DRAFT
            const s = c.spec
            const ins = c.insights
            const budget = s?.budgetInr ?? c.meta?.budgetInr ?? null
            const spentPct = budget && ins ? Math.min(100, (ins.spendInr / budget) * 100) : 0
            return (
              <li key={c.id} className="group min-w-0 rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${st.cls}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />{c.external && c.state === 'ACTIVE' ? 'Live · Ads Manager' : st.label}
                    </span>
                    <h3 className="mt-2 truncate font-semibold">{c.external ? c.name : <Link to={`/admin/marketing/facebook-ads/${c.id}`} className="hover:underline">{c.name}</Link>}</h3>
                    <p className="text-xs text-stone">
                      {s ? `${day(s.startAt)} – ${day(s.endAt)} · ${s.areas.map((a) => a.name.split(' ·')[0]).join(', ')} · ages ${s.ageMin}–${s.ageMax}` : `${day(c.startAt)} – ${day(c.endAt)}`}
                    </p>
                  </div>
                  {s && (
                    <div className="flex shrink-0 gap-1">
                      {s.facebook && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[0.7rem] font-medium text-blue-700">Facebook</span>}
                      {s.instagram && <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[0.7rem] font-medium text-pink-700">Instagram</span>}
                    </div>
                  )}
                </div>

                {s?.creatives?.some((x) => x.imageUrl) && (
                  <div className="mt-3 flex gap-2">
                    {s.creatives.filter((x) => x.imageUrl).slice(0, 4).map((x) => <img key={x.imageHash} src={x.imageUrl} alt={x.name} className="h-16 w-16 rounded-xl object-cover ring-1 ring-black/[0.06]" />)}
                  </div>
                )}

                {budget !== null && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs"><span className="text-stone">Spent of budget</span><span><strong>{inr(ins?.spendInr ?? 0)}</strong> of {inr(budget)}</span></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-600" style={{ width: `${spentPct}%` }} /></div>
                  </div>
                )}
                {ins && (
                  <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                    {[['Reach', fmt(ins.reach)], ['Clicks', fmt(ins.clicks)], ['Leads', fmt(ins.leads)], ['Per lead', ins.costPerLeadInr === null ? '—' : inr(ins.costPerLeadInr)]].map(([k, v]) => (
                      <div key={k} className="rounded-xl bg-neutral-50 py-1.5"><dt className="text-[0.65rem] uppercase tracking-wider text-stone">{k}</dt><dd className="text-sm font-semibold">{v}</dd></div>
                    ))}
                  </dl>
                )}
                {c.problems && c.problems.length > 0 && c.state === 'DRAFT' && (
                  <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">To finish: {c.problems.slice(0, 3).join(' ')}{c.problems.length > 3 ? ` (+${c.problems.length - 3} more)` : ''}</p>
                )}
                {c.pausedReason && c.state === 'PAUSED' && <p className="mt-3 text-xs text-sky-800">{c.pausedReason}</p>}
                {c.lastError && c.state === 'DRAFT' && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">Meta said: {c.lastError}</p>}

                {!c.external && team && c.state !== 'ARCHIVED' && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-black/[0.05] pt-3">
                    {(c.state === 'DRAFT' || c.state === 'READY' || c.state === 'PAUSED') && <Link to={`/admin/marketing/facebook-ads/${c.id}`} className="a-btn">Edit</Link>}
                    {c.state === 'DRAFT' && (
                      <button type="button" className="a-btn-primary" disabled={busy === c.id || !!c.problems?.length} title={c.problems?.length ? 'Finish the draft first' : undefined}
                        onClick={() => run(c.id, () => api.push(c.id), 'Sent to Meta, paused. Waiting for approval.')}>Send to Meta (paused)</button>
                    )}
                    {(c.state === 'READY' || c.state === 'PAUSED') && (owner ? (
                      <button type="button" disabled={busy === c.id} onClick={() => approve(c)}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-4 text-sm font-semibold text-white shadow transition hover:-translate-y-px hover:shadow-md disabled:opacity-50">
                        <Glyph d={ICON.check} className="h-4 w-4" />{c.state === 'PAUSED' ? 'Approve and resume' : 'Approve and activate'}
                      </button>
                    ) : <span className="self-center text-xs text-stone">Waiting for a super admin to approve.</span>)}
                    {c.state === 'ACTIVE' && <button type="button" className="a-btn" disabled={busy === c.id} onClick={() => run(c.id, () => api.pause(c.id), 'Paused on Meta.')}>Pause</button>}
                    <button type="button" className="a-btn" disabled={busy === c.id} onClick={() => run(c.id, async () => { const r = await api.duplicate(c.id); navigate(`/admin/marketing/facebook-ads/${r.id}`) }, 'Copied as a new draft.')}>Duplicate</button>
                    {(role === 'super_admin' || role === 'admin') && c.state !== 'ACTIVE' && (
                      <button type="button" className="ml-auto text-sm text-stone hover:text-red-700" disabled={busy === c.id}
                        onClick={async () => { if (await confirm({ title: `Archive "${c.name}"?`, body: 'It stops for good on Meta and moves to Archived. You can still duplicate it.', confirmLabel: 'Archive', danger: true })) run(c.id, () => api.archive(c.id), 'Archived.') }}>Archive</button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
