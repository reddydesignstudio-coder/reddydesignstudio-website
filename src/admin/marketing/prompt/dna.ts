// PRDS DNA: the studio's signature design traits (look, materials, colours, signature elements, what never to show).
// Edited by the team in Admin → PRDS DNA, stored in Firestore marketingSettings/dna, and added to every image or clip
// prompt the guided builder writes, so AI pictures look like PRDS work. Free: plain text, no AI call.
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'

/** Keep the default-on points few and short: image prompts are limited to 800 letters inside the app.
 *  look = every picture; inside = interiors, commercial, furniture; outside = exteriors and landscape; avoid = keep out. */
export type DnaGroup = 'look' | 'inside' | 'outside' | 'avoid'
export interface DnaPoint { id: string; group: DnaGroup; text: string; /** Added by default; the rest are one tap away in the builder. */ on: boolean }
export interface Dna { points: DnaPoint[] }

export const DNA_GROUPS: { id: DnaGroup; label: string; help: string; grad: string; soft: string; chip: string; example: string }[] = [
  { id: 'look', label: 'Our signature look', help: 'Goes into every picture: interiors, exteriors, gardens and furniture.', grad: 'from-cyan-500 to-sky-600', soft: 'bg-cyan-50 ring-cyan-200 text-cyan-950', chip: 'bg-cyan-600 text-white', example: 'e.g. clean contemporary lines with a warm Indian soul' },
  { id: 'inside', label: 'Interiors', help: 'Colours, materials and signature elements inside homes, offices and furniture shots.', grad: 'from-amber-400 to-orange-500', soft: 'bg-amber-50 ring-amber-200 text-amber-950', chip: 'bg-amber-500 text-white', example: 'e.g. fluted walnut panelling behind the TV' },
  { id: 'outside', label: 'Exteriors & landscape', help: 'Elevations, villas, gardens and terraces.', grad: 'from-emerald-500 to-teal-600', soft: 'bg-emerald-50 ring-emerald-200 text-emerald-950', chip: 'bg-emerald-600 text-white', example: 'e.g. vertical wooden louvres on the balcony' },
  { id: 'avoid', label: 'Never in a PRDS picture', help: 'Added to "keep out" in every prompt.', grad: 'from-rose-500 to-red-600', soft: 'bg-rose-50 ring-rose-200 text-rose-950', chip: 'bg-rose-600 text-white', example: 'e.g. gaudy colours' },
]

/** Draft written from the website (About, Services, the home page photos). The team edits it in Admin → PRDS DNA. */
const p = (group: DnaGroup, text: string, on = true): DnaPoint => ({ id: `${group}-${text.slice(0, 24).replace(/\W+/g, '-')}`, group, text, on })
export const DEFAULT_DNA: Dna = {
  points: [
    p('look', 'clean contemporary lines with a warm Indian soul'),
    p('look', 'timeless and personal, never trendy or showy', false),
    p('look', 'calm, uncluttered spaces filled with daylight', false),
    p('inside', 'walnut, marble and brushed brass'),
    p('inside', 'one curated Indian craft piece as the focal point'),
    p('inside', 'warm neutrals of ivory, beige and walnut with soft gold', false),
    p('inside', 'layered warm cove and pendant lighting', false),
    p('inside', 'flush, handle-less built-in joinery', false),
    p('inside', 'large glazing with views of greenery', false),
    p('outside', 'beige natural stone, wood screens and glass balconies'),
    p('outside', 'deep horizontal shading overhangs'),
    p('outside', 'lush tropical landscaping', false),
    p('outside', 'warm facade lighting at dusk', false),
    p('avoid', 'gaudy colours'),
    p('avoid', 'glossy plastic finishes'),
    p('avoid', 'over-ornamentation', false),
  ],
}

export const MAX_POINTS = 30
export const MAX_TEXT = 90

/** Keeps only well-formed points, so an odd document never breaks the builder. */
export function toDna(x: unknown): Dna {
  const list = Array.isArray((x as Dna | null)?.points) ? (x as Dna).points : null
  if (!list) return DEFAULT_DNA
  const groups = DNA_GROUPS.map((g) => g.id)
  const points = list
    .filter((q) => q && typeof q.text === 'string' && q.text.trim() && groups.includes(q.group))
    .slice(0, MAX_POINTS)
    .map((q, i) => ({ id: typeof q.id === 'string' && q.id ? q.id.slice(0, 40) : `p${i}`, group: q.group, text: q.text.trim().slice(0, MAX_TEXT), on: q.on !== false }))
  return { points }
}

/** The points that fit this kind of space, in the order the prompt uses them. */
export function pointsFor(dna: Dna, space: string): DnaPoint[] {
  const outside = space === 'exterior' || space === 'landscape'
  return dna.points.filter((q) => q.group === 'look' || q.group === 'avoid' || q.group === (outside ? 'outside' : 'inside'))
}

/** What the builder adds for one picture: the chosen points split into "signature" words and "keep out" words. */
export interface DnaUse { style: string[]; avoid: string[] }
export const NO_DNA: DnaUse = { style: [], avoid: [] }
export function dnaUse(dna: Dna, space: string, picked: Set<string>): DnaUse {
  const list = pointsFor(dna, space).filter((q) => picked.has(q.id))
  return { style: list.filter((q) => q.group !== 'avoid').map((q) => q.text), avoid: list.filter((q) => q.group === 'avoid').map((q) => q.text) }
}

const db = () => {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}

/** Saved DNA, or the website draft until the team saves its own. `saved` says which. */
export async function loadDna(): Promise<{ dna: Dna; saved: boolean }> {
  const snap = await getDoc(doc(db(), 'marketingSettings', 'dna'))
  return snap.exists() ? { dna: toDna(snap.data()), saved: true } : { dna: DEFAULT_DNA, saved: false }
}

export async function saveDna(dna: Dna, uid: string): Promise<void> {
  const clean = toDna(dna)
  await setDoc(doc(db(), 'marketingSettings', 'dna'), { points: clean.points, updatedAt: serverTimestamp(), updatedBy: uid })
}
