// Top of the Leads page: four headline tiles and a clickable pipeline bar (one colour per stage group).
import { useState } from 'react'
import { STATUSES, needsAttention, statusLabel, type Lead } from './model'
import { Glyph, ICON, LANES, laneTone, shortStatus, toneOf } from './look'

interface Props {
  leads: Lead[]
  status: string
  onStatus: (s: string) => void
  attention: boolean
  onAttention: () => void
  hot: boolean
  onHot: () => void
}

export default function Pipeline({ leads, status, onStatus, attention, onAttention, hot, onHot }: Props) {
  const [hover, setHover] = useState<string | null>(null)
  const open = leads.filter((l) => l.status !== 'WON' && l.status !== 'LOST').length
  const due = leads.filter((l) => needsAttention(l)).length
  const hotCount = leads.filter((l) => l.temperature === 'HOT' && l.status !== 'WON' && l.status !== 'LOST').length
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
  const won = leads.filter((l) => l.status === 'WON')
  const wonMonth = won.filter((l) => l.updatedAt >= monthStart).length
  const closed = won.length + leads.filter((l) => l.status === 'LOST').length

  const tiles = [
    { label: 'Open leads', value: open, sub: `${leads.length} in total`, d: ICON.users, cls: 'from-sky-500 to-indigo-500', on: status === '' && !attention && !hot, click: () => { onStatus(''); if (attention) onAttention(); if (hot) onHot() } },
    { label: 'Need attention', value: due, sub: due ? 'Follow-up due or not contacted' : 'All caught up', d: ICON.bell, cls: due ? 'from-rose-500 to-red-600' : 'from-emerald-500 to-teal-500', on: attention, click: onAttention },
    { label: 'Hot leads', value: hotCount, sub: 'Rated hot and still open', d: ICON.flame, cls: 'from-orange-500 to-amber-500', on: hot, click: onHot },
    { label: 'Won', value: won.length, sub: closed ? `${Math.round((won.length / closed) * 100)}% of closed · ${wonMonth} this month` : 'None closed yet', d: ICON.trophy, cls: 'from-emerald-500 to-green-600', on: status === 'WON', click: () => onStatus(status === 'WON' ? '' : 'WON') },
  ]

  const counts = STATUSES.map((s) => ({ ...s, n: leads.filter((l) => l.status === s.id).length }))
  const total = leads.length || 1

  return (
    <div className="mb-5 space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <button key={t.label} type="button" onClick={t.click} aria-pressed={t.on}
            className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-left text-white shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-xl ${t.cls} ${t.on ? 'ring-4 ring-black/10' : ''}`}>
            <span className="absolute -right-4 -top-4 h-20 w-20 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" aria-hidden="true" />
            <span className="relative flex items-center gap-2 text-xs font-medium text-white/90">
              <Glyph d={t.d} className="h-4 w-4" />{t.label}
            </span>
            <span className="relative mt-1 block font-display text-3xl font-medium leading-none">{t.value}</span>
            <span className="relative mt-1.5 block truncate text-[0.7rem] text-white/85">{t.sub}</span>
          </button>
        ))}
      </div>

      {leads.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05]">
          <div className="mb-2 flex items-center justify-between text-xs">
            <p className="font-semibold text-ink">Pipeline</p>
            <p className="text-stone">{hover ? `${statusLabel(hover)}: ${counts.find((c) => c.id === hover)!.n}` : 'Click a stage to filter'}</p>
          </div>
          <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-neutral-100" role="img"
            aria-label={counts.map((c) => `${c.label} ${c.n}`).join(', ')}>
            {counts.filter((c) => c.n > 0).map((c) => (
              <button key={c.id} type="button" tabIndex={-1} aria-hidden="true"
                onMouseEnter={() => setHover(c.id)} onMouseLeave={() => setHover(null)} onClick={() => onStatus(status === c.id ? '' : c.id)}
                style={{ width: `${(c.n / total) * 100}%` }}
                className={`h-full transition-opacity ${toneOf(c.id).solid} ${c.id === 'QUALIFIED' || c.id === 'SITE_VISIT_COMPLETED' || c.id === 'NEGOTIATION' ? 'opacity-70' : ''} ${status && status !== c.id ? 'opacity-30' : ''}`} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {LANES.map((ln) => (
              <span key={ln.id} className="inline-flex flex-wrap items-center gap-1">
                {ln.statuses.map((s) => {
                  const c = counts.find((x) => x.id === s)!
                  const t = toneOf(s)
                  const on = status === s
                  return (
                    <button key={s} type="button" aria-pressed={on} onClick={() => onStatus(on ? '' : s)}
                      onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition hover:-translate-y-px ${on ? `${t.solid} text-white ring-transparent shadow` : `${t.soft} ${t.text} ${t.ring}`}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-white' : t.solid}`} aria-hidden="true" />
                      {shortStatus(s)}<span className={on ? 'text-white/85' : 'opacity-70'}>{c.n}</span>
                    </button>
                  )
                })}
                {ln.id !== 'closed' && <span className={`mx-0.5 h-px w-3 ${laneTone(ln.id).solid} opacity-40`} aria-hidden="true" />}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
