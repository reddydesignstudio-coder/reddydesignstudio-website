// Guided prompt builder for AI images (Nano Banana) and reel clips (Kling). Opens full screen from the AI image
// studio and from each reel scene. The person taps answers instead of writing a prompt; the prompt updates live, each
// answer in its own colour, and "Use this prompt" fills it into the studio. Building is free: money is only spent when
// the person presses Make in the studio, after the usual cost check.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { errorText, useConfirm, useToast } from '../../components/ui'
import { Glyph, ICON } from '../leads/look'
import {
  ALIVE, ANGLES, DECOR, LIGHTS, MATERIALS, MOODS, MOVES, OCCASIONS, OPENINGS, PACES, PALETTES, PEOPLE, PRESETS, ROOMS, SPACES, START, STYLES, TONE, VIEWS, ZOOMS,
  type Opt, type Recipe, type Space, type Target, type ToneId,
} from './options'
import { ADDED, LIMIT, compose, promptText, strength } from './compose'
import { deleteFavourite, listFavourites, saveFavourite, toRecipe, type Favourite } from './favourites'

const MAX_PICKS = 4
const PHOTO = 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01'
const FILM = 'M4 5h16v14H4zM8 5v14m8-14v14M4 9h4m8 0h4M4 15h4m8 0h4'
const DICE = 'M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01'
const COPY = 'M8 8h11v11H8zM5 16V5h11'
const SAVE = 'M6 4h12v16l-6-4-6 4z'

/** Last choices for this kind, so reopening the builder picks up where the person left off. */
function lastRecipe(target: Target): Recipe {
  try {
    const raw = localStorage.getItem(LAST + target)
    if (raw) return { ...toRecipe(JSON.parse(raw)), target }
  } catch { /* nothing saved */ }
  return { ...START, target }
}

export default function PromptBuilder({ target, onUse, onClose }: { target: Target; onUse: (text: string, r: Recipe) => void; onClose: () => void }) {
  const [r, setR] = useState<Recipe>(() => lastRecipe(target))
  const favs = useFavourites()
  const [sheet, setSheet] = useState(false)
  const set = (p: Partial<Recipe>) => setR((x) => ({ ...x, ...p }))
  const toggle = (key: 'materials' | 'decor' | 'alive', id: string) =>
    setR((x) => {
      const has = x[key].includes(id)
      if (!has && x[key].length >= MAX_PICKS) return x
      return { ...x, [key]: has ? x[key].filter((v) => v !== id) : [...x[key], id] }
    })
  const setSpace = (space: Space) => set({ space, room: ROOMS[space][0].id, angle: space === 'exterior' ? 'low' : r.angle })

  const isClip = r.target === 'clip'
  const steps = useMemo(() => {
    const s: { id: string; tone: ToneId; title: string; help: string; body: ReactNode }[] = []
    s.push({ id: 'space', tone: 'space', title: 'What do you want to see?', help: 'The kind of space and which room or building.', body: (
      <>
        <Segment opts={SPACES} value={r.space} onPick={(id) => setSpace(id as Space)} tone="space" />
        <Chips opts={ROOMS[r.space]} value={[r.room]} onPick={(id) => set({ room: id })} tone="space" className="mt-3" />
      </>
    ) })
    s.push({ id: 'style', tone: 'style', title: 'Design style', help: 'The overall look.', body: (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {STYLES.map((o) => (
          <Tile key={o.id} on={r.style === o.id} tone="style" onClick={() => set({ style: o.id })}>
            <span className="block text-sm font-semibold">{o.label}</span>
            <span className={`block text-[0.7rem] leading-tight ${r.style === o.id ? 'text-white/85' : 'text-stone'}`}>{o.hint}</span>
          </Tile>
        ))}
      </div>
    ) })
    s.push({ id: 'colour', tone: 'colour', title: 'Colour theme', help: 'The main colours in the picture.', body: (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PALETTES.map((o) => (
          <button key={o.id} type="button" aria-pressed={r.palette === o.id} onClick={() => set({ palette: o.id })}
            className={`min-w-0 rounded-2xl p-2 text-left transition ${r.palette === o.id ? 'bg-amber-50 ring-2 ring-amber-500 shadow-md' : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>
            <span className="flex h-9 overflow-hidden rounded-xl">{o.swatch!.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}</span>
            <span className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-ink">
              {r.palette === o.id && <Glyph d={ICON.check} className="h-3.5 w-3.5 text-amber-600" />}{o.label}
            </span>
          </button>
        ))}
      </div>
    ) })
    s.push({ id: 'material', tone: 'material', title: 'Materials & finishes', help: `Pick up to ${MAX_PICKS}.`, body: (
      <Chips opts={MATERIALS} value={r.materials} onPick={(id) => toggle('materials', id)} tone="material" multi />
    ) })
    s.push({ id: 'decor', tone: 'decor', title: 'Decor & artefacts', help: `What you want placed in the scene. Pick up to ${MAX_PICKS}.`, body: (
      <Chips opts={DECOR} value={r.decor} onPick={(id) => toggle('decor', id)} tone="decor" multi />
    ) })
    s.push({ id: 'light', tone: 'light', title: 'Day or night?', help: 'Time of day and the kind of light.', body: (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {LIGHTS.map((o) => (
          <button key={o.id} type="button" aria-pressed={r.light === o.id} onClick={() => set({ light: o.id })}
            className={`min-w-0 overflow-hidden rounded-2xl text-left transition ${r.light === o.id ? 'ring-[3px] ring-orange-500 shadow-md' : 'ring-1 ring-black/10 hover:ring-black/25'}`}>
            <span className={`block h-12 bg-gradient-to-br ${o.grad}`} />
            <span className="flex items-center gap-1 bg-white px-2 py-1.5 text-xs font-semibold text-ink">
              {r.light === o.id && <Glyph d={ICON.check} className="h-3.5 w-3.5 text-orange-600" />}{o.label}
            </span>
          </button>
        ))}
      </div>
    ) })
    if (r.space === 'interior') s.push({ id: 'view', tone: 'view', title: 'Window, balcony & view', help: 'What opens to the outside, and what we see through it.', body: (
      <>
        <Chips opts={OPENINGS} value={[r.opening]} onPick={(id) => set({ opening: id })} tone="view" />
        {r.opening !== 'none' && (
          <>
            <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-teal-800">The view outside</p>
            <Chips opts={VIEWS} value={[r.view]} onPick={(id) => set({ view: id })} tone="view" />
          </>
        )}
      </>
    ) })
    s.push({ id: 'camera', tone: 'camera', title: 'Camera angle & zoom', help: 'Where the camera stands and how close it is.', body: (
      <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ANGLES.map((o) => (
            <Tile key={o.id} on={r.angle === o.id} tone="camera" onClick={() => set({ angle: o.id })}>
              <span className="flex items-center gap-2"><AngleIcon id={o.id} on={r.angle === o.id} /><span className="text-sm font-semibold">{o.label}</span></span>
              <span className={`mt-0.5 block text-[0.7rem] leading-tight ${r.angle === o.id ? 'text-white/85' : 'text-stone'}`}>{o.hint}</span>
            </Tile>
          ))}
        </div>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-violet-800">Zoom</p>
        <div className="flex items-center gap-3">
          <span className="text-xs text-stone">Whole room</span>
          <input type="range" min={0} max={2} step={1} value={ZOOMS.findIndex((z) => z.id === r.zoom)} aria-label="Zoom"
            onChange={(e) => set({ zoom: ZOOMS[Number(e.target.value)].id })} className="h-2 min-w-0 flex-1 cursor-pointer accent-violet-600" />
          <span className="text-xs text-stone">Close detail</span>
        </div>
        <div className="mt-1 grid grid-cols-3 text-center text-xs font-semibold">
          {ZOOMS.map((z) => <span key={z.id} className={r.zoom === z.id ? 'text-violet-700' : 'text-stone/70'}>{z.label}</span>)}
        </div>
      </>
    ) })
    if (isClip) s.push({ id: 'motion', tone: 'motion', title: 'How should the camera move?', help: 'Kling makes a 5-second clip. One slow move looks best.', body: (
      <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MOVES.map((o) => (
            <Tile key={o.id} on={r.move === o.id} tone="motion" onClick={() => set({ move: o.id })}>
              <span className="block text-sm font-semibold">{o.label}</span>
              <span className={`block text-[0.7rem] leading-tight ${r.move === o.id ? 'text-white/85' : 'text-stone'}`}>{o.hint}</span>
            </Tile>
          ))}
        </div>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-rose-800">Speed</p>
        <Segment opts={PACES} value={r.pace} onPick={(id) => set({ pace: id })} tone="motion" />
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-rose-800">Something alive in the shot</p>
        <Chips opts={ALIVE} value={r.alive} onPick={(id) => toggle('alive', id)} tone="motion" multi />
      </>
    ) })
    s.push({ id: 'extra', tone: 'extra', title: 'Mood, people & occasion', help: 'The feeling of the picture.', body: (
      <>
        <Chips opts={MOODS} value={[r.mood]} onPick={(id) => set({ mood: id })} tone="extra" />
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-700">People in the picture</p>
        <Chips opts={PEOPLE} value={[r.people]} onPick={(id) => set({ people: id })} tone="extra" />
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-700">Occasion</p>
        <Chips opts={OCCASIONS} value={[r.occasion]} onPick={(id) => set({ occasion: id })} tone="extra" />
        <label className="mb-1.5 mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-700" htmlFor="pb-extra">Anything else? <span className="font-normal normal-case text-stone">(optional)</span></label>
        <input id="pb-extra" className="a-input" maxLength={200} value={r.extra} onChange={(e) => set({ extra: e.target.value })} placeholder="e.g. a reading nook by the window with a cane armchair" />
      </>
    ) })
    return s
  }, [r]) // eslint-disable-line react-hooks/exhaustive-deps

  const [override, setOverride] = useState<string | null>(null)
  useEffect(() => { setOverride(null); try { localStorage.setItem(LAST + r.target, JSON.stringify(r)) } catch { /* private mode */ } }, [r])
  const text = override ?? promptText(r)
  const panel = (
    <PromptPanel r={r} text={text} edited={override !== null} onEdit={setOverride} onSurprise={() => setR(surprise(r.target))}
      onUse={() => onUse(text.trim(), r)} favourites={favs} />
  )

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#f6f3ee]" role="dialog" aria-modal="true" aria-labelledby="pb-title">
      <div className="sticky top-0 z-20 border-b border-black/[0.06] bg-[#f6f3ee]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[90rem] items-center gap-3 px-4 py-3 sm:px-8">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white ${isClip ? 'from-amber-400 to-orange-600' : 'from-violet-500 to-fuchsia-500'}`}><Glyph d={isClip ? FILM : PHOTO} className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h1 id="pb-title" className="truncate font-semibold text-ink">{isClip ? 'Build the shot for this clip' : 'Build the image step by step'}</h1>
            <p className="truncate text-xs text-stone">Tap your choices and the prompt writes itself. Free: you only pay when you press Make.</p>
          </div>
          <button type="button" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-ink ring-1 ring-black/10 hover:ring-black/25" aria-label="Close without using">
            <Glyph d="M6 6l12 12M18 6 6 18" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[90rem] px-4 pb-32 pt-5 sm:px-8 lg:pb-10">
        {/* Favourites and starting points */}
        <section className="mb-6">
          {favs.list.filter((f) => f.target === r.target).length > 0 && (
            <>
              <h2 className="mb-2 text-sm font-semibold text-ink">Your favourites</h2>
              <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {favs.list.filter((f) => f.target === r.target).map((f) => (
                  <div key={f.id} className="relative min-w-0">
                    <button type="button" onClick={() => setR({ ...f.recipe, target: r.target })}
                      className="block w-full min-w-0 rounded-2xl bg-white p-3 pr-9 text-left shadow-sm ring-2 ring-violet-200 transition hover:ring-violet-400">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-ink"><Glyph d={SAVE} className="h-3.5 w-3.5 shrink-0 text-violet-600" /><span className="truncate">{f.name}</span></span>
                      <span className="block truncate text-[0.7rem] text-stone">{summary(f.recipe)}</span>
                    </button>
                    <button type="button" onClick={() => favs.remove(f)} aria-label={`Remove favourite ${f.name}`}
                      className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full text-stone hover:bg-neutral-100 hover:text-ink">
                      <Glyph d="M6 6l12 12M18 6 6 18" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          <h2 className="mb-2 text-sm font-semibold text-ink">Start from an idea <span className="font-normal text-stone">· then change anything</span></h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => setR((x) => ({ ...START, target: x.target, ...p.r }))}
                className={`min-w-0 rounded-2xl bg-gradient-to-br ${p.grad} p-3 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md`}>
                <span className="block truncate text-sm font-semibold">{p.label}</span>
                <span className="block truncate text-[0.7rem] text-white/85">{p.sub}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
          <div className="min-w-0 space-y-4">
            {steps.map((s, i) => (
              <section key={s.id} className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5">
                <div className="mb-3 flex items-start gap-3">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${TONE[s.tone].grad} text-sm font-bold text-white shadow`}>{i + 1}</span>
                  <div className="min-w-0">
                    <h2 className="font-semibold text-ink">{s.title}</h2>
                    <p className="text-xs text-stone">{s.help}</p>
                  </div>
                </div>
                {s.body}
              </section>
            ))}
          </div>
          <aside className="hidden min-w-0 lg:block">
            <div className="sticky top-20">{panel}</div>
          </aside>
        </div>
      </div>

      {/* Phone: bottom bar that opens the prompt */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/10 bg-white/95 p-3 shadow-[0_-6px_20px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setSheet(true)} className="min-w-0 flex-1 text-left">
            <span className="block text-xs font-semibold text-ink">Your prompt · {strength(r)}/10</span>
            <Strength n={strength(r)} />
            <span className="mt-0.5 block text-[0.7rem] text-violet-700">Tap to read or edit</span>
          </button>
          <UseButton target={r.target} compact disabled={tooLong(text, r.target)} onClick={() => onUse(text.trim(), r)} />
        </div>
      </div>
      {sheet && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/40 lg:hidden" onClick={() => setSheet(false)}>
          <div className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-neutral-50 p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-black/15" />
            {panel}
          </div>
        </div>
      )}
    </div>
  )
}

const LAST = 'prds-prompt-last-'
const tooLong = (text: string, t: Target) => text.trim().length > LIMIT[t] || text.trim().length < 10

function summary(r: Recipe) {
  const room = ROOMS[r.space].find((o) => o.id === r.room)?.label ?? ''
  const style = STYLES.find((o) => o.id === r.style)?.label ?? ''
  const light = LIGHTS.find((o) => o.id === r.light)?.label ?? ''
  return [style, room, light].filter(Boolean).join(' · ')
}

interface Favs { list: Favourite[]; save: (name: string, r: Recipe) => Promise<boolean>; remove: (f: Favourite) => void }

/** Favourites from Firestore, shared by the team. */
function useFavourites(): Favs {
  const toast = useToast()
  const confirm = useConfirm()
  const { user } = useAuth()
  const [list, setList] = useState<Favourite[]>([])
  const load = useCallback(() => { listFavourites().then(setList).catch(() => setList([])) }, [])
  useEffect(load, [load])
  return {
    list,
    save: async (name, r) => {
      if (!user) return false
      try { await saveFavourite(name, r, user.uid); toast('Saved to your favourites.'); load(); return true } catch (e) { toast(errorText(e), 'error'); return false }
    },
    remove: async (f) => {
      if (!(await confirm({ title: `Remove "${f.name}"?`, body: 'It is removed from the favourites for everyone in the team.', confirmLabel: 'Remove', danger: true }))) return
      try { await deleteFavourite(f.id); load() } catch (e) { toast(errorText(e), 'error') }
    },
  }
}

function PromptPanel({ r, text, edited, onEdit, onSurprise, onUse, favourites }: {
  r: Recipe; text: string; edited: boolean; onEdit: (t: string | null) => void; onSurprise: () => void; onUse: () => void; favourites: Favs
}) {
  const pieces = compose(r)
  const [editing, setEditing] = useState(false)
  const [naming, setNaming] = useState<string | null>(null)
  const n = strength(r)
  const len = text.trim().length
  const over = len > LIMIT[r.target]
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-3xl bg-white shadow-md ring-1 ring-black/5">
        <div className={`bg-gradient-to-r ${r.target === 'clip' ? 'from-amber-400 to-orange-600' : 'from-violet-500 to-fuchsia-500'} px-5 py-3 text-white`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Your prompt</h2>
            <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-semibold">{r.target === 'clip' ? 'Kling clip' : 'Nano Banana image'}</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs"><span className="shrink-0">Detail</span><Strength n={n} light /><span className="shrink-0 font-semibold">{n}/10</span></div>
        </div>
        <div className="p-5">
          {editing ? (
            <textarea className="a-input min-h-56 text-sm leading-relaxed" value={text} aria-label="Prompt words" onChange={(e) => onEdit(e.target.value)} />
          ) : (
            <p className="text-[0.9rem] leading-7 text-ink">
              {edited ? text : pieces.map((p, i) => p.tone
                ? <mark key={i} className={`rounded-md px-1 py-0.5 ${TONE[p.tone].mark}`}>{p.text}</mark>
                : <span key={i}>{p.text}</span>)}
            </p>
          )}
          <p className={`mt-2 text-right text-xs ${over ? 'font-semibold text-red-700' : 'text-stone'}`}>{len} / {LIMIT[r.target]} letters{over ? ': remove a material or decor item' : ''}</p>
          {edited && <p className="mt-1 text-xs text-amber-800">You changed the words. Tapping another choice starts again from your choices.</p>}
          <p className="mt-2 text-xs text-stone"><span className="font-semibold text-ink/70">The studio also adds:</span> {ADDED[r.target]}.</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <SmallBtn d={DICE} label="Surprise" onClick={onSurprise} />
            <SmallBtn d={ICON.edit} label={editing ? 'Show colours' : 'Edit words'} onClick={() => setEditing((v) => !v)} />
            <SmallBtn d={COPY} label="Copy" onClick={() => navigator.clipboard?.writeText(text)} />
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TONE) as ToneId[]).filter((t) => r.target === 'clip' || t !== 'motion').map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full bg-neutral-50 px-2 py-0.5 text-[0.7rem] text-ink/80 ring-1 ring-black/5">
              <span className={`h-2 w-2 rounded-full ${TONE[t].dot}`} />{LEGEND[t]}
            </span>
          ))}
        </div>
      </div>

      <UseButton target={r.target} disabled={tooLong(text, r.target)} onClick={onUse} />
      {naming === null ? (
        <SmallBtn d={SAVE} label="Save these choices as a favourite" onClick={() => setNaming(summary(r).slice(0, 40))} />
      ) : (
        <form className="flex gap-2 rounded-2xl bg-white p-2 ring-1 ring-violet-200" onSubmit={async (e) => { e.preventDefault(); if (naming.trim() && (await favourites.save(naming, r))) setNaming(null) }}>
          <input className="a-input min-w-0 flex-1" autoFocus maxLength={40} value={naming} onChange={(e) => setNaming(e.target.value)} aria-label="Favourite name" placeholder="Name, e.g. Kokapet living room" />
          <button type="submit" className="a-btn-primary shrink-0" disabled={!naming.trim()}>Save</button>
          <button type="button" className="shrink-0 px-2 text-xs text-stone underline" onClick={() => setNaming(null)}>Cancel</button>
        </form>
      )}
      <p className="text-center text-xs text-stone">Nothing is paid here. Use this prompt fills it in; Make then shows your balance and asks first.</p>
    </div>
  )
}

const LEGEND: Record<ToneId, string> = {
  space: 'Space', style: 'Style', colour: 'Colours', material: 'Materials', decor: 'Decor', light: 'Light', view: 'View', camera: 'Camera', motion: 'Movement', extra: 'Mood & more',
}

function UseButton({ target, compact, disabled, onClick }: { target: Target; compact?: boolean; disabled?: boolean; onClick: () => void }) {
  const clip = target === 'clip'
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r font-semibold text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${clip ? 'from-amber-500 to-orange-600' : 'from-violet-600 to-fuchsia-600'} ${compact ? 'shrink-0 px-4 py-3 text-sm' : 'w-full px-5 py-3.5 text-base'}`}>
      <Glyph d={ICON.check} className="h-5 w-5" />
      {compact ? 'Use prompt' : clip ? 'Use this for the scene' : 'Use this prompt'}
    </button>
  )
}

function Strength({ n, light }: { n: number; light?: boolean }) {
  return (
    <span className="flex min-w-0 flex-1 gap-0.5" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full ${i < n ? (light ? 'bg-white' : 'bg-gradient-to-r from-violet-500 to-fuchsia-500') : light ? 'bg-white/30' : 'bg-black/10'}`} />
      ))}
    </span>
  )
}

function SmallBtn({ d, label, onClick }: { d: string; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl bg-neutral-50 px-2 py-2 text-xs font-medium text-ink ring-1 ring-black/10 transition hover:ring-black/25">
      <Glyph d={d} className="h-4 w-4 shrink-0" /><span className="truncate">{label}</span>
    </button>
  )
}

function Tile({ on, tone, onClick, children }: { on: boolean; tone: ToneId; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-w-0 rounded-2xl px-3 py-2.5 text-left transition ${on ? `${TONE[tone].chip} shadow-md` : 'bg-neutral-50 text-ink ring-1 ring-black/5 hover:ring-black/20'}`}>
      {children}
    </button>
  )
}

function Chips({ opts, value, onPick, tone, multi, className = '' }: { opts: Opt[]; value: string[]; onPick: (id: string) => void; tone: ToneId; multi?: boolean; className?: string }) {
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {opts.map((o) => {
        const on = value.includes(o.id)
        return (
          <button key={o.id} type="button" aria-pressed={on} onClick={() => onPick(o.id)}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm transition ${on ? `${TONE[tone].chip} shadow` : 'bg-white text-ink ring-1 ring-black/10 hover:ring-black/25'}`}>
            {multi && <Glyph d={on ? ICON.check : ICON.plus} className="h-3.5 w-3.5" />}{o.label}
          </button>
        )
      })}
    </div>
  )
}

function Segment({ opts, value, onPick, tone }: { opts: Opt[]; value: string; onPick: (id: string) => void; tone: ToneId }) {
  return (
    <div className="grid gap-1 rounded-2xl bg-neutral-100 p-1" style={{ gridTemplateColumns: `repeat(${opts.length}, minmax(0, 1fr))` }}>
      {opts.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}
          className={`min-w-0 truncate rounded-xl px-2 py-2 text-sm font-medium transition ${value === o.id ? `${TONE[tone].chip} shadow` : 'text-ink/80 hover:bg-white'}`}>{o.label}</button>
      ))}
    </div>
  )
}

/** Tiny drawings of where the camera stands. */
function AngleIcon({ id, on }: { id: string; on: boolean }) {
  const d: Record<string, string> = {
    eye: 'M3 12h4m2-3h6v6H9zM15 12h6',
    corner: 'M4 20 20 4M4 20h6M4 20v-6',
    low: 'M4 20l6-6m-6 6h5M10 14V4h10v10z',
    top: 'M12 3v6m-4-2 4 4 4-4M5 14h14v6H5z',
    door: 'M6 21V4h8v17M14 12h.01M17 8l4 4-4 4',
    drone: 'M4 6h4m8 0h4M6 6v2m12-2v2M8 9h8v3H8zM12 15v5',
  }
  return <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${on ? 'bg-white/20' : 'bg-violet-100 text-violet-700'}`}><Glyph d={d[id]} className="h-4 w-4" /></span>
}

function surprise(target: Target): Recipe {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
  const space = pick(['interior', 'interior', 'exterior', 'landscape'] as Space[])
  const some = (a: Opt[], k: number) => [...a].sort(() => Math.random() - 0.5).slice(0, k).map((o) => o.id)
  return {
    ...START, target, space, room: pick(ROOMS[space]).id, style: pick(STYLES).id, palette: pick(PALETTES).id,
    materials: some(MATERIALS, 3), decor: some(DECOR, 2), light: pick(LIGHTS).id, opening: pick(OPENINGS).id, view: pick(VIEWS).id,
    angle: pick(ANGLES).id, zoom: pick(ZOOMS).id, mood: pick(MOODS).id, move: pick(MOVES).id, alive: some(ALIVE, 1),
  }
}

/** Opens the guided prompt builder for one shot. */
export function BuildShotButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-110">
      <Glyph d={ICON.edit} className="h-3.5 w-3.5" />Build the shot step by step · free
    </button>
  )
}
