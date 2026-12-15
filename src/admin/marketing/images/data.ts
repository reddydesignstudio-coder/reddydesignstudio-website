// AI image studio: the library is read from Firestore (written only by the server); making an image and
// recording save/discard go through Cloud Functions, which hold the Gemini key and the monthly image limit.
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { callServer } from '../server'

export type Kind = 'exterior' | 'interior' | 'landscape' | 'furniture' | 'festival' | 'presenter' | 'other'
export type Ratio = '1:1' | '4:5' | '9:16' | '16:9'
export type Size = '1K' | '2K'
export type ImageStatus = 'new' | 'saved' | 'discarded' | 'failed'

export type Source = 'ai' | 'upload' | 'design'
export interface StudioImage {
  id: string; source: Source; kind: Kind; idea: string; text: string; ratio: Ratio; size: Size; status: ImageStatus
  url: string | null; branded: boolean; costInr: number; createdAt: number
}
/** How the picture is drawn (set by the prompt builder); the server swaps "photorealistic" for it. */
export const LOOK_IDS = ['photo', 'render', 'sketch', 'watercolour', 'concept'] as const
export type Look = (typeof LOOK_IDS)[number]
export const LOOK_LABEL: Record<Look, string> = { photo: 'Real photo', render: '3D render', sketch: 'Pencil sketch', watercolour: 'Watercolour', concept: 'Architect concept art' }

export interface GenerateRequest {
  look?: Look
  kind: Kind; idea: string; ratio: Ratio; size: Size; text: string
  reference: { mimeType: string; data: string } | null
}
export interface Generated { id: string; mimeType: string; data: string; costInr: number }

export const KINDS: { id: Kind; label: string; cls: string; d: string; ideas: string[] }[] = [
  { id: 'exterior', label: 'Architecture', cls: 'from-sky-500 to-indigo-600', d: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
    ideas: ['Contemporary villa facade at dusk with warm lights and a stone wall', 'G+2 home on a 40 ft plot with vertical garden and wooden louvres'] },
  { id: 'interior', label: 'Interiors', cls: 'from-amber-400 to-orange-600', d: 'M3 18v-6a3 3 0 0 1 6 0h6a3 3 0 0 1 6 0v6M3 18h18M5 18v2m14-2v2',
    ideas: ['Living room with a teak ceiling, beige sofa and a city view', 'Modular kitchen in olive green and oak with brass handles'] },
  { id: 'landscape', label: 'Landscape', cls: 'from-emerald-400 to-teal-600', d: 'M12 21v-7m0 0c-4 0-6-3-6-6a6 6 0 0 1 12 0c0 3-2 6-6 6Z',
    ideas: ['Courtyard garden with frangipani, stone paving and a small water feature', 'Terrace garden with seating, planters and evening lights'] },
  { id: 'furniture', label: 'Furniture', cls: 'from-fuchsia-500 to-pink-600', d: 'M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 11h18v5H3zM5 16v3m14-3v3',
    ideas: ['Custom walnut dining table for eight with cane chairs', 'Floating TV unit in fluted oak with hidden lighting'] },
  { id: 'festival', label: 'Festival', cls: 'from-rose-500 to-amber-500', d: 'M12 3c2 3 2 5 0 7-2-2-2-4 0-7Zm-7 18h14M7 21v-5a5 5 0 0 1 10 0v5',
    ideas: ['Sankranti morning: kites over a courtyard home, rangoli at the entrance', 'Diwali evening: diyas along the steps of a contemporary villa'] },
  { id: 'presenter', label: 'AI presenter', cls: 'from-violet-500 to-purple-700', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
    ideas: ['A friendly Indian woman in her early 30s, smart casual linen blazer, warm smile, soft studio light', 'A calm Indian man in his late 30s, light kurta, friendly and confident, softly blurred living room behind'] },
  { id: 'other', label: 'Other', cls: 'from-stone-500 to-stone-700', d: 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6',
    ideas: ['Architect sketching on a drafting table with material samples'] },
]

export const RATIOS: { id: Ratio; label: string; use: string; w: number; h: number }[] = [
  { id: '1:1', label: 'Square', use: 'Feed post', w: 1, h: 1 },
  { id: '4:5', label: 'Portrait', use: 'Instagram feed', w: 4, h: 5 },
  { id: '9:16', label: 'Tall', use: 'Story / Reel', w: 9, h: 16 },
  { id: '16:9', label: 'Wide', use: 'Facebook / website', w: 16, h: 9 },
]

/** Rough cost shown before making an image; the server records the real one. */
export const ESTIMATE_INR: Record<Size, number> = { '1K': 6, '2K': 9 }

export const TAGLINE = 'YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!'

const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : Number(v) || 0)

export async function listImages(): Promise<StudioImage[]> {
  const db = getDb()
  if (!db) throw new Error('Firebase is not set up yet.')
  const snap = await getDocs(query(collection(db, 'marketingImages'), orderBy('createdAt', 'desc'), limit(300)))
  return snap.docs.map((d) => ({ ...(d.data() as Omit<StudioImage, 'id' | 'createdAt' | 'source'>), source: (d.get('source') as Source) ?? 'ai', id: d.id, createdAt: millis(d.get('createdAt')) }))
}

/** Adds your own photo or a designed post (already on Cloudinary) to the library. Free; no server needed. */
export async function addToLibrary(e: { source: 'upload' | 'design'; kind: Kind; idea: string; ratio: string; url: string; branded: boolean; uid: string; fromId?: string }): Promise<string> {
  const db = getDb()
  if (!db) throw new Error('Firebase is not set up yet.')
  const ref = await addDoc(collection(db, 'marketingImages'), {
    source: e.source, kind: e.kind, idea: e.idea.slice(0, 800), ratio: e.ratio, status: 'saved', url: e.url, branded: e.branded,
    costInr: 0, uid: e.uid, createdAt: serverTimestamp(), ...(e.fromId ? { fromId: e.fromId } : {}),
  })
  return ref.id
}

/** Brand details printed on designed posts. */
export const BRAND = {
  name: 'PRASHANTH REDDY DESIGN STUDIO',
  services: ['Architecture', 'Interiors', 'Landscape', 'Turnkey', 'Furniture'],
  instagram: '@reddydesignstudio',
  phone: '+91 88860 23222',
}

export const api = {
  generate: (r: GenerateRequest) => callServer<GenerateRequest, Generated>('marketingImageGenerate', r),
  decide: (id: string, decision: 'saved' | 'discarded', url?: string, branded?: boolean) =>
    callServer<unknown, { ok: boolean }>('marketingImageDecide', { id, decision, url, branded }),
}
