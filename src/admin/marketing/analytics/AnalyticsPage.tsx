// Phase 10: campaign analytics. Every figure is counted by the server from real records; a source that is
// not connected says so instead of showing zero.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { inr } from '../format'
import { Glyph, ICON, SourceChip } from '../leads/look'
import { PERIODS, PROVIDER_LABEL, analyticsCsv, api, download, getGa4PropertyId, type Analytics, type PeriodId } from './data'

const CARD = 'rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6'
const SOURCE_BAR: Record<string, string> = { website: 'bg-stone-500', facebook: 'bg-blue-600', instagram: 'bg-pink-600', whatsapp: 'bg-green-600', direct: 'bg-teal-600', referral: 'bg-violet-600' }
const FUNNEL_BAR = ['bg-sky-500', 'bg-sky-600', 'bg-indigo-500', 'bg-amber-500', 'bg-amber-600', 'bg-fuchsia-600', 'bg-fuchsia-700', 'bg-emerald-600']
const PROVIDER_BAR: Record<string, string> = { metaAds: 'bg-blue-600', claude: 'bg-orange-500', images: 'bg-fuchsia-600', video: 'bg-violet-600', voice: 'bg-teal-600', whatsapp: 'bg-green-600', other: 'bg-stone-500' }
const EYE = 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'
const RUPEE = 'M7 4h10M7 9h10M7 4c6 0 6 9 0 9h-1l8 7'

export default function AnalyticsPage() {
  const toast = useToast()
  const [period, setPeriod] = useState<PeriodId>('this-month')
  const [data, setData] = useState<Analytics | null>(null)
  const [offline, setOffline] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    setLoading(true)
    api.analytics(period)
      .then((a) => { setData(a); setOffline(false) })
      .catch((e) => { if (serverMissing(e)) setOffline(true); else toast(errorText(e), 'error') })
      .finally(() => setLoading(false))
  }, [period, toast])
  useEffect(load, [load])

  return (
    <>
      <PageTitle
        title="Campaign analytics"
        intro="Leads, spending, ads, content and website visits, counted from your real records. Anything not connected yet says so; nothing is estimated."
        actions={data && <button type="button" className="a-btn" onClick={() => download(`prds-analytics-${data.period.id}-${new Date().toISOString().slice(0, 10)}.csv`, analyticsCsv(data))}>Download CSV</button>}
      />
      <div className="-mt-4 mb-6 grid grid-cols-3 gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/[0.06] sm:inline-grid sm:grid-cols-5" role="group" aria-label="Period">
        {PERIODS.map((p) => (
          <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${period === p.id ? 'bg-gradient-to-r from-ink to-charcoal text-white shadow' : 'text-stone hover:text-ink'}`}>
            {p.label}
          </button>
        ))}
      </div>
      {offline && (
        <p className="mb-6 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          Analytics are counted by the marketing server, which starts after the Blaze upgrade. Until then, the <Link className="font-medium underline" to="/admin/marketing/dashboard">marketing dashboard</Link> shows website enquiries and CRM stages.
        </p>
      )}
      {loading && !data && !offline && <Spinner />}
      {data && <View a={data} busy={loading} onReload={load} />}
    </>
  )
}

function View({ a, busy, onReload }: { a: Analytics; busy: boolean; onReload: () => void }) {
  const L = a.leads
  const change = L.changePct == null ? (L.previous ? '' : 'No leads in the period before') : `${L.changePct > 0 ? '+' : ''}${L.changePct}% on the period before`
  const tiles = [
    { label: 'New leads', value: String(L.total), sub: change, d: ICON.users, cls: 'from-sky-500 to-indigo-600' },
    { label: 'Won', value: String(L.won), sub: L.winRatePct == null ? 'No leads yet' : `${L.winRatePct}% of new leads`, d: ICON.trophy, cls: 'from-emerald-500 to-green-600' },
    { label: 'Marketing spend', value: inr(a.spend.totalInr), sub: `Ads ${inr(a.spend.adSpendInr)} · tools ${inr(Math.max(0, a.spend.totalInr - a.spend.adSpendInr))}`, d: RUPEE, cls: 'from-amber-500 to-orange-600' },
    { label: 'Cost per ad lead', value: a.spend.costPerAdLeadInr == null ? '—' : inr(a.spend.costPerAdLeadInr), sub: a.spend.costPerAdLeadInr == null ? 'Needs ad spend and Facebook/Instagram leads' : 'Ad spend ÷ Facebook and Instagram leads', d: ICON.flame, cls: 'from-fuchsia-600 to-pink-600' },
  ]
  return (
    <div className={busy ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className={`relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white shadow-md ${t.cls}`}>
            <span className="absolute -right-5 -top-5 h-24 w-24 rounded-full bg-white/15" aria-hidden="true" />
            <span className="relative flex items-center gap-2 text-xs font-medium text-white/90"><Glyph d={t.d} className="h-4 w-4" />{t.label}</span>
            <span className="relative mt-2 block font-display text-3xl font-medium leading-none sm:text-4xl">{t.value}</span>
            <span className="relative mt-2 block text-xs leading-snug text-white/85">{t.sub}</span>
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className={CARD}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">New leads per day</h2>
            <p className="text-xs text-stone">{a.period.label} · India time</p>
          </div>
          <DailyBars daily={L.daily} />
        </section>
        <section className={CARD}>
          <h2 className="mb-4 font-semibold">Where leads came from</h2>
          <Bars rows={Object.entries(L.bySource).map(([k, v]) => ({ key: k, label: <SourceChip source={k} />, value: v, cls: SOURCE_BAR[k] ?? 'bg-stone-500', text: String(v) }))} empty="No leads in this period." />
        </section>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <section className={CARD}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Lead funnel</h2>
            <p className="text-xs text-stone">New leads at or past each stage · {L.lost} lost · {L.hot} rated hot</p>
          </div>
          <Bars rows={L.funnel.map((f, i) => ({ key: f.id, label: f.label, value: f.count, cls: FUNNEL_BAR[i], text: String(f.count) }))} max={Math.max(1, L.funnel[0]?.count ?? 0)} empty="No open leads in this period." />
        </section>
        <section className={CARD}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Spending</h2>
            <p className="text-xs text-stone">From the cost ledger, months {a.period.months.join(', ')}</p>
          </div>
          <Bars rows={Object.entries(a.spend.byProvider).filter(([, v]) => v > 0).map(([k, v]) => ({ key: k, label: PROVIDER_LABEL[k] ?? k, value: v, cls: PROVIDER_BAR[k] ?? 'bg-stone-500', text: inr(v) }))} empty="Nothing spent in this period." />
          <p className="mt-4 text-xs text-stone">Marketing cost per won lead: <strong className="text-ink">{a.spend.costPerWonLeadInr == null ? 'not available yet' : inr(a.spend.costPerWonLeadInr)}</strong></p>
        </section>
      </div>

      <section className={`${CARD} mb-6`}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Ad campaigns</h2>
          <p className="text-xs text-stone">Lifetime results from Meta Insights, refreshed every hour</p>
        </div>
        {!a.metaConnected && !a.campaigns.length ? (
          <p className="rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-900">Meta ads are not connected yet. Campaign results appear here after the Blaze upgrade and the Meta connection test in <Link className="underline" to="/admin/marketing/integrations">Integrations</Link>.</p>
        ) : !a.campaigns.length ? (
          <p className="text-sm text-stone">No campaign has spent anything yet. Ads only run after you approve them.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {a.campaigns.map((c) => (
              <li key={c.name} className="rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 p-4">
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-stone">{c.state.toLowerCase()}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                  <Stat k="Spent" v={inr(c.spendInr)} /><Stat k="Leads" v={String(c.leads)} /><Stat k="Per lead" v={c.costPerLeadInr == null ? '—' : inr(c.costPerLeadInr)} />
                  <Stat k="Clicks" v={c.clicks.toLocaleString('en-IN')} />
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${CARD} mb-6`}>
        <h2 className="mb-4 font-semibold">Content and conversations</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { k: 'Posts published', v: a.content.postsPublished, s: `${a.content.facebookPosts} Facebook · ${a.content.instagramPosts} Instagram`, c: 'from-pink-50 to-fuchsia-50 text-fuchsia-900' },
            { k: 'Reels made', v: a.content.reelsMade, s: 'Finished videos', c: 'from-violet-50 to-purple-50 text-violet-900' },
            { k: 'Images added', v: a.content.imagesAdded, s: 'AI and uploads', c: 'from-amber-50 to-orange-50 text-orange-900' },
            { k: 'WhatsApp chats', v: a.content.whatsappConversations, s: 'People who wrote in', c: 'from-green-50 to-emerald-50 text-emerald-900' },
            { k: 'Greetings sent', v: a.content.greetingsSent, s: `${a.content.greetingPeople} people`, c: 'from-sky-50 to-cyan-50 text-sky-900' },
            { k: 'Rated hot', v: L.hot, s: 'New leads', c: 'from-rose-50 to-red-50 text-rose-900' },
          ].map((t) => (
            <li key={t.k} className={`rounded-2xl bg-gradient-to-br p-3 ${t.c}`}>
              <p className="text-xs font-medium opacity-80">{t.k}</p>
              <p className="mt-1 font-display text-2xl text-ink">{t.v}</p>
              <p className="text-[0.7rem] opacity-80">{t.s}</p>
            </li>
          ))}
        </ul>
      </section>

      <Website a={a} onSaved={onReload} />
      <p className="mt-4 text-xs text-stone">Counted {new Date(a.generatedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. Spending months are whole calendar months, so a partial period shows the whole month's spend.</p>
    </div>
  )
}

const Stat = ({ k, v }: { k: string; v: string }) => <div><dt className="text-[0.7rem] text-stone">{k}</dt><dd className="font-semibold">{v}</dd></div>

function Bars({ rows, max, empty }: { rows: { key: string; label: React.ReactNode; value: number; cls: string; text: string }[]; max?: number; empty: string }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value))
  if (!rows.some((r) => r.value > 0)) return <p className="text-sm text-stone">{empty}</p>
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} title={`${typeof r.label === 'string' ? r.label : r.key}: ${r.text}`}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate">{r.label}</span><strong className="font-semibold">{r.text}</strong></div>
          <div className="h-2.5 overflow-hidden rounded-full bg-neutral-100">
            <div className={`h-full rounded-full transition-[width] duration-700 ease-out ${r.cls}`} style={{ width: `${(r.value / top) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** One bar per day; hover or tap a day to see its count. Long periods are grouped by week to stay readable. */
function DailyBars({ daily }: { daily: { day: string; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const weekly = daily.length > 62
  const bins = weekly
    ? Array.from({ length: Math.ceil(daily.length / 7) }, (_, i) => { const w = daily.slice(i * 7, i * 7 + 7); return { day: `Week of ${w[0].day}`, count: w.reduce((s, d) => s + d.count, 0) } })
    : daily
  const top = Math.max(1, ...bins.map((b) => b.count))
  const total = bins.reduce((s, b) => s + b.count, 0)
  const fmt = (d: string) => (d.startsWith('Week') ? d : new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))
  const shown = hover == null ? null : bins[hover]
  return (
    <div>
      <p className="mb-2 h-5 text-sm" aria-live="polite">
        {shown ? <><strong>{shown.count}</strong> lead{shown.count === 1 ? '' : 's'} · {fmt(shown.day)}</> : <span className="text-stone">{total ? `${total} in total${weekly ? ', grouped by week' : ''}. Hover or tap a bar.` : 'No new leads in this period yet.'}</span>}
      </p>
      <div className="flex h-40 items-end gap-[2px] border-b border-neutral-200" onMouseLeave={() => setHover(null)}>
        {bins.map((b, i) => (
          <button key={b.day} type="button" aria-label={`${fmt(b.day)}: ${b.count} leads`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
            className="group flex h-full min-w-0 flex-1 items-end">
            <span className={`block w-full rounded-t-[4px] transition-colors ${hover === i ? 'bg-indigo-700' : 'bg-indigo-500 group-hover:bg-indigo-600'}`}
              style={{ height: b.count ? `${Math.max(4, (b.count / top) * 100)}%` : '2px', opacity: b.count ? 1 : 0.25 }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.7rem] text-stone"><span>{fmt(bins[0]?.day ?? '')}</span><span>{fmt(bins[bins.length - 1]?.day ?? '')}</span></div>
    </div>
  )
}

function Website({ a, onSaved }: { a: Analytics; onSaved: () => void }) {
  const { role } = useAuth()
  const toast = useToast()
  const admin = role === 'super_admin' || role === 'admin'
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (admin) getGa4PropertyId().then(setId).catch(() => {}) }, [admin])
  const connect = async () => {
    setBusy(true)
    try {
      await api.saveGa4(id.trim())
      const r = await api.testGa4()
      toast(r.message, r.ok ? 'ok' : 'error')
      if (r.ok) onSaved()
    } catch (e) { toast(errorText(e), 'error') } finally { setBusy(false) }
  }
  const g = a.ga4
  return (
    <section className={CARD}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-orange-400 to-amber-600 p-1.5 text-white"><Glyph d={EYE} /></span>Website visits</h2>
        <p className="text-xs text-stone">Google Analytics 4</p>
      </div>
      {g ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <ul className="grid grid-cols-2 gap-3">
            {[['Visits', g.sessions], ['Visitors', g.users], ['Page views', g.pageViews], ['Key events', g.keyEvents]].map(([k, v]) => (
              <li key={k} className="rounded-2xl bg-gradient-to-br from-orange-50 to-amber-50 p-3"><p className="text-xs text-orange-900/80">{k}</p><p className="font-display text-2xl">{Number(v).toLocaleString('en-IN')}</p></li>
            ))}
          </ul>
          <div className="grid gap-6 sm:grid-cols-2">
            <div><h3 className="mb-3 text-sm font-medium">Visits by channel</h3><Bars rows={g.channels.map((c) => ({ key: c.name, label: c.name, value: c.value, cls: 'bg-orange-500', text: String(c.value) }))} empty="No visits." /></div>
            <div><h3 className="mb-3 text-sm font-medium">Most viewed pages</h3>
              <ol className="space-y-1.5 text-sm">{g.pages.map((p) => <li key={p.name} className="flex justify-between gap-3"><span className="min-w-0 truncate">{p.name}</span><strong>{p.value}</strong></li>)}</ol>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-orange-50 p-4 text-sm text-orange-950">
          <p>{a.ga4Status}</p>
          {admin ? (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="flex-1 text-xs font-medium">GA4 property ID (Admin, Property details)
                <input className="a-input mt-1 w-full" inputMode="numeric" placeholder="412345678" value={id} onChange={(e) => setId(e.target.value)} />
              </label>
              <button type="button" className="a-btn-primary" disabled={busy || !id.trim()} onClick={connect}>{busy ? 'Testing…' : 'Save and test'}</button>
            </div>
          ) : <p className="mt-1 text-xs">An admin connects it in this section.</p>}
          <p className="mt-3 text-xs opacity-80">The server reads Google Analytics with its own Google account; no password or key is stored. The setup guide shows how to give it read access.</p>
        </div>
      )}
    </section>
  )
}
