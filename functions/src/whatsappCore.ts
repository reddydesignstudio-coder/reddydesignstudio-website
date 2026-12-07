// Phase 9: WhatsApp manager — pure helpers (no network, no database), tested in whatsappCore.test.ts.
// Official WhatsApp Business Platform (Cloud API) through the same Meta Graph API and system user as the ads.
import { createHmac, timingSafeEqual } from 'node:crypto'

/** Meta charges per delivered template message, by category. Free: replies inside 24 hours, and utility templates inside that window. */
export const PRICE_DEFAULTS = { marketing: 1.1, utility: 0.25 }
export type Category = 'MARKETING' | 'UTILITY'
export const WINDOW_MS = 24 * 3600 * 1000
export const MAX_BROADCAST = 300
export const STOP_WORDS = /^\s*(stop|unsubscribe|opt ?out|cancel|no more|band karo|వద్దు|बंद)\s*[.!]*\s*$/i
export const START_WORDS = /^\s*(start|subscribe|opt ?in)\s*[.!]*\s*$/i

export interface WaSettings {
  phoneNumberId: string
  wabaId: string
  prices: { marketing: number; utility: number }
  /** Thank-you template sent when a website enquiry becomes a lead. Off until a super admin switches it on. */
  enquiryThanks: { enabled: boolean; template: string; language: string }
  /** Free acknowledgement to anyone who messages first (inside the 24-hour window), at most once a day each. */
  autoAck: { enabled: boolean; text: string }
}

export function waSettings(raw: unknown): WaSettings {
  const s = (raw ?? {}) as Record<string, unknown>
  const p = (s.prices ?? {}) as Record<string, unknown>
  const price = (v: unknown, d: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 20 ? n : d }
  const e = (s.enquiryThanks ?? {}) as Record<string, unknown>
  const a = (s.autoAck ?? {}) as Record<string, unknown>
  return {
    phoneNumberId: /^\d{5,25}$/.test(String(s.phoneNumberId ?? '')) ? String(s.phoneNumberId) : '',
    wabaId: /^\d{5,25}$/.test(String(s.wabaId ?? '')) ? String(s.wabaId) : '',
    prices: { marketing: price(p.marketing, PRICE_DEFAULTS.marketing), utility: price(p.utility, PRICE_DEFAULTS.utility) },
    enquiryThanks: { enabled: e.enabled === true, template: cleanTemplateName(e.template) ?? 'prds_enquiry_thanks', language: cleanLanguage(e.language) ?? 'en' },
    autoAck: {
      enabled: a.enabled === true,
      text: String(a.text ?? '').trim().slice(0, 600) || 'Thank you for messaging Prashanth Reddy Design Studio. Our team will reply shortly (Mon to Sat, 10 am to 7 pm). Reply STOP to stop messages.',
    },
  }
}

/**
 * WhatsApp ids are digits with the country code and no "+". Indian numbers without a country code get +91.
 * Returns null for anything that is not a plausible mobile number.
 */
export function normalisePhone(raw: unknown, country = '91'): string | null {
  let d = String(raw ?? '').replace(/[^\d+]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  else if (d.startsWith('00')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = country + d.slice(1)
  else if (d.length === 10) d = country + d
  d = d.replace(/\D/g, '')
  if (d.startsWith('91') && !(d.length === 12 && /^91[6-9]/.test(d))) return null
  return d.length >= 10 && d.length <= 15 ? d : null
}

export const displayPhone = (wa: string) => (wa.startsWith('91') && wa.length === 12 ? `+91 ${wa.slice(2, 7)} ${wa.slice(7)}` : `+${wa}`)

export function cleanTemplateName(v: unknown): string | null {
  const s = String(v ?? '')
  return /^[a-z0-9_]{1,512}$/.test(s) ? s : null
}
export function cleanLanguage(v: unknown): string | null {
  const s = String(v ?? '')
  return /^[a-z]{2,3}(_[A-Z]{2})?$/.test(s) ? s : null
}

export const windowOpen = (lastInboundAt: number | null | undefined, now = Date.now()) => Boolean(lastInboundAt && now - lastInboundAt < WINDOW_MS)

export interface Template { name: string; language: string; category: string; status: string; components: TemplateComponent[] }
export interface TemplateComponent { type: string; format?: string; text?: string; example?: unknown; buttons?: unknown[] }

/** How many {{n}} placeholders the body has, and whether the header needs an image. */
export function templateNeeds(t: Pick<Template, 'components'>): { bodyParams: number; headerImage: boolean; headerParams: number } {
  const body = t.components.find((c) => c.type === 'BODY')?.text ?? ''
  const header = t.components.find((c) => c.type === 'HEADER')
  const count = (s: string) => new Set(s.match(/\{\{\d+\}\}/g) ?? []).size
  return { bodyParams: count(body), headerImage: header?.format === 'IMAGE', headerParams: header?.format === 'TEXT' ? count(header.text ?? '') : 0 }
}

/** The price Meta charges for one delivered template, by its category. Authentication templates are not used. */
export function templatePrice(category: string, s: Pick<WaSettings, 'prices'>, windowIsOpen = false): number {
  if (category === 'UTILITY') return windowIsOpen ? 0 : s.prices.utility
  if (category === 'MARKETING') return s.prices.marketing
  return NaN
}

/** Fills {{1}}-style placeholders for previews. */
export function fillBody(text: string, params: string[]): string {
  return text.replace(/\{\{(\d+)\}\}/g, (m, n) => params[Number(n) - 1] ?? m)
}

export const firstName = (name: string) => (name || '').trim().split(/\s+/)[0] || 'there'

/** The Cloud API request for one template message. Placeholder "{name}" in a parameter becomes the contact's first name. */
export function templateMessage(to: string, t: Pick<Template, 'name' | 'language'>, o: { params: string[]; headerImageUrl?: string | null; name?: string }) {
  const components: Record<string, unknown>[] = []
  if (o.headerImageUrl) components.push({ type: 'header', parameters: [{ type: 'image', image: { link: o.headerImageUrl } }] })
  if (o.params.length) {
    components.push({ type: 'body', parameters: o.params.map((p) => ({ type: 'text', text: p.replace(/\{name\}/g, firstName(o.name ?? '')).slice(0, 1000) || '-' })) })
  }
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template', template: { name: t.name, language: { code: t.language }, ...(components.length ? { components } : {}) } }
}

export const textMessage = (to: string, body: string) => ({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body: body.slice(0, 4096) } })

/** Meta signs every webhook with the app secret. */
export function validSignature(rawBody: Buffer, header: unknown, appSecret: string): boolean {
  const sig = String(header ?? '')
  if (!sig.startsWith('sha256=') || !appSecret) return false
  const want = Buffer.from(createHmac('sha256', appSecret).update(rawBody).digest('hex'))
  const got = Buffer.from(sig.slice(7))
  return got.length === want.length && timingSafeEqual(got, want)
}

export interface Inbound { waId: string; name: string; id: string; at: number; type: string; text: string; mediaId: string | null }
export interface StatusUpdate { id: string; status: string; at: number; to: string; error: string | null; pricing: { billable?: boolean; category?: string } | null }

/** Pulls incoming messages and delivery statuses for our phone number out of a webhook body. */
export function parseWebhook(body: unknown, phoneNumberId: string): { messages: Inbound[]; statuses: StatusUpdate[] } {
  const messages: Inbound[] = []
  const statuses: StatusUpdate[] = []
  const entries = (body as { object?: string; entry?: unknown[] })?.object === 'whatsapp_business_account' ? ((body as { entry: unknown[] }).entry ?? []) : []
  for (const e of entries as { changes?: { field?: string; value?: Record<string, unknown> }[] }[]) {
    for (const ch of e.changes ?? []) {
      if (ch.field !== 'messages' || !ch.value) continue
      const v = ch.value as {
        metadata?: { phone_number_id?: string }; contacts?: { wa_id?: string; profile?: { name?: string } }[]
        messages?: { from?: string; id?: string; timestamp?: string; type?: string; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } }; image?: { id?: string; caption?: string }; document?: { id?: string; filename?: string }; audio?: { id?: string }; video?: { id?: string; caption?: string }; location?: { latitude?: number; longitude?: number; name?: string } }[]
        statuses?: { id?: string; status?: string; timestamp?: string; recipient_id?: string; errors?: { title?: string; message?: string; code?: number }[]; pricing?: { billable?: boolean; category?: string } }[]
      }
      if (phoneNumberId && v.metadata?.phone_number_id !== phoneNumberId) continue
      const names = new Map((v.contacts ?? []).map((c) => [String(c.wa_id ?? ''), String(c.profile?.name ?? '')]))
      for (const m of v.messages ?? []) {
        const waId = String(m.from ?? '').replace(/\D/g, '')
        if (!waId || !m.id) continue
        const media = m.image ?? m.document ?? m.audio ?? m.video
        const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title
          ?? m.image?.caption ?? m.video?.caption ?? (m.document ? `Document: ${m.document.filename ?? ''}` : '')
          ?? ''
        const loc = m.location ? `Location: ${m.location.name ?? ''} https://maps.google.com/?q=${m.location.latitude},${m.location.longitude}`.trim() : ''
        messages.push({
          waId, name: (names.get(waId) ?? '').slice(0, 120), id: String(m.id), at: (Number(m.timestamp) || Date.now() / 1000) * 1000,
          type: String(m.type ?? 'unknown'), text: String(text || loc || (media ? `[${m.type}]` : `[${m.type ?? 'message'}]`)).slice(0, 4096), mediaId: media?.id ?? null,
        })
      }
      for (const s of v.statuses ?? []) {
        if (!s.id || !s.status) continue
        const err = s.errors?.[0]
        statuses.push({ id: s.id, status: s.status, at: (Number(s.timestamp) || Date.now() / 1000) * 1000, to: String(s.recipient_id ?? ''),
          error: err ? `${err.title ?? err.message ?? 'Error'}${err.code ? ` (${err.code})` : ''}`.slice(0, 200) : null, pricing: s.pricing ?? null })
      }
    }
  }
  return { messages, statuses }
}

/** Status order, so a late "sent" never overwrites "read". */
const RANK: Record<string, number> = { accepted: 0, sent: 1, delivered: 2, read: 3, failed: 4 }
export const statusWins = (current: string | undefined, next: string) => (RANK[next] ?? 0) >= (RANK[current ?? 'accepted'] ?? 0)

/** Templates PRDS starts with. Meta reviews each one (usually within minutes to a day). */
export const STARTER_TEMPLATES = [
  {
    name: 'prds_enquiry_thanks', language: 'en', category: 'UTILITY',
    components: [{ type: 'BODY', text: 'Hi {{1}}, thank you for your enquiry with Prashanth Reddy Design Studio. Our team will call you within one working day. You can reply here with your plot details or photos.', example: { body_text: [['Ravi']] } }],
  },
  {
    name: 'prds_follow_up', language: 'en', category: 'UTILITY',
    components: [{ type: 'BODY', text: 'Hi {{1}}, this is {{2}} from Prashanth Reddy Design Studio about your enquiry. When is a good time to talk? Reply here or call +91 88860 23222.', example: { body_text: [['Ravi', 'Prashanth']] } }],
  },
  {
    name: 'prds_festival_greeting', language: 'en', category: 'MARKETING',
    components: [
      { type: 'HEADER', format: 'IMAGE', example: { header_handle: ['{sample}'] } },
      { type: 'BODY', text: 'Dear {{1}}, warm wishes to you and your family on {{2}} from all of us at Prashanth Reddy Design Studio. May your home be filled with light and joy.', example: { body_text: [['Ravi', 'Sankranti']] } },
      { type: 'FOOTER', text: 'Reply STOP to stop these messages' },
    ],
  },
] as const
