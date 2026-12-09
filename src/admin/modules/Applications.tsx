import { useEffect, useState } from 'react'
import { deleteOne, listApplications, patchOne } from '../api'
import type { Application, ApplicationStatus } from '../../lib/types'
import { formatDate } from '../../lib/format'
import { Badge, Empty, PageTitle, Spinner, errorText, useConfirm, useToast } from '../components/ui'

const STATUS: Record<ApplicationStatus, { label: string; tone: 'amber' | 'blue' | 'grey' }> = {
  new: { label: 'New', tone: 'amber' },
  shortlisted: { label: 'Shortlisted', tone: 'blue' },
  closed: { label: 'Closed', tone: 'grey' },
}

type Filter = 'all' | 'new' | 'job' | 'internship' | 'shortlisted'
const FILTERS: { key: Filter; label: string; test: (a: Application) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'new', label: 'New', test: (a) => a.status === 'new' },
  { key: 'job', label: 'Jobs', test: (a) => a.kind === 'job' },
  { key: 'internship', label: 'Internships', test: (a) => a.kind === 'internship' },
  { key: 'shortlisted', label: 'Shortlisted', test: (a) => a.status === 'shortlisted' },
]

function toCsv(rows: Application[]): string {
  const cols: (keyof Application)[] = ['createdAt', 'status', 'kind', 'role', 'fullName', 'email', 'phone', 'city', 'areas', 'experience', 'available', 'cvLink', 'message', 'adminNotes']
  const esc = (v: unknown) => `"${String(Array.isArray(v) ? v.join('; ') : v ?? '').replace(/"/g, '""')}"`
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(c === 'createdAt' ? formatDate(r.createdAt) : r[c])).join(','))].join('\n')
}

const safeLink = (u: string) => (/^https?:\/\//i.test(u) ? u : '')

export default function Applications() {
  const toast = useToast()
  const confirm = useConfirm()
  const [list, setList] = useState<Application[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})

  useEffect(() => {
    listApplications<Application>().then(setList).catch((e) => toast(errorText(e), 'error'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!list) return <Spinner />
  const shown = list.filter(FILTERS.find((f) => f.key === filter)!.test)

  const setStatus = async (a: Application, status: ApplicationStatus) => {
    try {
      await patchOne('applications', a.id, { status })
      setList(list.map((x) => (x.id === a.id ? { ...x, status } : x)))
    } catch (err) {
      toast(errorText(err), 'error')
    }
  }

  return (
    <>
      <PageTitle
        title="Job applications"
        intro="Applications sent from the Careers page. Only admins can see these. Mark them as you go, and delete them when you no longer need them."
        actions={
          list.length > 0 && (
            <button
              type="button"
              className="a-btn"
              onClick={() => {
                const url = URL.createObjectURL(new Blob(['﻿' + toCsv(list)], { type: 'text/csv' }))
                const a = document.createElement('a')
                a.href = url
                a.download = `applications-${new Date().toISOString().slice(0, 10)}.csv`
                a.click()
                URL.revokeObjectURL(url)
              }}
            >
              Download as spreadsheet (CSV)
            </button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter applications">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className={`rounded-full px-3 py-1 text-sm ${filter === f.key ? 'bg-ink text-white' : 'bg-white ring-1 ring-black/10'}`}>
            {f.label} ({list.filter(f.test).length})
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty title="No applications here yet"><p className="mt-1 text-sm text-stone">When someone applies on the Careers page, it appears here.</p></Empty>
      ) : (
        <ul className="space-y-3">
          {shown.map((a) => {
            const isOpen = open === a.id
            const cv = safeLink(a.cvLink)
            const detail = [a.role, a.areas?.join(', '), a.experience && (a.kind === 'job' ? `${a.experience}${/^\d+$/.test(a.experience) ? ' years' : ''}` : a.experience), a.city].filter(Boolean).join(' · ')
            return (
              <li key={a.id} className="rounded-xl border border-black/10 bg-white">
                <button type="button" className="flex w-full flex-wrap items-center gap-3 p-4 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : a.id)}>
                  <Badge tone={STATUS[a.status]?.tone ?? 'grey'}>{STATUS[a.status]?.label ?? a.status}</Badge>
                  <Badge tone="grey">{a.kind === 'internship' ? 'Internship' : 'Job'}</Badge>
                  <span className="font-medium">{a.fullName}</span>
                  {detail && <span className="text-sm text-stone">{detail}</span>}
                  <span className="ml-auto text-xs text-stone">{formatDate(a.createdAt)}</span>
                </button>
                <div className="flex flex-wrap gap-2 px-4 pb-4">
                  {cv && <a className="a-btn" href={cv} target="_blank" rel="noopener noreferrer">Open CV / portfolio ↗</a>}
                  <a className="a-btn" href={`mailto:${a.email}`}>Email</a>
                  <a className="a-btn" href={`tel:${a.phone.replace(/[^\d+]/g, '')}`}>Call</a>
                  {a.status !== 'shortlisted' && <button type="button" className="a-btn" onClick={() => setStatus(a, 'shortlisted')}>Shortlist</button>}
                </div>
                {isOpen && (
                  <div className="border-t border-black/10 p-4 text-sm">
                    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
                      <Row k="Applying for" v={`${a.kind === 'internship' ? 'An internship' : 'A job'}${a.role ? ` · ${a.role}` : ''}`} />
                      <Row k="Email" v={<a className="underline" href={`mailto:${a.email}`}>{a.email}</a>} />
                      <Row k="Phone" v={<a className="underline" href={`tel:${a.phone.replace(/[^\d+]/g, '')}`}>{a.phone}</a>} />
                      <Row k="City" v={a.city} />
                      <Row k="Area of work" v={a.areas?.join(', ')} />
                      <Row k={a.kind === 'internship' ? 'College and year' : 'Experience'} v={a.experience} />
                      <Row k="Available" v={a.available} />
                      <Row k="CV or portfolio" v={cv ? <a className="break-all underline" href={cv} target="_blank" rel="noopener noreferrer">{cv}</a> : a.cvLink} />
                    </dl>
                    {a.message && (
                      <>
                        <p className="mt-4 font-medium">About them</p>
                        <p className="mt-1 whitespace-pre-line rounded-xl bg-neutral-50 p-3">{a.message}</p>
                      </>
                    )}
                    <label htmlFor={`n-${a.id}`} className="mt-4 block font-medium">Private notes</label>
                    <textarea id={`n-${a.id}`} className="a-input mt-1" rows={2} value={notes[a.id] ?? a.adminNotes ?? ''} onChange={(ev) => setNotes({ ...notes, [a.id]: ev.target.value })} />
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <label htmlFor={`s-${a.id}`} className="sr-only">Status</label>
                      <select id={`s-${a.id}`} className="a-input !w-auto" value={a.status} onChange={(ev) => setStatus(a, ev.target.value as ApplicationStatus)}>
                        {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                      </select>
                      <button
                        type="button"
                        className="a-btn"
                        disabled={notes[a.id] === undefined}
                        onClick={async () => {
                          try {
                            await patchOne('applications', a.id, { adminNotes: notes[a.id] })
                            setList(list.map((x) => (x.id === a.id ? { ...x, adminNotes: notes[a.id] } : x)))
                            const n = { ...notes }
                            delete n[a.id]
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
                          if (!(await confirm({ title: 'Delete this application?', body: 'This cannot be undone. Consider downloading a CSV first.', confirmLabel: 'Delete', danger: true }))) return
                          try {
                            await deleteOne('applications', a.id)
                            setList(list.filter((x) => x.id !== a.id))
                            toast('Application deleted.')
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
