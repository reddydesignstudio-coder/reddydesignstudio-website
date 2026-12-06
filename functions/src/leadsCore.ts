// Pure Lead CRM helpers for the server. The browser copy is src/admin/marketing/leads/model.ts; keep the two in step.

export type LeadSource = 'website' | 'facebook' | 'instagram' | 'whatsapp' | 'direct' | 'referral'

export interface AttributionData {
  landingPage?: string
  referrer?: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
  utmTerm?: string
  fromMetaClick?: boolean
  fromGoogleClick?: boolean
  firstSeenAt?: number
  sourcePage?: string
}

export const ATTRIBUTION_KEYS: (keyof AttributionData)[] = [
  'landingPage', 'referrer', 'utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm', 'fromMetaClick', 'fromGoogleClick', 'firstSeenAt', 'sourcePage',
]

/** Keeps only the known attribution fields (drops createdAt and anything unexpected). */
export function cleanAttribution(d: Record<string, unknown> | undefined | null): AttributionData | null {
  if (!d) return null
  const out: Record<string, unknown> = {}
  for (const k of ATTRIBUTION_KEYS) if (d[k] !== undefined) out[k] = d[k]
  return out as AttributionData
}

export const leadCode = (n: number) => `PRDS-L-${String(n).padStart(4, '0')}`

export function phoneKey(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : digits
}

export const emailKey = (email: string) => (email || '').trim().toLowerCase()

export function sourceFromAttribution(a: AttributionData | null | undefined): LeadSource {
  const s = `${a?.utmSource ?? ''} ${a?.utmMedium ?? ''}`.toLowerCase()
  if (s.includes('instagram') || /\big\b/.test(s)) return 'instagram'
  if (s.includes('facebook') || /\bfb\b/.test(s) || s.includes('meta') || a?.fromMetaClick) return 'facebook'
  if (s.includes('whatsapp')) return 'whatsapp'
  return 'website'
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v : '').slice(0, max)

/** Lead fields from a website enquiry document (no ids, numbers or timestamps). */
export function leadFromEnquiry(id: string, e: Record<string, unknown>, attribution: AttributionData | null) {
  const area = e.area ? `${str(e.area, 40)} ${str(e.areaUnit, 20)}`.trim() : ''
  const services = Array.isArray(e.services) ? e.services.filter((s): s is string => typeof s === 'string').slice(0, 20) : []
  return {
    fullName: str(e.fullName, 120) || 'Unknown',
    phone: str(e.phone, 40),
    phoneKey: phoneKey(str(e.phone, 40)),
    email: str(e.email, 200),
    emailKey: emailKey(str(e.email, 200)),
    location: str(e.location, 200),
    services,
    projectType: str(e.projectType, 120),
    plotSize: '',
    constructionArea: area.slice(0, 60),
    budget: str(e.budget, 120),
    startDate: str(e.timeline, 60),
    message: [str(e.message, 4000), e.propertyStage ? `Property stage: ${str(e.propertyStage, 100)}` : '', e.preferredContact ? `Prefers: ${str(e.preferredContact, 40)}` : '']
      .filter(Boolean).join('\n').slice(0, 4000),
    source: sourceFromAttribution(attribution),
    campaign: (attribution?.utmCampaign ?? '').slice(0, 150),
    attribution,
    enquiryId: id,
  }
}

const IST_OFFSET = 330 * 60000

/** "2026-12-06" for the given moment, in India time. */
export const istDay = (ms: number) => new Date(ms + IST_OFFSET).toISOString().slice(0, 10)

/** The last millisecond of the India-time day containing `ms`. */
export function endOfIstDay(ms: number): number {
  const d = new Date(ms + IST_OFFSET)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999) - IST_OFFSET
}

export type Reminder = { kind: 'followup' | 'uncontacted'; leadId: string; text: string }

/** Which reminders a lead needs today. Closed (Won or Lost) leads never get reminders. */
export function remindersFor(
  id: string,
  l: { fullName?: string; status?: string; followUpAt?: number | null; lastContactAt?: number | null; createdAtMs: number },
  now: number,
): Reminder[] {
  if (l.status === 'WON' || l.status === 'LOST') return []
  const out: Reminder[] = []
  const name = l.fullName || id
  if (typeof l.followUpAt === 'number' && l.followUpAt <= endOfIstDay(now)) {
    out.push({ kind: 'followup', leadId: id, text: `Follow-up ${l.followUpAt < endOfIstDay(now) - 86400000 ? 'overdue' : 'due today'}: ${name} (${id}).` })
  }
  if (l.status === 'NEW' && !l.lastContactAt && now - l.createdAtMs > 86400000) {
    out.push({ kind: 'uncontacted', leadId: id, text: `Not contacted for more than 24 hours: ${name} (${id}).` })
  }
  return out
}
