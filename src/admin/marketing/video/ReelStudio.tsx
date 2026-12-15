// Phase 8: AI reel studio. Four steps: idea → scenes (one paid Kling clip per press) → voice & music → put it together.
// Every paid step shows its price and asks first. Putting the reel together and the captions and end card are free.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { uploadsConfigured } from '../../../lib/images'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { listImages, type StudioImage } from '../images/data'
import {
  CLIP_ESTIMATE_INR, CLIP_SECONDS, INR_PER_CHAR, LANGUAGES, MAX_SCENES, MOVES, SCENE_TONES, SPEAKERS, addTrack, api, createReel, deleteReel, emptyScene,
  getReel, isStill, listReels, listTracks, saveReel, voiceText, type Reel, type Scene, type Script, type Track,
} from './data'
import PhotoReel from './PhotoReel'
import { captionPng, drawCaption, drawEndCard, endCardPng, type CaptionLook } from './draw'
import ClipLibrary, { SavedClipPicker } from './ClipLibrary'
import PresenterStudio from './Presenter'
import type { SavedClip } from './data'
import CostCheck from '../credits/CostCheck'
import PromptBuilder, { BuildShotButton } from '../prompt/PromptBuilder'

const FILM = 'M4 5h16v14H4zM8 5v14m8-14v14M4 9h4m8 0h4M4 15h4m8 0h4'
const MIC = 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-6 8a6 6 0 0 0 12 0M12 17v4'
const MUSIC = 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'
const SPARK = 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6'
const PHOTO = 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01'
const TRASH = 'M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13'
const DOWNLOAD = 'M12 4v11m-5-5 5 5 5-5M5 20h14'
const blank = (): Script => ({ title: '', brief: '', language: 'en-IN', speaker: 'shubh', scenes: [emptyScene(), emptyScene(), emptyScene()], caption: '', hashtags: [], musicUrl: '' })
const rupees = (n: number) => `₹${n.toFixed(n < 10 ? 2 : 0)}`

export default function ReelStudio() {
  const toast = useToast()
  const [reels, setReels] = useState<Reel[] | null>(null)
  const [openId, setOpenId] = useState<string | 'new' | 'photo' | null>(null)
  const [tab, setTab] = useState<'reels' | 'clips' | 'presenter'>('reels')
  const load = useCallback(() => { listReels().then(setReels).catch((e) => { setReels([]); toast(errorText(e), 'error') }) }, [toast])
  useEffect(load, [load])

  return (
    <>
      <PageTitle
        title="AI reel studio"
        intro={<>Start with a <b>photo reel</b>: pick your library photos, give each a drone, push-in or pan move (free) and, if you like, birds, people or a breeze (an AI clip, about ₹{CLIP_ESTIMATE_INR}). Claude writes the voiceover, your music plays underneath, and your logo, services, phone and Instagram stay on screen the whole time. Nothing is posted from here.</>}
        actions={<>
          <button type="button" className="a-btn-primary" onClick={() => setOpenId('photo')}><span className="h-4 w-4"><Glyph d={ICON.plus} /></span>New photo reel</button>
          <button type="button" className="a-btn" onClick={() => setOpenId('new')}>Custom reel</button>
        </>}
      />
      {!openId && (
        <div className="mb-4 inline-flex rounded-xl bg-white p-1 ring-1 ring-black/5" role="tablist">
          {([['reels', 'Reels'], ['clips', 'Clip library'], ['presenter', 'AI presenter']] as const).map(([k, t]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${tab === k ? 'bg-gradient-to-r from-amber-400 to-orange-600 text-white shadow' : 'text-stone hover:bg-neutral-50'}`}>{t}</button>
          ))}
        </div>
      )}
      {!openId && tab === 'presenter' ? <PresenterStudio /> : !openId && tab === 'clips' ? <ClipLibrary /> : openId === 'photo' ? (
        <PhotoReel onCancel={() => { setOpenId(null); load() }} onCreated={(id) => { setOpenId(id); load() }} />
      ) : openId ? (
        <Editor key={openId} id={openId === 'new' ? null : openId} onClose={() => { setOpenId(null); load() }} onCreated={(id) => { setOpenId(id); load() }} />
      ) : reels === null ? <Spinner /> : reels.length === 0 ? (
        <Welcome onStart={() => setOpenId('photo')} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {reels.map((r) => <ReelCard key={r.id} reel={r} onOpen={() => setOpenId(r.id)} />)}
        </ul>
      )}
    </>
  )
}

function Welcome({ onStart }: { onStart: () => void }) {
  const steps = [
    { d: SPARK, t: 'Idea', s: 'Tell Claude what the reel is about. It writes the scenes, captions and voiceover.', c: 'from-sky-500 to-indigo-600' },
    { d: FILM, t: 'Clips', s: `Each scene becomes a ${CLIP_SECONDS}-second AI clip. Start from your own site photo for real projects.`, c: 'from-amber-400 to-orange-600' },
    { d: MIC, t: 'Voice & music', s: 'A natural Indian voice reads the lines. Add your own licensed music if you like.', c: 'from-fuchsia-500 to-pink-600' },
    { d: DOWNLOAD, t: 'Reel', s: 'Captions, logo and your end card are added, and the reel is ready to download or post.', c: 'from-emerald-400 to-teal-600' },
  ]
  return (
    <div className="rounded-2xl bg-white p-6 ring-1 ring-black/5 sm:p-8">
      <h2 className="font-display text-2xl">Make your first reel</h2>
      <ol className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((x, i) => (
          <li key={x.t} className="rounded-xl bg-neutral-50 p-4">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${x.c} p-2 text-white shadow`}><Glyph d={x.d} /></span>
            <p className="mt-3 font-medium">{i + 1}. {x.t}</p>
            <p className="mt-1 text-sm text-stone">{x.s}</p>
          </li>
        ))}
      </ol>
      <button type="button" className="a-btn-primary mt-6" onClick={onStart}>Start a photo reel</button>
    </div>
  )
}

const STATUS: Record<Reel['status'], { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-neutral-100 text-neutral-700' },
  assembling: { label: 'Putting together…', cls: 'bg-amber-100 text-amber-800' },
  ready: { label: 'Ready', cls: 'bg-emerald-100 text-emerald-800' },
  failed: { label: 'Needs attention', cls: 'bg-rose-100 text-rose-800' },
}

function ReelCard({ reel, onOpen }: { reel: Reel; onOpen: () => void }) {
  const done = reel.scenes.filter((sc, i) => isStill(sc) || reel.clips[i]?.status === 'done').length
  const st = STATUS[reel.status]
  return (
    <li>
      <button type="button" onClick={onOpen} className="group flex w-full flex-col overflow-hidden rounded-2xl bg-white text-left ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-lg">
        <div className="relative aspect-[9/12] w-full overflow-hidden bg-gradient-to-br from-neutral-800 to-neutral-950">
          {reel.videoUrl ? <video src={reel.videoUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
            : reel.scenes.find((s) => s.imageUrl) ? <img src={reel.scenes.find((s) => s.imageUrl)!.imageUrl} alt="" className="h-full w-full object-cover opacity-80" />
            : <span className="absolute inset-0 m-auto h-14 w-14 text-white/40"><Glyph d={FILM} /></span>}
          <span className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
        </div>
        <div className="p-4">
          <p className="font-medium">{reel.title || 'Untitled reel'}</p>
          <div className="mt-2 flex items-center gap-1" aria-label={`${done} of ${reel.scenes.length} clips made`}>
            {reel.scenes.map((sc, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${isStill(sc) || reel.clips[i]?.status === 'done' ? `bg-gradient-to-r ${SCENE_TONES[i % SCENE_TONES.length]}` : 'bg-neutral-200'}`} />)}
          </div>
          <p className="mt-2 text-xs text-stone">{done}/{reel.scenes.length} clips · used {rupees(reel.costInr)}</p>
        </div>
      </button>
    </li>
  )
}

function Step({ n, title, tone, d, children, help }: { n: number; title: string; tone: string; d: string; children: React.ReactNode; help?: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5 sm:p-6">
      <header className="mb-4 flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${tone} p-2 text-white shadow`}><Glyph d={d} /></span>
        <div>
          <h2 className="font-sans text-lg font-semibold">{n}. {title}</h2>
          {help && <p className="text-sm text-stone">{help}</p>}
        </div>
      </header>
      {children}
    </section>
  )
}

function Editor({ id, onClose, onCreated }: { id: string | null; onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [reel, setReel] = useState<Reel | null>(null)
  const [s, setS] = useState<Script>(blank)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [library, setLibrary] = useState<StudioImage[]>([])
  const [picking, setPicking] = useState<number | null>(null)
  const [building, setBuilding] = useState<number | null>(null)
  const [pickingClip, setPickingClip] = useState<number | null>(null)
  const [count, setCount] = useState(4)
  const [captions, setCaptions] = useState(true)
  const [logo, setLogo] = useState(true)
  const [frame, setFrame] = useState(true)
  const [aiNote, setAiNote] = useState(true)
  const [tracks, setTracks] = useState<Track[]>([])
  const [useVoice, setUseVoice] = useState(true)
  const [offline, setOffline] = useState(false)
  const uid = user?.uid ?? ''

  const refresh = useCallback(async (rid: string) => {
    const r = await getReel(rid)
    if (!r) return
    setReel(r)
    return r
  }, [])
  useEffect(() => {
    listImages().then((l) => setLibrary(l.filter((i) => i.status === 'saved' && i.url))).catch(() => setLibrary([]))
    listTracks().then(setTracks).catch(() => setTracks([]))
    if (id) refresh(id).then((r) => { if (r) { setS({ title: r.title, brief: r.brief, language: r.language, speaker: r.speaker, scenes: r.scenes, caption: r.caption, hashtags: r.hashtags, musicUrl: r.musicUrl }); setCount(Math.max(2, r.scenes.length || 4)) } }).catch((e) => toast(errorText(e), 'error'))
  }, [id, refresh, toast])

  const edit = (p: Partial<Script>) => { setS((x) => ({ ...x, ...p })); setDirty(true) }
  const editScene = (i: number, p: Partial<Scene>) => edit({ scenes: s.scenes.map((x, j) => (j === i ? { ...x, ...p } : x)) })

  /** Saves the script; returns the reel's id (creating it the first time). */
  const save = async (quiet = false): Promise<string | null> => {
    try {
      const script = { ...s, title: s.title.trim() || s.brief.trim().slice(0, 60) || 'New reel' }
      let rid = reel?.id ?? id
      if (!rid) {
        rid = await createReel(script, uid)
        onCreated(rid)
      } else if (dirty || !quiet) await saveReel(rid, script, uid)
      setDirty(false)
      await refresh(rid)
      if (!quiet) toast('Saved.')
      return rid
    } catch (e) { toast(errorText(e), 'error'); return null }
  }

  const fail = (e: unknown) => { if (serverMissing(e)) setOffline(true); toast(errorText(e), 'error') }

  const storyboard = async () => {
    if (s.brief.trim().length < 10) { toast('Describe the reel in a sentence or two first.', 'error'); return }
    const photos = s.scenes.slice(0, count).map((x) => (x.imageUrl ? library.find((l) => l.url === x.imageUrl)?.idea || 'a project photo' : '')).filter(Boolean)
    const replacing = s.scenes.some((x) => x.visual.trim())
    if (!(await confirm({
      title: replacing ? 'Replace the scenes?' : 'Write the storyboard?',
      body: replacing ? 'Claude will rewrite the shots, captions and voiceover lines. Start photos you picked are kept.' : 'Claude writes the shots, captions and voiceover lines from your brief.',
      confirmLabel: 'Write storyboard · ≈ ₹0.50',
      extra: <CostCheck area="claude" costInr={0.5} what="the storyboard" />,
    }))) return
    setBusy('story')
    try {
      const r = await api.storyboard({ brief: s.brief, scenes: count, language: s.language, photos })
      edit({
        title: s.title || r.title, caption: r.caption, hashtags: r.hashtags,
        scenes: r.scenes.map((x, i) => ({ ...x, imageUrl: s.scenes[i]?.imageUrl ?? '' })),
      })
      toast(`Storyboard ready. It used ${rupees(r.costInr)}.`)
    } catch (e) { fail(e) } finally { setBusy(null) }
  }

  const makeClip = async (i: number) => {
    const sc = s.scenes[i]
    if (sc.visual.trim().length < 10) { toast('Describe the shot for this scene first.', 'error'); return }
    const ok = await confirm({
      title: `Make the clip for scene ${i + 1}?`,
      body: `Kling will make a ${CLIP_SECONDS}-second clip${sc.imageUrl ? ' from your photo' : ''}. This costs about ₹${CLIP_ESTIMATE_INR} from the monthly video limit. It takes 1 to 5 minutes.`,
      confirmLabel: `Make clip · ₹${CLIP_ESTIMATE_INR}`,
      extra: <CostCheck area="video" costInr={CLIP_ESTIMATE_INR} what={`scene ${i + 1} clip`} />,
    })
    if (!ok) return
    setBusy(`clip${i}`)
    try {
      const rid = await save(true)
      if (!rid) return
      await api.clip(rid, i)
      await refresh(rid)
      toast(`Clip ${i + 1} started. It appears here when Kling finishes.`)
    } catch (e) { fail(e) } finally { setBusy(null) }
  }

  /** Puts a saved library clip into scene i (free). An empty shot description takes the clip's own description. */
  const applySaved = async (i: number, clip: SavedClip) => {
    setPickingClip(null)
    setBusy(`clip${i}`)
    try {
      const scenes = s.scenes.map((x, j) => (j === i && !x.visual.trim() ? { ...x, visual: clip.visual } : x))
      const script = { ...s, scenes, title: s.title.trim() || s.brief.trim().slice(0, 60) || 'New reel' }
      setS(script)
      let rid = reel?.id ?? id
      if (!rid) { rid = await createReel(script, uid); onCreated(rid) } else await saveReel(rid, script, uid)
      setDirty(false)
      await api.useClip(rid, i, clip.id)
      await refresh(rid)
      toast(`Scene ${i + 1} now uses the saved clip (free).`)
    } catch (e) { fail(e) } finally { setBusy(null) }
  }

  // While clips are being made, ask Kling every 12 seconds.
  const running = useMemo(() => (reel ? Object.entries(reel.clips).filter(([, c]) => c.status === 'running').map(([k]) => Number(k)) : []), [reel])
  const checking = useRef(false)
  const check = useCallback(async () => {
    if (!reel || checking.current) return
    checking.current = true
    try {
      for (const i of running) {
        const r = await api.check(reel.id, i)
        if (r.state === 'done') toast(`Clip ${i + 1} is ready.`)
        if (r.state === 'failed') toast(`Clip ${i + 1} could not be made: ${r.error ?? 'unknown reason'}. Nothing was charged.`, 'error')
      }
      await refresh(reel.id)
    } catch (e) { if (serverMissing(e)) setOffline(true) } finally { checking.current = false }
  }, [reel, running, refresh, toast])
  useEffect(() => {
    if (!running.length) return
    const t = setInterval(check, 12_000)
    return () => clearInterval(t)
  }, [running, check])

  const text = voiceText(s.scenes)
  const voiceCost = Math.max(0.01, Math.round(text.length * INR_PER_CHAR * 100) / 100)
  const makeVoice = async () => {
    if (text.length < 5) { toast('Write the voiceover lines first.', 'error'); return }
    if (!(await confirm({ title: 'Make the voiceover?', body: `Sarvam will read ${text.length} characters in ${LANGUAGES.find((l) => l.id === s.language)?.label} with ${SPEAKERS.find((x) => x.id === s.speaker)?.label.split(' ·')[0]}'s voice. This costs about ${rupees(voiceCost)}.`, confirmLabel: `Make voiceover · ${rupees(voiceCost)}`, extra: <CostCheck area="voice" costInr={voiceCost} what="the voiceover" /> }))) return
    setBusy('voice')
    try {
      const rid = await save(true)
      if (!rid) return
      const r = await api.voice(rid)
      await refresh(rid)
      toast(r.reused ? 'The lines have not changed, so the saved voiceover is used (free).' : `Voiceover ready. It used ${rupees(r.costInr)}.`)
    } catch (e) { fail(e) } finally { setBusy(null) }
  }

  const musicRef = useRef<HTMLInputElement>(null)
  const addMusic = async (f: File | undefined) => {
    if (!f) return
    setBusy('music')
    try { const t = await addTrack(f, uid); setTracks((x) => [t, ...x]); edit({ musicUrl: t.url }); toast('Added to your music shelf. Save to keep it on this reel.') } catch (e) { toast(errorText(e), 'error') } finally { setBusy(null) }
  }

  const assemble = async () => {
    setBusy('assemble')
    try {
      const rid = await save(true)
      if (!rid) return
      const overlays = await Promise.all(s.scenes.map((x) => captionPng(captions ? x.onScreenText : '', { logo, frame, ai: aiNote })))
      const r = await api.assemble(rid, overlays, await endCardPng(), useVoice && voiceFresh)
      await refresh(rid)
      toast('Your reel is ready.')
      return r
    } catch (e) { fail(e); if (reel) await refresh(reel.id) } finally { setBusy(null) }
  }

  const remove = async () => {
    if (!reel) { onClose(); return }
    if (!(await confirm({ title: 'Delete this reel?', body: 'The script is deleted. Money already spent on clips is not refunded.', confirmLabel: 'Delete', danger: true }))) return
    try { await deleteReel(reel.id); onClose() } catch (e) { toast(errorText(e), 'error') }
  }

  const clipsDone = s.scenes.filter((x, i) => { if (isStill(x)) return true; const c = reel?.clips[i]; return c?.status === 'done' && (c.visual === undefined || (c.visual.trim() === x.visual.trim() && (c.imageUrl ?? '') === x.imageUrl)) }).length
  const voiceFresh = Boolean(reel?.voice?.url) && reel?.voice?.text === text && reel?.voice?.language === s.language && reel?.voice?.speaker === s.speaker
  const ready = s.scenes.length >= 2 && clipsDone === s.scenes.length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="a-btn" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) onClose() }}>← All reels</button>
        <input className="a-input order-first text-lg font-medium sm:order-none sm:!w-auto sm:min-w-0 sm:flex-1" value={s.title} placeholder="Reel title" aria-label="Reel title" onChange={(e) => edit({ title: e.target.value })} />
        <span className="rounded-full bg-amber-50 px-3 py-1 text-sm text-amber-900 ring-1 ring-amber-200">Used so far: {rupees(reel?.costInr ?? 0)}</span>
        <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => save()}>{dirty ? 'Save' : 'Saved'}</button>
        <button type="button" className="a-btn" onClick={remove} aria-label="Delete reel"><span className="h-4 w-4"><Glyph d={TRASH} /></span></button>
      </div>
      {offline && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">The reel server is not switched on yet. It starts after the Blaze upgrade, when the Kling and Sarvam keys are added. You can still write and save the script.</p>}

      <Step n={1} title="Idea" tone="from-sky-500 to-indigo-600" d={SPARK} help="What is the reel about? Claude turns it into scenes, on-screen words and a voiceover.">
        <textarea className="a-input min-h-24" value={s.brief} placeholder="Example: A walk through our finished 4BHK villa in Kokapet: stone facade at dusk, double-height living room with teak, the courtyard garden, ending with a call to plan your home."
          onChange={(e) => edit({ brief: e.target.value })} aria-label="What the reel is about" />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-sm">Scenes
            <select className="a-input mt-1 !w-auto" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} scenes · {n * CLIP_SECONDS + 3} s · clips ≈ ₹{n * CLIP_ESTIMATE_INR}</option>)}
            </select>
          </label>
          <label className="text-sm">Voiceover language
            <select className="a-input mt-1 !w-auto" value={s.language} onChange={(e) => edit({ language: e.target.value as Script['language'] })}>
              {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </label>
          <label className="text-sm">Voice
            <select className="a-input mt-1 !w-auto" value={s.speaker} onChange={(e) => edit({ speaker: e.target.value as Script['speaker'] })}>
              {SPEAKERS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </label>
          <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={storyboard}>
            {busy === 'story' ? 'Writing…' : 'Write storyboard with Claude · ≈ ₹0.50'}
          </button>
        </div>
      </Step>

      <Step n={2} title="Scenes and clips" tone="from-amber-400 to-orange-600" d={FILM}
        help={<>Each scene is a {CLIP_SECONDS}-second clip. Pick one of your photos to animate a real project, or describe the shot. A clip is paid only when you press <b>Make clip</b>.</>}>
        <ol className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {s.scenes.map((sc, i) => {
            const c = reel?.clips[i]
            const still = isStill(sc)
            const stale = !still && c?.status === 'done' && (c.visual !== undefined && (c.visual.trim() !== sc.visual.trim() || (c.imageUrl ?? '') !== sc.imageUrl))
            return (
              <li key={i} className="overflow-hidden rounded-xl ring-1 ring-black/10">
                <div className={`flex items-center justify-between bg-gradient-to-r ${SCENE_TONES[i % SCENE_TONES.length]} px-3 py-2 text-white`}>
                  <span className="font-medium">Scene {i + 1}</span>
                  <span className="flex gap-1">
                    {i > 0 && <button type="button" className="rounded px-1.5 text-sm hover:bg-white/20" aria-label={`Move scene ${i + 1} up`} onClick={() => { const a = [...s.scenes]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; edit({ scenes: a }) }}>↑</button>}
                    {s.scenes.length > 2 && <button type="button" className="rounded px-1.5 text-sm hover:bg-white/20" aria-label={`Remove scene ${i + 1}`} onClick={() => edit({ scenes: s.scenes.filter((_, j) => j !== i) })}>✕</button>}
                  </span>
                </div>
                <div className="flex gap-3 p-3">
                  <div className="w-24 shrink-0">
                    <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-neutral-900">
                      {c?.status === 'done' && c.url ? <video src={c.url} controls muted playsInline className="h-full w-full object-cover" aria-label={`Clip ${i + 1}`} />
                        : sc.imageUrl ? <img src={sc.imageUrl} alt="Start photo" className="h-full w-full object-cover" />
                        : <span className="absolute inset-0 m-auto h-8 w-8 text-white/40"><Glyph d={PHOTO} /></span>}
                      {c?.status === 'running' && <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-[0.65rem] text-white">Making…</span>}
                    </div>
                    <button type="button" className="mt-1 w-full text-xs text-clay underline" onClick={() => setPicking(i)}>{sc.imageUrl ? 'Change photo' : 'Use a photo'}</button>
                    {sc.imageUrl && <button type="button" className="w-full text-xs text-stone underline" onClick={() => editScene(i, { imageUrl: '' })}>No photo</button>}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    {sc.imageUrl && (
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Scene ${i + 1}: free move or AI clip`}>
                        <button type="button" aria-pressed={still} onClick={() => editScene(i, { motion: 'still', move: sc.move ?? 'push' })}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${still ? 'bg-emerald-600 text-white shadow' : 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200'}`}>Free move · ₹0</button>
                        <button type="button" aria-pressed={!still} onClick={() => editScene(i, { motion: 'ai' })}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${!still ? 'bg-amber-500 text-white shadow' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'}`}>AI clip · ≈ ₹{CLIP_ESTIMATE_INR}</button>
                      </div>
                    )}
                    {still ? (
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Scene ${i + 1} camera move`}>
                        {MOVES.map((m) => (
                          <button key={m.id} type="button" aria-pressed={(sc.move ?? 'push') === m.id} onClick={() => editScene(i, { move: m.id })}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${(sc.move ?? 'push') === m.id ? 'bg-sky-600 text-white shadow' : 'bg-sky-50 text-sky-900 ring-1 ring-sky-200'}`}>{m.icon} {m.label}</button>
                        ))}
                      </div>
                    ) : (<>
                      <textarea className="a-input min-h-20 text-sm" value={sc.visual} placeholder="The shot: subject, materials, light and one slow camera move" aria-label={`Scene ${i + 1} shot`} onChange={(e) => editScene(i, { visual: e.target.value })} />
                      <BuildShotButton onClick={() => setBuilding(i)} />
                    </>)}
                    <input className="a-input text-sm" value={sc.onScreenText} placeholder="Words on screen (2–6)" aria-label={`Scene ${i + 1} words on screen`} onChange={(e) => editScene(i, { onScreenText: e.target.value })} />
                    <textarea className="a-input min-h-14 text-sm" value={sc.voiceover} placeholder="Voiceover line (about 12 words)" aria-label={`Scene ${i + 1} voiceover`} onChange={(e) => editScene(i, { voiceover: e.target.value })} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-black/5 bg-neutral-50 px-3 py-2 text-sm">
                  {still ? <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">✓ Free move · made when you put the reel together</span>
                    : stale ? <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">Shot changed: make a new clip</span>
                    : c?.status === 'done' ? <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">{c.libraryClipId ? '✓ Saved clip · free' : `✓ Clip ready · ₹${c.costInr ?? CLIP_ESTIMATE_INR}`}</span>
                    : c?.status === 'running' || c?.status === 'saving' ? <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">Kling is making it…</span>
                    : c?.status === 'failed' ? <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800" title={c.error}>Not made, not charged</span>
                    : <span className="text-stone">No clip yet</span>}
                  <span className="flex-1" />
                  {!still && c?.status !== 'running' && <button type="button" className="a-btn !py-1" disabled={busy !== null} onClick={() => setPickingClip(i)}>Use saved clip</button>}
                  {still ? null : c?.status === 'running' ? <button type="button" className="a-btn !py-1" onClick={check}>Check now</button>
                    : <button type="button" className="a-btn !py-1" disabled={busy !== null} onClick={() => makeClip(i)}>{busy === `clip${i}` ? 'Starting…' : c?.status === 'done' ? `New clip · ₹${CLIP_ESTIMATE_INR}` : `Make clip · ₹${CLIP_ESTIMATE_INR}`}</button>}
                </div>
              </li>
            )
          })}
          {s.scenes.length < MAX_SCENES && (
            <li>
              <button type="button" onClick={() => edit({ scenes: [...s.scenes, emptyScene()] })} className="flex h-full min-h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 text-stone hover:border-clay hover:text-clay">
                <span className="h-8 w-8"><Glyph d={ICON.plus} /></span>Add a scene
              </button>
            </li>
          )}
        </ol>
      </Step>

      <Step n={3} title="Voice and music" tone="from-fuchsia-500 to-pink-600" d={MIC} help="The voiceover reads every scene's line in order. Music is optional: upload a track you have the rights to use.">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-fuchsia-50/60 p-4 ring-1 ring-fuchsia-100">
            <p className="flex items-center gap-2 font-medium"><span className="h-5 w-5 text-fuchsia-600"><Glyph d={MIC} /></span>Voiceover</p>
            <p className="mt-1 text-sm text-stone">{text.length} characters · about {rupees(voiceCost)}</p>
            {reel?.voice?.url && <audio src={reel.voice.url} controls className="mt-3 w-full" />}
            {reel?.voice?.url && !voiceFresh && <p className="mt-1 text-xs text-amber-800">The lines changed since this voiceover was made. Make it again to match.</p>}
            <button type="button" className="a-btn mt-3" disabled={busy !== null} onClick={makeVoice}>{busy === 'voice' ? 'Reading…' : reel?.voice?.url ? `Make again · ${rupees(voiceCost)}` : `Make voiceover · ${rupees(voiceCost)}`}</button>
          </div>
          <div className="rounded-xl bg-violet-50/60 p-4 ring-1 ring-violet-100">
            <p className="flex items-center gap-2 font-medium"><span className="h-5 w-5 text-violet-600"><Glyph d={MUSIC} /></span>Background music</p>
            <p className="mt-1 text-sm text-stone">Played softly under the voice. Use your own or royalty-free music only; Instagram mutes reels with music you have no rights to.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" aria-pressed={!s.musicUrl} onClick={() => edit({ musicUrl: '' })} className={`rounded-full px-3 py-1 text-sm ${!s.musicUrl ? 'bg-violet-600 text-white shadow' : 'bg-white ring-1 ring-black/10'}`}>No music</button>
              {tracks.map((t) => (
                <button key={t.id} type="button" aria-pressed={s.musicUrl === t.url} onClick={() => edit({ musicUrl: t.url })} className={`rounded-full px-3 py-1 text-sm ${s.musicUrl === t.url ? 'bg-violet-600 text-white shadow' : 'bg-white text-violet-900 ring-1 ring-violet-200'}`}>♪ {t.title}</button>
              ))}
              <button type="button" disabled={!uploadsConfigured || busy !== null} onClick={() => musicRef.current?.click()} className="rounded-full border-2 border-dashed border-violet-300 px-3 py-1 text-sm text-violet-800">{busy === 'music' ? 'Uploading…' : '+ Add to shelf'}</button>
            </div>
            {s.musicUrl && <audio src={s.musicUrl} controls className="mt-3 w-full" />}
            <input ref={musicRef} type="file" accept="audio/*" className="hidden" onChange={(e) => { addMusic(e.target.files?.[0]); e.target.value = '' }} />
          </div>
        </div>
      </Step>

      <Step n={4} title="Put it together" tone="from-emerald-400 to-teal-600" d={DOWNLOAD} help="Free. The clips are joined at 1080 × 1920 with your captions and logo, the voice and music are mixed, and your end card closes the reel.">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />Words on screen</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={frame} onChange={(e) => setFrame(e.target.checked)} />Logo, services, phone and Instagram on the whole reel</label>
              {frame ? <label className="flex items-center gap-2"><input type="checkbox" checked={aiNote} onChange={(e) => setAiNote(e.target.checked)} />“AI design concept” note</label>
                : <label className="flex items-center gap-2"><input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} />Small PRDS logo on clips</label>}
              <label className="flex items-center gap-2"><input type="checkbox" checked={useVoice && voiceFresh} disabled={!voiceFresh} onChange={(e) => setUseVoice(e.target.checked)} />Voiceover{!voiceFresh && ' (make it first)'}</label>
            </div>
            <Previews scenes={s.scenes} captions={captions} look={{ logo, frame, ai: aiNote }} />
            <label className="block text-sm">Caption for the post
              <textarea className="a-input mt-1 min-h-20" value={s.caption} onChange={(e) => edit({ caption: e.target.value })} />
            </label>
            <label className="block text-sm">Hashtags
              <input className="a-input mt-1" value={s.hashtags.map((h) => `#${h}`).join(' ')} onChange={(e) => edit({ hashtags: e.target.value.split(/[\s,]+/).map((h) => h.replace(/^#+/, '')).filter(Boolean) })} />
            </label>
            {!ready && <p className="text-sm text-stone">Needs a clip (or a free move) for every scene first ({clipsDone} of {s.scenes.length} ready).</p>}
            <button type="button" className="a-btn-primary" disabled={!ready || busy !== null || reel?.status === 'assembling'} onClick={assemble}>
              {busy === 'assemble' || reel?.status === 'assembling' ? 'Putting it together… (about a minute)' : reel?.videoUrl ? 'Put it together again (free)' : 'Put the reel together (free)'}
            </button>
            {reel?.status === 'failed' && reel.error && <p className="text-sm text-rose-700">Last try failed: {reel.error}</p>}
          </div>
          <div>
            {reel?.videoUrl ? (
              <div className="rounded-xl bg-neutral-950 p-2">
                <video src={reel.videoUrl} controls playsInline className="mx-auto aspect-[9/16] w-full max-w-xs rounded-lg" aria-label="Finished reel" />
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <a className="a-btn !bg-white" href={reel.videoUrl.replace('/video/upload/', '/video/upload/fl_attachment/')} download>Download</a>
                  <button type="button" className="a-btn !bg-white" onClick={() => navigator.clipboard?.writeText(reel.videoUrl!).then(() => toast('Link copied.'))}>Copy link</button>
                </div>
              </div>
            ) : <EndCardPreview />}
          </div>
        </div>
      </Step>

      {pickingClip !== null && <SavedClipPicker onClose={() => setPickingClip(null)} onPick={(c) => applySaved(pickingClip, c)} />}
      {building !== null && (
        <PromptBuilder target="clip" photo={Boolean(s.scenes[building]?.imageUrl)} onClose={() => setBuilding(null)} onUse={(t) => { editScene(building, { visual: t }); setBuilding(null); toast(`Scene ${building + 1} shot filled in.`) }} />
      )}
      {picking !== null && <PhotoPicker library={library} onClose={() => setPicking(null)} onPick={(url) => { editScene(picking, { imageUrl: url }); setPicking(null) }} />}
    </div>
  )
}

function useCanvasUrl(make: () => Promise<HTMLCanvasElement>, deps: unknown[]) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    make().then((c) => live && setUrl(c.toDataURL('image/png'))).catch(() => live && setUrl(null))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return url
}

function EndCardPreview() {
  const url = useCanvasUrl(drawEndCard, [])
  return (
    <figure>
      {url ? <img src={url} alt="End card" className="mx-auto aspect-[9/16] w-full max-w-xs rounded-xl shadow" /> : <div className="mx-auto aspect-[9/16] w-full max-w-xs animate-pulse rounded-xl bg-neutral-200" />}
      <figcaption className="mt-2 text-center text-xs text-stone">End card (last 3 seconds)</figcaption>
    </figure>
  )
}

function Previews({ scenes, captions, look }: { scenes: Scene[]; captions: boolean; look: CaptionLook }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {scenes.map((sc, i) => <Preview key={i} scene={sc} i={i} captions={captions} look={look} />)}
    </ul>
  )
}
function Preview({ scene, i, captions, look }: { scene: Scene; i: number; captions: boolean; look: CaptionLook }) {
  const text = captions ? scene.onScreenText : ''
  const url = useCanvasUrl(() => drawCaption(text, look), [text, look.logo, look.frame, look.ai])
  return (
    <li className={`relative aspect-[9/16] overflow-hidden rounded-lg bg-gradient-to-br ${SCENE_TONES[i % SCENE_TONES.length]}`}>
      {scene.imageUrl && <img src={scene.imageUrl.replace('/image/upload/', '/image/upload/c_fill,ar_9:16,w_360,f_auto,q_auto/')} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {url && <img src={url} alt={`Scene ${i + 1} caption`} className="absolute inset-0 h-full w-full" />}
    </li>
  )
}

function PhotoPicker({ library, onPick, onClose }: { library: StudioImage[]; onPick: (url: string) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Choose a start photo">
      <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-sans text-lg font-semibold">Choose a photo to animate</h2>
          <button type="button" className="a-btn" onClick={onClose}>Close</button>
        </div>
        {library.length === 0 ? <p className="text-sm text-stone">No photos yet. Upload site photos in the AI image studio’s library first.</p> : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {library.map((p) => (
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
