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
import type { SocialLink } from '../lib/types'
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
import * as V2 from './starterV2'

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
const IMAGE_KEYS = ['image', 'images', 'heroImage', 'introImage', 'defaultShareImage']
const NEVER = ['id', 'visible', 'order', 'carouselAutoplay', 'seo']

type Obj = Record<string, unknown>
const svc = (v: { DEFAULT_SERVICES: { id: string }[] }, id: string): Obj => (v.DEFAULT_SERVICES.find((o) => o.id === id) ?? {}) as Obj

/** Starter text the studio has fields for, with every earlier version of it. */
function starterPairs(): [string, string, Obj, Obj[]][] {
  const site = (v: { DEFAULT_SITE: Obj }) => ({ shortIntro: v.DEFAULT_SITE.shortIntro, footerNote: v.DEFAULT_SITE.footerNote, defaultShareImage: v.DEFAULT_SITE.defaultShareImage, phone: v.DEFAULT_SITE.phone, whatsapp: v.DEFAULT_SITE.whatsapp })
  return [
    ['settings', 'site', site({ DEFAULT_SITE } as never), [site(V1 as never), site(V2 as never), { whatsapp: '917095292222' }]],
    ['content', 'home', DEFAULT_HOME as unknown as Obj, [V1.DEFAULT_HOME, V2.DEFAULT_HOME]],
    ['content', 'about', DEFAULT_ABOUT as unknown as Obj, [V1.DEFAULT_ABOUT, V2.DEFAULT_ABOUT]],
    ['content', 'furniture', DEFAULT_FURNITURE as unknown as Obj, [V1.DEFAULT_FURNITURE, V2.DEFAULT_FURNITURE]],
    ['content', 'team', DEFAULT_TEAM_PAGE as unknown as Obj, [V1.DEFAULT_TEAM_PAGE, V2.DEFAULT_TEAM_PAGE]],
    ['content', 'contact', DEFAULT_CONTACT_PAGE as unknown as Obj, [V1.DEFAULT_CONTACT_PAGE, V2.DEFAULT_CONTACT_PAGE]],
    ['content', 'privacy', DEFAULT_PRIVACY as unknown as Obj, [V1.DEFAULT_PRIVACY, V2.DEFAULT_PRIVACY]],
    ...DEFAULT_SERVICES.map((s) => ['services', s.id, s as unknown as Obj, [svc(V1, s.id), svc(V2, s.id)]] as [string, string, Obj, Obj[]]),
  ]
}

/** Studio details from the 2025 company profile, used to fill the first, still-empty contact location. */
const STUDIO_LOCATION = {
  label: 'Studio',
  address: 'Madhapur, Hyderabad, Telangana, India',
  phone: '+91 88860 23222',
  email: 'reddydesignstudio@gmail.com',
  visible: true,
}

/** Client words from the 2025 company profile. Names can be added in admin. */
const PROFILE_TESTIMONIALS = [
  'Working with Prashanth Reddy Design Studio was an absolute pleasure. They took the time to understand what we wanted and turned it into something far beyond our imagination. Every detail was handled with care, and their creative touches made our space truly special.',
  'From start to finish, Prashanth and team showed exceptional professionalism and creativity. They understood our requirements perfectly and came up with ideas that added so much value to the project. The final result went well beyond what we had hoped for.',
  'Prashanth Reddy Design Studio brought our vision to life. Their designs are beautiful, functional and perfectly tailored to our lifestyle. We couldn’t be happier.',
  'We started with only a rough idea, but Prashanth Reddy helped shape it into a design we absolutely love. The team was patient, open to suggestions, and always came back with smart solutions. Our home now truly feels like it belongs to us.',
  'Choosing Prashanth Reddy Design Studio was the best decision for our project. They didn’t just design spaces, they created a home filled with warmth, personality and timeless style. We’ll always be thankful for their dedication and vision.',
]

/**
 * Brings in newer starter content, but only where the studio has not made changes:
 * a text field is replaced only when it is empty or still exactly an earlier starter text,
 * and a photo box is filled only when it is empty. Page switches are never touched.
 */
export async function updateStarterText(): Promise<{ fields: number; docs: number }> {
  const d = db()
  let fields = 0
  let docs = 0
  const batch = writeBatch(d)
  for (const [col, id, next, prevs] of starterPairs()) {
    const snap = await getDoc(doc(d, col, id))
    if (!snap.exists()) continue
    const current = snap.data()
    const changes: Obj = {}
    for (const [key, value] of Object.entries(next)) {
      if (NEVER.includes(key)) continue
      if (IMAGE_KEYS.includes(key)) {
        if (blank(current[key]) && !blank(value)) changes[key] = value
        continue
      }
      if (same(current[key], value)) continue
      if (blank(current[key]) || prevs.some((p) => same(current[key], p[key]))) changes[key] = value
    }
    const n = Object.keys(changes).length
    if (n) {
      batch.update(doc(d, col, id), { ...clean(changes), updatedAt: serverTimestamp() })
      fields += n
      docs++
    }
  }
  // Social links, only if none has an address yet.
  const social = await getDoc(doc(d, 'settings', 'social'))
  const platforms = (social.data()?.platforms as SocialLink[] | undefined) ?? []
  if (social.exists() && platforms.every((p) => !p.url)) {
    batch.update(doc(d, 'settings', 'social'), { platforms: DEFAULT_SOCIAL, updatedAt: serverTimestamp() })
    fields += 1
    docs++
  }
  // The first contact location, if it still holds its placeholder.
  const loc = await getDoc(doc(d, 'locations', 'location-1'))
  if (loc.exists() && loc.data().label === 'Location 1 (add name)' && !loc.data().address) {
    batch.update(doc(d, 'locations', 'location-1'), { ...STUDIO_LOCATION, updatedAt: serverTimestamp() })
    fields += 5
    docs++
  }
  // Client words, only if no testimonials exist yet.
  const existing = await getDocs(collection(d, 'testimonials'))
  if (existing.empty) {
    PROFILE_TESTIMONIALS.forEach((text, i) => {
      batch.set(doc(d, 'testimonials', `client-${i + 1}`), {
        name: 'Client',
        text,
        projectId: '',
        projectTitle: '',
        date: '',
        image: null,
        visible: true,
        featured: i < 3,
        order: i + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    })
    fields += PROFILE_TESTIMONIALS.length
    docs += PROFILE_TESTIMONIALS.length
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

export async function listApplications<T>(): Promise<T[]> {
  const snap = await getDocs(query(collection(db(), 'applications'), orderBy('createdAt', 'desc')))
  return snap.docs.map((d) => normalise<T>(d.id, d.data()))
}
