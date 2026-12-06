import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Card, FieldWrap, Spinner, errorText, useToast } from '../../components/ui'
import { formatDateTime } from '../format'
import { api as aiApi } from '../assistant/data'
import { serverMissing } from '../server'
import { getLead, isLeadManager, listActivities, listAssignees, updateLead } from './data'
import { SOURCES, STATUSES, TEMPERATURES, leadCode, statusLabel, type Activity, type Lead, type LeadStatus, type Temperature } from './model'
import { dateInput, fromDateInput, shortDate, useActor } from './shared'
import { AttentionDot, Avatar, ContactButtons, Glyph, ICON, SourceChip, StatusPill, TempChip, nextStatus, relDay, shortStatus, tempStyle, toneOf } from './look'

/** The forward path shown in the stage tracker (Lost is a separate button). */
const PATH = STATUSES.filter((s) => s.id !== 'LOST')

const ACT: Record<Activity['type'], { d: string; cls: string }> = {
  created: { d: ICON.star, cls: 'bg-sky-500' },
  status: { d: ICON.arrow, cls: 'bg-indigo-500' },
  note: { d: ICON.note, cls: 'bg-amber-500' },
  assigned: { d: ICON.user, cls: 'bg-violet-500' },
  followup: { d: ICON.calendar, cls: 'bg-fuchsia-600' },
  contacted: { d: ICON.phone, cls: 'bg-teal-600' },
  edited: { d: ICON.edit, cls: 'bg-stone' },
  duplicate: { d: ICON.copy, cls: 'bg-orange-500' },
  ai: { d: 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6', cls: 'bg-gradient-to-br from-indigo-500 to-fuchsia-500' },
}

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
  const meta = attr as (typeof attr & { metaLeadId?: string; metaFormId?: string | null; metaAdName?: string | null }) | null
  const flags = [attr?.fromMetaClick && 'Meta ad click', attr?.fromGoogleClick && 'Google ad click'].filter(Boolean)
  const tone = toneOf(lead.status)
  const at = PATH.findIndex((s) => s.id === lead.status)
  const lost = lead.status === 'LOST'
  const next = nextStatus(lead.status)
  const setStatus = (to: LeadStatus) => {
    if (to === lead.status || busy) return
    save({ status: to }, { type: 'status', text: `Status changed from ${statusLabel(lead.status)} to ${statusLabel(to)}.` },
      to === 'WON' ? '🎉 Marked as won. Congratulations!' : `Moved to ${statusLabel(to)}.`)
  }
  const setFollow = (v: number | null) => {
    if (v !== lead.followUpAt) save({ followUpAt: v }, { type: 'followup', text: v ? `Follow-up set for ${shortDate(v)}.` : 'Follow-up date removed.' })
  }
  const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(10, 0, 0, 0); return d.getTime() }

  return (
    <>
      <p className="mb-3 text-sm"><Link className="inline-flex items-center gap-1 text-stone transition hover:text-ink" to="/admin/marketing/leads">← All leads</Link></p>

      {/* Header */}
      <section className="mb-6 overflow-hidden rounded-3xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05]">
        <div className={`h-20 bg-gradient-to-r ${tone.grad} relative`}>
          <span className="absolute right-6 top-4 h-24 w-24 rounded-full bg-white/10" aria-hidden="true" />
          <span className="absolute right-24 top-8 h-12 w-12 rounded-full bg-white/10" aria-hidden="true" />
        </div>
        <div className="relative flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end sm:justify-between sm:px-7">
          <div className="flex items-end gap-4">
            <span className="-mt-8 rounded-full ring-4 ring-white"><Avatar name={lead.fullName} size="lg" /></span>
            <div className="min-w-0 pt-3">
              <h1 className="truncate font-display text-2xl sm:text-3xl">{lead.fullName}</h1>
              <p className="text-xs text-stone">{leadCode(lead.leadNumber)} · received {formatDateTime(lead.createdAt)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ContactButtons lead={lead} size="md" />
            <button type="button" className="a-btn-primary" disabled={busy}
              onClick={() => save({ lastContactAt: Date.now(), ...(lead.status === 'NEW' ? { status: 'CONTACTED' as LeadStatus } : {}) },
                { type: 'contacted', text: lead.status === 'NEW' ? 'Marked as contacted (status moved to Contacted).' : 'Marked as contacted.' }, 'Marked as contacted.')}>
              <Glyph d={ICON.check} className="h-4 w-4" />Mark contacted
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.05] px-5 py-3 sm:px-7">
          <StatusPill status={lead.status} />
          <SourceChip source={lead.source} />
          <TempChip t={lead.temperature} />
          <AttentionDot lead={lead} />
          <span className="ml-auto text-xs text-stone">Last contacted: {lead.lastContactAt ? `${relDay(lead.lastContactAt)}` : 'not yet'}</span>
        </div>
      </section>

      {lead.duplicateOf && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          This lead has the same phone or email as <Link className="font-medium underline" to={`/admin/marketing/leads/${lead.duplicateOf}`}>{lead.duplicateOf}</Link>.
          Both are kept; nothing was merged or removed.
        </div>
      )}

      {/* Stage tracker */}
      <section className="mb-6 rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Stage</h2>
          <div className="flex flex-wrap gap-2">
            {next && !lost && (
              <button type="button" disabled={busy} onClick={() => setStatus(next)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-white shadow transition hover:-translate-y-px hover:shadow-md ${toneOf(next).solid}`}>
                Move to {shortStatus(next)}<Glyph d={ICON.arrow} className="h-4 w-4" />
              </button>
            )}
            {lost ? (
              <button type="button" className="a-btn" disabled={busy} onClick={() => setStatus('CONTACTED')}>Reopen lead</button>
            ) : lead.status !== 'WON' && (
              <button type="button" disabled={busy} onClick={() => setStatus('LOST')}
                className="rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-100">Mark as lost</button>
            )}
          </div>
        </div>
        <ol className={`grid grid-cols-4 gap-y-4 sm:grid-cols-8 ${lost ? 'opacity-40 grayscale' : ''}`}>
          {PATH.map((s, i) => {
            const t = toneOf(s.id)
            const done = !lost && i < at
            const now = !lost && i === at
            return (
              <li key={s.id} className="relative flex flex-col items-center text-center">
                {i > 0 && <span className={`absolute right-1/2 top-4 h-1 w-full -translate-y-1/2 ${done || now ? t.solid : 'bg-neutral-200'} ${i % 4 === 0 ? 'max-sm:hidden' : ''}`} aria-hidden="true" />}
                <button type="button" disabled={busy} onClick={() => setStatus(s.id)} aria-current={now ? 'step' : undefined}
                  title={`Move to ${s.label}`}
                  className={`relative z-[1] flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition hover:scale-110 ${done ? `${t.solid} text-white` : now ? `${t.solid} text-white ring-4 ${t.ring} scale-110 shadow-lg` : 'bg-white text-stone ring-2 ring-neutral-200 hover:ring-neutral-400'}`}>
                  {done ? <Glyph d={ICON.check} className="h-4 w-4" /> : s.id === 'WON' ? <Glyph d={ICON.trophy} className="h-4 w-4" /> : i + 1}
                </button>
                <span className={`mt-1.5 px-0.5 text-[0.7rem] leading-tight ${now ? `font-semibold ${t.text}` : 'text-stone'}`}>{shortStatus(s.id)}</span>
              </li>
            )
          })}
        </ol>
        {lost && <p className="mt-3 text-sm text-slate-600">This lead is marked as lost. It is kept in the CRM; reopen it any time.</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div>
          <Card title="Rating, follow-up and owner">
            <div>
              <p className="mb-2 text-sm font-medium">How likely are they to go ahead?</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Lead rating">
                {TEMPERATURES.map((t) => {
                  const st = tempStyle(t)
                  const on = lead.temperature === t
                  return (
                    <button key={t} type="button" aria-pressed={on} disabled={busy}
                      onClick={() => save({ temperature: on ? null : t as Temperature }, { type: 'edited', text: `Rating set to ${on ? 'not rated' : t.toLowerCase()}.` })}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-inset transition hover:-translate-y-px hover:shadow ${on ? `${st.on} shadow-md` : st.cls}`}>
                      <span aria-hidden="true">{st.icon}</span>{st.label}
                    </button>
                  )
                })}
              </div>
            </div>
            <AiRating lead={lead} busy={busy} canAsk={isLeadManager(actor.role)}
              onUse={(t) => save({ temperature: t }, { type: 'edited', text: `Rating set to ${t.toLowerCase()} (AI suggestion accepted).` })}
              onAsked={() => load().catch(() => undefined)} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldWrap id="ld-follow" label="Next follow-up" help={lead.followUpAt ? `${shortDate(lead.followUpAt)} (${relDay(lead.followUpAt)})` : 'None set'}>
                <input id="ld-follow" type="date" className="a-input" disabled={busy} defaultValue={dateInput(lead.followUpAt)} key={lead.followUpAt ?? 'none'}
                  onBlur={(e) => setFollow(fromDateInput(e.target.value))} />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]].map(([label, n]) => (
                    <button key={label} type="button" disabled={busy} onClick={() => setFollow(inDays(n as number))}
                      className="rounded-full bg-fuchsia-50 px-2.5 py-1 text-xs font-medium text-fuchsia-800 ring-1 ring-inset ring-fuchsia-200 transition hover:bg-fuchsia-100">{label}</button>
                  ))}
                  {lead.followUpAt && <button type="button" disabled={busy} onClick={() => setFollow(null)} className="rounded-full px-2.5 py-1 text-xs text-stone hover:text-ink">Clear</button>}
                </div>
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
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  {DETAILS.filter((d) => !d.long).map((d) => (
                    <div key={d.key} className="rounded-xl bg-neutral-50 px-3 py-2"><dt className="text-[0.7rem] font-medium uppercase tracking-wider text-stone">{d.label}</dt><dd className="break-words">{String(lead[d.key] ?? '') || <span className="text-stone/60">—</span>}</dd></div>
                  ))}
                  <div className="rounded-xl bg-neutral-50 px-3 py-2 sm:col-span-2"><dt className="text-[0.7rem] font-medium uppercase tracking-wider text-stone">Services</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">{lead.services?.length ? lead.services.map((x) => <span key={x} className="rounded-full bg-white px-2 py-0.5 text-xs ring-1 ring-black/[0.08]">{x}</span>) : <span className="text-stone/60">—</span>}</dd></div>
                </dl>
                <div className="rounded-xl border-l-4 border-amber-400 bg-amber-50/60 px-4 py-3 text-sm"><p className="text-[0.7rem] font-medium uppercase tracking-wider text-amber-900/70">Message or requirement</p><p className="mt-1 whitespace-pre-line">{lead.message || '—'}</p></div>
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
                {meta?.metaLeadId && (
                  <div><dt className="text-xs text-stone">Meta lead form</dt>
                    <dd>{meta.metaAdName ? `Ad “${meta.metaAdName}”` : 'Ad not named by Meta'}{meta.metaFormId ? ` · form ${meta.metaFormId}` : ''}</dd></div>
                )}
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
            <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-black/10">
              {log.map((a) => {
                const k = ACT[a.type] ?? ACT.edited
                return (
                  <li key={a.id} className="relative flex gap-3 text-sm">
                    <span className={`relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white shadow-sm ring-4 ring-white ${k.cls}`}><Glyph d={k.d} className="h-3.5 w-3.5" /></span>
                    <div className={`min-w-0 flex-1 ${a.type === 'note' ? 'rounded-xl bg-amber-50 px-3 py-2' : 'pt-1'}`}>
                      <p className={a.type === 'note' ? 'whitespace-pre-line' : 'text-ink/80'}>{a.text}</p>
                      <p className="mt-0.5 text-[0.7rem] text-stone">{a.byName} · {a.at ? formatDateTime(a.at) : 'just now'}</p>
                    </div>
                  </li>
                )
              })}
              {!log.length && <li className="text-sm text-stone">No history yet.</li>}
            </ol>
          </Card>
          {!manager && <p className="text-xs text-stone">You can see this lead because it is assigned to you.</p>}
        </div>
      </div>
    </>
  )
}

/** The AI's suggested rating, with reasons and questions for the first call. The team's own rating always wins. */
function AiRating({ lead, busy, canAsk, onUse, onAsked }: { lead: Lead; busy: boolean; canAsk: boolean; onUse: (t: Temperature) => void; onAsked: () => void }) {
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const ai = lead.ai
  const ask = async () => {
    setAsking(true)
    try { const r = await aiApi.qualify(lead.id); toast(`AI suggests ${r.temperature}.`); onAsked() }
    catch (e) { toast(serverMissing(e) ? 'AI rating needs the marketing server and Claude key (after Blaze).' : errorText(e), 'error') }
    finally { setAsking(false) }
  }
  if (!ai) {
    return canAsk ? (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-indigo-50 to-fuchsia-50 px-4 py-3 text-sm">
        <span className="text-ink/80">No AI rating yet.</span>
        <button type="button" className="a-btn" disabled={asking} onClick={ask}>{asking ? 'Asking…' : 'Ask AI to rate'}</button>
      </div>
    ) : null
  }
  const st = tempStyle(ai.temperature)
  return (
    <div className="rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-fuchsia-50 p-4 ring-1 ring-indigo-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <span className="rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-2 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wider text-white">AI</span>
          Suggests <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${st.cls}`}>{st.icon} {st.label}</span>
          <span className="text-xs text-stone">{ai.score}/100</span>
        </p>
        <div className="flex gap-2">
          {lead.temperature !== ai.temperature && <button type="button" className="a-btn" disabled={busy} onClick={() => onUse(ai.temperature)}>Use this rating</button>}
          {canAsk && <button type="button" className="text-sm text-stone hover:text-ink" disabled={asking} onClick={ask}>{asking ? 'Asking…' : 'Ask again'}</button>}
        </div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-rose-500" style={{ width: `${ai.score}%` }} /></div>
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        {ai.reasons.length > 0 && <div><p className="text-xs font-medium text-stone">Why</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{ai.reasons.map((r) => <li key={r}>{r}</li>)}</ul></div>}
        {ai.askNext.length > 0 && <div><p className="text-xs font-medium text-stone">Ask on the first call</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{ai.askNext.map((r) => <li key={r}>{r}</li>)}</ul></div>}
      </div>
      <p className="mt-2 text-xs text-stone">A suggestion only. The AI never rejects or closes a lead; your rating above is the one that counts.</p>
    </div>
  )
}
