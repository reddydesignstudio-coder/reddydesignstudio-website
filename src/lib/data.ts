// Reading public website content from Firestore.
// Every query here only asks for content the security rules allow the public to read,
// so drafts, hidden items and enquiries never leave the database for visitors.
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  Timestamp,
  type DocumentData,
} from 'firebase/firestore/lite'
import { getDb, firebaseConfigured } from './firebase'
import type { Attribution } from './attribution'
import {
  DEFAULT_PAGES,
  DEFAULT_SERVICES,
  DEFAULT_SITE,
  DEFAULT_SOCIAL,
} from './defaults'
import type {
  ContactLocation,
  Application,
  Enquiry,
  PageVisibility,
  Project,
  Service,
  SiteSettings,
  SocialLink,
  TeamMember,
  Testimonial,
} from './types'

/** Converts Firestore timestamps to plain numbers so data is easy to use. */
export function normalise<T>(id: string, data: DocumentData): T {
  const out: Record<string, unknown> = { id }
  for (const [k, v] of Object.entries(data)) {
    out[k] = v instanceof Timestamp ? v.toMillis() : v
  }
  return out as T
}

/** Fills in any field the studio has not saved yet with the starter value. */
export function withDefaults<T extends object>(data: Partial<T> | null | undefined, defaults: T): T {
  const out = { ...defaults } as Record<string, unknown>
  if (data) {
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && v !== null) out[k] = v
    }
  }
  return out as T
}

const cache = new Map<string, Promise<unknown>>()

function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) {
    const p = fn().catch((e) => {
      cache.delete(key)
      throw e
    })
    cache.set(key, p)
  }
  return cache.get(key) as Promise<T>
}

/** Called after the admin saves, so the public pages show the new content. */
export function clearPublicCache() {
  cache.clear()
}

function isDenied(e: unknown) {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'permission-denied'
}

export interface SiteBundle {
  site: SiteSettings
  pages: PageVisibility
  social: SocialLink[]
  /** False until the admin installs starter content. Until then, starter content is shown. */
  isSetUp: boolean
}

export function fetchSiteBundle(): Promise<SiteBundle> {
  return cached('site', async () => {
    const db = getDb()
    if (!db) return { site: DEFAULT_SITE, pages: DEFAULT_PAGES, social: DEFAULT_SOCIAL, isSetUp: false }
    const [siteSnap, pagesSnap, socialSnap] = await Promise.all([
      getDoc(doc(db, 'settings', 'site')),
      getDoc(doc(db, 'settings', 'pages')),
      getDoc(doc(db, 'settings', 'social')),
    ])
    const siteData = siteSnap.data() as Partial<SiteSettings> | undefined
    const site = withDefaults(siteData, DEFAULT_SITE)
    site.seo = { ...DEFAULT_SITE.seo, ...(siteData?.seo ?? {}) }
    const pages = { ...DEFAULT_PAGES, ...((pagesSnap.data()?.visible as Partial<PageVisibility>) ?? {}) }
    const savedSocial = (socialSnap.data()?.platforms as SocialLink[] | undefined) ?? null
    return { site, pages, social: savedSocial ?? DEFAULT_SOCIAL, isSetUp: siteSnap.exists() }
  })
}

/** Reads one page's editable text. Returns null when the page is switched off (and you are not an admin). */
export function fetchContent<T extends object>(key: string, defaults: T, isSetUp: boolean): Promise<T | null> {
  return cached(`content:${key}:${isSetUp}`, async () => {
    const db = getDb()
    if (!db || !isSetUp) return defaults
    try {
      const snap = await getDoc(doc(db, 'content', key))
      return withDefaults(snap.data() as Partial<T> | undefined, defaults)
    } catch (e) {
      if (isDenied(e)) return null
      throw e
    }
  })
}

const byOrder = <T extends { order?: number }>(a: T, b: T) => (a.order ?? 0) - (b.order ?? 0)

async function publicList<T>(name: string, field: string, value: unknown): Promise<T[]> {
  const db = getDb()
  if (!db) return []
  try {
    const snap = await getDocs(query(collection(db, name), where(field, '==', value)))
    return snap.docs.map((d) => normalise<T>(d.id, d.data()))
  } catch (e) {
    // The rules deny the whole query when the related page is switched off.
    if (isDenied(e)) return []
    throw e
  }
}

export function fetchPublishedProjects(): Promise<Project[]> {
  return cached('projects', async () => {
    const list = await publicList<Project>('projects', 'status', 'published')
    return list.sort((a, b) => byOrder(a, b) || (b.createdAt ?? 0) - (a.createdAt ?? 0))
  })
}

/** Reads one project. Admins can also see drafts here, which is how project preview works. */
export async function fetchProject(slug: string): Promise<Project | null> {
  const db = getDb()
  if (!db) return null
  try {
    const snap = await getDoc(doc(db, 'projects', slug))
    return snap.exists() ? normalise<Project>(snap.id, snap.data()) : null
  } catch (e) {
    if (isDenied(e)) return null
    throw e
  }
}

export function fetchServices(isSetUp: boolean): Promise<Service[]> {
  return cached(`services:${isSetUp}`, async () => {
    if (!firebaseConfigured || !isSetUp) return DEFAULT_SERVICES
    const list = await publicList<Service>('services', 'visible', true)
    return list.sort(byOrder)
  })
}

export async function fetchService(id: string, isSetUp: boolean): Promise<Service | null> {
  const list = await fetchServices(isSetUp)
  const found = list.find((s) => s.id === id)
  if (found) return found
  // Admins can preview a hidden service.
  const db = getDb()
  if (!db || !isSetUp) return null
  try {
    const snap = await getDoc(doc(db, 'services', id))
    return snap.exists() ? normalise<Service>(snap.id, snap.data()) : null
  } catch {
    return null
  }
}

export function fetchTeam(): Promise<TeamMember[]> {
  return cached('team', async () => (await publicList<TeamMember>('team', 'visible', true)).sort(byOrder))
}

export function fetchTestimonials(): Promise<Testimonial[]> {
  return cached('testimonials', async () =>
    (await publicList<Testimonial>('testimonials', 'visible', true)).sort(byOrder),
  )
}

export function fetchLocations(): Promise<ContactLocation[]> {
  return cached('locations', async () =>
    (await publicList<ContactLocation>('locations', 'visible', true)).sort(byOrder),
  )
}

export type EnquiryInput = Omit<Enquiry, 'id' | 'status' | 'createdAt' | 'adminNotes'>

export async function submitEnquiry(input: EnquiryInput, attribution?: Attribution | null): Promise<void> {
  const db = getDb()
  if (!db) throw new Error('The enquiry form is not connected yet. Please try again later.')
  const ref = await addDoc(collection(db, 'enquiries'), {
    ...input,
    status: 'new',
    createdAt: serverTimestamp(),
  })
  void import('./ga').then((m) => m.gaEnquirySent()).catch(() => {})
  // Where the visitor came from is saved separately, so the enquiry itself never depends on it.
  if (attribution) {
    try {
      await setDoc(doc(db, 'enquiryAttribution', ref.id), { ...attribution, createdAt: serverTimestamp() })
    } catch {
      /* optional: the enquiry is already saved */
    }
  }
}

export type ApplicationInput = Omit<Application, 'id' | 'status' | 'createdAt' | 'adminNotes'>

export async function submitApplication(input: ApplicationInput): Promise<void> {
  const db = getDb()
  if (!db) throw new Error('The application form is not connected yet. Please try again later.')
  await addDoc(collection(db, 'applications'), {
    ...input,
    status: 'new',
    createdAt: serverTimestamp(),
  })
}
