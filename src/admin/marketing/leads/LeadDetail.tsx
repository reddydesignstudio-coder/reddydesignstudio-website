import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Card, FieldWrap, PageTitle, Spinner, errorText, useToast } from '../../components/ui'
import { formatDateTime } from '../format'
import { getLead, isLeadManager, listActivities, listAssignees, updateLead } from './data'
import { SOURCES, STATUSES, TEMPERATURES, leadCode, sourceLabel, statusLabel, type Activity, type Lead, type LeadStatus, type Temperature } from './model'
import { AttentionBadge, StatusBadge, dateInput, fromDateInput, shortDate, useActor } from './shared'

const DETAILS: { key: keyof Lead; label: string; max: number; long?: boolean }[] = [
  { key: 'fullName', label: 'Full name', max: 120 },
  { key: 'phone', label: 'Phone', max: 40 },
  { key: 'email', label: 'Email', max: 200 },
  { key: 'location', label: 'Location', max: 200 },
  { key: 'projectType', label: 'Project type', max: 120 },
  { key: 'plotSize', label: 'Plot size', max: 60 },
  { key: 'constructionArea', label: 'Construction area', max: 60 },
  { key: 'budget', label: 'Budget', max: 120 },
  { key: 'startDate', label: 'Expected start', max: 60 },
  { key: 'campaign', label: 'Campaign', max: 150 },
  { key: 'message', label: 'Message or requirement', max: 4000, long: true },
]

export default function LeadDetail() {
  const { id = '' } = useParams()
  const actor = useActor()
  const toast = useToast()
  const [lead, setLead] = useState<Lead | null | undefined>(undefined)
  const [log, setLog] = useState<Activity[]>([])
  const [people, setPeople] = useState<{ uid: string; label: string }[]>([])
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState<Partial<Lead> | null>(null)
  const [busy, setBusy] = useState(false)
  const manager = isLeadManager(actor?.role ?? null)
  const canAssign = actor?.role === 'super_admin' || actor?.role === 'admin'

  const load = useCallback(async () => {
    const [l, a] = await Promise.all([getLead(id), listActivities(id).catch(() => [])])
    setLead(l)
    setLog(a)
  }, [id])

  useEffect(() => {
    load().catch((e) => { toast(errorText(e), 'error'); setLead(null) })
    if (canAssign) listAssignees().then(setPeople).catch(() => setPeople([]))
  }, [load, canAssign, toast])

  if (lead === undefined || !actor) return <Spinner />
  if (!lead) return <p>Lead not found, or it is not assigned to you. <Link className="underline" to="/admin/marketing/leads">Back to leads</Link></p>

  const save = async (patch: Partial<Lead>, entry: { type: Activity['type']; text: string } | null, done = 'Saved.') => {
    setBusy(true)
    try {
      await updateLead(lead, patch, actor, entry)
      await load()
      toast(done)
      return true
    } catch (e) {
      toast(errorText(e), 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  const addNote = async (e: FormEvent) => {
    e.preventDefault()
    if (!note.trim()) return
    if (await save({}, { type: 'note', text: note.trim() }, 'Note added.')) setNote('')
  }

  const saveEdits = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    if (editing.services) editing.services = editing.services.map((x) => x.trim()).filter(Boolean)
    if (!String(editing.fullName ?? '').trim()) return toast('The name cannot be empty.', 'error')
    const changed = Object.keys(editing).filter((k) => JSON.stringify(editing[k as keyof Lead]) !== JSON.stringify(lead[k as keyof Lead]))
    if (!changed.length) return setEditing(null)
    const labels = changed.map((k) => DETAILS.find((d) => d.key === k)?.label ?? (k === 'source' ? 'Source' : k === 'services' ? 'Services' : k))
    if (await save(editing, { type: 'edited', text: `Updated ${labels.join(', ')}.` })) setEditing(null)
  }

  const attr = lead.attribution
  const flags = [attr?.fromMetaClick && 'Meta ad click', attr?.fromGoogleClick && 'Google ad click'].filter(Boolean)

  return (
    <>
      <p className="mb-3 text-sm"><Link className="text-stone hover:underline" to="/admin/marketing/leads">← All leads</Link></p>
      <PageTitle
        title={lead.fullName}
        intro={
          <span className="flex flex-wrap items-center gap-2">
            <span>{leadCode(lead.leadNumber)} · {sourceLabel(lead.source)} · received {formatDateTime(lead.createdAt)}</span>
            <StatusBadge status={lead.status} />
            <AttentionBadge lead={lead} />
          </span>
        }
        actions={
          <>
            {lead.phone && <a className="a-btn" href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}>Call</a>}
            {lead.email && <a className="a-btn" href={`mailto:${lead.email}`}>Email</a>}
            <button type="button" className="a-btn-primary" disabled={busy}
              onClick={() => save({ lastContactAt: Date.now(), ...(lead.status === 'NEW' ? { status: 'CONTACTED' as LeadStatus } : {}) },
                { type: 'contacted', text: lead.status === 'NEW' ? 'Marked as contacted (status moved to Contacted).' : 'Marked as contacted.' }, 'Marked as contacted.')}>
              Mark contacted
            </button>
          </>
        }
      />

      {lead.duplicateOf && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          This lead has the same phone or email as <Link className="font-medium underline" to={`/admin/marketing/leads/${lead.duplicateOf}`}>{lead.duplicateOf}</Link>.
          Both are kept; nothing was merged or removed.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div>
          <Card title="Progress">
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldWrap id="ld-status" label="Status">
                <select id="ld-status" className="a-input" value={lead.status} disabled={busy}
                  onChange={(e) => save({ status: e.target.value as LeadStatus }, { type: 'status', text: `Status changed from ${statusLabel(lead.status)} to ${statusLabel(e.target.value)}.` })}>
                  {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </FieldWrap>
              <FieldWrap id="ld-temp" label="Lead rating">
                <select id="ld-temp" className="a-input" value={lead.temperature ?? ''} disabled={busy}
                  onChange={(e) => save({ temperature: (e.target.value || null) as Temperature | null }, { type: 'edited', text: `Rating set to ${e.target.value ? e.target.value.toLowerCase() : 'not rated'}.` })}>
                  <option value="">Not rated</option>
                  {TEMPERATURES.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}
                </select>
              </FieldWrap>
              <FieldWrap id="ld-follow" label="Follow-up date" help={lead.followUpAt ? `Currently ${shortDate(lead.followUpAt)}` : 'None set'}>
                <input id="ld-follow" type="date" className="a-input" disabled={busy} defaultValue={dateInput(lead.followUpAt)} key={lead.followUpAt ?? 'none'}
                  onBlur={(e) => {
                    const v = fromDateInput(e.target.value)
                    if (v !== lead.followUpAt) save({ followUpAt: v }, { type: 'followup', text: v ? `Follow-up set for ${shortDate(v)}.` : 'Follow-up date removed.' })
                  }} />
              </FieldWrap>
              <FieldWrap id="ld-owner" label="Assigned to" help={canAssign ? undefined : 'Only a super admin or admin can reassign leads.'}>
                {canAssign ? (
                  <select id="ld-owner" className="a-input" value={lead.assignedTo ?? ''} disabled={busy}
                    onChange={(e) => {
                      const p = people.find((x) => x.uid === e.target.value)
                      save({ assignedTo: p?.uid ?? null, assignedName: p?.label ?? '' }, { type: 'assigned', text: p ? `Assigned to ${p.label}.` : 'Unassigned.' })
                    }}>
                    <option value="">Not assigned</option>
                    {people.map((p) => <option key={p.uid} value={p.uid}>{p.label}</option>)}
                  </select>
                ) : (
                  <p id="ld-owner" className="py-2 text-sm">{lead.assignedName || 'Not assigned'}</p>
                )}
              </FieldWrap>
            </div>
            <p className="text-xs text-stone">Last contacted: {lead.lastContactAt ? formatDateTime(lead.lastContactAt) : 'not yet'}</p>
          </Card>

          <Card title="Details" help={!editing ? undefined : 'Changes are recorded in the history.'}>
            {editing ? (
              <form onSubmit={saveEdits} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {DETAILS.filter((d) => !d.long).map((d) => (
                    <FieldWrap key={d.key} id={`ed-${d.key}`} label={d.label}>
                      <input id={`ed-${d.key}`} className="a-input" maxLength={d.max} value={String(editing[d.key] ?? '')}
                        onChange={(e) => setEditing((v) => ({ ...v, [d.key]: e.target.value }))} />
                    </FieldWrap>
                  ))}
                  <FieldWrap id="ed-services" label="Services (comma separated)">
                    <input id="ed-services" className="a-input" value={(editing.services ?? []).join(', ')}
                      onChange={(e) => setEditing((v) => ({ ...v, services: e.target.value.split(',').map((s) => s.trimStart()).slice(0, 20) }))} />
                  </FieldWrap>
                  <FieldWrap id="ed-source" label="Source">
                    <select id="ed-source" className="a-input" value={editing.source} onChange={(e) => setEditing((v) => ({ ...v, source: e.target.value as Lead['source'] }))}>
                      {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </FieldWrap>
                </div>
                <FieldWrap id="ed-message" label="Message or requirement">
                  <textarea id="ed-message" className="a-input min-h-[120px]" maxLength={4000} value={String(editing.message ?? '')}
                    onChange={(e) => setEditing((v) => ({ ...v, message: e.target.value }))} />
                </FieldWrap>
                <div className="flex justify-end gap-2">
                  <button type="button" className="a-btn" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
                  <button type="submit" className="a-btn-primary" disabled={busy}>Save changes</button>
                </div>
              </form>
            ) : (
              <>
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  {DETAILS.filter((d) => !d.long).map((d) => (
                    <div key={d.key}><dt className="text-xs text-stone">{d.label}</dt><dd className="break-words">{String(lead[d.key] ?? '') || '—'}</dd></div>
                  ))}
                  <div><dt className="text-xs text-stone">Services</dt><dd>{lead.services?.length ? lead.services.join(', ') : '—'}</dd></div>
                </dl>
                <div className="text-sm"><p className="text-xs text-stone">Message or requirement</p><p className="whitespace-pre-line">{lead.message || '—'}</p></div>
                <button type="button" className="a-btn" onClick={() => setEditing({
                  ...Object.fromEntries(DETAILS.map((d) => [d.key, lead[d.key] ?? ''])), services: lead.services ?? [], source: lead.source,
                })}>Edit details</button>
              </>
            )}
          </Card>
        </div>

        <div>
          <Card title="Where they came from">
            {attr ? (
              <dl className="space-y-2 text-sm">
                {attr.landingPage && <div><dt className="text-xs text-stone">First page visited</dt><dd className="break-all">{attr.landingPage}</dd></div>}
                {attr.sourcePage && <div><dt className="text-xs text-stone">Page before enquiring</dt><dd className="break-all">{attr.sourcePage}</dd></div>}
                {attr.referrer && <div><dt className="text-xs text-stone">Referring site</dt><dd className="break-all">{attr.referrer}</dd></div>}
                {(attr.utmSource || attr.utmMedium || attr.utmCampaign) && (
                  <div><dt className="text-xs text-stone">Campaign tags</dt>
                    <dd className="break-all">{[attr.utmSource, attr.utmMedium, attr.utmCampaign, attr.utmContent, attr.utmTerm].filter(Boolean).join(' / ')}</dd></div>
                )}
                {flags.length > 0 && <div><Badge tone="blue">{flags.join(', ')}</Badge></div>}
              </dl>
            ) : (
              <p className="text-sm text-stone">{lead.enquiryId ? 'Not recorded (this enquiry arrived before tracking was switched on).' : 'Added by hand.'}</p>
            )}
          </Card>

          <Card title="Notes and history">
            <form onSubmit={addNote} className="space-y-2">
              <label className="sr-only" htmlFor="ld-note">Add a note</label>
              <textarea id="ld-note" className="a-input min-h-[80px]" maxLength={2000} placeholder="Add a note: call summary, requirement, next step…" value={note} onChange={(e) => setNote(e.target.value)} />
              <button type="submit" className="a-btn" disabled={busy || !note.trim()}>Add note</button>
            </form>
            <ol className="space-y-3">
              {log.map((a) => (
                <li key={a.id} className="border-l-2 border-black/10 pl-3 text-sm">
                  <p className={a.type === 'note' ? 'whitespace-pre-line' : 'text-stone'}>{a.text}</p>
                  <p className="text-xs text-stone">{a.byName} · {a.at ? formatDateTime(a.at) : 'just now'}</p>
                </li>
              ))}
              {!log.length && <li className="text-sm text-stone">No history yet.</li>}
            </ol>
          </Card>
          {!manager && <p className="text-xs text-stone">You can see this lead because it is assigned to you.</p>}
        </div>
      </div>
    </>
  )
}
