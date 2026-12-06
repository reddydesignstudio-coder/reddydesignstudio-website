// Lead CRM: types, labels and pure helpers (duplicate detection, mapping an enquiry to a lead).
// The server copy of these helpers is functions/src/leads.ts; keep the two in step.
import type { Enquiry } from '../../../lib/types'
import type { Attribution } from '../../../lib/attribution'

export const STATUSES = [
  { id: 'NEW', label: 'New' },
  { id: 'CONTACTED', label: 'Contacted' },
  { id: 'QUALIFIED', label: 'Qualified' },
  { id: 'SITE_VISIT_SCHEDULED', label: 'Site visit scheduled' },
  { id: 'SITE_VISIT_COMPLETED', label: 'Site visit completed' },
  { id: 'PROPOSAL_SENT', label: 'Proposal sent' },
  { id: 'NEGOTIATION', label: 'Negotiation' },
  { id: 'WON', label: 'Won' },
  { id: 'LOST', label: 'Lost' },
] as const
export type LeadStatus = (typeof STATUSES)[number]['id']
export const statusLabel = (s: string) => STATUSES.find((x) => x.id === s)?.label ?? s

export const SOURCES = [
  { id: 'website', label: 'Website' },
  { id: 'facebook', label: 'Facebook ads' },
  { id: 'instagram', label: 'Instagram ads' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'direct', label: 'Direct enquiry' },
  { id: 'referral', label: 'Referral' },
] as const
export type LeadSource = (typeof SOURCES)[number]['id']
export const sourceLabel = (s: string) => SOURCES.find((x) => x.id === s)?.label ?? s

export const TEMPERATURES = ['HOT', 'WARM', 'COLD'] as const
export type Temperature = (typeof TEMPERATURES)[number]

export interface Lead {
  id: string
  leadNumber: number
  fullName: string
  phone: string
  phoneKey: string
  email: string
  emailKey: string
  location: string
  services: string[]
  projectType: string
  plotSize: string
  constructionArea: string
  budget: string
  startDate: string
  message: string
  source: LeadSource
  campaign: string
  attribution: Partial<Attribution> | null
  enquiryId: string | null
  assignedTo: string | null
  assignedName: string
  followUpAt: number | null
  lastContactAt: number | null
  status: LeadStatus
  temperature: Temperature | null
  /** AI rating suggestion, written only by the server (Phase 5). */
  ai?: { temperature: Temperature; score: number; reasons: string[]; askNext: string[]; applied: boolean } | null
  duplicateOf: string | null
  createdAt: number
  updatedAt: number
  createdBy: string
  updatedBy: string
}

export interface Activity {
  id: string
  type: 'created' | 'status' | 'note' | 'assigned' | 'followup' | 'contacted' | 'edited' | 'duplicate' | 'ai'
  text: string
  by: string
  byName: string
  at: number
}

export const leadCode = (n: number) => `PRDS-L-${String(n).padStart(4, '0')}`

/** Last 10 digits of a phone number, so "+91 98765 43210" and "09876543210" match. */
export function phoneKey(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : digits
}

export const emailKey = (email: string) => (email || '').trim().toLowerCase()

/** The earliest existing lead with the same phone (10+ digits) or email, if any. Never merges or deletes. */
export function findDuplicate(candidate: { phoneKey: string; emailKey: string; id?: string }, leads: Pick<Lead, 'id' | 'phoneKey' | 'emailKey' | 'leadNumber'>[]): string | null {
  const match = leads
    .filter((l) => l.id !== candidate.id)
    .filter((l) => (candidate.phoneKey.length >= 10 && l.phoneKey === candidate.phoneKey) || (candidate.emailKey.includes('@') && l.emailKey === candidate.emailKey))
    .sort((a, b) => a.leadNumber - b.leadNumber)[0]
  return match ? match.id : null
}

/** Source from campaign tags: a Meta ad click or utm_source naming Facebook/Instagram. */
export function sourceFromAttribution(a: Partial<Attribution> | null | undefined): LeadSource {
  const s = `${a?.utmSource ?? ''} ${a?.utmMedium ?? ''}`.toLowerCase()
  if (s.includes('instagram') || /\big\b/.test(s)) return 'instagram'
  if (s.includes('facebook') || /\bfb\b/.test(s) || s.includes('meta') || a?.fromMetaClick) return 'facebook'
  if (s.includes('whatsapp')) return 'whatsapp'
  return 'website'
}

/** Builds the lead fields from a website enquiry (no ids, timestamps or numbers). */
export function leadFromEnquiry(e: Enquiry, attribution: Partial<Attribution> | null) {
  const area = e.area ? `${e.area} ${e.areaUnit}`.trim() : ''
  return {
    fullName: (e.fullName || 'Unknown').slice(0, 120),
    phone: e.phone ?? '',
    phoneKey: phoneKey(e.phone ?? ''),
    email: e.email ?? '',
    emailKey: emailKey(e.email ?? ''),
    location: e.location ?? '',
    services: e.services ?? [],
    projectType: e.projectType ?? '',
    plotSize: '',
    constructionArea: area.slice(0, 60),
    budget: e.budget ?? '',
    startDate: e.timeline ?? '',
    message: [e.message, e.propertyStage ? `Property stage: ${e.propertyStage}` : '', e.preferredContact ? `Prefers: ${e.preferredContact}` : ''].filter(Boolean).join('\n').slice(0, 4000),
    source: sourceFromAttribution(attribution),
    campaign: (attribution?.utmCampaign ?? '').slice(0, 150),
    attribution: attribution ?? null,
    enquiryId: e.id,
  }
}

/** Leads whose follow-up date has passed, or that are still New 24 hours after they arrived. */
export function needsAttention(l: Lead, now = Date.now()): 'overdue' | 'today' | 'uncontacted' | null {
  if (l.status === 'WON' || l.status === 'LOST') return null
  if (l.followUpAt) {
    const endOfToday = new Date(now).setHours(23, 59, 59, 999)
    if (l.followUpAt < new Date(now).setHours(0, 0, 0, 0)) return 'overdue'
    if (l.followUpAt <= endOfToday) return 'today'
  }
  if (l.status === 'NEW' && !l.lastContactAt && now - l.createdAt > 86400000) return 'uncontacted'
  return null
}
