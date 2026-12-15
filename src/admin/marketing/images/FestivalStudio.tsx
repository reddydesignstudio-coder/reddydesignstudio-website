// Festival studio: pick a festival, choose what goes in the picture and whether each part is drawn as
// architectural line art or shown as a real, photo-like slice, then make one piece of art in the PRDS
// architect style (server look "concept"). The art is saved without a logo and opens in the post designer
// with the greeting and wishes filled in, where the exact logo, name, phone and Instagram are added.
import { useMemo, useState } from 'react'
import { Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { uploadImage, uploadsConfigured } from '../../../lib/images'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import CostCheck from '../credits/CostCheck'
import { ESTIMATE_INR, api, type Generated } from './data'
import type { DesignSource } from './PostDesigner'
import { FESTIVALS, type Festival } from '../social/festivals'
import { DEFAULT_TREATMENTS, ELEMENTS, artFor, artIdea, daysUntil, upcomingFestivals, type Backdrop, type Treatment } from '../social/festivalArt'

const SIZE = '2K' as const
const GROUP_CLS: Record<string, { chip: string; lines: string; real: string }> = {
  Outdoor: { chip: 'bg-sky-50 ring-sky-200', lines: 'bg-sky-600', real: 'bg-sky-600' },
  Indoor: { chip: 'bg-amber-50 ring-amber-200', lines: 'bg-amber-600', real: 'bg-amber-600' },
  Materials: { chip: 'bg-emerald-50 ring-emerald-200', lines: 'bg-emerald-700', real: 'bg-emerald-700' },
  Light: { chip: 'bg-fuchsia-50 ring-fuchsia-200', lines: 'bg-fuchsia-600', real: 'bg-fuchsia-600' },
}
const GROUPS = ['Outdoor', 'Indoor', 'Materials', 'Light'] as const
const TREAT: { id: Treatment; label: string }[] = [{ id: 'off', label: 'Off' }, { id: 'lines', label: 'Lines' }, { id: 'real', label: 'Real' }]

/** A tiny picture of each treatment so the choice is clear at a glance. */
function TreatIcon({ t }: { t: Treatment }) {
  if (t === 'lines') return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M2 14 8 3l6 11M4.5 9.5h7M8 3v11" /></svg>
  if (t === 'real') return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><path d="M2 14 8 3l6 11Z" /></svg>
  return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
}

export default function FestivalStudio({ onSaved, onDesign }: { onSaved: () => void; onDesign: (s: DesignSource) => void }) {
  const toast = useToast()
  const confirm = useConfirm()
  const wanted = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('festival') : null
  const upcoming = useMemo(() => upcomingFestivals(), [])
  const [fest, setFest] = useState<Festival | undefined>(() => FESTIVALS.find((f) => f.name === wanted && f.date >= (upcoming[0]?.date ?? '')) ?? upcoming[0])
  const start = fest ? artFor(fest) : null
  const [greeting, setGreeting] = useState(start?.greeting ?? '')
  const [motif, setMotif] = useState(start?.motif ?? '')
  const [line, setLine] = useState(start?.line ?? '')
  const [wish, setWish] = useState(start?.wish ?? '')
  const [backdrop, setBackdrop] = useState<Backdrop>(start?.backdrop ?? 'dark')
  const [picks, setPicks] = useState<Record<string, Treatment>>(DEFAULT_TREATMENTS)
  const [busy, setBusy] = useState<'make' | 'save' | null>(null)
  const [made, setMade] = useState<Generated | null>(null)
  const [offline, setOffline] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)

  const choose = (f: Festival) => {
    const a = artFor(f)
    setFest(f); setGreeting(a.greeting); setMotif(a.motif); setLine(a.line); setWish(a.wish); setBackdrop(a.backdrop)
  }
  const art = fest ? { ...artFor(fest), motif } : null
  const idea = art ? artIdea(art, backdrop, picks) : ''
  const counts = { lines: Object.values(picks).filter((t) => t === 'lines').length, real: Object.values(picks).filter((t) => t === 'real').length }

  const make = async () => {
    if (!fest || !(await confirm({
      title: `Make the ${fest.name} art?`,
      body: 'Gemini makes one high quality square picture in the PRDS architect style. You can still throw it away afterwards, but the money is spent.',
      confirmLabel: `Make art · about ₹${ESTIMATE_INR[SIZE]}`,
      extra: <CostCheck area="images" costInr={ESTIMATE_INR[SIZE]} what="one festival art image" />,
    }))) return
    setBusy('make')
    try {
      const r = await api.generate({ kind: 'festival', look: 'concept', idea, ratio: '1:1', size: SIZE, text: '', reference: null })
      setMade(r); setOffline(false)
      toast(`Art ready. It used ₹${r.costInr.toFixed(2)}.`)
    } catch (e) {
      if (serverMissing(e)) setOffline(true)
      toast(serverMissing(e) ? 'The marketing server is not deployed yet, so art cannot be made.' : errorText(e), 'error')
    } finally { setBusy(null) }
  }

  const useIt = async () => {
    if (!made || !fest) return
    setBusy('save')
    try {
      const blob = await (await fetch(`data:${made.mimeType};base64,${made.data}`)).blob()
      const up = await uploadImage(new File([blob], `prds-festival-${made.id}.jpg`, { type: made.mimeType }))
      // Saved with no logo: the post designer adds the exact logo once, at the top.
      await api.decide(made.id, 'saved', up.src, false)
      onSaved()
      onDesign({ url: up.src, kind: 'festival', idea: `${fest.name}: design concept`, fromId: made.id, headline: greeting.trim(), body: [line.trim(), wish.trim()].filter(Boolean).join('\n') })
      setMade(null)
      toast('Saved. Now check the poster and press Save.')
    } catch (e) { toast(errorText(e), 'error') } finally { setBusy(null) }
  }

  const discard = async () => {
    if (!made) return
    try { await api.decide(made.id, 'discarded') } catch { /* recorded best-effort */ }
    setMade(null)
  }

  if (!fest) return <p className="rounded-2xl bg-white p-6 text-sm text-stone ring-1 ring-black/5">No upcoming festivals in the calendar.</p>

  return (
    <>
      {offline && (
        <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">Art can be made once the marketing server is deployed and a Gemini API key is stored.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)]">
        <section className="min-w-0 space-y-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6" aria-label="Festival art">
          <div>
            <h2 className="mb-2 text-sm font-semibold text-ink">1. Which festival?</h2>
            <div className="flex flex-wrap gap-1.5">
              {upcoming.map((f) => {
                const n = daysUntil(f.date)
                return (
                  <button key={f.date + f.name} type="button" aria-pressed={fest.name === f.name} onClick={() => choose(f)}
                    className={`rounded-2xl px-3 py-1.5 text-left text-xs transition ${fest.name === f.name ? 'bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-md' : 'bg-neutral-50 text-ink ring-1 ring-black/5 hover:ring-black/20'}`}>
                    <span className="block font-semibold">{f.name}</span>
                    <span className="opacity-80">{n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <h2 className="mb-1 text-sm font-semibold text-ink">2. What goes in the picture?</h2>
            <p className="mb-2 text-xs text-stone">For each part, choose <b>Lines</b> (drawn like an architect's drawing) or <b>Real</b> (a photo-like slice). Off leaves it out.</p>
            <div className="space-y-3">
              {GROUPS.map((g) => (
                <div key={g}>
                  <h3 className="mb-1.5 text-[0.7rem] font-semibold uppercase tracking-wider text-stone">{g}</h3>
                  <ul className="grid grid-cols-1 gap-1.5 xl:grid-cols-2">
                    {ELEMENTS.filter((e) => e.group === g).map((e) => {
                      const t = picks[e.id] ?? 'off'
                      const c = GROUP_CLS[g]
                      return (
                        <li key={e.id} className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ring-1 transition ${t === 'off' ? 'bg-white ring-black/5' : c.chip}`}>
                          <span className={`min-w-0 truncate text-xs font-medium ${t === 'off' ? 'text-stone' : 'text-ink'}`}>{e.label}</span>
                          <span className="flex shrink-0 rounded-lg bg-white p-0.5 ring-1 ring-black/10" role="group" aria-label={`${e.label}: how to show it`}>
                            {TREAT.map((x) => (
                              <button key={x.id} type="button" aria-pressed={t === x.id} title={x.label} onClick={() => setPicks({ ...picks, [e.id]: x.id })}
                                className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.65rem] font-semibold transition ${t === x.id ? (x.id === 'off' ? 'bg-neutral-500 text-white' : `${c[x.id]} text-white`) : 'text-stone hover:text-ink'}`}>
                                <TreatIcon t={x.id} /><span className={x.id === 'off' ? 'sr-only' : ''}>{x.label}</span>
                              </button>
                            ))}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-stone">{counts.lines} as lines · {counts.real} as real. <button type="button" className="underline" onClick={() => setPicks(DEFAULT_TREATMENTS)}>Reset</button> · <button type="button" className="underline" onClick={() => setPicks({})}>Clear all</button></p>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-ink">3. Background of the art</h2>
            <div className="flex gap-1.5">
              {([['dark', 'Deep charcoal', 'bg-neutral-900 text-white'], ['light', 'Warm ivory', 'bg-[#F4EEE2] text-ink']] as const).map(([id, label, cls]) => (
                <button key={id} type="button" aria-pressed={backdrop === id} onClick={() => setBackdrop(id)}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${cls} ${backdrop === id ? 'ring-2 ring-rose-500 ring-offset-2' : 'ring-1 ring-black/10 opacity-80 hover:opacity-100'}`}>{label}</button>
              ))}
            </div>
            <p className="mt-1 text-xs text-stone">The poster colour then matches the art, so the whole poster reads as one picture.</p>
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-ink">4. Words on the poster</h2>
            <label className="block text-xs text-stone">Greeting (big, in the greeting style you pick on the poster)
              <input className="a-input mt-1 w-full" maxLength={40} value={greeting} onChange={(e) => setGreeting(e.target.value)} />
            </label>
            <label className="block text-xs text-stone">Architect's line
              <textarea className="a-input mt-1 w-full" rows={2} maxLength={140} value={line} onChange={(e) => setLine(e.target.value)} />
            </label>
            <label className="block text-xs text-stone">Wishes
              <textarea className="a-input mt-1 w-full" rows={2} maxLength={140} value={wish} onChange={(e) => setWish(e.target.value)} />
            </label>
            <p className="text-xs text-stone">The words are typed onto the poster, never painted by the AI, so the spelling stays right.</p>
          </div>

          <details open={showPrompt} onToggle={(e) => setShowPrompt((e.target as HTMLDetailsElement).open)} className="rounded-2xl bg-neutral-50 p-3 ring-1 ring-black/5">
            <summary className="cursor-pointer text-xs font-semibold text-ink">Festival symbol and full description (optional to edit)</summary>
            <textarea className="a-input mt-2 w-full text-xs" rows={4} maxLength={500} value={motif} onChange={(e) => setMotif(e.target.value)} />
            <p className="mt-2 whitespace-pre-wrap text-[0.7rem] text-stone">{idea}</p>
          </details>

          <button type="button" className="a-btn-primary w-full justify-center py-3 text-base" disabled={!!busy || motif.trim().length < 10} onClick={make}>
            {busy === 'make' ? 'Making your art… (up to a minute)' : `Make art · about ₹${ESTIMATE_INR[SIZE]}`}
          </button>
          <p className="text-center text-xs text-stone">High quality square, paid to Google only when you press the button.</p>
        </section>

        <section className="min-w-0 self-start rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6 lg:sticky lg:top-4" aria-label="Result">
          {!made ? (
            <div className={`flex aspect-square w-full flex-col items-center justify-center rounded-2xl p-8 text-center ${backdrop === 'dark' ? 'bg-neutral-900 text-white' : 'bg-[#F4EEE2] text-ink'}`}>
              {busy === 'make' ? <Spinner /> : <span className="h-14 w-14 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 p-3 text-white shadow-lg"><Glyph d="M12 3c2 3 2 5 0 7-2-2-2-4 0-7Zm-7 18h14M7 21v-5a5 5 0 0 1 10 0v5" /></span>}
              <p className="mt-4 font-medium">{busy === 'make' ? 'Drawing your festival art…' : `${fest.name} art will appear here`}</p>
              <p className="mt-1 max-w-sm text-sm opacity-75">{greeting}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <img src={`data:${made.mimeType};base64,${made.data}`} alt={`${fest.name} art`} className="mx-auto max-h-[65vh] w-auto max-w-full rounded-xl shadow-md" />
              <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs text-violet-900">This art used ₹{made.costInr.toFixed(2)}.</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <button type="button" className="a-btn-primary justify-center sm:col-span-3" disabled={!!busy || !uploadsConfigured} onClick={useIt}>
                  {busy === 'save' ? 'Saving…' : <><Glyph d={ICON.arrow} className="h-4 w-4" /> Save and make the poster</>}
                </button>
                <button type="button" className="a-btn justify-center sm:col-span-2" disabled={!!busy} onClick={make}>Try again (about ₹{ESTIMATE_INR[SIZE]})</button>
                <button type="button" className="text-sm text-stone hover:text-red-700 hover:underline" disabled={!!busy} onClick={discard}>Discard</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
