import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Empty, PageTitle, Spinner, errorText, useToast } from '../../components/ui'
import { isLeadManager, listLeads, syncEnquiries, updateLead } from './data'
import { SOURCES, STATUSES, TEMPERATURES, leadCode, needsAttention, sourceLabel, statusLabel, type Lead, type LeadStatus } from './model'
import NewLead from './NewLead'
import { AttentionBadge, StatusBadge, downloadLeads, shortDate, useActor } from './shared'

type View = 'table' | 'board'
type SortKey = 'createdAt' | 'leadNumber' | 'fullName' | 'status' | 'followUpAt'

export default function LeadsPage() {
  const actor = useActor()
  const toast = useToast()
  const navigate = useNavigate()
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState<View>(() => (localStorage.getItem('prds-leads-view') as View) || 'table')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [temp, setTemp] = useState('')
  const [owner, setOwner] = useState('')
  const [attention, setAttention] = useState(false)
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
  }, [leads, q, status, source, temp, owner, attention, sort])

  const due = useMemo(() => (leads ?? []).filter((l) => needsAttention(l)).length, [leads])

  const move = async (lead: Lead, to: LeadStatus) => {
    if (!actor || lead.status === to) return
    const before = leads
    setLeads((ls) => ls!.map((l) => (l.id === lead.id ? { ...l, status: to } : l)))
    try {
      await updateLead(lead, { status: to }, actor, { type: 'status', text: `Status changed from ${statusLabel(lead.status)} to ${statusLabel(to)}.` })
    } catch (e) {
      setLeads(before)
      toast(errorText(e), 'error')
    }
  }

  if (!actor || !leads) return <Spinner />

  const sortBy = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key === 'createdAt' }))
  const th = (key: SortKey, label: string) => (
    <th scope="col" className="px-3 py-2 text-left font-medium" aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className="hover:underline" onClick={() => sortBy(key)}>
        {label}{sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}
      </button>
    </th>
  )

  return (
    <>
      <PageTitle
        title="Leads"
        intro={manager
          ? 'Every enquiry in one place. Website enquiries are brought in automatically when you open this page; leads are never rejected or deleted automatically.'
          : 'The leads assigned to you.'}
        actions={
          <>
            <button type="button" className="a-btn-primary" onClick={() => setAdding(true)}>Add lead</button>
            {manager && (
              <button type="button" className="a-btn" disabled={syncing} onClick={() => sync(leads, false)}>
                {syncing ? 'Checking enquiries…' : 'Bring in website enquiries'}
              </button>
            )}
            <button type="button" className="a-btn" disabled={!shown.length} onClick={() => downloadLeads(shown)}>Download for Excel</button>
          </>
        }
      />

      {due > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <p><strong>{due}</strong> {due === 1 ? 'lead needs' : 'leads need'} attention: a follow-up is due, or a new lead has not been contacted for 24 hours.</p>
          <button type="button" className="a-btn" onClick={() => setAttention((a) => !a)}>{attention ? 'Show all leads' : 'Show only these'}</button>
        </div>
      )}

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <label className="sr-only" htmlFor="lq">Search</label>
        <input id="lq" className="a-input lg:col-span-2" placeholder="Search name, phone, email, ID…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Status" className="a-input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select aria-label="Source" className="a-input" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">All sources</option>
          {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select aria-label="Temperature" className="a-input" value={temp} onChange={(e) => setTemp(e.target.value)}>
          <option value="">Hot, warm and cold</option>
          {TEMPERATURES.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}
          <option value="none">Not rated</option>
        </select>
        {manager ? (
          <select aria-label="Assigned to" className="a-input" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Anyone</option>
            <option value="none">Not assigned</option>
            {owners.map(([uid, name]) => <option key={uid} value={uid}>{name}</option>)}
          </select>
        ) : <span />}
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-stone">{shown.length} of {leads.length} leads</p>
        <div className="inline-flex rounded-xl border border-black/[0.12] p-0.5" role="group" aria-label="View">
          {(['table', 'board'] as View[]).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={`rounded-lg px-3 py-1.5 text-sm ${view === v ? 'bg-ink text-white' : 'text-ink'}`}>
              {v === 'table' ? 'Table' : 'Board'}
            </button>
          ))}
        </div>
      </div>

      {!leads.length ? (
        <Empty title="No leads yet">
          {manager ? 'Website enquiries will appear here as they arrive. You can also add a lead by hand.' : 'Leads assigned to you will appear here.'}
        </Empty>
      ) : view === 'table' ? (
        <div className="overflow-x-auto rounded-2xl border border-black/[0.06] bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-50 text-stone">
              <tr>
                {th('leadNumber', 'ID')}
                {th('fullName', 'Name')}
                <th scope="col" className="px-3 py-2 text-left font-medium">Contact</th>
                <th scope="col" className="px-3 py-2 text-left font-medium">Source</th>
                {th('status', 'Status')}
                <th scope="col" className="px-3 py-2 text-left font-medium">Assigned</th>
                {th('followUpAt', 'Follow-up')}
                {th('createdAt', 'Received')}
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="cursor-pointer border-t border-black/[0.06] hover:bg-neutral-50" onClick={() => navigate(l.id)}>
                  <td className="whitespace-nowrap px-3 py-2.5"><Link to={l.id} className="font-medium underline-offset-2 hover:underline" onClick={(e) => e.stopPropagation()}>{leadCode(l.leadNumber)}</Link></td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium">{l.fullName}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <AttentionBadge lead={l} />
                      {l.duplicateOf && <span className="text-xs text-amber-800">Possible duplicate</span>}
                      {l.temperature && <span className="text-xs text-stone">{l.temperature[0] + l.temperature.slice(1).toLowerCase()}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-stone"><div>{l.phone}</div><div className="max-w-[14rem] truncate">{l.email}</div></td>
                  <td className="whitespace-nowrap px-3 py-2.5">{sourceLabel(l.source)}{l.campaign && <div className="max-w-[10rem] truncate text-xs text-stone">{l.campaign}</div>}</td>
                  <td className="whitespace-nowrap px-3 py-2.5"><StatusBadge status={l.status} /></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-stone">{l.assignedName || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-stone">{shortDate(l.followUpAt) || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-stone">{shortDate(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Board leads={shown} onMove={move} />
      )}

      {adding && <NewLead actor={actor} leads={leads} onCancel={() => setAdding(false)} onDone={(id) => navigate(id)} />}
    </>
  )
}

/** Kanban board: drag a card to another column, or use its status menu (works on phones and keyboards). */
function Board({ leads, onMove }: { leads: Lead[]; onMove: (l: Lead, to: LeadStatus) => void }) {
  const [over, setOver] = useState<string | null>(null)
  const byId = new Map(leads.map((l) => [l.id, l]))
  const drop = (to: LeadStatus) => (e: DragEvent) => {
    e.preventDefault()
    setOver(null)
    const l = byId.get(e.dataTransfer.getData('text/plain'))
    if (l) onMove(l, to)
  }
  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {STATUSES.map((s) => {
        const col = leads.filter((l) => l.status === s.id)
        return (
          <section key={s.id} aria-label={s.label}
            onDragOver={(e) => { e.preventDefault(); setOver(s.id) }}
            onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
            onDrop={drop(s.id)}
            className={`w-64 shrink-0 rounded-2xl border p-2 ${over === s.id ? 'border-clay bg-clay/5' : 'border-black/[0.06] bg-neutral-50'}`}>
            <h2 className="flex items-center justify-between px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-stone">
              {s.label}<span>{col.length}</span>
            </h2>
            <div className="space-y-2">
              {col.map((l) => (
                <article key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)}
                  className="cursor-grab rounded-xl border border-black/[0.06] bg-white p-3 text-sm shadow-sm active:cursor-grabbing">
                  <Link to={l.id} className="font-medium hover:underline">{l.fullName}</Link>
                  <p className="text-xs text-stone">{leadCode(l.leadNumber)} · {sourceLabel(l.source)}</p>
                  {l.followUpAt && <p className="mt-1 text-xs text-stone">Follow up {shortDate(l.followUpAt)}</p>}
                  <div className="mt-1"><AttentionBadge lead={l} /></div>
                  <label className="sr-only" htmlFor={`mv-${l.id}`}>Move {l.fullName}</label>
                  <select id={`mv-${l.id}`} className="mt-2 w-full rounded-lg border border-black/[0.12] bg-white px-2 py-1 text-xs"
                    value={l.status} onChange={(e) => onMove(l, e.target.value as LeadStatus)}>
                    {STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                </article>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
