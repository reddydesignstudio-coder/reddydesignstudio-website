// Meta ads: reads come straight from Firestore (written only by the server); every change goes through a
// Cloud Function, which talks to Meta and enforces the budget and approval rules.
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { callServer } from '../server'

export type Cta = 'GET_QUOTE' | 'SIGN_UP' | 'LEARN_MORE' | 'CONTACT_US' | 'APPLY_NOW'
export const CTA_LABEL: Record<Cta, string> = { GET_QUOTE: 'Get quote', SIGN_UP: 'Sign up', LEARN_MORE: 'Learn more', CONTACT_US: 'Contact us', APPLY_NOW: 'Apply now' }

export interface Area { name: string; latitude: number; longitude: number; radiusKm: number }
/** Whole countries for NRI campaigns (Indians who live abroad). Same list as the server. */
export const COUNTRIES = [
  ['US', 'United States', '🇺🇸'], ['CA', 'Canada', '🇨🇦'], ['GB', 'United Kingdom', '🇬🇧'], ['AE', 'UAE', '🇦🇪'], ['SA', 'Saudi Arabia', '🇸🇦'],
  ['QA', 'Qatar', '🇶🇦'], ['KW', 'Kuwait', '🇰🇼'], ['OM', 'Oman', '🇴🇲'], ['BH', 'Bahrain', '🇧🇭'], ['AU', 'Australia', '🇦🇺'], ['NZ', 'New Zealand', '🇳🇿'],
  ['SG', 'Singapore', '🇸🇬'], ['MY', 'Malaysia', '🇲🇾'], ['DE', 'Germany', '🇩🇪'], ['IE', 'Ireland', '🇮🇪'], ['NL', 'Netherlands', '🇳🇱'],
] as const
export type Country = (typeof COUNTRIES)[number][0]
export type TargetKind = 'behaviors' | 'interests' | 'locales'
export interface Target { kind: TargetKind; id: string; name: string }
export interface TargetOption extends Target { size: number | null; path: string | null }
export const TARGET_LABEL: Record<TargetKind, string> = { behaviors: 'Behaviour', interests: 'Interest', locales: 'Language' }
/** Quick searches for NRI campaigns: what to type into Meta's search for each kind. */
export const NRI_SUGGESTIONS: { kind: TargetKind; q: string; label: string }[] = [
  { kind: 'behaviors', q: 'lived in india', label: 'Lived in India (NRIs)' },
  { kind: 'locales', q: 'telugu', label: 'Speaks Telugu' },
  { kind: 'interests', q: 'hyderabad', label: 'Interested in Hyderabad' },
  { kind: 'interests', q: 'real estate', label: 'Interested in real estate' },
]

export interface Creative { name: string; imageHash: string; imageUrl: string; videoId?: string; videoUrl?: string; primaryText: string; headline: string; description: string; cta: Cta }
export type Destination = 'form' | 'whatsapp'
export const WA_DEFAULT_GREETING = 'Hi! Thanks for contacting Prashanth Reddy Design Studio. Tell us your plot size and area, and our architect will reply soon.'
export const WA_DEFAULT_PREFILL = "Hi, I'd like to discuss my house plan"
export interface Spec {
  name: string
  /** Older drafts have no geo: they target areas around Hyderabad. */
  geo?: 'areas' | 'countries'
  areas: Area[]
  countries?: Country[]
  targets?: Target[]
  ageMin: number
  ageMax: number
  facebook: boolean
  instagram: boolean
  budgetInr: number
  startAt: number
  endAt: number
  creatives: Creative[]
  /** Older drafts have no destination: they are form campaigns. */
  destination?: Destination
  leadFormId: string
  leadFormName: string
  waGreeting?: string
  waPrefill?: string
}
export interface Stats { spendInr: number; impressions: number; reach: number; clicks: number; leads: number; chats?: number; costPerLeadInr: number | null }
export type State = 'DRAFT' | 'READY' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'

export interface Campaign {
  id: string
  name: string
  state: State
  external: boolean
  spec?: Spec
  problems?: string[]
  meta?: { campaignId?: string | null; status?: string; effectiveStatus?: string; budgetInr?: number | null; syncedAt?: number }
  insights?: Stats | null
  startAt?: number | null
  endAt?: number | null
  pausedReason?: string | null
  lastError?: string | null
  approvedAt?: number
  updatedAt?: number
}

export interface Summary { month: string; monthStats: Stats; capInr: number; committedInr: number; liveCount: number; syncedAt: number }
export interface LeadForm { id: string; name: string; status: string; leads: number; createdAt: number | null }

function db() {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}
const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : (v as number | undefined))

export async function listCampaigns(): Promise<Campaign[]> {
  const snap = await getDocs(collection(db(), 'marketingCampaigns'))
  return snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    return { ...(x as unknown as Campaign), id: d.id, external: Boolean(x.external), updatedAt: millis(x.updatedAt) }
  }).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
}

export async function getCampaign(id: string): Promise<Campaign | null> {
  const s = await getDoc(doc(db(), 'marketingCampaigns', id))
  return s.exists() ? { ...(s.data() as Campaign), id: s.id, external: Boolean(s.get('external')) } : null
}

export async function getSummary(): Promise<Summary | null> {
  const s = await getDoc(doc(db(), 'marketingMetaState', 'summary'))
  return s.exists() ? (s.data() as Summary) : null
}

export async function pendingApprovals(): Promise<number> {
  const s = await getDocs(query(collection(db(), 'marketingApprovals'), where('kind', '==', 'ad_activation'), where('status', '==', 'pending')))
  return s.size
}

export async function getMetaIds(): Promise<{ adAccountId: string; pageId: string; instagramUserId: string } | null> {
  const s = await getDoc(doc(db(), 'marketingSettings', 'meta'))
  return s.exists() ? (s.data() as { adAccountId: string; pageId: string; instagramUserId: string }) : null
}

export const api = {
  sync: () => callServer<void, Summary & { guard: string; paused: number; campaigns: number }>('marketingMetaSync'),
  test: () => callServer<void, { ok: boolean; checks: { label: string; ok: boolean; detail: string }[] }>('marketingMetaTest'),
  saveSettings: (v: { adAccountId: string; pageId: string; instagramUserId: string }) => callServer('marketingMetaSaveSettings', v),
  saveDraft: (id: string | null, spec: Spec) => callServer<{ id?: string; spec: Spec }, { id: string; problems: string[] }>('marketingMetaSaveDraft', { id: id ?? undefined, spec }),
  push: (id: string) => callServer<{ id: string }, { ok: boolean; ads: number }>('marketingMetaPush', { id }),
  approve: (id: string, confirmBudgetInr: number) => callServer<{ id: string; confirmBudgetInr: number }, { ok: boolean; remainingInr: number }>('marketingMetaApprove', { id, confirmBudgetInr }),
  pause: (id: string) => callServer('marketingMetaPause', { id }),
  archive: (id: string) => callServer('marketingMetaArchive', { id }),
  duplicate: (id: string) => callServer<{ id: string }, { id: string }>('marketingMetaDuplicate', { id }),
  upload: (fileName: string, base64: string) => callServer<{ fileName: string; base64: string }, { hash: string; url: string }>('marketingMetaUploadImage', { fileName, base64 }),
  uploadVideo: (url: string) => callServer<{ url: string }, { videoId: string; ready: boolean; thumbnailUrl: string }>('marketingMetaUploadVideo', { url }),
  forms: (create = false) => callServer<{ create: boolean }, { forms: LeadForm[] }>('marketingMetaLeadForms', { create }),
  preview: (args: { id?: string; spec?: Spec; index: number; format: string }) => callServer<typeof args, { src: string }>('marketingMetaPreview', args),
  targetSearch: (kind: TargetKind, q: string) => callServer<{ kind: TargetKind; q: string }, { options: TargetOption[] }>('marketingMetaTargeting', { kind, q }),
  reach: (spec: Spec) => callServer<{ action: 'reach'; spec: Spec }, { lower: number | null; upper: number | null }>('marketingMetaTargeting', { action: 'reach', spec }),
  leadsNow: () => callServer<void, { added: number; forms: number }>('marketingMetaLeadsNow'),
}

/** Short "where" line for lists and the review step. */
export function whereText(s: Spec, short = false): string {
  if (s.geo === 'countries') return (s.countries ?? []).map((c) => COUNTRIES.find((x) => x[0] === c)?.[1] ?? c).join(', ') || '—'
  return s.areas.map((a) => (short ? a.name.split(' ·')[0] : `${a.name} (${a.radiusKm} km)`)).join(', ') || '—'
}

/** Areas to choose from (centre and a sensible radius). Radius can be changed per campaign. */
export const AREA_PRESETS: Area[] = [
  { name: 'Hyderabad city', latitude: 17.385, longitude: 78.4867, radiusKm: 30 },
  { name: 'Gachibowli · Kokapet · Financial District', latitude: 17.4239, longitude: 78.3376, radiusKm: 10 },
  { name: 'Jubilee Hills · Banjara Hills', latitude: 17.4239, longitude: 78.4304, radiusKm: 6 },
  { name: 'Kondapur · Madhapur · Hitech City', latitude: 17.4575, longitude: 78.3755, radiusKm: 6 },
  { name: 'Secunderabad · Kompally', latitude: 17.5, longitude: 78.49, radiusKm: 10 },
  { name: 'Shamshabad · Tukkuguda', latitude: 17.24, longitude: 78.43, radiusKm: 10 },
  { name: 'Tellapur · Kollur · Patancheru', latitude: 17.47, longitude: 78.28, radiusKm: 8 },
]

export const BRIEF_COPY = `Planning to build your dream villa in Hyderabad?

Your home deserves more than just a beautiful elevation. It deserves thoughtful architecture, intelligent planning and exceptional detailing.

At Prashanth Reddy Design Studio, we transform your vision into extraordinary living spaces.

Architectural Design | Luxury Interiors | Turnkey Construction | Landscaping.

YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!

Enquire today for a design consultation.`

/** The first campaign from the brief, ready to edit. */
export function starterSpec(now = new Date()): Spec {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0).getTime()
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 31, 23, 59, 0).getTime()
  const creative = (name: string): Creative => ({ name, imageHash: '', imageUrl: '', primaryText: BRIEF_COPY, headline: 'Design your dream villa', description: 'Architecture · Interiors · Turnkey', cta: 'GET_QUOTE' })
  return {
    name: 'PRDS – Luxury Villa Architecture – Hyderabad',
    areas: [AREA_PRESETS[0]],
    ageMin: 30,
    ageMax: 60,
    facebook: true,
    instagram: true,
    budgetInr: 2000,
    startAt: start,
    endAt: end,
    creatives: [creative('Luxury villa elevation'), creative('Sketch to completed villa')],
    leadFormId: '',
    leadFormName: '',
  }
}

export function fileToBase64(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ''))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(f)
  })
}
