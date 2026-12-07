// Clip library: make Kling clips ahead of time (for example to use prepaid units before they expire), keep them on
// Cloudinary for good, and put any of them into a reel later for free. Each clip is paid only after a confirm.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { listImages, type StudioImage } from '../images/data'
import { CLIP_ESTIMATE_INR, CLIP_SECONDS, SCENE_TONES, api, deleteClip, listClips, renameClip, type SavedClip } from './data'
import CostCheck from '../credits/CostCheck'
import PromptBuilder, { BuildShotButton } from '../prompt/PromptBuilder'

const MAX_BATCH = 6
const TRASH = 'M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13'
const PHOTO = 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01'
const rupees = (n: number) => `₹${n.toFixed(n < 10 ? 2 : 0)}`
interface Shot { visual: string; imageUrl: string }
const emptyShot = (): Shot => ({ visual: '', imageUrl: '' })

/** Keeps the list fresh and asks Kling about clips still being made every 12 seconds. */
export function useClips() {
  const [clips, setClips] = useState<SavedClip[] | null>(null)
  const [offline, setOffline] = useState(false)
  const toast = useToast()
  const load = useCallback(() => listClips().then(setClips).catch(() => setClips([])), [])
  useEffect(() => { load() }, [load])
  const running = useMemo(() => (clips ?? []).filter((c) => c.status === 'running').map((c) => c.id), [clips])
  const checking = useRef(false)
  const check = useCallback(async () => {
    if (checking.current) return
    checking.current = true
    try {
      for (const id of running) {
        const r = await api.checkClip(id)
        if (r.state === 'done') toast('A clip is ready and saved in the library.')
        if (r.state === 'failed') toast(`A clip could not be made: ${r.error ?? 'unknown reason'}. Nothing was charged.`, 'error')
      }
      await load()
    } catch (e) { if (serverMissing(e)) setOffline(true) } finally { checking.current = false }
  }, [running, load, toast])
  useEffect(() => {
    if (!running.length) return
    const t = setInterval(check, 12_000)
    return () => clearInterval(t)
  }, [running, check])
  return { clips, load, check, offline, setOffline }
}

export default function ClipLibrary() {
  const toast = useToast()
  const confirm = useConfirm()
  const { clips, load, check, offline, setOffline } = useClips()
  const [shots, setShots] = useState<Shot[]>([emptyShot()])
  const [photos, setPhotos] = useState<StudioImage[]>([])
  const [picking, setPicking] = useState<number | null>(null)
  const [building, setBuilding] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { listImages().then((l) => setPhotos(l.filter((i) => i.status === 'saved' && i.url))).catch(() => setPhotos([])) }, [])

  const ready = shots.filter((x) => x.visual.trim().length >= 10)
  const total = ready.length * CLIP_ESTIMATE_INR
  const make = async () => {
    if (!ready.length) { toast('Describe at least one shot (a sentence or two).', 'error'); return }
    const ok = await confirm({
      title: `Make ${ready.length} clip${ready.length > 1 ? 's' : ''}?`,
      body: `Kling will make ${ready.length} clip${ready.length > 1 ? 's' : ''} of ${CLIP_SECONDS} seconds. This costs about ₹${total} from the monthly video limit (₹${CLIP_ESTIMATE_INR} each). They take 1 to 5 minutes and are saved here for good, ready to use in any reel for free.`,
      confirmLabel: `Make ${ready.length} · ₹${total}`,
      extra: <CostCheck area="video" costInr={total} clips={ready.length} what={`${ready.length} clip${ready.length > 1 ? 's' : ''}`} />,
    })
    if (!ok) return
    setBusy(true)
    let started = 0
    try {
      for (const x of ready) {
        await api.makeClip(x.visual.trim(), x.imageUrl, '')
        started++
      }
      setShots([emptyShot()])
      toast(`${started} clip${started > 1 ? 's' : ''} started. They appear below when Kling finishes.`)
    } catch (e) {
      if (serverMissing(e)) setOffline(true)
      toast(`${started ? `${started} started, then: ` : ''}${errorText(e)}`, 'error')
      setShots((s) => s.filter((x) => !ready.slice(0, started).includes(x)))
    } finally { setBusy(false); load() }
  }

  const done = (clips ?? []).filter((c) => c.status === 'done')
  const spent = (clips ?? []).reduce((s, c) => s + c.costInr, 0)

  return (
    <div className="space-y-5">
      {offline && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">The clip server is not switched on yet. It starts after the Blaze upgrade, when the Kling keys are added.</p>}
      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5 sm:p-6">
        <header className="mb-4 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 p-2 text-white shadow"><Glyph d={ICON.plus} /></span>
          <div>
            <h2 className="font-sans text-lg font-semibold">Make clips for later</h2>
            <p className="text-sm text-stone">Use your Kling units before they expire. Each clip is saved here permanently and can go into any reel later at no extra cost. Up to {MAX_BATCH} at a time; the daily limit per person still applies.</p>
          </div>
        </header>
        <ol className="grid gap-3 md:grid-cols-2">
          {shots.map((x, i) => (
            <li key={i} className="flex gap-3 rounded-xl p-3 ring-1 ring-black/10">
              <div className="w-20 shrink-0">
                <button type="button" onClick={() => setPicking(i)} className={`relative block aspect-[9/16] w-full overflow-hidden rounded-lg bg-gradient-to-br ${SCENE_TONES[i % SCENE_TONES.length]}`} aria-label={x.imageUrl ? 'Change start photo' : 'Choose a start photo'}>
                  {x.imageUrl ? <img src={x.imageUrl} alt="Start photo" className="h-full w-full object-cover" /> : <span className="absolute inset-0 m-auto h-7 w-7 text-white/80"><Glyph d={PHOTO} /></span>}
                </button>
                {x.imageUrl ? <button type="button" className="w-full text-xs text-stone underline" onClick={() => setShots((s) => s.map((y, j) => (j === i ? { ...y, imageUrl: '' } : y)))}>No photo</button>
                  : <p className="mt-1 text-center text-[0.7rem] text-stone">Photo optional</p>}
              </div>
              <div className="min-w-0 flex-1">
                <textarea className="a-input min-h-24 text-sm" value={x.visual} aria-label={`Shot ${i + 1}`}
                  placeholder="The shot: subject, materials, light and one slow camera move. Example: slow push-in on a teak-panelled living room at golden hour"
                  onChange={(e) => setShots((s) => s.map((y, j) => (j === i ? { ...y, visual: e.target.value } : y)))} />
                <div className="mt-1.5"><BuildShotButton onClick={() => setBuilding(i)} /></div>
                {shots.length > 1 && <button type="button" className="mt-1 text-xs text-stone underline" onClick={() => setShots((s) => s.filter((_, j) => j !== i))}>Remove</button>}
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {shots.length < MAX_BATCH && <button type="button" className="a-btn" onClick={() => setShots((s) => [...s, emptyShot()])}>+ Another shot</button>}
          <span className="flex-1" />
          <button type="button" className="a-btn-primary" disabled={busy || !ready.length} onClick={make}>
            {busy ? 'Starting…' : ready.length ? `Make ${ready.length} clip${ready.length > 1 ? 's' : ''} · ≈ ₹${total}` : 'Make clips'}
          </button>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="font-sans text-lg font-semibold">Saved clips</h2>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm text-emerald-800 ring-1 ring-emerald-200">{done.length} ready</span>
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-sm text-amber-900 ring-1 ring-amber-200">Spent {rupees(spent)}</span>
          <span className="flex-1" />
          {(clips ?? []).some((c) => c.status === 'running') && <button type="button" className="a-btn !py-1" onClick={check}>Check now</button>}
        </div>
        {clips === null ? <Spinner /> : clips.length === 0 ? (
          <p className="text-sm text-stone">No clips yet. Clips you make here, and every clip made inside a reel, are kept in this library.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {clips.map((c) => <ClipCard key={c.id} clip={c} onChanged={load} />)}
          </ul>
        )}
      </section>
      {building !== null && (
        <PromptBuilder target="clip" photo={Boolean(shots[building]?.imageUrl)} onClose={() => setBuilding(null)} onUse={(t) => { setShots((s) => s.map((y, j) => (j === building ? { ...y, visual: t } : y))); setBuilding(null) }} />
      )}
      {picking !== null && <Picker photos={photos} onClose={() => setPicking(null)} onPick={(url) => { setShots((s) => s.map((y, j) => (j === picking ? { ...y, imageUrl: url } : y))); setPicking(null) }} />}
    </div>
  )
}

function ClipCard({ clip, onChanged }: { clip: SavedClip; onChanged: () => void }) {
  const toast = useToast()
  const confirm = useConfirm()
  const [label, setLabel] = useState(clip.label)
  const save = async () => {
    if (label.trim() === clip.label) return
    try { await renameClip(clip.id, label.trim()); onChanged() } catch (e) { toast(errorText(e), 'error') }
  }
  const remove = async () => {
    if (!(await confirm({ title: 'Remove this clip from the library?', body: 'Reels that already use it keep working. Money spent on it is not refunded.', confirmLabel: 'Remove', danger: true }))) return
    try { await deleteClip(clip.id); onChanged() } catch (e) { toast(errorText(e), 'error') }
  }
  return (
    <li className="overflow-hidden rounded-xl ring-1 ring-black/10">
      <div className="relative aspect-[9/16] bg-neutral-900">
        {clip.status === 'done' && clip.url ? <video src={clip.url} controls muted playsInline preload="metadata" className="h-full w-full object-cover" aria-label={clip.label} />
          : clip.imageUrl ? <img src={clip.imageUrl} alt="" className="h-full w-full object-cover opacity-60" /> : null}
        {clip.status === 'running' || clip.status === 'saving' ? <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-xs text-white">Kling is making it…</span>
          : clip.status === 'failed' ? <span className="absolute inset-x-0 bottom-0 bg-rose-700/90 py-1 text-center text-xs text-white" title={clip.error ?? ''}>Not made, not charged</span> : null}
        {clip.source === 'reel' && <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[0.65rem] font-medium text-neutral-800">From a reel</span>}
      </div>
      <div className="space-y-1 p-2">
        <input className="a-input !py-1 text-xs" value={label} onChange={(e) => setLabel(e.target.value)} onBlur={save} aria-label="Clip name" />
        <div className="flex items-center justify-between text-xs text-stone">
          <span>{clip.createdAt ? new Date(clip.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''} · {rupees(clip.costInr)}</span>
          {clip.status !== 'running' && clip.status !== 'saving' && <button type="button" className="h-4 w-4 text-stone hover:text-rose-700" onClick={remove} aria-label="Remove clip"><Glyph d={TRASH} /></button>}
        </div>
      </div>
    </li>
  )
}

function Picker({ photos, onPick, onClose }: { photos: StudioImage[]; onPick: (url: string) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Choose a start photo">
      <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-sans text-lg font-semibold">Choose a photo to animate</h2>
          <button type="button" className="a-btn" onClick={onClose}>Close</button>
        </div>
        {photos.length === 0 ? <p className="text-sm text-stone">No photos yet. Upload site photos in the AI image studio’s library first.</p> : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {photos.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onPick(p.url!)} className="block w-full overflow-hidden rounded-lg ring-1 ring-black/10 hover:ring-2 hover:ring-clay" title={p.idea}>
                  <img src={p.url!.replace('/image/upload/', '/image/upload/c_fill,ar_9:16,w_240,f_auto,q_auto/')} alt={p.idea} className="aspect-[9/16] w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/** Lets a reel scene take a saved clip instead of paying for a new one. */
export function SavedClipPicker({ onPick, onClose }: { onPick: (c: SavedClip) => void; onClose: () => void }) {
  const [clips, setClips] = useState<SavedClip[] | null>(null)
  useEffect(() => { listClips().then((l) => setClips(l.filter((c) => c.status === 'done' && c.url))).catch(() => setClips([])) }, [])
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Choose a saved clip">
      <div className="max-h-[85vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-sans text-lg font-semibold">Use a saved clip</h2>
            <p className="text-sm text-stone">Free: the clip was paid for when it was made.</p>
          </div>
          <button type="button" className="a-btn" onClick={onClose}>Close</button>
        </div>
        {clips === null ? <Spinner /> : clips.length === 0 ? <p className="text-sm text-stone">No saved clips yet. Make some in the Clip library tab.</p> : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {clips.map((c) => (
              <li key={c.id} className="overflow-hidden rounded-xl ring-1 ring-black/10">
                <video src={c.url!} muted playsInline loop preload="metadata" className="aspect-[9/16] w-full bg-neutral-900 object-cover"
                  onMouseEnter={(e) => { void e.currentTarget.play().catch(() => {}) }} onMouseLeave={(e) => e.currentTarget.pause()} aria-label={c.label} />
                <div className="p-2">
                  <p className="line-clamp-2 text-xs">{c.label}</p>
                  <button type="button" className="a-btn-primary mt-1 w-full !py-1 text-sm" onClick={() => onPick(c)}>Use this clip</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
