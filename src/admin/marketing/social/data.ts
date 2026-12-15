// Social posts and the content calendar. Drafts are written straight to Firestore (rules keep them to draft or
// review); approving, scheduling and publishing go through Cloud Functions, which hold the Meta token.
import { Timestamp, addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { cloudinarySettings, uploadsConfigured } from '../../../lib/images'
import { callServer } from '../server'

export type Platform = 'facebook' | 'instagram'
export type PostStatus = 'draft' | 'review' | 'scheduled' | 'publishing' | 'published' | 'failed'
export interface SocialPost {
  id: string; title: string; caption: string; hashtags: string[]; platforms: Platform[]; imageUrl: string; imageId: string
  ratio: string; kind: string; festival: string; scheduledFor: number | null; status: PostStatus
  results: Partial<Record<Platform, { id: string; at: number }>>; error: string | null; createdAt: number; publishedAt: number | null
  /** Reels are vertical videos (made by the content plan); everything else is a photo post. */
  mediaType: 'image' | 'reel'; videoUrl: string; trial: boolean; aiMade: boolean; planItemId: string
}
export type PostDraft = Pick<SocialPost, 'title' | 'caption' | 'hashtags' | 'platforms' | 'imageUrl' | 'imageId' | 'ratio' | 'kind' | 'festival' | 'scheduledFor' | 'status'>
  /** A new post can carry your own finished reel video. It is set once, when the post is first saved (rules keep it fixed after that). */
  & { videoUrl?: string }
export interface CalendarEvent { id: string; title: string; date: string; note: string }

export const STATUS: Record<PostStatus, { label: string; cls: string; dot: string }> = {
  draft: { label: 'Draft', cls: 'bg-neutral-100 text-neutral-700', dot: 'bg-neutral-400' },
  review: { label: 'Waiting for approval', cls: 'bg-amber-100 text-amber-900', dot: 'bg-amber-500' },
  scheduled: { label: 'Approved · scheduled', cls: 'bg-sky-100 text-sky-900', dot: 'bg-sky-500' },
  publishing: { label: 'Publishing…', cls: 'bg-indigo-100 text-indigo-900', dot: 'bg-indigo-500' },
  published: { label: 'Published', cls: 'bg-emerald-100 text-emerald-900', dot: 'bg-emerald-500' },
  failed: { label: 'Failed', cls: 'bg-red-100 text-red-800', dot: 'bg-red-500' },
}
export const EDITABLE: PostStatus[] = ['draft', 'review']

function db() { const d = getDb(); if (!d) throw new Error('Firebase is not set up yet.'); return d }
const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : null)

export async function listPosts(): Promise<SocialPost[]> {
  const snap = await getDocs(query(collection(db(), 'marketingPosts'), orderBy('createdAt', 'desc'), limit(500)))
  return snap.docs.map((d) => {
    const x = d.data()
    return {
      id: d.id, title: x.title ?? '', caption: x.caption ?? '', hashtags: x.hashtags ?? [], platforms: x.platforms ?? [], imageUrl: x.imageUrl ?? '',
      imageId: x.imageId ?? '', ratio: x.ratio ?? '', kind: x.kind ?? '', festival: x.festival ?? '', scheduledFor: millis(x.scheduledFor),
      status: x.status ?? 'draft', results: x.results ?? {}, error: x.error ?? null, createdAt: millis(x.createdAt) ?? 0, publishedAt: millis(x.publishedAt),
      mediaType: x.mediaType === 'reel' ? 'reel' : 'image', videoUrl: x.videoUrl ?? '', trial: x.trial === true, aiMade: x.aiMade === true, planItemId: x.planItemId ?? '',
    }
  })
}

const body = (p: PostDraft, uid: string) => ({
  title: p.title.trim().slice(0, 120), caption: p.caption.slice(0, 2200), hashtags: p.hashtags.slice(0, 30), platforms: p.platforms,
  imageUrl: p.imageUrl, imageId: p.imageId, ratio: p.ratio, kind: p.kind, festival: p.festival.slice(0, 80),
  scheduledFor: p.scheduledFor ? Timestamp.fromMillis(p.scheduledFor) : null, status: p.status, updatedBy: uid, updatedAt: serverTimestamp(),
})

export async function savePost(id: string | null, p: PostDraft, uid: string): Promise<string> {
  if (id) { await updateDoc(doc(db(), 'marketingPosts', id), body(p, uid)); return id }
  const reel = p.videoUrl ? { mediaType: 'reel', videoUrl: p.videoUrl } : {}
  const ref = await addDoc(collection(db(), 'marketingPosts'), { ...body(p, uid), ...reel, createdBy: uid, createdAt: serverTimestamp() })
  return ref.id
}
/** Uploads your own finished reel (a vertical MP4 or MOV, up to 90 seconds) to Cloudinary for a reel post. */
export async function uploadReelVideo(file: File): Promise<string> {
  if (!uploadsConfigured) throw new Error('Uploads (Cloudinary) are not set up yet.')
  if (!/^video\/(mp4|quicktime)$/.test(file.type)) throw new Error('Choose an MP4 or MOV video.')
  if (file.size > 95_000_000) throw new Error('This video is larger than 95 MB. Please export a smaller file.')
  const { cloud, preset } = cloudinarySettings()
  const form = new FormData()
  form.append('file', file)
  form.append('upload_preset', preset)
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/video/upload`, { method: 'POST', body: form })
  const j = (await res.json().catch(() => ({}))) as { secure_url?: string; duration?: number; error?: { message?: string } }
  if (!res.ok || !j.secure_url) throw new Error(j.error?.message || 'Upload failed. Please try again.')
  if (j.duration && (j.duration < 3 || j.duration > 90)) throw new Error('Reels must be between 3 and 90 seconds long.')
  return j.secure_url
}
export const deletePost = (id: string) => deleteDoc(doc(db(), 'marketingPosts', id))
/** Moves a draft to another day, keeping its time of day (calendar drag and drop). */
export const movePost = (id: string, at: number, uid: string) =>
  updateDoc(doc(db(), 'marketingPosts', id), { scheduledFor: Timestamp.fromMillis(at), updatedBy: uid, updatedAt: serverTimestamp() })

export async function listEvents(): Promise<CalendarEvent[]> {
  const snap = await getDocs(query(collection(db(), 'marketingCalendarEvents'), limit(500)))
  return snap.docs.map((d) => ({ id: d.id, title: d.get('title') ?? '', date: d.get('date') ?? '', note: d.get('note') ?? '' }))
}
export async function saveEvent(e: Omit<CalendarEvent, 'id'> & { id?: string }, uid: string) {
  const data = { title: e.title.trim().slice(0, 80), date: e.date, note: e.note.slice(0, 300), updatedBy: uid, updatedAt: serverTimestamp() }
  if (e.id) await setDoc(doc(db(), 'marketingCalendarEvents', e.id), data)
  else await addDoc(collection(db(), 'marketingCalendarEvents'), data)
}
export const deleteEvent = (id: string) => deleteDoc(doc(db(), 'marketingCalendarEvents', id))

export const api = {
  approve: (id: string, publishNow: boolean) => callServer<unknown, { ok: boolean; status: string }>('marketingPostApprove', { id, publishNow }),
  unschedule: (id: string) => callServer<unknown, { ok: boolean }>('marketingPostUnschedule', { id }),
  caption: (about: string, kind: string, platforms: Platform[], festival?: string) =>
    callServer<unknown, { caption: string; hashtags: string[]; costInr: number }>('marketingPostCaption', { about, kind, platforms, festival }),
}

/** Local calendar day key, e.g. 2027-01-15. */
export const dayKey = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** A still frame of a Cloudinary video, for cards and previews. */
export const videoPoster = (url: string) => url.replace('/video/upload/', '/video/upload/so_1,f_jpg,w_600/').replace(/\.mp4$/, '.jpg')
