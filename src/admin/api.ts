// Admin-only reads and writes. Firestore security rules reject all of these
// unless the signed-in Google account is listed in the "admins" collection.
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore/lite'
import { getDb } from '../lib/firebase'
import { clearPublicCache, normalise } from '../lib/data'
import {
  DEFAULT_ABOUT,
  DEFAULT_CONTACT_PAGE,
  DEFAULT_FURNITURE,
  DEFAULT_HOME,
  DEFAULT_PAGES,
  DEFAULT_PRIVACY,
  DEFAULT_SERVICES,
  DEFAULT_SITE,
  DEFAULT_SOCIAL,
  DEFAULT_TEAM_PAGE,
} from '../lib/defaults'
import * as V1 from './starterV1'

function db() {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}

/** Firestore does not accept "undefined" values, so they are removed before saving. */
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_k, v) => (v === undefined ? null : v)))
}

export async function listAll<T>(col: string): Promise<T[]> {
  const snap = await getDocs(collection(db(), col))
  return snap.docs.map((d) => normalise<T>(d.id, d.data()))
}

export async function getOne<T>(col: string, id: string): Promise<T | null> {
  const snap = await getDoc(doc(db(), col, id))
  return snap.exists() ? normalise<T>(snap.id, snap.data()) : null
}

export async function exists(col: string, id: string): Promise<boolean> {
  return (await getDoc(doc(db(), col, id))).exists()
}

export async function saveOne(col: string, id: string, data: Record<string, unknown>, isNew = false): Promise<void> {
  const rest = { ...data }
  delete rest.id
  delete rest.createdAt
  delete rest.updatedAt
  const payload: Record<string, unknown> = { ...clean(rest), updatedAt: serverTimestamp() }
  if (isNew) payload.createdAt = serverTimestamp()
  await setDoc(doc(db(), col, id), payload, { merge: !isNew })
  clearPublicCache()
}

export async function patchOne(col: string, id: string, data: Record<string, unknown>): Promise<void> {
  await updateDoc(doc(db(), col, id), { ...clean(data), updatedAt: serverTimestamp() })
  clearPublicCache()
}

export async function deleteOne(col: string, id: string): Promise<void> {
  await deleteDoc(doc(db(), col, id))
  clearPublicCache()
}

/** Changing a project's web address moves it to a new document id. */
export async function moveDoc(col: string, fromId: string, toId: string, data: Record<string, unknown>): Promise<void> {
  const batch = writeBatch(db())
  const rest = { ...data }
  delete rest.id
  delete rest.updatedAt
  const created = rest.createdAt
  delete rest.createdAt
  batch.set(doc(db(), col, toId), {
    ...clean(rest),
    createdAt: typeof created === 'number' ? new Date(created) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.delete(doc(db(), col, fromId))
  await batch.commit()
  clearPublicCache()
}

export async function listEnquiries<T>(): Promise<T[]> {
  const snap = await getDocs(query(collection(db(), 'enquiries'), orderBy('createdAt', 'desc')))
  return snap.docs.map((d) => normalise<T>(d.id, d.data()))
}

/** Copies the starter text into Firestore so it can be edited. Never overwrites saved content. */
export async function installStarterContent(): Promise<number> {
  const d = db()
  const items: [string, string, Record<string, unknown>][] = [
    ['settings', 'site', { ...DEFAULT_SITE }],
    ['settings', 'pages', { visible: DEFAULT_PAGES }],
    ['settings', 'social', { platforms: DEFAULT_SOCIAL }],
    ['content', 'home', { ...DEFAULT_HOME }],
    ['content', 'about', { ...DEFAULT_ABOUT }],
    ['content', 'furniture', { ...DEFAULT_FURNITURE }],
    ['content', 'team', { ...DEFAULT_TEAM_PAGE }],
    ['content', 'contact', { ...DEFAULT_CONTACT_PAGE }],
    ['content', 'privacy', { ...DEFAULT_PRIVACY }],
    ...DEFAULT_SERVICES.map((s) => ['services', s.id, { ...s }] as [string, string, Record<string, unknown>]),
    [
      'locations',
      'location-1',
      { label: 'Location 1 (add name)', address: '', phone: '', email: '', mapUrl: '', lat: null, lng: null, visible: false, order: 1 },
    ],
    [
      'locations',
      'location-2',
      { label: 'Location 2 (add name)', address: '', phone: '', email: '', mapUrl: '', lat: null, lng: null, visible: false, order: 2 },
    ],
  ]
  let written = 0
  const batch = writeBatch(d)
  for (const [col, id, data] of items) {
    const snap = await getDoc(doc(d, col, id))
    if (snap.exists()) continue
    const rest = { ...data }
    delete rest.id
    batch.set(doc(d, col, id), { ...clean(rest), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    written++
  }
  if (written) await batch.commit()
  clearPublicCache()
  return written
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const blank = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)

/**
 * Brings in newer starter text, but only into fields the studio has not edited:
 * a field is replaced only when it is empty or still exactly the original starter text.
 * Photos, page switches and anything the studio has written are never touched.
 */
export async function updateStarterText(): Promise<{ fields: number; docs: number }> {
  const d = db()
  const pairs: [string, string, object, object][] = [
    ['settings', 'site', { shortIntro: DEFAULT_SITE.shortIntro }, { shortIntro: V1.DEFAULT_SITE.shortIntro }],
    ['content', 'home', DEFAULT_HOME, V1.DEFAULT_HOME],
    ['content', 'about', DEFAULT_ABOUT, V1.DEFAULT_ABOUT],
    ['content', 'furniture', DEFAULT_FURNITURE, V1.DEFAULT_FURNITURE],
    ['content', 'team', DEFAULT_TEAM_PAGE, V1.DEFAULT_TEAM_PAGE],
    ['content', 'contact', DEFAULT_CONTACT_PAGE, V1.DEFAULT_CONTACT_PAGE],
    ['content', 'privacy', DEFAULT_PRIVACY, V1.DEFAULT_PRIVACY],
    ...DEFAULT_SERVICES.map((s) => ['services', s.id, s, V1.DEFAULT_SERVICES.find((o) => o.id === s.id) ?? {}] as [string, string, object, object]),
  ]
  let fields = 0
  let docs = 0
  const batch = writeBatch(d)
  for (const [col, id, next, prev] of pairs) {
    const snap = await getDoc(doc(d, col, id))
    if (!snap.exists()) continue
    const current = snap.data()
    const changes: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(next)) {
      if (['id', 'image', 'images', 'heroImage', 'introImage', 'visible', 'order', 'carouselAutoplay'].includes(key)) continue
      const old = (prev as Record<string, unknown>)[key]
      if (same(value, old)) continue
      if (blank(current[key]) || same(current[key], old)) changes[key] = value
    }
    const n = Object.keys(changes).length
    if (n) {
      batch.update(doc(d, col, id), { ...clean(changes), updatedAt: serverTimestamp() })
      fields += n
      docs++
    }
  }
  if (docs) await batch.commit()
  clearPublicCache()
  return { fields, docs }
}

const BACKUP_COLLECTIONS = ['settings', 'content', 'projects', 'services', 'team', 'testimonials', 'locations', 'enquiries']

/** Downloads every collection as one JSON file, for safekeeping. */
export async function exportBackup(): Promise<Blob> {
  const out: Record<string, unknown[]> = {}
  for (const col of BACKUP_COLLECTIONS) out[col] = await listAll(col)
  return new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data: out }, null, 2)], { type: 'application/json' })
}
