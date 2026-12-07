// Admin home dashboard (DESIGN PREVIEW). Runs on the sample data in ./sample.ts so the layout can be approved
// first. Nothing here is wired to Firebase yet.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminIcon } from '../components/AdminIcon'
import {
  ACTIVITY, BUDGET, CONNECTIONS, CONTENT, CREDITS, EVENT_STYLE, KPIS, SOURCES, STAGES, TASKS, WEBSITE, WEEKS, WEEK_DAYS,
  type SourceId, type TaskKind,
} from './sample'

const panel = 'rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6'
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

export default function HomeDashboard({ name = 'Prashanth' }: { name?: string }) {
  return (
    <>
      <div className="mb-4 flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
        <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-white">Sample data</span>
        Design preview. Every number on this page is made up. The real dashboard shows only live data, and “Not connected” where a source isn’t set up.
      </div>
      <Hero name={name} />
      <Kpis />
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="lg:order-2"><Today /></div>
        <div className="lg:order-1"><LeadsChart /></div>
      </div>
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.55fr_1fr]">
        <Pipeline />
        <ThisWeek />
      </div>
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Money />
        <WebsiteCard />
        <ContentCard />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.55fr]">
        <Connections />
        <Activity />
      </div>
    </>
  )
}

/* ---------------- Hero ---------------- */

function Hero({ name }: { name: string }) {
  const actions = [
    { label: 'New lead', icon: 'users', to: '/admin/marketing/leads', cls: 'from-sky-400 to-indigo-500' },
    { label: 'Create a post', icon: 'image', to: '/admin/marketing/social', cls: 'from-fuchsia-500 to-pink-500' },
    { label: 'Make a reel', icon: 'video', to: '/admin/marketing/video', cls: 'from-violet-500 to-purple-600' },
    { label: 'Ask the AI', icon: 'spark', to: '/admin/marketing/assistant', cls: 'from-amber-400 to-orange-500' },
    { label: 'Add a project', icon: 'grid', to: '/admin/projects/new', cls: 'from-emerald-400 to-teal-600' },
  ]
  return (
    <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-ink via-charcoal to-[#3b2a20] p-6 text-bone sm:p-8">
      <span className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-fuchsia-500/25 blur-3xl" aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-28 right-40 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl" aria-hidden="true" />
      <span className="pointer-events-none absolute -left-10 top-10 h-40 w-40 rounded-full bg-amber-500/15 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-bone/55">Monday, 7 December · Good evening</p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl">Welcome back, {name}</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-bone/75">
            You have <strong className="text-white">2 calls</strong> to make today, <strong className="text-white">2 posts</strong> waiting for your approval and{' '}
            <strong className="text-white">{inr(BUDGET.adsCap - BUDGET.adsSpent)}</strong> of ad budget left this month.
          </p>
        </div>
        <div className="relative flex shrink-0 items-center gap-4 rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/10">
          <Ring pct={68} size={64} stroke={7} color="#34d399" track="rgba(255,255,255,0.12)" label="68" />
          <div className="text-sm">
            <p className="font-semibold text-white">Studio health</p>
            <p className="text-xs text-bone/65">Leads up, replies on time.<br />2 things need you.</p>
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

function Kpis() {
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {KPIS.map((k) => (
        <Link key={k.id} to={k.to}
          className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-xl sm:p-5 ${k.grad}`}>
          <span className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" aria-hidden="true" />
          <span className="relative flex items-center gap-2 text-xs font-medium text-white/90"><AdminIcon name={k.icon} className="h-4 w-4" /><span className="truncate">{k.label}</span></span>
          <span className="relative mt-2 flex items-end justify-between gap-2">
            <span className="font-display text-4xl font-medium leading-none">{k.value}</span>
            <Spark values={k.spark} />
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
  return (
    <svg viewBox="-2 -2 74 28" className="h-7 w-[4.5rem] shrink-0 overflow-visible" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="white" strokeOpacity="0.9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="70" cy={24 - (values[values.length - 1] / max) * 22} r="3" fill="white" />
    </svg>
  )
}

/* ---------------- Leads chart ---------------- */

function LeadsChart() {
  const [range, setRange] = useState<4 | 12>(12)
  const [hidden, setHidden] = useState<SourceId[]>([])
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const weeks = WEEKS.slice(-range)
  const shown = SOURCES.filter((s) => !hidden.includes(s.id))
  const totals = weeks.map((w) => shown.reduce((a, s) => a + w[s.id], 0))
  const max = Math.max(...totals, 1)
  const top = Math.ceil(max / 5) * 5
  const sum = totals.reduce((a, b) => a + b, 0)
  const H = 230
  const toggle = (id: SourceId) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : h.length < SOURCES.length - 1 ? [...h, id] : h))

  return (
    <section className={panel}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Leads by source</h2>
          <p className="text-xs text-stone"><strong className="text-ink">{sum}</strong> leads in the last {range} weeks · tap a source to hide it</p>
        </div>
        <div className="flex gap-2">
          <Seg value={range} onChange={setRange} options={[{ v: 4, l: '4 weeks' }, { v: 12, l: '12 weeks' }]} />
          <button type="button" onClick={() => setTable((t) => !t)} aria-pressed={table} className="rounded-xl px-3 py-1.5 text-xs font-medium text-stone ring-1 ring-black/10 hover:text-ink">{table ? 'Chart' : 'Table'}</button>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {SOURCES.map((s) => {
          const off = hidden.includes(s.id)
          return (
            <button key={s.id} type="button" onClick={() => toggle(s.id)} aria-pressed={!off}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition ${off ? 'text-stone/60 ring-black/10' : 'bg-neutral-50 text-ink ring-black/10'}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${off ? 'bg-neutral-300' : s.dot}`} />{s.label}
              <span className="text-stone">{weeks.reduce((a, w) => a + w[s.id], 0)}</span>
            </button>
          )
        })}
      </div>

      {table ? (
        <div className="max-h-[220px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white text-stone"><tr><th className="py-1.5 font-medium">Week of</th>{shown.map((s) => <th key={s.id} className="py-1.5 text-right font-medium">{s.label}</th>)}<th className="py-1.5 text-right font-medium">Total</th></tr></thead>
            <tbody className="divide-y divide-black/[0.05]">
              {weeks.map((w, i) => <tr key={w.label}><td className="py-1.5">{w.label}</td>{shown.map((s) => <td key={s.id} className="py-1.5 text-right tabular-nums">{w[s.id]}</td>)}<td className="py-1.5 text-right font-semibold tabular-nums">{totals[i]}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" onMouseLeave={() => setHover(null)}>
          <div className="flex">
            <div className="flex w-6 shrink-0 flex-col justify-between pb-6 text-right text-[0.65rem] text-stone" style={{ height: H + 24 }}>
              <span>{top}</span><span>{top / 2}</span><span>0</span>
            </div>
            <div className="relative min-w-0 flex-1 pl-2">
              <div className="pointer-events-none absolute inset-x-2 top-0 border-t border-dashed border-black/[0.07]" />
              <div className="pointer-events-none absolute inset-x-2 border-t border-dashed border-black/[0.07]" style={{ top: H / 2 }} />
              <div className="flex items-end gap-1 sm:gap-1.5" style={{ height: H }}>
                {weeks.map((w, i) => (
                  <button key={w.label} type="button" aria-label={`Week of ${w.label}: ${totals[i]} leads`}
                    onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
                    className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                    <span className={`absolute inset-x-0 inset-y-0 rounded-lg transition ${hover === i ? 'bg-neutral-100' : ''}`} />
                    <span className="relative mx-auto flex w-full max-w-[2.25rem] flex-col-reverse gap-[2px]">
                      {shown.map((s, j) => w[s.id] > 0 && (
                        <span key={s.id} className={`block transition-all duration-500 ${j === shown.length - 1 || shown.slice(j + 1).every((x) => !w[x.id]) ? 'rounded-t' : ''}`}
                          style={{ height: (w[s.id] / top) * (H - 8) - 2, background: s.color }} />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex gap-1 sm:gap-1.5">
                {weeks.map((w, i) => <span key={w.label} className={`min-w-0 flex-1 truncate text-center text-[0.6rem] text-stone ${range === 12 && i % 2 ? 'invisible sm:visible' : ''}`}>{w.label}</span>)}
              </div>
              {hover !== null && (
                <div className="pointer-events-none absolute top-2 z-10 w-40 rounded-xl bg-ink px-3 py-2 text-xs text-white shadow-xl"
                  style={{ left: `clamp(0px, calc(${((hover + 0.5) / weeks.length) * 100}% - 5rem), calc(100% - 10rem))` }}>
                  <p className="mb-1 font-semibold">Week of {weeks[hover].label}</p>
                  {shown.map((s) => <p key={s.id} className="flex justify-between"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}</span><span className="tabular-nums">{weeks[hover][s.id]}</span></p>)}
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

function Today() {
  const [tab, setTab] = useState<'all' | TaskKind>('all')
  const [done, setDone] = useState<string[]>([])
  const [more, setMore] = useState(false)
  const tabs: { v: 'all' | TaskKind; l: string }[] = [{ v: 'all', l: 'All' }, { v: 'leads', l: 'Leads' }, { v: 'content', l: 'Content' }, { v: 'money', l: 'Money' }]
  const all = TASKS.filter((t) => tab === 'all' || t.kind === tab)
  const list = more ? all : all.slice(0, 5)
  const left = TASKS.filter((t) => !done.includes(t.id)).length
  const KIND = { leads: 'bg-sky-500', content: 'bg-fuchsia-500', money: 'bg-emerald-500' }
  return (
    <section className={`${panel} h-full`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">Needs you today</h2>
        <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold text-white">{left} to do</span>
      </div>
      <Seg value={tab} onChange={setTab} options={tabs.map((t) => ({ v: t.v, l: t.l }))} />
      <ul className="mt-3 space-y-2">
        {list.map((t) => {
          const isDone = done.includes(t.id)
          return (
            <li key={t.id} className={`flex items-start gap-3 rounded-2xl p-2.5 ring-1 transition ${isDone ? 'bg-neutral-50 opacity-60 ring-transparent' : t.urgent ? 'bg-rose-50/60 ring-rose-200' : 'ring-black/[0.06] hover:bg-neutral-50'}`}>
              <button type="button" aria-label={isDone ? 'Mark as not done' : 'Mark as done'} onClick={() => setDone((d) => (isDone ? d.filter((x) => x !== t.id) : [...d, t.id]))}
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[0.65rem] text-white transition ${isDone ? 'border-emerald-500 bg-emerald-500' : 'border-black/20 hover:border-emerald-500'}`}>{isDone ? '✓' : ''}</button>
              <Link to={t.to} className="min-w-0 flex-1">
                <span className={`block text-sm font-medium ${isDone ? 'line-through' : ''}`}>{t.title}</span>
                <span className="block truncate text-xs text-stone">{t.detail}</span>
              </Link>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className={`h-1.5 w-6 rounded-full ${KIND[t.kind]}`} aria-hidden="true" />
                <span className={`text-[0.68rem] font-medium ${t.urgent && !isDone ? 'text-rose-700' : 'text-stone'}`}>{t.when}</span>
              </span>
            </li>
          )
        })}
      </ul>
      {all.length > 5 && <button type="button" onClick={() => setMore((m) => !m)} className="mt-2 w-full rounded-xl py-1.5 text-xs font-medium text-stone hover:bg-neutral-50 hover:text-ink">{more ? 'Show less' : `Show ${all.length - 5} more`}</button>}
    </section>
  )
}

/* ---------------- Pipeline ---------------- */

function Pipeline() {
  const [sel, setSel] = useState('new')
  const total = STAGES.reduce((a, s) => a + s.n, 0)
  const stage = STAGES.find((s) => s.id === sel)!
  return (
    <section className={panel}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Lead pipeline</h2>
        <p className="text-xs text-stone">{total} open and won leads · tap a stage to see who is in it</p>
      </div>
      <div className="flex h-12 gap-[2px] overflow-hidden rounded-2xl">
        {STAGES.map((s) => (
          <button key={s.id} type="button" onClick={() => setSel(s.id)} aria-pressed={sel === s.id} title={`${s.label}: ${s.n}`}
            className={`relative flex items-center justify-center text-sm font-semibold text-white transition-all duration-300 ${s.cls} ${sel === s.id ? 'brightness-100' : 'opacity-70 hover:opacity-100'}`}
            style={{ flexGrow: s.n, flexBasis: 0, minWidth: '2.25rem' }}>
            {s.n}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-[2px] text-center text-[0.68rem] text-stone">
        {STAGES.map((s) => <button key={s.id} type="button" onClick={() => setSel(s.id)} style={{ flexGrow: s.n, flexBasis: 0, minWidth: '2.25rem' }} className={`truncate ${sel === s.id ? 'font-semibold text-ink' : ''}`}>{s.label}</button>)}
      </div>
      <div className={`mt-4 rounded-2xl p-4 ${stage.soft}`}>
        <p className="mb-2 text-xs font-semibold">{stage.label} · {stage.n} {stage.n === 1 ? 'lead' : 'leads'}</p>
        <div className="flex flex-wrap gap-1.5">
          {stage.names.map((n) => <Link key={n} to="/admin/marketing/leads" className="rounded-full bg-white px-2.5 py-1 text-xs font-medium shadow-sm ring-1 ring-black/[0.05] hover:shadow">{n}</Link>)}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Mini label="Enquiry → visit" value="35%" />
        <Mini label="Visit → proposal" value="62%" />
        <Mini label="Avg. days to win" value="24" />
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

/* ---------------- This week ---------------- */

function ThisWeek() {
  const [sel, setSel] = useState(0)
  const day = WEEK_DAYS[sel]
  return (
    <section className={panel}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">This week</h2>
        <Link to="/admin/marketing/calendar" className="text-xs font-medium text-clay hover:underline">Open calendar →</Link>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {WEEK_DAYS.map((d, i) => (
          <button key={d.day} type="button" onClick={() => setSel(i)} aria-pressed={sel === i}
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
          <li key={j} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ring-1 ring-inset ${EVENT_STYLE[it.kind].chip}`}>
            <span className="w-11 shrink-0 text-xs font-semibold tabular-nums">{it.time}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{it.text}</span>
            <span className="shrink-0 text-[0.65rem] font-semibold uppercase tracking-wider opacity-70">{EVENT_STYLE[it.kind].label}</span>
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

function Money() {
  const pct = Math.round((BUDGET.adsSpent / BUDGET.adsCap) * 100)
  return (
    <section className={panel}>
      <h2 className="mb-4 font-semibold">Budget &amp; credits</h2>
      <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 p-4">
        <Ring pct={pct} size={76} stroke={9} color="#6366f1" track="#ffffff" label={`${pct}%`} dark />
        <div className="min-w-0">
          <p className="text-xs font-medium text-indigo-900/70">Facebook &amp; Instagram ads</p>
          <p className="font-display text-2xl">{inr(BUDGET.adsSpent)}<span className="text-sm text-stone"> of {inr(BUDGET.adsCap)}</span></p>
          <p className="text-xs text-stone">{inr(BUDGET.adsCap - BUDGET.adsSpent)} left · {BUDGET.daysLeft} days to go</p>
        </div>
      </div>
      <ul className="mt-4 space-y-3">
        {CREDITS.map((c) => (
          <li key={c.name}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate">{c.name}</span>
              <span className={`shrink-0 font-semibold ${c.tone === 'off' ? 'text-stone' : ''}`}>{c.left}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100">
              <div className={`h-full rounded-full ${c.tone === 'off' ? 'bg-neutral-300' : 'bg-emerald-500'}`} style={{ width: `${Math.max(c.pct, 3)}%` }} />
            </div>
            <p className="mt-0.5 text-[0.68rem] text-stone">{c.note}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------------- Website ---------------- */

function WebsiteCard() {
  const [hover, setHover] = useState<number | null>(null)
  const v = WEBSITE.views
  const max = Math.max(...v)
  const W = 300, H = 80
  const xy = (n: number, i: number) => [(i / (v.length - 1)) * W, H - (n / max) * (H - 8) - 2] as const
  const line = v.map((n, i) => xy(n, i).join(',')).join(' ')
  const topMax = WEBSITE.topPages[0].views
  return (
    <section className={panel}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Website</h2>
        <a href="/" target="_blank" rel="noopener" className="text-xs font-medium text-clay hover:underline">View site →</a>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Mini label="Published" value={String(WEBSITE.published)} />
        <Mini label="Drafts" value={String(WEBSITE.drafts)} />
        <Mini label="On home slider" value={String(WEBSITE.featured)} />
      </div>
      <div className="mt-4">
        <p className="text-xs text-stone">Page views, last 12 weeks</p>
        <p className="font-display text-2xl">{WEBSITE.viewsTotal} <span className="text-sm font-medium text-emerald-700">▲ {WEBSITE.viewsChange}</span></p>
        <div className="relative mt-2" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-20 w-full overflow-visible" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="wv" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#10b981" stopOpacity="0.3" /><stop offset="1" stopColor="#10b981" stopOpacity="0" /></linearGradient></defs>
            <polygon points={`0,${H} ${line} ${W},${H}`} fill="url(#wv)" />
            <polyline points={line} fill="none" stroke="#059669" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            {hover !== null && <line x1={xy(v[hover], hover)[0]} x2={xy(v[hover], hover)[0]} y1="0" y2={H} stroke="#1C1B19" strokeOpacity="0.25" vectorEffect="non-scaling-stroke" />}
          </svg>
          <div className="absolute inset-0 flex">
            {v.map((n, i) => <span key={i} className="flex-1" onMouseEnter={() => setHover(i)} title={`${n} views`} />)}
          </div>
          {hover !== null && (
            <span className="pointer-events-none absolute -top-7 rounded-lg bg-ink px-2 py-1 text-[0.68rem] text-white" style={{ left: `clamp(0px, calc(${(hover / (v.length - 1)) * 100}% - 2.5rem), calc(100% - 5rem))` }}>
              {WEEKS[hover].label}: {v[hover]} views
            </span>
          )}
        </div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {WEBSITE.topPages.map((p) => (
          <li key={p.page} className="flex items-center gap-2 text-xs">
            <span className="w-16 shrink-0 truncate">{p.page}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${(p.views / topMax) * 100}%` }} /></span>
            <span className="w-10 shrink-0 text-right tabular-nums text-stone">{p.views.toLocaleString('en-IN')}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------------- Content ---------------- */

function ContentCard() {
  return (
    <section className={panel}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Posts &amp; reels</h2>
        <Link to="/admin/marketing/social" className="text-xs font-medium text-clay hover:underline">Open →</Link>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {CONTENT.map((c) => (
          <Link key={c.label} to="/admin/marketing/social" className={`rounded-2xl bg-gradient-to-br p-3 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${c.cls}`}>
            <p className="font-display text-3xl leading-none">{c.n}</p>
            <p className="mt-1 text-xs text-white/90">{c.label}</p>
          </Link>
        ))}
      </div>
      <div className="mt-4 rounded-2xl bg-gradient-to-r from-rose-50 to-amber-50 p-4 ring-1 ring-rose-100">
        <p className="text-xs font-semibold text-rose-900">Coming up: Christmas · 25 Dec</p>
        <p className="mt-1 text-xs text-stone">Greeting post is drafted. Approve it and it goes out on Facebook and Instagram that morning.</p>
        <Link to="/admin/marketing/social" className="mt-2 inline-block rounded-xl bg-white px-3 py-1.5 text-xs font-semibold shadow-sm ring-1 ring-black/[0.06] hover:shadow">Review greeting</Link>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-2xl bg-violet-50 p-3 text-xs ring-1 ring-violet-100">
        <span><strong className="font-semibold text-violet-900">Reels this month</strong><br /><span className="text-stone">1 made · 12 clips in library</span></span>
        <Link to="/admin/marketing/video" className="rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 px-3 py-1.5 font-semibold text-white shadow">Make a reel</Link>
      </div>
    </section>
  )
}

/* ---------------- Connections ---------------- */

function Connections() {
  const STATE = {
    live: { dot: 'bg-emerald-500', text: 'Live', cls: 'text-emerald-800' },
    waiting: { dot: 'bg-amber-500', text: 'Waiting', cls: 'text-amber-800' },
    off: { dot: 'bg-neutral-400', text: 'Off', cls: 'text-neutral-600' },
  }
  const live = CONNECTIONS.filter((c) => c.state === 'live').length
  return (
    <section className={panel}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Connections</h2>
        <span className="text-xs text-stone">{live} of {CONNECTIONS.length} live</span>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {CONNECTIONS.map((c) => (
          <li key={c.name} className="rounded-2xl bg-neutral-50 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold"><span className={`h-2 w-2 shrink-0 rounded-full ${STATE[c.state].dot}`} /><span className="truncate">{c.name}</span></p>
            <p className={`mt-0.5 text-[0.68rem] ${STATE[c.state].cls}`}>{STATE[c.state].text} · {c.note}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------------- Activity ---------------- */

function Activity() {
  return (
    <section className={panel}>
      <h2 className="mb-4 font-semibold">Recent activity</h2>
      <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-4 before:top-2 before:w-px before:bg-black/[0.08]">
        {ACTIVITY.map((a, i) => (
          <li key={i} className="relative flex items-start gap-3">
            <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${a.cls}`}><AdminIcon name={a.icon} className="h-4 w-4" /></span>
            <p className="min-w-0 flex-1 pt-1 text-sm"><strong className="font-semibold">{a.who}</strong> {a.what}</p>
            <span className="shrink-0 pt-1.5 text-[0.68rem] text-stone">{a.when}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/* ---------------- Shared ---------------- */

function Ring({ pct, size, stroke, color, track, label, dark }: { pct: number; size: number; stroke: number; color: string; track: string; label: string; dark?: boolean }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return useMemo(() => (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />
      </svg>
      <span className={`absolute font-display text-base font-medium ${dark ? 'text-ink' : 'text-white'}`}>{label}</span>
    </span>
  ), [pct, size, stroke, color, track, label, dark, r, c])
}
