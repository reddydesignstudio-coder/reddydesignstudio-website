// AI reel studio: the script lives in Firestore (marketingReels). Paid steps (storyboard, clips, voiceover) and putting
// the reel together go through Cloud Functions, which hold the keys and the monthly limits. The browser only edits the script.
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { cloudinarySettings, uploadsConfigured } from '../../../lib/images'
import { callServer } from '../server'

export type Language = 'en-IN' | 'te-IN' | 'hi-IN'
export type Speaker = 'shubh' | 'aditya' | 'rahul' | 'priya' | 'ritu' | 'kavya'
export type Move = 'push' | 'pull' | 'left' | 'right' | 'rise' | 'drift'
/** motion 'still' = a free camera move over the photo (made by the server with ffmpeg, no Kling clip). */
export interface Scene { visual: string; onScreenText: string; voiceover: string; imageUrl: string; motion?: 'ai' | 'still'; move?: Move }
/** Camera moves. `free` is how the move looks without AI; `ai` is how Kling is asked to film it. */
export const MOVES: { id: Move; label: string; icon: string; ai: string }[] = [
  { id: 'rise', label: 'Drone rise', icon: '⤒', ai: 'Smooth drone shot slowly rising and tilting down over the scene' },
  { id: 'push', label: 'Slow push-in', icon: '⊕', ai: 'Slow cinematic dolly push-in towards the centre of the scene' },
  { id: 'pull', label: 'Pull back', icon: '⊖', ai: 'Slow cinematic pull-back revealing the whole scene' },
  { id: 'left', label: 'Pan left', icon: '←', ai: 'Slow smooth camera pan from right to left across the scene' },
  { id: 'right', label: 'Pan right', icon: '→', ai: 'Slow smooth camera pan from left to right across the scene' },
  { id: 'drift', label: 'Orbit', icon: '↻', ai: 'Slow smooth orbit around the scene, gentle parallax' },
]
export const isStill = (s: Scene) => s.motion === 'still' && Boolean(s.imageUrl)
export interface Clip { status: 'running' | 'saving' | 'done' | 'failed'; url?: string; error?: string; key?: string; costInr?: number; startedAt?: number; visual?: string; imageUrl?: string; libraryClipId?: string }
export interface Reel {
  id: string; title: string; brief: string; language: Language; speaker: Speaker; scenes: Scene[]; caption: string; hashtags: string[]; musicUrl: string
  status: 'draft' | 'assembling' | 'ready' | 'failed'; clips: Record<string, Clip>; voice: { url: string; key: string; chars?: number; text?: string; language?: string; speaker?: string } | null
  videoUrl: string | null; costInr: number; busy: boolean; error: string | null; createdAt: number; withVoice?: boolean; withMusic?: boolean
}
export type Script = Pick<Reel, 'title' | 'brief' | 'language' | 'speaker' | 'scenes' | 'caption' | 'hashtags' | 'musicUrl'>

export const LANGUAGES: { id: Language; label: string }[] = [{ id: 'en-IN', label: 'English' }, { id: 'te-IN', label: 'Telugu' }, { id: 'hi-IN', label: 'Hindi' }]
export const SPEAKERS: { id: Speaker; label: string }[] = [
  { id: 'shubh', label: 'Shubh · male' }, { id: 'aditya', label: 'Aditya · male' }, { id: 'rahul', label: 'Rahul · male' },
  { id: 'priya', label: 'Priya · female' }, { id: 'ritu', label: 'Ritu · female' }, { id: 'kavya', label: 'Kavya · female' },
]
/** Shown before a paid clip. The server records the configured price (₹40 by default) for each finished clip. */
export const CLIP_ESTIMATE_INR = 40
export const CLIP_SECONDS = 5
export const MAX_SCENES = 6
export const INR_PER_CHAR = 0.003
export const SCENE_TONES = [
  'from-sky-500 to-indigo-600', 'from-amber-400 to-orange-600', 'from-fuchsia-500 to-pink-600',
  'from-emerald-400 to-teal-600', 'from-violet-500 to-purple-600', 'from-rose-400 to-red-500',
]

export const emptyScene = (): Scene => ({ visual: '', onScreenText: '', voiceover: '', imageUrl: '' })
export const voiceText = (scenes: Scene[]) => scenes.map((s) => s.voiceover.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()

const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : Number(v) || 0)
function db() {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}
function toReel(id: string, x: Record<string, unknown>): Reel {
  return {
    id, title: String(x.title ?? ''), brief: String(x.brief ?? ''), language: (x.language as Language) ?? 'en-IN', speaker: (x.speaker as Speaker) ?? 'shubh',
    scenes: Array.isArray(x.scenes) ? (x.scenes as Scene[]).map((s) => ({ ...emptyScene(), ...s })) : [], caption: String(x.caption ?? ''),
    hashtags: Array.isArray(x.hashtags) ? (x.hashtags as string[]) : [], musicUrl: String(x.musicUrl ?? ''), status: (x.status as Reel['status']) ?? 'draft',
    clips: (x.clips as Record<string, Clip>) ?? {}, voice: (x.voice as Reel['voice']) ?? null, videoUrl: (x.videoUrl as string) ?? null,
    costInr: Number(x.costInr) || 0, busy: x.busy === true, error: (x.error as string) ?? null, createdAt: millis(x.createdAt),
    withVoice: x.withVoice === true, withMusic: x.withMusic === true,
  }
}

export async function listReels(): Promise<Reel[]> {
  const snap = await getDocs(query(collection(db(), 'marketingReels'), orderBy('createdAt', 'desc'), limit(60)))
  return snap.docs.map((d) => toReel(d.id, d.data()))
}
export async function getReel(id: string): Promise<Reel | null> {
  const s = await getDoc(doc(db(), 'marketingReels', id))
  return s.exists() ? toReel(s.id, s.data()) : null
}
const scriptFields = (s: Script, uid: string) => ({
  title: s.title.slice(0, 120), brief: s.brief.slice(0, 1200), language: s.language, speaker: s.speaker,
  scenes: s.scenes.slice(0, MAX_SCENES).map((x) => ({
    visual: x.visual.slice(0, 900), onScreenText: x.onScreenText.slice(0, 60), voiceover: x.voiceover.slice(0, 300), imageUrl: x.imageUrl,
    ...(x.motion === 'still' ? { motion: 'still', move: x.move ?? 'push' } : {}),
  })),
  caption: s.caption.slice(0, 2200), hashtags: s.hashtags.slice(0, 30), musicUrl: s.musicUrl, updatedBy: uid, updatedAt: serverTimestamp(),
})
export async function createReel(s: Script, uid: string): Promise<string> {
  const ref = await addDoc(collection(db(), 'marketingReels'), { ...scriptFields(s, uid), status: 'draft', uid, createdAt: serverTimestamp() })
  return ref.id
}
export const saveReel = (id: string, s: Script, uid: string) => updateDoc(doc(db(), 'marketingReels', id), scriptFields(s, uid))
export const deleteReel = (id: string) => deleteDoc(doc(db(), 'marketingReels', id))

export interface Storyboard { title: string; scenes: Omit<Scene, 'imageUrl'>[]; caption: string; hashtags: string[]; costInr: number }
const cloudinary = () => cloudinarySettings()
export const api = {
  storyboard: (r: { brief: string; scenes: number; language: Language; photos: string[] }) => callServer<typeof r, Storyboard>('marketingReelStoryboard', r),
  clip: (id: string, index: number) => callServer<{ id: string; index: number }, { ok: boolean; estimateInr: number }>('marketingReelClip', { id, index }),
  check: (id: string, index: number) => callServer<object, { state: string; url?: string; error?: string; note?: string }>('marketingReelClipCheck', { id, index, cloudinary: cloudinary() }),
  voice: (id: string) => callServer<object, { url: string; costInr: number; reused: boolean }>('marketingReelVoice', { id, cloudinary: cloudinary() }),
  makeClip: (visual: string, imageUrl: string, label: string) =>
    callServer<object, { id: string; estimateInr: number }>('marketingClipMake', { visual, imageUrl, label }),
  checkClip: (id: string) => callServer<object, { state: string; url?: string; error?: string; note?: string }>('marketingClipCheck', { id, cloudinary: cloudinary() }),
  useClip: (id: string, index: number, clipId: string) => callServer<object, { url: string }>('marketingReelUseClip', { id, index, clipId }),
  assemble: (id: string, overlays: (string | null)[], endCard: string, useVoice: boolean) =>
    callServer<object, { url: string }>('marketingReelAssemble', { id, cloudinary: cloudinary(), overlays, endCard, useVoice }),
}

/** Uploads your own music track (MP3, M4A or WAV) to Cloudinary. Only use music you have the rights to. */
export async function uploadMusic(file: File): Promise<string> {
  if (!uploadsConfigured) throw new Error('Uploads (Cloudinary) are not set up yet.')
  if (!/^audio\//.test(file.type)) throw new Error('Choose an audio file (MP3, M4A or WAV).')
  if (file.size > 15_000_000) throw new Error('This track is larger than 15 MB. Please choose a shorter or smaller file.')
  const { cloud, preset } = cloudinarySettings()
  const form = new FormData()
  form.append('file', file)
  form.append('upload_preset', preset)
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/video/upload`, { method: 'POST', body: form })
  const j = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } }
  if (!res.ok || !j.secure_url) throw new Error(j.error?.message || 'Upload failed. Please try again.')
  return j.secure_url
}

// ---------- Music shelf ----------
// Royalty-free tracks you upload once (on Cloudinary) and pick for any reel.
export interface Track { id: string; title: string; url: string }
export async function listTracks(): Promise<Track[]> {
  const snap = await getDocs(query(collection(db(), 'marketingMusic'), orderBy('createdAt', 'desc'), limit(100)))
  return snap.docs.map((d) => ({ id: d.id, title: String(d.get('title') ?? 'Track'), url: String(d.get('url') ?? '') })).filter((t) => t.url)
}
export async function addTrack(file: File, uid: string): Promise<Track> {
  const url = await uploadMusic(file)
  const title = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 80) || 'Track'
  const ref = await addDoc(collection(db(), 'marketingMusic'), { title, url, uid, createdAt: serverTimestamp() })
  return { id: ref.id, title, url }
}
export const deleteTrack = (id: string) => deleteDoc(doc(db(), 'marketingMusic', id))

// ---------- Clip library ----------
// Every finished clip is kept here (on Cloudinary, so it never expires) and can be put into any reel for free.
export interface SavedClip {
  id: string; status: 'running' | 'saving' | 'done' | 'failed'; label: string; url: string | null; visual: string; imageUrl: string
  costInr: number; source: 'library' | 'reel'; reelId: string | null; createdAt: number; error: string | null
}
export async function listClips(): Promise<SavedClip[]> {
  const snap = await getDocs(query(collection(db(), 'marketingClips'), orderBy('createdAt', 'desc'), limit(200)))
  return snap.docs.map((d) => {
    const x = d.data()
    return {
      id: d.id, status: (x.status as SavedClip['status']) ?? 'running', label: String(x.label ?? ''), url: (x.url as string) ?? null,
      visual: String(x.visual ?? ''), imageUrl: String(x.imageUrl ?? ''), costInr: Number(x.costInr) || 0, source: x.source === 'reel' ? 'reel' : 'library',
      reelId: (x.reelId as string) ?? null, createdAt: millis(x.createdAt), error: (x.error as string) ?? null,
    }
  })
}
export const renameClip = (id: string, label: string) => updateDoc(doc(db(), 'marketingClips', id), { label: label.slice(0, 80) })
export const deleteClip = (id: string) => deleteDoc(doc(db(), 'marketingClips', id))

// ---------- AI presenter ----------
// A fictional presenter photo is made to speak a script (Sarvam voice + Kling Avatar). Written only by the server.
export type TalkMode = 'std' | 'pro'
export interface Presenter { id: string; name: string; imageUrl: string; language: Language; speaker: Speaker; style: string }
export interface Talk {
  id: string; status: 'running' | 'saving' | 'done' | 'failed'; title: string; presenterName: string; imageUrl: string; script: string
  language: Language; mode: TalkMode; seconds: number; units: number; url: string | null; costInr: number; estimateInr: number
  voiceCostInr: number; createdAt: number; error: string | null
}
/** Kling Avatar: 0.4 units a second at 720p, 0.8 at 1080p; about ₹9.20 a unit on the trial pack (matches functions/src/presenterCore.ts). */
export const AVATAR_UNITS_PER_SECOND: Record<TalkMode, number> = { std: 0.4, pro: 0.8 }
export const INR_PER_KLING_UNIT = 9.2
export const MAX_SCRIPT_CHARS = 1000
export const MAX_TALK_SECONDS = 60
const CHARS_PER_SECOND: Record<Language, number> = { 'en-IN': 15, 'hi-IN': 14, 'te-IN': 12 }
export const estimateSeconds = (chars: number, language: Language) => Math.max(3, Math.ceil(chars / CHARS_PER_SECOND[language]) + 1)
export const talkUnits = (seconds: number, mode: TalkMode) => Math.round(Math.ceil(seconds) * AVATAR_UNITS_PER_SECOND[mode] * 100) / 100
export const talkCostInr = (seconds: number, mode: TalkMode) => Math.round(talkUnits(seconds, mode) * INR_PER_KLING_UNIT * 100) / 100

export async function listPresenters(): Promise<Presenter[]> {
  const snap = await getDocs(query(collection(db(), 'marketingPresenters'), orderBy('updatedAt', 'desc'), limit(30)))
  return snap.docs.map((d) => {
    const x = d.data()
    return { id: d.id, name: String(x.name ?? ''), imageUrl: String(x.imageUrl ?? ''), language: (x.language as Language) ?? 'en-IN', speaker: (x.speaker as Speaker) ?? 'priya', style: String(x.style ?? '') }
  })
}
export async function listTalks(): Promise<Talk[]> {
  const snap = await getDocs(query(collection(db(), 'marketingTalks'), orderBy('createdAt', 'desc'), limit(60)))
  return snap.docs.map((d) => {
    const x = d.data()
    return {
      id: d.id, status: (x.status as Talk['status']) ?? 'running', title: String(x.title ?? ''), presenterName: String(x.presenterName ?? ''),
      imageUrl: String(x.imageUrl ?? ''), script: String(x.script ?? ''), language: (x.language as Language) ?? 'en-IN', mode: x.mode === 'pro' ? 'pro' : 'std',
      seconds: Number(x.seconds) || 0, units: Number(x.units) || 0, url: (x.url as string) ?? null, costInr: Number(x.costInr) || 0,
      estimateInr: Number(x.estimateInr) || 0, voiceCostInr: Number(x.voiceCostInr) || 0, createdAt: millis(x.createdAt), error: (x.error as string) ?? null,
    }
  })
}
export const deleteTalk = (id: string) => deleteDoc(doc(db(), 'marketingTalks', id))
export const presenterApi = {
  save: (p: Omit<Presenter, 'id'> & { id?: string }) => callServer<object, { id: string }>('marketingPresenterSave', p),
  remove: (id: string) => callServer<object, { ok: boolean }>('marketingPresenterDelete', { id }),
  start: (t: { presenterId: string; script: string; language: Language; speaker: Speaker; mode: TalkMode; title: string }) =>
    callServer<object, { id: string; seconds: number; estimateInr: number; voiceInr: number }>('marketingTalkStart', { ...t, cloudinary: cloudinary() }),
  check: (id: string, badge: string) => callServer<object, { state: string; url?: string; error?: string; note?: string }>('marketingTalkCheck', { id, cloudinary: cloudinary(), badge }),
}
