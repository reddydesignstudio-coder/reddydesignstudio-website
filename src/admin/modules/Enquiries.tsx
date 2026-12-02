import { useEffect, useState } from 'react'
import { deleteOne, listEnquiries, patchOne } from '../api'
import type { Enquiry, EnquiryStatus } from '../../lib/types'
import { formatDate } from '../../lib/format'
import { Badge, Empty, PageTitle, Spinner, errorText, useConfirm, useToast } from '../components/ui'

const STATUS: Record<EnquiryStatus, { label: string; tone: 'amber' | 'blue' | 'grey' }> = {
  new: { label: 'New', tone: 'amber' },
  'in-progress': { label: 'In progress', tone: 'blue' },
  closed: { label: 'Closed', tone: 'grey' },
}

function toCsv(rows: Enquiry[]): string {
  const cols: (keyof Enquiry)[] = ['createdAt', 'status', 'fullName', 'email', 'phone', 'preferredContact', 'projectType', 'services', 'location', 'propertyStage', 'area', 'areaUnit', 'budget', 'timeline', 'message', 'adminNotes']
  const esc = (v: unknown) => `"${String(Array.isArray(v) ? v.join('; ') : v ?? '').replace(/"/g, '""')}"`
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(c === 'createdAt' ? formatDate(r.createdAt) : r[c])).join(','))].join('\n')
}

export default function Enquiries() {
  const toast = useToast()
  const confirm = useConfirm()
  const [list, setList] = useState<Enquiry[] | null>(null)
  const [filter, setFilter] = useState<EnquiryStatus | 'all'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})

  const load = () => listEnquiries<Enquiry>().then(setList).catch((e) => toast(errorText(e), 'error'))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!list) return <Spinner />
  const shown = filter === 'all' ? list : list.filter((e) => e.status === filter)

  const setStatus = async (e: Enquiry, status: EnquiryStatus) => {
    try {
      await patchOne('enquiries', e.id, { status })
      setList(list.map((x) => (x.id === e.id ? { ...x, status } : x)))
    } catch (err) {
      toast(errorText(err), 'error')
    }
  }

  return (
    <>
      <PageTitle
        title="Contact enquiries"
        intro="Enquiries sent through the website. Only admins can see these. Email notifications are not set up, so check here regularly."
        actions={
          list.length > 0 && (
            <button
              type="button"
              className="a-btn"
              onClick={() => {
                const url = URL.createObjectURL(new Blob(['﻿' + toCsv(list)], { type: 'text/csv' }))
                const a = document.createElement('a')
                a.href = url
                a.download = `enquiries-${new Date().toISOString().slice(0, 10)}.csv`
                a.click()
                URL.revokeObjectURL(url)
              }}
            >
              Download as spreadsheet (CSV)
            </button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {(['all', 'new', 'in-progress', 'closed'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-sm ${filter === f ? 'bg-ink text-white' : 'bg-white ring-1 ring-black/10'}`}>
            {f === 'all' ? `All (${list.length})` : `${STATUS[f].label} (${list.filter((e) => e.status === f).length})`}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty title="No enquiries here yet" />
      ) : (
        <ul className="space-y-3">
          {shown.map((e) => {
            const isOpen = open === e.id
            return (
              <li key={e.id} className="rounded-lg border border-black/10 bg-white">
                <button type="button" className="flex w-full flex-wrap items-center gap-3 p-4 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                  <Badge tone={STATUS[e.status]?.tone ?? 'grey'}>{STATUS[e.status]?.label ?? e.status}</Badge>
                  <span className="font-medium">{e.fullName}</span>
                  <span className="text-sm text-stone">{e.projectType} · {e.services?.join(', ')}</span>
                  <span className="ml-auto text-xs text-stone">{formatDate(e.createdAt)}</span>
                </button>
                {isOpen && (
                  <div className="border-t border-black/10 p-4 text-sm">
                    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
                      <Row k="Email" v={<a className="underline" href={`mailto:${e.email}`}>{e.email}</a>} />
                      <Row k="Phone" v={<a className="underline" href={`tel:${e.phone.replace(/[^\d+]/g, '')}`}>{e.phone}</a>} />
                      <Row k="Preferred contact" v={e.preferredContact} />
                      <Row k="Location" v={e.location} />
                      <Row k="Property stage" v={e.propertyStage} />
                      <Row k="Area" v={e.area ? `${e.area} ${e.areaUnit}` : ''} />
                      <Row k="Budget" v={e.budget} />
                      <Row k="Timeline" v={e.timeline} />
                    </dl>
                    <p className="mt-4 font-medium">Message</p>
                    <p className="mt-1 whitespace-pre-line rounded-md bg-neutral-50 p-3">{e.message}</p>
                    <label htmlFor={`n-${e.id}`} className="mt-4 block font-medium">Private notes</label>
                    <textarea id={`n-${e.id}`} className="a-input mt-1" rows={2} value={notes[e.id] ?? e.adminNotes ?? ''} onChange={(ev) => setNotes({ ...notes, [e.id]: ev.target.value })} />
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <label htmlFor={`s-${e.id}`} className="sr-only">Status</label>
                      <select id={`s-${e.id}`} className="a-input !w-auto" value={e.status} onChange={(ev) => setStatus(e, ev.target.value as EnquiryStatus)}>
                        {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                      </select>
                      <button
                        type="button"
                        className="a-btn"
                        disabled={notes[e.id] === undefined}
                        onClick={async () => {
                          try {
                            await patchOne('enquiries', e.id, { adminNotes: notes[e.id] })
                            setList(list.map((x) => (x.id === e.id ? { ...x, adminNotes: notes[e.id] } : x)))
                            const n = { ...notes }
                            delete n[e.id]
                            setNotes(n)
                            toast('Notes saved.')
                          } catch (err) {
                            toast(errorText(err), 'error')
                          }
                        }}
                      >
                        Save notes
                      </button>
                      <button
                        type="button"
                        className="a-link-danger ml-auto"
                        onClick={async () => {
                          if (!(await confirm({ title: 'Delete this enquiry?', body: 'This cannot be undone. Consider downloading a CSV first.', confirmLabel: 'Delete', danger: true }))) return
                          try {
                            await deleteOne('enquiries', e.id)
                            setList(list.filter((x) => x.id !== e.id))
                            toast('Enquiry deleted.')
                          } catch (err) {
                            toast(errorText(err), 'error')
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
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

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  if (!v) return null
  return (
    <>
      <dt className="text-stone">{k}</dt>
      <dd>{v}</dd>
    </>
  )
}
