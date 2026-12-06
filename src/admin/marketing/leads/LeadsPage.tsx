import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageTitle, Spinner, errorText, useToast } from '../../components/ui'
import Board from './Board'
import { isLeadManager, listLeads, syncEnquiries, updateLead } from './data'
import LeadList, { type SortKey } from './LeadList'
import { Glyph, ICON } from './look'
import { SOURCES, STATUSES, TEMPERATURES, leadCode, needsAttention, statusLabel, type Lead, type LeadStatus } from './model'
import NewLead from './NewLead'
import Pipeline from './Pipeline'
import { downloadLeads, useActor } from './shared'

type View = 'table' | 'board'

export default function LeadsPage() {
  const actor = useActor()
  const toast = useToast()
  const navigate = useNavigate()
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState<View>(() => (localStorage.getItem('prds-leads-view') as View) || 'board')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [temp, setTemp] = useState('')
  const [owner, setOwner] = useState('')
  const [attention, setAttention] = useState(false)
  const [hot, setHot] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'createdAt', desc: true })
  const synced = useRef(false)
  const manager = isLeadManager(actor?.role ?? null)

  const load = useCallback(async () => {
    if (!actor) return []
    const list = await listLeads(actor)
    setLeads(list)
    return list
  }, [actor])

  const sync = useCallback(async (list: Lead[], quiet: boolean) => {
    if (!actor || !manager) return
    setSyncing(true)
    try {
      const added = await syncEnquiries(actor, list)
      if (added) {
        toast(`${added} website ${added === 1 ? 'enquiry' : 'enquiries'} added as ${added === 1 ? 'a lead' : 'leads'}.`)
        await load()
      } else if (!quiet) toast('All website enquiries are already in the CRM.')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setSyncing(false)
    }
  }, [actor, manager, load, toast])

  useEffect(() => {
    load()
      .then((list) => {
        // Bring in new website enquiries each time a manager opens the CRM (until the server does it).
        if (!synced.current && list) {
          synced.current = true
          sync(list, true)
        }
      })
      .catch((e) => {
        toast(errorText(e), 'error')
        setLeads([])
      })
  }, [load, sync, toast])

  useEffect(() => localStorage.setItem('prds-leads-view', view), [view])

  const owners = useMemo(() => [...new Map((leads ?? []).filter((l) => l.assignedTo).map((l) => [l.assignedTo!, l.assignedName || 'Someone'])).entries()], [leads])

  const shown = useMemo(() => {
    if (!leads) return []
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const out = leads.filter((l) => {
      if (status && l.status !== status) return false
      if (source && l.source !== source) return false
      if (temp && (l.temperature ?? '') !== (temp === 'none' ? '' : temp)) return false
      if (owner && (owner === 'none' ? l.assignedTo : l.assignedTo !== owner)) return false
      if (attention && !needsAttention(l)) return false
      if (hot && (l.temperature !== 'HOT' || l.status === 'WON' || l.status === 'LOST')) return false
      if (!words.length) return true
      const hay = [leadCode(l.leadNumber), l.fullName, l.phone, l.email, l.location, l.projectType, l.campaign, l.message, ...(l.services ?? [])].join(' ').toLowerCase()
      return words.every((w) => hay.includes(w))
    })
    const dir = sort.desc ? -1 : 1
    const val = (l: Lead) =>
      sort.key === 'status' ? STATUSES.findIndex((s) => s.id === l.status) : sort.key === 'followUpAt' ? l.followUpAt ?? Number.MAX_SAFE_INTEGER : l[sort.key]
    return out.sort((a, b) => {
      const x = val(a)
      const y = val(b)
      return (typeof x === 'string' ? x.localeCompare(String(y)) : Number(x) - Number(y)) * dir
    })
  }, [leads, q, status, source, temp, owner, attention, hot, sort])

  const move = async (lead: Lead, to: LeadStatus) => {
    if (!actor || lead.status === to) return
    const before = leads
    setLeads((ls) => ls!.map((l) => (l.id === lead.id ? { ...l, status: to } : l)))
    try {
      await updateLead(lead, { status: to }, actor, { type: 'status', text: `Status changed from ${statusLabel(lead.status)} to ${statusLabel(to)}.` })
      toast(to === 'WON' ? `🎉 ${lead.fullName} is won. Congratulations!` : `${lead.fullName} moved to ${statusLabel(to)}.`)
    } catch (e) {
      setLeads(before)
      toast(errorText(e), 'error')
    }
  }

  if (!actor || !leads) return <Spinner />

  const sortBy = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key === 'createdAt' }))
  const filtered = !!(q || status || source || temp || owner || attention || hot)
  const clear = () => { setQ(''); setStatus(''); setSource(''); setTemp(''); setOwner(''); setAttention(false); setHot(false) }
  const sel = (on: boolean) => `a-input w-auto min-w-0 cursor-pointer pr-8 ${on ? 'border-clay bg-clay/5 font-medium text-clay' : ''}`

  return (
    <div className="space-y-0">
      <PageTitle
        title="Leads"
        intro={manager
          ? 'Every enquiry in one place. Website enquiries come in automatically when you open this page. Leads are never rejected or deleted automatically.'
          : 'The leads assigned to you.'}
        actions={
          <>
            <button type="button" className="a-btn-primary" onClick={() => setAdding(true)}><Glyph d={ICON.plus} className="h-4 w-4" />Add lead</button>
            {manager && (
              <button type="button" className="a-btn" disabled={syncing} onClick={() => sync(leads, false)}>
                <span className={syncing ? 'animate-spin' : ''} aria-hidden="true">↻</span>{syncing ? 'Checking…' : 'Bring in website enquiries'}
              </button>
            )}
            <button type="button" className="a-btn" disabled={!shown.length} onClick={() => downloadLeads(shown)}>Download for Excel</button>
          </>
        }
      />

      <Pipeline leads={leads} status={status} onStatus={setStatus}
        attention={attention} onAttention={() => setAttention((a) => !a)} hot={hot} onHot={() => setHot((h) => !h)} />

      <div className="sticky top-16 z-10 -mx-1 mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-[#f6f3ee]/90 px-1 py-2 backdrop-blur">
        <div className="relative min-w-[12rem] flex-1">
          <Glyph d={ICON.search} className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
          <label className="sr-only" htmlFor="lq">Search</label>
          <input id="lq" className="a-input pl-9" placeholder="Search name, phone, email, ID…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select aria-label="Stage" className={sel(!!status)} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All stages</option>
          {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select aria-label="Source" className={sel(!!source)} value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">All sources</option>
          {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select aria-label="Rating" className={sel(!!temp)} value={temp} onChange={(e) => setTemp(e.target.value)}>
          <option value="">Any rating</option>
          {TEMPERATURES.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}
          <option value="none">Not rated</option>
        </select>
        {manager && (
          <select aria-label="Assigned to" className={sel(!!owner)} value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Anyone</option>
            <option value="none">Not assigned</option>
            {owners.map(([uid, name]) => <option key={uid} value={uid}>{name}</option>)}
          </select>
        )}
        <div className="ml-auto inline-flex rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/[0.06]" role="group" aria-label="View">
          {(['board', 'table'] as View[]).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${view === v ? 'bg-gradient-to-r from-ink to-charcoal text-white shadow' : 'text-stone hover:text-ink'}`}>
              {v === 'table' ? 'List' : 'Board'}
            </button>
          ))}
        </div>
      </div>

      {filtered && (
        <p className="mb-3 flex items-center gap-2 text-sm text-stone">
          Showing <strong className="text-ink">{shown.length}</strong> of {leads.length} leads
          <button type="button" className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-clay shadow-sm ring-1 ring-black/[0.06] hover:bg-clay hover:text-white" onClick={clear}>Clear filters ✕</button>
        </p>
      )}

      {!leads.length ? (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-50 via-white to-fuchsia-50 px-6 py-14 text-center ring-1 ring-black/[0.05]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-lg">
            <Glyph d={ICON.users} className="h-7 w-7" />
          </div>
          <p className="font-display text-xl">No leads yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone">
            {manager ? 'Website enquiries will appear here as they arrive. You can also add a lead by hand, for example from a phone call.' : 'Leads assigned to you will appear here.'}
          </p>
          <button type="button" className="a-btn-primary mt-5" onClick={() => setAdding(true)}><Glyph d={ICON.plus} className="h-4 w-4" />Add your first lead</button>
        </div>
      ) : !shown.length ? (
        <div className="rounded-2xl bg-white px-6 py-10 text-center text-sm text-stone ring-1 ring-black/[0.05]">
          No leads match these filters. <button type="button" className="font-medium text-clay underline" onClick={clear}>Clear filters</button>
        </div>
      ) : view === 'table' ? (
        <LeadList leads={shown} sort={sort} onSort={sortBy} />
      ) : (
        <Board leads={shown} onMove={move} />
      )}

      {adding && <NewLead actor={actor} leads={leads} onCancel={() => setAdding(false)} onDone={(id) => navigate(id)} />}
    </div>
  )
}
