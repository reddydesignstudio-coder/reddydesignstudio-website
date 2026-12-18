// Admin → PRDS DNA: the studio's signature design points, edited as short phrases in four coloured groups.
// The guided prompt builder adds them to interior and exterior prompts. Also opens as a full-screen sheet from the
// builder, so the team can fix a point without losing their choices. Free: saved to Firestore, no AI call.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { Glyph, ICON } from '../leads/look'
import { DEFAULT_DNA, DNA_GROUPS, MAX_POINTS, MAX_TEXT, dnaUse, loadDna, pointsFor, saveDna, type Dna, type DnaGroup, type DnaPoint } from './dna'

export const DNA_ICON = 'M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12s10 6 10 6M8 7h8M8 17h8M9.5 12h5'
const TRASH = 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'

/** Loads the DNA once (website draft until the team saves its own). */
export function useDna() {
  const [state, setState] = useState<{ dna: Dna; saved: boolean; loading: boolean }>({ dna: DEFAULT_DNA, saved: false, loading: true })
  const reload = useCallback(() => {
    loadDna().then((x) => setState({ ...x, loading: false })).catch(() => setState((s) => ({ ...s, loading: false })))
  }, [])
  useEffect(reload, [reload])
  return { ...state, reload, set: (dna: Dna) => setState({ dna, saved: true, loading: false }) }
}

/** Admin page. */
export default function DnaPage() {
  const d = useDna()
  return (
    <div className="mx-auto max-w-[90rem]">
      <PageTitle title="PRDS DNA" intro="The signature traits that make a picture look like PRDS work. The step-by-step prompt builder adds them to every interior and exterior prompt, and they travel with the prompt when you copy it into another AI app. Free to edit." />
      {d.loading ? <Spinner /> : <DnaForm initial={d.dna} saved={d.saved} onSaved={d.set} />}
    </div>
  )
}

/** Full-screen sheet over the prompt builder. */
export function DnaSheet({ dna, saved, onSaved, onClose }: { dna: Dna; saved: boolean; onSaved: (d: Dna) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#f6f3ee]" role="dialog" aria-modal="true" aria-labelledby="dna-title">
      <div className="sticky top-0 z-20 border-b border-black/[0.06] bg-[#f6f3ee]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-8">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white"><Glyph d={DNA_ICON} className="h-5 w-5" /></span>
          <h1 id="dna-title" className="min-w-0 flex-1 truncate font-semibold text-ink">Edit PRDS DNA</h1>
          <button type="button" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-ink ring-1 ring-black/10 hover:ring-black/25" aria-label="Close">
            <Glyph d="M6 6l12 12M18 6 6 18" className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-5 sm:px-8">
        <DnaForm initial={dna} saved={saved} onSaved={(x) => { onSaved(x); onClose() }} />
      </div>
    </div>
  )
}

function DnaForm({ initial, saved, onSaved }: { initial: Dna; saved: boolean; onSaved: (d: Dna) => void }) {
  const { role, user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const canEdit = role === 'super_admin' || role === 'admin' || role === 'marketing'
  const [points, setPoints] = useState<DnaPoint[]>(initial.points)
  const [adding, setAdding] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const dirty = JSON.stringify(points) !== JSON.stringify(initial.points)

  const edit = (id: string, p: Partial<DnaPoint>) => setPoints((l) => l.map((q) => (q.id === id ? { ...q, ...p } : q)))
  const remove = (id: string) => setPoints((l) => l.filter((q) => q.id !== id))
  const add = (group: DnaGroup) => {
    const text = (adding[group] ?? '').trim().slice(0, MAX_TEXT)
    if (!text || points.length >= MAX_POINTS) return
    setPoints((l) => [...l, { id: `${group}-${Date.now().toString(36)}`, group, text, on: true }])
    setAdding((a) => ({ ...a, [group]: '' }))
  }
  const save = async () => {
    if (!user) return
    setBusy(true)
    try {
      const dna = { points: points.map((q) => ({ ...q, text: q.text.trim() })).filter((q) => q.text) }
      await saveDna(dna, user.uid)
      toast('PRDS DNA saved. New prompts use it straight away.')
      onSaved(dna)
    } catch (e) { toast(errorText(e), 'error') } finally { setBusy(false) }
  }
  const reset = async () => {
    if (!(await confirm({ title: 'Start again from the website draft?', body: 'Your points are replaced with the draft written from the website. Nothing is saved until you press Save.', confirmLabel: 'Use the draft' }))) return
    setPoints(DEFAULT_DNA.points)
  }

  const preview = useMemo(() => {
    const dna = { points }
    const on = (space: string) => dnaUse(dna, space, new Set(pointsFor(dna, space).filter((q) => q.on).map((q) => q.id)))
    return { inside: on('interior'), outside: on('exterior') }
  }, [points])

  return (
    <div className="space-y-5">
      {!saved && (
        <p className="rounded-2xl bg-gradient-to-r from-cyan-50 to-sky-50 p-4 text-sm text-cyan-950 ring-1 ring-cyan-200">
          <strong>This is a draft written from your website</strong> (About, Services and the home page photos). Change any point to match how PRDS really designs, then press Save.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-white p-3 shadow-sm ring-1 ring-black/5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-50 px-3 py-1 text-xs text-cyan-900 ring-1 ring-cyan-200"><span className="h-2.5 w-2.5 rounded-full bg-cyan-600" />Added by default</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-50 px-3 py-1 text-xs text-ink/80 ring-1 ring-black/10"><span className="h-2.5 w-2.5 rounded-full border border-black/30" />One tap away in the builder</span>
        <span className="text-xs text-stone">Short phrases work best. Fewer default points leave more room for your choices.</span>
        <div className="ml-auto flex gap-2">
          {canEdit && <button type="button" className="a-btn !py-2 text-sm" onClick={reset}>Website draft</button>}
          {canEdit && <button type="button" className="a-btn-primary !py-2 text-sm" disabled={busy || (!dirty && saved)} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>}
        </div>
      </div>
      {!canEdit && <p className="text-sm text-stone">Your role can read the DNA but not change it.</p>}

      <div className="grid items-start gap-4 md:grid-cols-2">
        {DNA_GROUPS.map((g) => {
          const list = points.filter((q) => q.group === g.id)
          return (
            <section key={g.id} className="min-w-0 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
              <div className={`bg-gradient-to-r ${g.grad} px-5 py-3 text-white`}>
                <h2 className="font-semibold">{g.label}</h2>
                <p className="text-xs text-white/90">{g.help}</p>
              </div>
              <ul className="space-y-2 p-4">
                {list.map((q) => (
                  <li key={q.id} className="flex min-w-0 items-center gap-2">
                    <button type="button" disabled={!canEdit} aria-pressed={q.on} onClick={() => edit(q.id, { on: !q.on })}
                      title={q.on ? 'Added by default: tap to make it optional' : 'Optional: tap to add it by default'}
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${q.on ? `${g.chip} shadow` : 'bg-white text-stone ring-1 ring-black/20 hover:ring-black/40'}`}>
                      <Glyph d={q.on ? ICON.check : ICON.plus} className="h-4 w-4" />
                    </button>
                    <input className="a-input min-w-0 flex-1 !py-2 text-sm" value={q.text} maxLength={MAX_TEXT} disabled={!canEdit}
                      aria-label={`${g.label} point`} onChange={(e) => edit(q.id, { text: e.target.value })} />
                    {canEdit && (
                      <button type="button" onClick={() => remove(q.id)} aria-label={`Remove "${q.text}"`}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-stone hover:bg-rose-50 hover:text-rose-700">
                        <Glyph d={TRASH} className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
                {list.length === 0 && <li className="text-sm text-stone">No points yet.</li>}
              </ul>
              {canEdit && (
                <form className={`flex gap-2 border-t border-black/5 p-3 ring-0 ${g.soft.split(' ')[0]}`} onSubmit={(e) => { e.preventDefault(); add(g.id) }}>
                  <input className="a-input min-w-0 flex-1 !py-2 text-sm" maxLength={MAX_TEXT} value={adding[g.id] ?? ''} placeholder={g.example}
                    aria-label={`New ${g.label} point`} onChange={(e) => setAdding((a) => ({ ...a, [g.id]: e.target.value }))} />
                  <button type="submit" className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 text-sm font-semibold ${g.chip} disabled:opacity-50`} disabled={!(adding[g.id] ?? '').trim() || points.length >= MAX_POINTS}>
                    <Glyph d={ICON.plus} className="h-4 w-4" />Add
                  </button>
                </form>
              )}
            </section>
          )
        })}
      </div>

      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
        <h2 className="font-semibold text-ink">How it reads inside a prompt</h2>
        <p className="mb-3 text-xs text-stone">Only the points added by default. In the builder you can tap points on or off for each picture.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {([['Interior', preview.inside, 'from-amber-400 to-orange-500'], ['Exterior', preview.outside, 'from-emerald-500 to-teal-600']] as const).map(([t, u, grad]) => (
            <div key={t} className="min-w-0 rounded-2xl bg-neutral-50 p-4 ring-1 ring-black/5">
              <span className={`mb-2 inline-block rounded-full bg-gradient-to-r ${grad} px-2.5 py-0.5 text-xs font-semibold text-white`}>{t}</span>
              <p className="text-sm leading-6 text-ink">
                {u.style.length ? <>PRDS signature style: <mark className="rounded bg-cyan-100 px-1 text-cyan-950">{u.style.join('; ')}</mark>. </> : <span className="text-stone">No signature points on. </span>}
                {u.avoid.length > 0 && <>Keep out: <mark className="rounded bg-cyan-100 px-1 text-cyan-950">{u.avoid.join(', ')}</mark>.</>}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
