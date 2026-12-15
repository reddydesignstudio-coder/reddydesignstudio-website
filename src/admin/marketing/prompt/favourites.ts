// Saved prompt-builder answers ("favourites"), shared by the whole team across devices.
// Stored in Firestore marketingPromptFavourites; free (no server, no AI call).
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { START, type Recipe, type Target } from './options'

export interface Favourite { id: string; name: string; target: Target; recipe: Recipe }

const COL = 'marketingPromptFavourites'
const db = () => {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}

/** Keeps only known keys with the right types, so an old or odd document never breaks the builder. */
export function toRecipe(x: unknown): Recipe {
  const o = (x ?? {}) as Record<string, unknown>
  const out = { ...START } as Record<string, unknown>
  for (const [k, v] of Object.entries(START)) {
    const got = o[k]
    if (Array.isArray(v)) out[k] = Array.isArray(got) ? got.filter((g) => typeof g === 'string').slice(0, 8) : v
    else if (typeof got === 'string') out[k] = got.slice(0, k === 'extra' ? 200 : k === 'paletteText' ? 80 : 40)
  }
  if (!['image', 'clip'].includes(out.target as string)) out.target = 'image'
  if (!['interior', 'exterior', 'landscape', 'commercial', 'furniture'].includes(out.space as string)) out.space = 'interior'
  return out as unknown as Recipe
}

export async function listFavourites(): Promise<Favourite[]> {
  const snap = await getDocs(query(collection(db(), COL), orderBy('createdAt', 'desc'), limit(60)))
  return snap.docs.map((d) => {
    const recipe = toRecipe(d.get('recipe'))
    return { id: d.id, name: String(d.get('name') ?? 'Favourite'), target: recipe.target, recipe }
  })
}

export async function saveFavourite(name: string, recipe: Recipe, uid: string): Promise<string> {
  // The shape is chosen per post, so it is not part of a saved favourite (the database rules list the saved keys).
  const { format: _format, ...clean } = toRecipe(recipe)
  void _format
  const ref = await addDoc(collection(db(), COL), { name: name.trim().slice(0, 40), target: clean.target, recipe: clean, uid, createdAt: serverTimestamp() })
  return ref.id
}

export async function deleteFavourite(id: string): Promise<void> {
  await deleteDoc(doc(db(), COL, id))
}
