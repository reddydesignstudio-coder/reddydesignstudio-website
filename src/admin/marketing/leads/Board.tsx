// Lead board: five colour-coded lanes that fit on one screen (no sideways scrolling).
// Move a lead by dragging its card, with the "Next" button, or with the ⋯ menu (works on phones and keyboards).
import { useEffect, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATUSES, type Lead, type LeadStatus } from './model'
import {
  AttentionDot, Avatar, ContactButtons, FollowUp, Glyph, ICON, LANES, SourceChip, StatusPill, TempChip,
  codeOf, laneOf, laneTone, nextStatus, shortStatus, toneOf, type LaneId,
} from './look'

const PAGE = 5

export default function Board({ leads, onMove }: { leads: Lead[]; onMove: (l: Lead, to: LeadStatus) => void }) {
  const [over, setOver] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [lane, setLane] = useState<LaneId>('new')
  const [menu, setMenu] = useState<string | null>(null)
  const byId = new Map(leads.map((l) => [l.id, l]))

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [menu])

  const drop = (to: LeadStatus) => (e: DragEvent) => {
    e.preventDefault()
    setOver(null)
    setDragging(null)
    const l = byId.get(e.dataTransfer.getData('text/plain'))
    if (l) onMove(l, to)
  }

  const count = (statuses: readonly string[]) => leads.filter((l) => statuses.includes(l.status)).length

  return (
    <div>
      {/* Phones and small tablets: pick a lane with these tabs, one lane at a time. */}
      <div className="mb-3 grid grid-cols-5 gap-1 rounded-2xl bg-white p-1 shadow-sm md:hidden" role="tablist" aria-label="Board lanes">
        {LANES.map((ln) => {
          const t = laneTone(ln.id)
          const on = lane === ln.id
          return (
            <button key={ln.id} type="button" role="tab" aria-selected={on} onClick={() => setLane(ln.id)}
              className={`flex flex-col items-center rounded-xl px-1 py-2 text-[0.7rem] font-medium transition ${on ? `bg-gradient-to-br text-white shadow ${t.grad}` : 'text-stone hover:bg-neutral-50'}`}>
              <span className="text-base font-semibold leading-none">{count(ln.statuses)}</span>
              <span className="mt-1 leading-tight">{ln.label}</span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        {LANES.map((ln) => {
          const t = laneTone(ln.id)
          return (
            <section key={ln.id} aria-label={ln.label}
              className={`${lane === ln.id ? 'block' : 'hidden'} min-w-0 rounded-2xl bg-white/70 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] md:block`}>
              <header className={`rounded-t-2xl bg-gradient-to-r px-4 py-3 text-white ${t.grad}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold">{ln.label}</h2>
                  <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-semibold backdrop-blur">{count(ln.statuses)}</span>
                </div>
                <p className="text-[0.72rem] text-white/85">{ln.hint}</p>
              </header>
              <div className="space-y-3 p-2">
                {ln.statuses.map((s) => (
                  <Zone key={s} status={s} showHead={ln.statuses.length > 1}
                    leads={leads.filter((l) => l.status === s)}
                    over={over === s} dragging={!!dragging}
                    onOver={() => setOver(s)} onLeave={() => setOver((o) => (o === s ? null : o))} onDrop={drop(s)}
                    onDragStart={setDragging} onDragEnd={() => { setDragging(null); setOver(null) }}
                    menu={menu} setMenu={setMenu} onMove={onMove} />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

interface ZoneProps {
  status: LeadStatus
  showHead: boolean
  leads: Lead[]
  over: boolean
  dragging: boolean
  onOver: () => void
  onLeave: () => void
  onDrop: (e: DragEvent) => void
  onDragStart: (id: string) => void
  onDragEnd: () => void
  menu: string | null
  setMenu: (id: string | null) => void
  onMove: (l: Lead, to: LeadStatus) => void
}

function Zone({ status, showHead, leads, over, dragging, onOver, onLeave, onDrop, onDragStart, onDragEnd, menu, setMenu, onMove }: ZoneProps) {
  const [all, setAll] = useState(false)
  const t = toneOf(status)
  const shown = all ? leads : leads.slice(0, PAGE)
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); onOver() }}
      onDragLeave={onLeave}
      onDrop={onDrop}
      className={`rounded-xl p-1.5 transition ${over ? `${t.soft} ring-2 ring-inset ${t.ring} scale-[1.01]` : dragging ? 'bg-neutral-100/70 outline-dashed outline-1 outline-black/15' : ''}`}>
      {showHead && (
        <div className="mb-1.5 flex items-center justify-between px-1">
          <StatusPill status={status} size="xs" />
          <span className="text-[0.7rem] font-medium text-stone">{leads.length}</span>
        </div>
      )}
      <div className="space-y-2">
        {shown.map((l) => (
          <Card key={l.id} lead={l} menuOpen={menu === l.id} setMenu={setMenu} onMove={onMove} onDragStart={onDragStart} onDragEnd={onDragEnd} />
        ))}
        {!leads.length && (
          <p className={`rounded-lg border border-dashed px-2 py-4 text-center text-[0.72rem] ${over ? `${t.text} border-current` : 'border-black/10 text-stone/70'}`}>
            {dragging ? `Drop here for ${shortStatus(status)}` : 'Nothing here'}
          </p>
        )}
        {leads.length > PAGE && (
          <button type="button" onClick={() => setAll((a) => !a)}
            className={`w-full rounded-lg py-1.5 text-xs font-medium transition hover:bg-white ${t.text}`}>
            {all ? 'Show fewer' : `Show ${leads.length - PAGE} more`}
          </button>
        )}
      </div>
    </div>
  )
}

function Card({ lead: l, menuOpen, setMenu, onMove, onDragStart, onDragEnd }: {
  lead: Lead
  menuOpen: boolean
  setMenu: (id: string | null) => void
  onMove: (l: Lead, to: LeadStatus) => void
  onDragStart: (id: string) => void
  onDragEnd: () => void
}) {
  const navigate = useNavigate()
  const t = toneOf(l.status)
  const next = nextStatus(l.status)
  const nt = next ? toneOf(next) : null
  return (
    <article
      draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', l.id); e.dataTransfer.effectAllowed = 'move'; onDragStart(l.id) }}
      onDragEnd={onDragEnd}
      onClick={() => navigate(l.id)}
      className={`group relative cursor-pointer rounded-xl border border-l-4 border-black/[0.06] bg-white p-2.5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:cursor-grabbing ${t.accent}`}>
      <div className="flex items-start gap-2">
        <Avatar name={l.fullName} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-tight text-ink group-hover:underline">{l.fullName}</p>
          <p className="truncate text-[0.68rem] text-stone">{codeOf(l)}{l.location ? ` · ${l.location}` : ''}</p>
        </div>
        <div className="relative">
          <button type="button" aria-label={`Move ${l.fullName} to another stage`} aria-haspopup="menu" aria-expanded={menuOpen}
            onClick={(e) => { e.stopPropagation(); setMenu(menuOpen ? null : l.id) }}
            className="-mr-1 -mt-1 rounded-lg px-1.5 py-0.5 text-lg leading-none text-stone/70 transition hover:bg-neutral-100 hover:text-ink">⋯</button>
          {menuOpen && (
            <div role="menu" onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-7 z-20 w-48 overflow-hidden rounded-xl bg-white py-1 shadow-xl ring-1 ring-black/10">
              <p className="px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-wider text-stone">Move to</p>
              {STATUSES.map((s) => (
                <button key={s.id} type="button" role="menuitem" disabled={s.id === l.status}
                  onClick={() => { setMenu(null); onMove(l, s.id) }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-50 disabled:opacity-40">
                  <span className={`h-2 w-2 rounded-full ${toneOf(s.id).solid}`} aria-hidden="true" />{s.label}
                  {s.id === l.status && <span className="ml-auto text-[0.65rem] text-stone">now</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {laneOf(l.status) === 'closed' && <StatusPill status={l.status} size="xs" />}
        <SourceChip source={l.source} />
        <TempChip t={l.temperature} />
        {l.duplicateOf && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[0.7rem] font-medium text-amber-800">Possible duplicate</span>}
      </div>
      <div className="mt-1.5 space-y-1 text-[0.7rem]">
        <AttentionDot lead={l} />
        {l.followUpAt && needsNoDot(l) && <p><FollowUp lead={l} /></p>}
        {l.assignedName && <p className="flex items-center gap-1 text-stone"><Glyph d={ICON.user} className="h-3 w-3" />{l.assignedName}</p>}
      </div>

      <div className="mt-2 flex items-center justify-between gap-1 border-t border-black/[0.05] pt-2">
        <ContactButtons lead={l} />
        {next && nt && (
          <button type="button" title={`Move to ${shortStatus(next)}`}
            onClick={(e) => { e.stopPropagation(); onMove(l, next) }}
            className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-1 text-[0.68rem] font-semibold ring-1 ring-inset transition hover:shadow ${nt.soft} ${nt.text} ${nt.ring}`}>
            {shortStatus(next)}<Glyph d={ICON.arrow} className="h-3 w-3" />
          </button>
        )}
      </div>
    </article>
  )
}

/** The attention chip already says "overdue" or "today"; show the follow-up line only for future dates. */
const needsNoDot = (l: Lead) => !!l.followUpAt && l.followUpAt > new Date().setHours(23, 59, 59, 999)
