// Photo reel: the studio's standard reel. Pick 1 to 3 library photos, give each a camera move (drone rise, push-in, pan…)
// and, if you like, a little life (birds, people, water, breeze, lights). A photo with no life gets a free move made by the
// server; a photo with life becomes a Kling clip (paid, made later in the editor). Claude writes the voiceover and caption,
// your music track plays underneath, and the brand frame (logo, name, services, phone, Instagram) stays on the whole reel.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { uploadsConfigured } from '../../../lib/images'
import { serverMissing } from '../server'
import { listImages, type StudioImage } from '../images/data'
import CostCheck from '../credits/CostCheck'
import {
  CLIP_ESTIMATE_INR, CLIP_SECONDS, INR_PER_CHAR, LANGUAGES, MOVES, SPEAKERS, addTrack, api, createReel, listTracks,
  type Language, type Move, type Scene, type Speaker, type Track,
} from './data'

type Life = 'birds' | 'people' | 'water' | 'breeze' | 'lights'
const LIFE: { id: Life; label: string; icon: string; ai: string }[] = [
  { id: 'birds', label: 'Birds', icon: '🕊', ai: 'A few birds glide gently across the sky' },
  { id: 'people', label: 'People', icon: '🚶', ai: 'One or two people walk slowly through the scene, small in the frame, faces not visible' },
  { id: 'water', label: 'Water', icon: '💧', ai: 'Water in the pool or water feature ripples softly and catches the light' },
  { id: 'breeze', label: 'Breeze', icon: '🍃', ai: 'Leaves, plants and curtains sway gently in a light breeze' },
  { id: 'lights', label: 'Lights on', icon: '💡', ai: 'Warm interior and garden lights glow and slowly brighten as dusk falls' },
]
interface Pick { url: string; idea: string; move: Move; life: Life[] }
const rupees = (n: number) => `₹${n.toFixed(n < 10 ? 2 : 0)}`
const thumb = (u: string, w = 240) => u.replace('/image/upload/', `/image/upload/c_fill,ar_9:16,w_${w},f_auto,q_auto/`)
const DEFAULT_MOVES: Move[] = ['rise', 'push', 'right']

/** The Kling prompt for one photo: the move, the small life, and a firm "keep the design as it is". */
export function aiVisual(p: Pick): string {
  const mv = MOVES.find((m) => m.id === p.move)!
  const life = p.life.map((l) => LIFE.find((x) => x.id === l)!.ai)
  return [`${mv.ai}.`, ...life.map((l) => `${l}.`), 'Keep the architecture, materials, furniture and layout exactly as in the photo; only the camera and these small details move.'].join(' ')
}

export default function PhotoReel({ onCancel, onCreated }: { onCancel: () => void; onCreated: (id: string) => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [library, setLibrary] = useState<StudioImage[] | null>(null)
  const [picks, setPicks] = useState<Pick[]>([])
  const [brief, setBrief] = useState('')
  const [language, setLanguage] = useState<Language>('en-IN')
  const [speaker, setSpeaker] = useState<Speaker>('shubh')
  const [tracks, setTracks] = useState<Track[]>([])
  const [music, setMusic] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listImages().then((l) => setLibrary(l.filter((i) => i.status === 'saved' && i.url))).catch(() => setLibrary([]))
    listTracks().then((t) => { setTracks(t); if (t[0]) setMusic(t[0].url) }).catch(() => setTracks([]))
  }, [])

  const toggle = (img: StudioImage) => setPicks((ps) => {
    if (ps.some((p) => p.url === img.url)) return ps.filter((p) => p.url !== img.url)
    if (ps.length >= 3) { toast('Up to 3 photos in one reel.', 'error'); return ps }
    return [...ps, { url: img.url!, idea: img.idea, move: DEFAULT_MOVES[ps.length], life: [] }]
  })
  const setPick = (i: number, p: Partial<Pick>) => setPicks((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const flipLife = (i: number, l: Life) => {
    const cur = picks[i].life
    setPick(i, { life: cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l].slice(-2) })
  }

  // One photo still makes a two-scene reel: the same photo with a second, different move.
  const scenesFrom = (ps: Pick[]): Pick[] => (ps.length === 1 ? [ps[0], { ...ps[0], move: ps[0].move === 'pull' ? 'drift' : 'pull', life: ps[0].life }] : ps)
  const plan = useMemo(() => scenesFrom(picks), [picks])
  const aiClips = plan.filter((p) => p.life.length).length
  const seconds = plan.length * CLIP_SECONDS + 3
  const voiceEst = Math.max(0.5, Math.round(plan.length * 75 * INR_PER_CHAR * 100) / 100)
  const total = aiClips * CLIP_ESTIMATE_INR + 0.5 + voiceEst

  const upload = async (f: File | undefined) => {
    if (!f || !user) return
    setBusy('music')
    try { const t = await addTrack(f, user.uid); setTracks((x) => [t, ...x]); setMusic(t.url); toast('Added to your music shelf.') } catch (e) { toast(errorText(e), 'error') } finally { setBusy(null) }
  }

  const create = async () => {
    if (!user) return
    if (!picks.length) { toast('Pick at least one photo.', 'error'); return }
    if (!(await confirm({
      title: 'Write the voiceover and caption?',
      body: 'Claude writes a short voiceover, on-screen words, the post caption and hashtags for these photos. Nothing else is paid yet: AI clips and the voice are made in the next screen, each after you see its price.',
      confirmLabel: 'Write it · ≈ ₹0.50',
      extra: <CostCheck area="claude" costInr={0.5} what="the reel script" />,
    }))) return
    setBusy('create')
    try {
      const photos = plan.map((p) => `${p.idea || 'a project photo'} (${MOVES.find((m) => m.id === p.move)!.label.toLowerCase()}${p.life.length ? `, with ${p.life.join(' and ')}` : ''})`)
      const about = brief.trim() || `A short, calm reel showing this Prashanth Reddy Design Studio design: ${picks.map((p) => p.idea).filter(Boolean).join('; ') || 'a home we designed'}. End by inviting people to plan their home with us.`
      const sb = await api.storyboard({ brief: `${about} Keep each voiceover line short and natural.`, scenes: plan.length, language, photos })
      const scenes: Scene[] = plan.map((p, i) => ({
        imageUrl: p.url,
        onScreenText: sb.scenes[i]?.onScreenText ?? '',
        voiceover: sb.scenes[i]?.voiceover ?? '',
        ...(p.life.length ? { motion: 'ai' as const, visual: aiVisual(p) } : { motion: 'still' as const, move: p.move, visual: `${MOVES.find((m) => m.id === p.move)!.label} over the photo (free move).` }),
      }))
      const id = await createReel({ title: sb.title, brief: about, language, speaker, scenes, caption: sb.caption, hashtags: sb.hashtags, musicUrl: music }, user.uid)
      toast(`Reel created. The script used ${rupees(sb.costInr)}.`)
      onCreated(id)
    } catch (e) { toast(serverMissing(e) ? 'The reel server is not switched on yet.' : errorText(e), 'error') } finally { setBusy(null) }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="a-btn" onClick={onCancel}>← All reels</button>
        <h2 className="font-display text-2xl">New photo reel</h2>
      </div>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5 sm:p-6">
        <h3 className="font-sans text-lg font-semibold">1. Pick 1 to 3 photos</h3>
        <p className="text-sm text-stone">Interior or exterior shots from your library. They play in the order you tap them.</p>
        {library === null ? <Spinner /> : library.length === 0 ? <p className="mt-3 text-sm text-stone">No photos yet. Add some in the AI image studio’s library first.</p> : (
          <ul className="mt-3 grid max-h-[22rem] grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6 lg:grid-cols-8">
            {library.map((img) => {
              const n = picks.findIndex((p) => p.url === img.url)
              return (
                <li key={img.id}>
                  <button type="button" onClick={() => toggle(img)} aria-pressed={n >= 0} title={img.idea}
                    className={`relative block w-full overflow-hidden rounded-lg ring-2 transition ${n >= 0 ? 'ring-orange-500' : 'ring-transparent hover:ring-black/20'}`}>
                    <img src={thumb(img.url!)} alt={img.idea} className="aspect-[9/16] w-full object-cover" loading="lazy" />
                    {n >= 0 && <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-xs font-bold text-white shadow">{n + 1}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {picks.length > 0 && (
        <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5 sm:p-6">
          <h3 className="font-sans text-lg font-semibold">2. Move and life</h3>
          <p className="text-sm text-stone">A move alone is free. Adding life (birds, people…) makes a {CLIP_SECONDS}-second AI clip from the photo for about ₹{CLIP_ESTIMATE_INR}.</p>
          <ol className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {picks.map((p, i) => (
              <li key={p.url} className="flex gap-3 rounded-xl p-3 ring-1 ring-black/10">
                <img src={thumb(p.url, 200)} alt="" className="aspect-[9/16] w-20 shrink-0 rounded-lg object-cover" />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="flex items-center justify-between text-sm font-medium">Photo {i + 1}
                    <span className={`rounded-full px-2 py-0.5 text-xs ${p.life.length ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>{p.life.length ? `AI clip · ≈ ₹${CLIP_ESTIMATE_INR}` : 'Free move · ₹0'}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Photo ${i + 1} camera move`}>
                    {MOVES.map((m) => (
                      <button key={m.id} type="button" aria-pressed={p.move === m.id} onClick={() => setPick(i, { move: m.id })}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${p.move === m.id ? 'bg-sky-600 text-white shadow' : 'bg-sky-50 text-sky-900 ring-1 ring-sky-200 hover:bg-sky-100'}`}>{m.icon} {m.label}</button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Photo ${i + 1} life in the scene`}>
                    {LIFE.map((l) => (
                      <button key={l.id} type="button" aria-pressed={p.life.includes(l.id)} onClick={() => flipLife(i, l.id)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${p.life.includes(l.id) ? 'bg-fuchsia-600 text-white shadow' : 'bg-fuchsia-50 text-fuchsia-900 ring-1 ring-fuchsia-200 hover:bg-fuchsia-100'}`}>{l.icon} {l.label}</button>
                    ))}
                  </div>
                  {p.move === 'drift' && !p.life.length && <p className="text-xs text-stone">Without AI, orbit is a slow diagonal drift.</p>}
                </div>
              </li>
            ))}
          </ol>
          {picks.length === 1 && <p className="mt-2 text-xs text-stone">With one photo, the reel shows it twice with two different moves.</p>}
        </section>
      )}

      {picks.length > 0 && (
        <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5 sm:p-6">
          <h3 className="font-sans text-lg font-semibold">3. Voice and music</h3>
          <label className="mt-2 block text-sm">What should the voice say? <span className="text-stone">(optional: Claude writes it from the photos)</span>
            <textarea className="a-input mt-1 min-h-16" value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Example: Our G+2 villa design in Tellapur: stone, teak and a courtyard that keeps it cool. Invite people to plan their home." />
          </label>
          <div className="mt-3 flex flex-wrap gap-3">
            <label className="text-sm">Language
              <select className="a-input mt-1 !w-auto" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
            </label>
            <label className="text-sm">Voice
              <select className="a-input mt-1 !w-auto" value={speaker} onChange={(e) => setSpeaker(e.target.value as Speaker)}>{SPEAKERS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
            </label>
          </div>
          <p className="mt-4 text-sm font-medium">Music shelf</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" aria-pressed={!music} onClick={() => setMusic('')} className={`rounded-full px-3 py-1 text-sm ${!music ? 'bg-violet-600 text-white shadow' : 'bg-white ring-1 ring-black/10'}`}>No music</button>
            {tracks.map((t) => (
              <button key={t.id} type="button" aria-pressed={music === t.url} onClick={() => setMusic(t.url)} className={`rounded-full px-3 py-1 text-sm ${music === t.url ? 'bg-violet-600 text-white shadow' : 'bg-violet-50 text-violet-900 ring-1 ring-violet-200'}`}>♪ {t.title}</button>
            ))}
            <button type="button" disabled={!uploadsConfigured || busy !== null} onClick={() => fileRef.current?.click()} className="rounded-full border-2 border-dashed border-violet-300 px-3 py-1 text-sm text-violet-800">{busy === 'music' ? 'Uploading…' : '+ Add a track'}</button>
            <input ref={fileRef} type="file" accept="audio/*" className="hidden" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          {music && <audio src={music} controls className="mt-2 w-full max-w-md" />}
          <p className="mt-1 text-xs text-stone">Use royalty-free tracks only (for example the YouTube Audio Library or Pixabay Music). Instagram’s own music can’t be added to scheduled posts.</p>
        </section>
      )}

      {picks.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 p-4 ring-1 ring-orange-200">
          <div className="text-sm">
            <p className="font-medium">{plan.length} scenes · about {seconds} seconds · logo, services, phone and Instagram on screen throughout</p>
            <p className="text-stone">Estimated: {aiClips ? `${aiClips} AI clip${aiClips > 1 ? 's' : ''} ≈ ₹${aiClips * CLIP_ESTIMATE_INR} + ` : 'moves free + '}script ≈ ₹0.50 + voice ≈ {rupees(voiceEst)} = <b>about {rupees(total)}</b>. Each paid step asks first.</p>
          </div>
          <span className="flex-1" />
          <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={create}>{busy === 'create' ? 'Writing…' : 'Create the reel'}</button>
        </div>
      )}
    </div>
  )
}
