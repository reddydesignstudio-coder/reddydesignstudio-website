// Admin home dashboard: the day at a glance for the studio. Every number comes from live data; a part whose
// source is not connected yet says "Not connected" instead of showing a figure.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AdminIcon } from '../components/AdminIcon'
import { Spinner, errorText, useToast } from '../components/ui'
import { installStarterContent, updateStarterText } from '../api'
import { uploadsConfigured } from '../../lib/images'
import { useAuth } from '../../context/AuthContext'
import { useActor } from '../marketing/leads/shared'
import { loadHome, type HomeData } from './data'
import {
  SOURCES, STAGES, activity, timeOf, adBudget, ago, credits, inr, kpis, nextFestival, onTrack, tasks, week, weeks, incoming,
  type EventKind, type SourceId, type TaskKind,
} from './derive'

const panel = 'rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6'

export default function HomeDashboard() {
  const actor = useActor()
  const { user } = useAuth()
  const [data, setData] = useState<HomeData | null>(null)
  const reload = () => loadHome(actor).then(setData)
  useEffect(() => {
    reload()
    // Keep every open tab current: reload when the tab comes back into view and every 5 minutes while it is open,
    // so a phone and a computer never show different numbers because one page was opened hours earlier.
    const onShow = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', onShow)
    const timer = window.setInterval(onShow, 5 * 60 * 1000)
    return () => { document.removeEventListener('visibilitychange', onShow); window.clearInterval(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actor])
  if (!data) return <Spinner />
  return <HomeView data={data} name={user?.displayName?.split(' ')[0] ?? ''} onReload={reload} />
}

export function HomeView({ data, name, onReload }: { data: HomeData; name: string; onReload?: () => void }) {
  return (
    <>
      <Hero data={data} name={name} onReload={onReload} />
      <Kpis data={data} />
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="lg:order-2"><Today data={data} /></div>
        <div className="lg:order-1"><LeadsChart data={data} /></div>
      </div>
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.55fr_1fr]">
        <Pipeline data={data} />
        <ThisWeek data={data} />
      </div>
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Money data={data} />
        <WebsiteCard data={data} />
        <ContentCard data={data} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.55fr]">
        <Connections data={data} />
        <Activity data={data} />
      </div>
      <WebsiteSetup data={data} onReload={onReload} />
    </>
  )
}

function NotConnected({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-neutral-50 px-4 py-5 text-center text-xs text-stone"><span className="mb-1 block text-sm font-semibold text-ink">Not connected</span>{children}</p>
}

/* ---------------- Hero ---------------- */

function Hero({ data, name, onReload }: { data: HomeData; name: string; onReload?: () => void }) {
  const actions = [
    { label: 'New lead', icon: 'users', to: '/admin/marketing/leads', cls: 'from-sky-400 to-indigo-500' },
    { label: 'Create a post', icon: 'image', to: '/admin/marketing/social', cls: 'from-fuchsia-500 to-pink-500' },
    { label: 'Make a reel', icon: 'video', to: '/admin/marketing/video', cls: 'from-violet-500 to-purple-600' },
    { label: 'Ask the AI', icon: 'spark', to: '/admin/marketing/assistant', cls: 'from-amber-400 to-orange-500' },
    { label: 'Add a project', icon: 'grid', to: '/admin/projects/new', cls: 'from-emerald-400 to-teal-600' },
  ]
  const now = new Date(data.now)
  const h = now.getHours()
  const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  const calls = tasks(data).filter((x) => x.id.startsWith('l-')).length
  const review = (data.posts ?? []).filter((p) => p.status === 'review').length
  const ad = adBudget(data)
  const parts: ReactNode[] = []
  if (data.leads) parts.push(<><strong className="text-white">{calls} lead{calls === 1 ? '' : 's'}</strong> to follow up</>)
  if (data.posts) parts.push(<><strong className="text-white">{review} post{review === 1 ? '' : 's'}</strong> waiting for approval</>)
  if (ad.spent !== null) parts.push(<><strong className="text-white">{inr(Math.max(0, ad.cap - ad.spent))}</strong> of ad budget left this month</>)
  const track = onTrack(data)
  return (
    <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-ink via-charcoal to-[#3b2a20] p-6 text-bone sm:p-8">
      <span className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-fuchsia-500/25 blur-3xl" aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-28 right-40 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl" aria-hidden="true" />
      <span className="pointer-events-none absolute -left-10 top-10 h-40 w-40 rounded-full bg-amber-500/15 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-bone/55">{now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · {hello}</p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl">{name ? `Welcome back, ${name}` : 'Welcome back'}</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-bone/75">
            {parts.length ? <>Today: {parts.map((p, i) => <span key={i}>{i ? (i === parts.length - 1 ? ' and ' : ', ') : ''}{p}</span>)}.</> : 'Pick a shortcut below or use the menu.'}
          </p>
        </div>
        <div className="relative flex shrink-0 items-center gap-4 rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/10">
          <Ring pct={track?.pct ?? 0} size={64} stroke={7} color={track && track.pct < 60 ? '#fb7185' : '#34d399'} track="rgba(255,255,255,0.12)" label={track ? `${track.pct}%` : '—'} />
          <div className="text-sm">
            <p className="font-semibold text-white">Follow-ups on track</p>
            <p className="text-xs text-bone/65">
              {!track ? 'Lead CRM not connected' : track.open === 0 ? 'No open leads right now' : <>{track.open - track.behind} of {track.open} open leads<br />{track.behind ? `${track.behind} need you` : 'Nothing overdue'}</>}
            </p>
            <p className="mt-1 text-[0.65rem] text-bone/45">
              Updated {timeOf(data.now)}{onReload && <> · <button type="button" className="underline hover:text-bone" onClick={onReload}>Refresh</button></>}
            </p>
          </div>
        </div>
      </div>
      <div className="relative mt-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {actions.map((a, i) => (
          <Link key={a.label} to={a.to}
            className={`group flex items-center gap-2 rounded-2xl bg-white/[0.08] px-3 py-2.5 text-sm font-medium ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:bg-white/[0.14] ${i === actions.length - 1 ? 'col-span-2 sm:col-span-1' : ''}`}>
            <span className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow ${a.cls}`}><AdminIcon name={a.icon} className="h-4 w-4" /></span>
            {a.label}
          </Link>
        ))}
      </div>
    </div>
  )
}

/* ---------------- KPI tiles ---------------- */

function Kpis({ data }: { data: HomeData }) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {kpis(data).map((k) => (
        <Link key={k.id} to={k.to}
          className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-xl sm:p-5 ${k.grad}`}>
          <span className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" aria-hidden="true" />
          <span className="relative flex items-center gap-2 text-xs font-medium text-white/90"><AdminIcon name={k.icon} className="h-4 w-4" /><span className="truncate">{k.label}</span></span>
          <span className="relative mt-2 flex items-end justify-between gap-2">
            <span className="font-display text-4xl font-medium leading-none">{k.value ?? '—'}</span>
            {k.spark && k.spark.some((v) => v > 0) && <Spark values={k.spark} />}
          </span>
          <span className="relative mt-2 block truncate text-xs text-white/85">{k.sub}</span>
        </Link>
      ))}
    </div>
  )
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values, 1)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 70},${24 - (v / max) * 22}`).join(' ')
  const text = `Last ${values.length} weeks: ${values.join(', ')}`
  return (
    <svg viewBox="-2 -2 74 28" className="h-7 w-[4.5rem] shrink-0 overflow-visible" role="img" aria-label={text}>
      <title>{text}</title>
      <polyline points={pts} fill="none" stroke="white" strokeOpacity="0.9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="70" cy={24 - (values[values.length - 1] / max) * 22} r="3" fill="white" />
    </svg>
  )
}

/* ---------------- Leads chart ---------------- */

function LeadsChart({ data }: { data: HomeData }) {
  const [range, setRange] = useState<4 | 12>(12)
  const [hidden, setHidden] = useState<SourceId[]>([])
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const inc = useMemo(() => incoming(data), [data])
  const all = useMemo(() => (inc ? weeks(inc, data.now, 12) : []), [inc, data.now])
  if (!inc) return <section className={panel}><h2 className="mb-4 font-semibold">Leads by source</h2><NotConnected>Leads appear here once the Lead CRM or website enquiries can be read.</NotConnected></section>
  const wk = all.slice(-range)
  const present = SOURCES.filter((s) => s.id !== 'other' || all.some((w) => w.other > 0))
  const shown = present.filter((s) => !hidden.includes(s.id))
  const totals = wk.map((w) => shown.reduce((a, s) => a + w[s.id], 0))
  const top = Math.max(5, Math.ceil(Math.max(...totals, 1) / 5) * 5)
  const sum = totals.reduce((a, b) => a + b, 0)
  const H = 230
  const toggle = (id: SourceId) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : h.length < present.length - 1 ? [...h, id] : h))

  return (
    <section className={panel}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Leads by source</h2>
          <p className="text-xs text-stone"><strong className="text-ink">{sum}</strong> leads and enquiries in the last {range} weeks · tap a source to hide it</p>
        </div>
        <div className="flex gap-2">
          <Seg value={range} onChange={setRange} options={[{ v: 4, l: '4 weeks' }, { v: 12, l: '12 weeks' }]} />
          <button type="button" onClick={() => setTable((t) => !t)} aria-pressed={table} className="rounded-xl px-3 py-1.5 text-xs font-medium text-stone ring-1 ring-black/10 hover:text-ink">{table ? 'Chart' : 'Table'}</button>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {present.map((s) => {
          const off = hidden.includes(s.id)
          return (
            <button key={s.id} type="button" onClick={() => toggle(s.id)} aria-pressed={!off}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition ${off ? 'text-stone/60 ring-black/10' : 'bg-neutral-50 text-ink ring-black/10'}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${off ? 'bg-neutral-300' : s.dot}`} />{s.label}
              <span className="text-stone">{wk.reduce((a, w) => a + w[s.id], 0)}</span>
            </button>
          )
        })}
      </div>

      {table ? (
        <div className="max-h-[260px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white text-stone"><tr><th className="py-1.5 font-medium">Week of</th>{shown.map((s) => <th key={s.id} className="py-1.5 text-right font-medium">{s.label}</th>)}<th className="py-1.5 text-right font-medium">Total</th></tr></thead>
            <tbody className="divide-y divide-black/[0.05]">
              {wk.map((w, i) => <tr key={w.label}><td className="py-1.5">{w.label}</td>{shown.map((s) => <td key={s.id} className="py-1.5 text-right tabular-nums">{w[s.id]}</td>)}<td className="py-1.5 text-right font-semibold tabular-nums">{totals[i]}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" onMouseLeave={() => setHover(null)}>
          {sum === 0 && <p className="pointer-events-none absolute inset-x-8 top-16 z-10 rounded-xl bg-sky-50 px-3 py-2 text-center text-xs text-sky-900">No leads in these weeks yet. Bars appear as enquiries and leads come in.</p>}
          <div className="flex">
            <div className="flex w-6 shrink-0 flex-col justify-between pb-6 text-right text-[0.65rem] text-stone" style={{ height: H + 24 }}>
              <span>{top}</span><span>{top / 2}</span><span>0</span>
            </div>
            <div className="relative min-w-0 flex-1 pl-2">
              <div className="pointer-events-none absolute inset-x-2 top-0 border-t border-dashed border-black/[0.07]" />
              <div className="pointer-events-none absolute inset-x-2 border-t border-dashed border-black/[0.07]" style={{ top: H / 2 }} />
              <div className="flex items-end gap-1 sm:gap-1.5" style={{ height: H }}>
                {wk.map((w, i) => (
                  <button key={w.label} type="button" aria-label={`Week of ${w.label}: ${totals[i]} leads`}
                    onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
                    className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                    <span className={`absolute inset-0 rounded-lg transition ${hover === i ? 'bg-neutral-100' : ''}`} />
                    <span className="relative mx-auto flex w-full max-w-[2.25rem] flex-col-reverse gap-[2px]">
                      {shown.map((s, j) => w[s.id] > 0 && (
                        <span key={s.id} className={`block transition-all duration-500 ${shown.slice(j + 1).every((x) => !w[x.id]) ? 'rounded-t' : ''}`}
                          style={{ height: Math.max(2, (w[s.id] / top) * (H - 8) - 2), background: s.color }} />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex gap-1 sm:gap-1.5">
                {wk.map((w, i) => <span key={w.label} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap text-[0.6rem] text-stone ${range === 12 && (wk.length - 1 - i) % 3 ? 'invisible sm:visible' : ''}`}>{w.label}</span>)}
              </div>
              {hover !== null && (
                <div className="pointer-events-none absolute top-2 z-10 w-44 rounded-xl bg-ink px-3 py-2 text-xs text-white shadow-xl"
                  style={{ left: `clamp(0px, calc(${((hover + 0.5) / wk.length) * 100}% - 5.5rem), calc(100% - 11rem))` }}>
                  <p className="mb-1 font-semibold">Week of {wk[hover].label}</p>
                  {shown.map((s) => <p key={s.id} className="flex justify-between"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}</span><span className="tabular-nums">{wk[hover][s.id]}</span></p>)}
                  <p className="mt-1 flex justify-between border-t border-white/15 pt-1 font-semibold"><span>Total</span><span>{totals[hover]}</span></p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function Seg<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-neutral-100 p-0.5" role="group">
      {options.map((o) => (
        <button key={String(o.v)} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}
          className={`rounded-[10px] px-2.5 py-1 text-xs font-medium transition ${value === o.v ? 'bg-white text-ink shadow' : 'text-stone hover:text-ink'}`}>{o.l}</button>
      ))}
    </div>
  )
}

/* ---------------- Needs you today ---------------- */

/** Ticks only hide an item on this device for today; they never change the lead or post itself. */
const doneKey = () => `prds-home-done-${new Date().toDateString()}`
function Today({ data }: { data: HomeData }) {
  const [tab, setTab] = useState<'all' | TaskKind>('all')
  const [done, setDone] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(doneKey()) ?? '[]') } catch { return [] }
  })
  const [more, setMore] = useState(false)
  const items = useMemo(() => tasks(data), [data])
  const all = items.filter((t) => tab === 'all' || t.kind === tab)
  const list = more ? all : all.slice(0, 5)
  const left = items.filter((t) => !done.includes(t.id)).length
  const KIND = { leads: 'bg-sky-500', content: 'bg-fuchsia-500', money: 'bg-emerald-500' }
  const tick = (id: string) => setDone((d) => {
    const next = d.includes(id) ? d.filter((x) => x !== id) : [...d, id]
    try { localStorage.setItem(doneKey(), JSON.stringify(next)) } catch { /* private browsing */ }
    return next
  })
  return (
    <section className={`${panel} h-full`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">Needs you today</h2>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold text-white ${left ? 'bg-rose-500' : 'bg-emerald-500'}`}>{left ? `${left} to do` : 'All clear'}</span>
      </div>
      <Seg value={tab} onChange={setTab} options={[{ v: 'all', l: 'All' }, { v: 'leads', l: 'Leads' }, { v: 'content', l: 'Content' }, { v: 'money', l: 'Money' }]} />
      {list.length === 0 && <p className="mt-3 rounded-2xl bg-emerald-50 px-4 py-6 text-center text-sm text-emerald-900">Nothing waiting here. Nice work.</p>}
      <ul className="mt-3 space-y-2">
        {list.map((t) => {
          const isDone = done.includes(t.id)
          return (
            <li key={t.id} className={`flex items-start gap-3 rounded-2xl p-2.5 ring-1 transition ${isDone ? 'bg-neutral-50 opacity-60 ring-transparent' : t.urgent ? 'bg-rose-50/60 ring-rose-200' : 'ring-black/[0.06] hover:bg-neutral-50'}`}>
              <button type="button" aria-label={isDone ? 'Mark as not done' : 'Mark as done for today'} onClick={() => tick(t.id)}
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[0.65rem] text-white transition ${isDone ? 'border-emerald-500 bg-emerald-500' : 'border-black/20 hover:border-emerald-500'}`}>{isDone ? '✓' : ''}</button>
              <Link to={t.to} className="min-w-0 flex-1">
                <span className={`block text-sm font-medium ${isDone ? 'line-through' : ''}`}>{t.title}</span>
                <span className="block truncate text-xs text-stone">{t.detail}</span>
              </Link>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className={`h-1.5 w-6 rounded-full ${KIND[t.kind]}`} aria-hidden="true" />
                <span className={`text-[0.68rem] font-medium ${t.urgent && !isDone ? 'text-rose-700' : 'text-stone'}`}>{t.when}</span>
                <Link to={t.to} className="rounded-full bg-ink px-2.5 py-0.5 text-[0.68rem] font-semibold text-white hover:bg-ink/80">Open</Link>
              </span>
            </li>
          )
        })}
      </ul>
      {all.length > 5 && <button type="button" onClick={() => setMore((m) => !m)} className="mt-2 w-full rounded-xl py-1.5 text-xs font-medium text-stone hover:bg-neutral-50 hover:text-ink">{more ? 'Show less' : `Show ${all.length - 5} more`}</button>}
      {!data.leads && <p className="mt-3 text-[0.68rem] text-stone">Lead follow-ups are not included: the Lead CRM could not be read.</p>}
    </section>
  )
}

/* ---------------- Pipeline ---------------- */

function Pipeline({ data }: { data: HomeData }) {
  const [sel, setSel] = useState('new')
  if (!data.leads) return <section className={panel}><h2 className="mb-4 font-semibold">Lead pipeline</h2><NotConnected>The Lead CRM could not be read.</NotConnected></section>
  const leads = data.leads
  const stages = STAGES.map((s) => ({ ...s, leads: leads.filter((l) => (s.statuses as string[]).includes(l.status)) }))
  const total = stages.reduce((a, s) => a + s.leads.length, 0)
  const stage = stages.find((s) => s.id === sel)!
  const openLeads = leads.filter((l) => l.status !== 'WON' && l.status !== 'LOST')
  const grow = (n: number) => ({ flexGrow: total ? n : 1, flexBasis: 0, minWidth: '3.25rem' })
  return (
    <section className={panel}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Lead pipeline</h2>
        <p className="text-xs text-stone">{total} open and won leads · tap a stage to see who is in it</p>
      </div>
      <div className="flex h-12 gap-[2px] overflow-hidden rounded-2xl bg-neutral-100">
        {stages.map((s) => (
          <button key={s.id} type="button" onClick={() => setSel(s.id)} aria-pressed={sel === s.id} title={`${s.label}: ${s.leads.length}`}
            className={`relative flex items-center justify-center text-sm font-semibold text-white transition-all duration-300 ${s.cls} ${sel === s.id ? '' : 'opacity-70 hover:opacity-100'}`}
            style={grow(s.leads.length)}>
            {s.leads.length}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-[2px] text-center text-[0.68rem] text-stone">
        {stages.map((s) => <button key={s.id} type="button" onClick={() => setSel(s.id)} style={grow(s.leads.length)} className={`truncate ${sel === s.id ? 'font-semibold text-ink' : ''}`}>{s.label}</button>)}
      </div>
      <div className={`mt-4 rounded-2xl p-4 ${stage.soft}`}>
        <p className="mb-2 text-xs font-semibold">{stage.label} · {stage.leads.length} {stage.leads.length === 1 ? 'lead' : 'leads'}</p>
        {stage.leads.length === 0 ? <p className="text-xs opacity-80">Nobody at this stage right now.</p> : (
          <div className="flex flex-wrap gap-1.5">
            {stage.leads.slice(0, 12).map((l) => <Link key={l.id} to={`/admin/marketing/leads/${l.id}`} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium shadow-sm ring-1 ring-black/[0.05] hover:shadow">{l.fullName}</Link>)}
            {stage.leads.length > 12 && <Link to="/admin/marketing/leads" className="rounded-full px-2.5 py-1 text-xs font-medium underline">+{stage.leads.length - 12} more</Link>}
          </div>
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Mini label="Hot leads" value={String(openLeads.filter((l) => l.temperature === 'HOT').length)} />
        <Mini label="Open leads" value={String(openLeads.length)} />
        <Mini label="Lost" value={String(leads.filter((l) => l.status === 'LOST').length)} />
      </div>
    </section>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-neutral-50 px-2 py-3">
      <p className="font-display text-xl">{value}</p>
      <p className="text-[0.68rem] text-stone">{label}</p>
    </div>
  )
}

/* ---------------- Next 7 days ---------------- */

const EVENT_STYLE: Record<EventKind, { label: string; dot: string; chip: string }> = {
  call: { label: 'Follow-up', dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-900 ring-sky-200' },
  visit: { label: 'Site visit', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-900 ring-amber-200' },
  post: { label: 'Post', dot: 'bg-fuchsia-500', chip: 'bg-fuchsia-50 text-fuchsia-900 ring-fuchsia-200' },
  festival: { label: 'Festival', dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-900 ring-rose-200' },
  event: { label: 'Studio event', dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-900 ring-violet-200' },
}
function ThisWeek({ data }: { data: HomeData }) {
  const [sel, setSel] = useState(0)
  const days = useMemo(() => week(data), [data])
  const day = days[sel]
  return (
    <section className={panel}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Next 7 days</h2>
        <Link to="/admin/marketing/calendar" className="text-xs font-medium text-clay hover:underline">Open calendar →</Link>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => (
          <button key={d.from} type="button" onClick={() => setSel(i)} aria-pressed={sel === i}
            className={`flex flex-col items-center rounded-2xl py-2 transition ${sel === i ? 'bg-ink text-white shadow-lg' : d.today ? 'bg-sky-50 ring-1 ring-sky-200' : 'hover:bg-neutral-50'}`}>
            <span className={`text-[0.62rem] uppercase tracking-wider ${sel === i ? 'text-white/70' : 'text-stone'}`}>{d.day}</span>
            <span className="font-display text-lg leading-tight">{d.date}</span>
            <span className="mt-1 flex h-1.5 gap-0.5">{d.items.slice(0, 3).map((it, j) => <span key={j} className={`h-1.5 w-1.5 rounded-full ${EVENT_STYLE[it.kind].dot}`} />)}</span>
          </button>
        ))}
      </div>
      <ul className="mt-4 min-h-[7rem] space-y-2">
        {day.items.length === 0 && <li className="rounded-2xl bg-neutral-50 p-4 text-center text-xs text-stone">Nothing planned. A good day to make content.</li>}
        {day.items.map((it, j) => (
          <li key={j}>
            <Link to={it.to} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ring-1 ring-inset transition hover:shadow-sm ${EVENT_STYLE[it.kind].chip}`}>
              <span className="w-14 shrink-0 text-xs font-semibold tabular-nums">{it.time ?? 'All day'}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{it.text}</span>
              <span className="shrink-0 text-[0.65rem] font-semibold uppercase tracking-wider opacity-70">{EVENT_STYLE[it.kind].label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-3 text-[0.68rem] text-stone">
        {Object.values(EVENT_STYLE).map((e) => <span key={e.label} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${e.dot}`} />{e.label}</span>)}
      </div>
    </section>
  )
}

/* ---------------- Money ---------------- */

function Money({ data }: { data: HomeData }) {
  const ad = adBudget(data)
  const pct = ad.spent === null || !ad.cap ? 0 : Math.round((ad.spent / ad.cap) * 100)
  const LEVEL = { ok: 'bg-emerald-500', low: 'bg-amber-500', out: 'bg-red-500', unknown: 'bg-neutral-300' }
  const list = credits(data).filter((c) => c.id !== 'metaAds')
  return (
    <section className={panel}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Budget &amp; credits</h2>
        <Link to="/admin/marketing/integrations" className="text-xs font-medium text-clay hover:underline">Settings →</Link>
      </div>
      <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 p-4">
        <Ring pct={Math.min(100, pct)} size={76} stroke={9} color={pct >= 80 ? '#ef4444' : '#6366f1'} track="#ffffff" label={ad.spent === null ? '—' : `${pct}%`} dark />
        <div className="min-w-0">
          <p className="text-xs font-medium text-indigo-900/70">Facebook &amp; Instagram ads</p>
          {ad.spent === null ? (
            <>
              <p className="font-display text-2xl">{inr(ad.cap)}<span className="text-sm text-stone"> limit</span></p>
              <p className="text-xs text-stone">Spend: not connected yet. Ads never start without your approval.</p>
            </>
          ) : (
            <>
              <p className="font-display text-2xl">{inr(ad.spent)}<span className="text-sm text-stone"> of {inr(ad.cap)}</span></p>
              <p className="text-xs text-stone">{inr(Math.max(0, ad.cap - ad.spent))} left this month</p>
            </>
          )}
        </div>
      </div>
      <ul className="mt-4 space-y-3">
        {list.map((c) => (
          <li key={c.id}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate">{c.name}</span>
              <span className={`shrink-0 text-right text-xs font-semibold ${c.level === 'unknown' ? 'text-stone' : ''}`}>{c.text}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100">
              <div className={`h-full rounded-full ${LEVEL[c.level]}`} style={{ width: `${c.pct === null ? 0 : Math.max(c.pct, 3)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {list.every((c) => c.level === 'unknown') && <p className="mt-3 text-[0.68rem] text-stone">Balances are checked every hour by the marketing server once it is deployed.</p>}
    </section>
  )
}

/* ---------------- Website ---------------- */

function WebsiteCard({ data }: { data: HomeData }) {
  const p = data.projects
  const published = p?.filter((x) => x.status === 'published') ?? null
  const ga = data.ga4
  const pages = ga?.pages.slice(0, 4) ?? []
  const topMax = Math.max(1, ...pages.map((x) => x.value))
  return (
    <section className={panel}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Website</h2>
        <a href="/" target="_blank" rel="noopener" className="text-xs font-medium text-clay hover:underline">View site →</a>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Link to="/admin/projects"><Mini label="Published" value={published ? String(published.length) : '—'} /></Link>
        <Link to="/admin/projects"><Mini label="Drafts" value={p && published ? String(p.length - published.length) : '—'} /></Link>
        <Link to="/admin/featured"><Mini label="On home slider" value={published ? String(published.filter((x) => x.featured).length) : '—'} /></Link>
      </div>
      <div className="mt-4">
        <p className="text-xs text-stone">Visitors this month (Google Analytics)</p>
        {ga ? (
          <>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <p className="font-display text-2xl">{ga.pageViews.toLocaleString('en-IN')} <span className="font-sans text-xs text-stone">page views</span></p>
              <p className="font-display text-2xl">{ga.users.toLocaleString('en-IN')} <span className="font-sans text-xs text-stone">visitors</span></p>
            </div>
            <ul className="mt-3 space-y-1.5">
              {pages.map((x) => (
                <li key={x.name} className="flex items-center gap-2 text-xs" title={`${x.name}: ${x.value} views`}>
                  <span className="w-20 shrink-0 truncate">{x.name}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${(x.value / topMax) * 100}%` }} /></span>
                  <span className="w-10 shrink-0 text-right tabular-nums text-stone">{x.value.toLocaleString('en-IN')}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-2"><NotConnected>{data.ga4Status || 'Visitor numbers appear once Google Analytics reports are connected.'}</NotConnected></div>
        )}
      </div>
    </section>
  )
}

/* ---------------- Posts & reels ---------------- */

function ContentCard({ data }: { data: HomeData }) {
  const posts = data.posts
  const monthStart = new Date(new Date(data.now).getFullYear(), new Date(data.now).getMonth(), 1).getTime()
  const counts = posts ? [
    { label: 'Drafts', n: posts.filter((x) => x.status === 'draft').length, cls: 'from-slate-400 to-slate-500' },
    { label: 'Waiting approval', n: posts.filter((x) => x.status === 'review').length, cls: 'from-amber-400 to-orange-500' },
    { label: 'Scheduled', n: posts.filter((x) => x.status === 'scheduled').length, cls: 'from-sky-500 to-indigo-500' },
    { label: 'Published this month', n: posts.filter((x) => x.status === 'published' && (x.publishedAt ?? 0) >= monthStart).length, cls: 'from-emerald-500 to-teal-600' },
  ] : null
  const fest = nextFestival(data)
  const reels = data.reels ? data.reels.filter((r) => r.createdAt >= monthStart).length : null
  const clips = data.clips ? data.clips.filter((c) => c.status === 'done').length : 0
  return (
    <section className={panel}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Posts &amp; reels</h2>
        <Link to="/admin/marketing/social" className="text-xs font-medium text-clay hover:underline">Open →</Link>
      </div>
      {counts ? (
        <div className="grid grid-cols-2 gap-2">
          {counts.map((c) => (
            <Link key={c.label} to="/admin/marketing/social" className={`rounded-2xl bg-gradient-to-br p-3 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${c.cls}`}>
              <p className="font-display text-3xl leading-none">{c.n}</p>
              <p className="mt-1 text-xs text-white/90">{c.label}</p>
            </Link>
          ))}
        </div>
      ) : <NotConnected>Posts could not be read.</NotConnected>}
      {fest && (
        <div className="mt-4 rounded-2xl bg-gradient-to-r from-rose-50 to-amber-50 p-4 ring-1 ring-rose-100">
          <p className="text-xs font-semibold text-rose-900">Coming up: {fest.name} · {fest.dateLabel}</p>
          <p className="mt-1 text-xs text-stone">{fest.hasPost ? 'A post for this day is already in your list.' : `No post yet. Idea: ${fest.idea}.`}</p>
          <Link to="/admin/marketing/calendar" className="mt-2 inline-block rounded-xl bg-white px-3 py-1.5 text-xs font-semibold shadow-sm ring-1 ring-black/[0.06] hover:shadow">{fest.hasPost ? 'See calendar' : 'Plan a greeting'}</Link>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-violet-50 p-3 text-xs ring-1 ring-violet-100">
        <span><strong className="font-semibold text-violet-900">Reels this month</strong><br /><span className="text-stone">{reels === null ? 'Not connected' : `${reels} made · ${clips} clips in library`}</span></span>
        <Link to="/admin/marketing/video" className="shrink-0 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 px-3 py-1.5 font-semibold text-white shadow">Make a reel</Link>
      </div>
    </section>
  )
}

/* ---------------- Connections ---------------- */

function Connections({ data }: { data: HomeData }) {
  const STATE = {
    live: { dot: 'bg-emerald-500', text: 'Live', cls: 'text-emerald-800' },
    waiting: { dot: 'bg-amber-500', text: 'Waiting', cls: 'text-amber-800' },
    off: { dot: 'bg-neutral-400', text: 'Off', cls: 'text-neutral-600' },
  }
  const server = data.spend !== null
  const ga = Boolean(import.meta.env.VITE_GA_MEASUREMENT_ID)
  const checked = Object.values(data.credits ?? {}).map((c) => c?.checkedAt ?? 0).sort((a, b) => b - a)[0]
  const list: { name: string; state: keyof typeof STATE; note: string; to: string }[] = [
    { name: 'Website', state: 'live', note: 'Published', to: '/admin/site' },
    { name: 'Lead CRM', state: data.leads ? 'live' : 'off', note: data.leads ? 'Working' : 'Cannot be read', to: '/admin/marketing/leads' },
    { name: 'Analytics tag', state: ga ? 'live' : 'off', note: ga ? 'On the website' : 'Not added', to: '/admin/marketing/analytics' },
    { name: 'Marketing server', state: server ? 'live' : 'waiting', note: server ? 'Running' : 'Not deployed yet', to: '/admin/marketing/integrations' },
    { name: 'Meta ads + posts', state: data.ads ? 'live' : data.metaLinked ? 'waiting' : 'off', note: data.ads ? 'Synced' : data.metaLinked ? 'Needs server' : 'Not set up', to: '/admin/marketing/facebook-ads' },
    { name: 'Visitor reports', state: data.ga4 ? 'live' : 'waiting', note: data.ga4 ? 'Working' : server ? 'Not set up' : 'Needs server', to: '/admin/marketing/analytics' },
    { name: 'WhatsApp', state: data.whatsapp.configured ? (server ? 'live' : 'waiting') : 'off', note: data.whatsapp.configured ? (server ? 'Working' : 'Needs server') : 'Not set up', to: '/admin/marketing/whatsapp' },
    { name: 'Credit alerts', state: checked ? 'live' : 'waiting', note: checked ? `Checked ${ago(checked, data.now)}` : 'Needs server', to: '/admin/marketing/integrations' },
  ]
  const live = list.filter((c) => c.state === 'live').length
  return (
    <section className={panel}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Connections</h2>
        <span className="text-xs text-stone">{live} of {list.length} live</span>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {list.map((c) => (
          <li key={c.name}>
            <Link to={c.to} className="block rounded-2xl bg-neutral-50 p-3 transition hover:bg-neutral-100">
              <p className="flex items-center gap-1.5 text-xs font-semibold"><span className={`h-2 w-2 shrink-0 rounded-full ${STATE[c.state].dot}`} /><span className="truncate">{c.name}</span></p>
              <p className={`mt-0.5 text-[0.68rem] ${STATE[c.state].cls}`}>{STATE[c.state].text} · {c.note}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------------- Activity ---------------- */

function Activity({ data }: { data: HomeData }) {
  const items = activity(data)
  return (
    <section className={panel}>
      <h2 className="mb-4 font-semibold">Recent activity</h2>
      {items.length === 0 ? <p className="rounded-2xl bg-neutral-50 p-4 text-center text-xs text-stone">Nothing yet. New enquiries, leads, posts and reels will show up here.</p> : (
        <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-4 before:top-2 before:w-px before:bg-black/[0.08]">
          {items.map((a, i) => (
            <li key={i}>
              <Link to={a.to} className="relative flex items-start gap-3 hover:opacity-80">
                <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${a.cls}`}><AdminIcon name={a.icon} className="h-4 w-4" /></span>
                <p className="min-w-0 flex-1 pt-1 text-sm"><strong className="font-semibold">{a.who}</strong> {a.what}</p>
                <span className="shrink-0 pt-1.5 text-[0.68rem] text-stone">{ago(a.at, data.now)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/* ---------------- Website setup (kept from the old overview) ---------------- */

function WebsiteSetup({ data, onReload }: { data: HomeData; onReload?: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (!data.setup) return null
  const published = (data.projects ?? []).filter((p) => p.status === 'published')
  const steps = [
    { done: data.setup.starterInstalled, label: 'Install the starter content so every page can be edited', to: '' },
    { done: uploadsConfigured, label: 'Connect Cloudinary for photo uploads (setup guide, Step 4)', to: '' },
    { done: published.length > 0, label: 'Add and publish your first project', to: '/admin/projects' },
    { done: published.some((p) => p.featured), label: 'Choose featured projects for the homepage carousel', to: '/admin/featured' },
    { done: data.setup.locationsReady > 0, label: 'Add your studio locations and switch them On', to: '/admin/locations' },
  ]
  const run = async (fn: () => Promise<string>) => {
    setBusy(true)
    try {
      toast(await fn())
      onReload?.()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const allDone = steps.every((s) => s.done)
  return (
    <section className={`${panel} mt-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Website setup</h2>
          <p className="text-xs text-stone">{allDone ? 'All set-up steps are done.' : `${steps.filter((s) => s.done).length} of ${steps.length} set-up steps done.`}</p>
        </div>
        {data.setup.starterInstalled ? (
          <button type="button" className="a-btn" disabled={busy} title="Fills empty fields and earlier starter text from the company profile. Never touches what you wrote yourself."
            onClick={() => run(async () => { const r = await updateStarterText(); return r.fields ? `Updated ${r.fields} fields in ${r.docs} places.` : 'Everything is already up to date, or you have written your own content.' })}>
            {busy ? 'Updating…' : 'Update starter content'}
          </button>
        ) : (
          <button type="button" className="a-btn-primary" disabled={busy} onClick={() => run(async () => `Starter content installed (${await installStarterContent()} items). You can now edit every page.`)}>
            {busy ? 'Installing…' : 'Install starter content'}
          </button>
        )}
      </div>
      {!allDone && (
        <ol className="mt-4 grid gap-2 sm:grid-cols-2">
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${s.done ? 'bg-emerald-600 text-white' : 'border border-black/25'}`} aria-hidden="true">{s.done ? '✓' : ''}</span>
              <span className={s.done ? 'text-stone line-through' : ''}>{s.to && !s.done ? <Link className="underline" to={s.to}>{s.label}</Link> : s.label}<span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/* ---------------- Shared ---------------- */

function Ring({ pct, size, stroke, color, track, label, dark }: { pct: number; size: number; stroke: number; color: string; track: string; label: string; dark?: boolean }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />}
      </svg>
      <span className={`absolute font-display text-base font-medium ${dark ? 'text-ink' : 'text-white'}`}>{label}</span>
    </span>
  )
}
