// WhatsApp manager: contacts and greeting drafts are written here (rules check them); conversations, templates,
// opt-outs and every send go through Cloud Functions, which hold the Meta token and check consent and limits.
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { callServer } from '../server'

export interface Thread { waId: string; phone: string; name: string; leadId: string | null; lastInboundAt: number | null; lastMessageAt: number; lastText: string; lastDirection: 'in' | 'out'; unread: number; optedOut: boolean }
export interface Message { id: string; direction: 'in' | 'out'; type: string; text: string; template?: string; category?: string; status: string; at: number; costInr?: number; error?: string | null }
export interface Contact { waId: string; name: string; phone: string; tags: string[]; optIn: boolean; optInNote: string; source: 'import' | 'manual' | 'lead' }
export interface Template { id: string; name: string; language: string; status: string; category: string; components: { type: string; format?: string; text?: string }[] }
export interface Broadcast {
  id: string; title: string; template: string; language: string; params: string[]; headerImageUrl: string; tags: string[]; festival: string
  status: 'draft' | 'review' | 'sending' | 'sent' | 'failed'; sentCount?: number; failedCount?: number; costInr?: number; audience?: number; failures?: string[]; createdAt: number
}
export interface WaSettings {
  phoneNumberId: string; wabaId: string; appId: string
  enquiryThanks: { enabled: boolean; template: string; language: string }
  autoAck: { enabled: boolean; text: string }
  prices: { marketing: number; utility: number }
}

export const WINDOW_MS = 24 * 3600 * 1000
export const PRICES = { marketing: 1.1, utility: 0.25 }
export const DEFAULT_ACK = 'Thank you for messaging Prashanth Reddy Design Studio. Our team will reply shortly (Mon to Sat, 10 am to 7 pm). Reply STOP to stop messages.'
export const TAGS = ['client', 'past client', 'lead', 'vendor', 'friend'] as const

const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : Number(v) || 0)
function db() {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}

/** Same rule as the server: digits with country code, Indian 10-digit mobiles get 91. */
export function normalisePhone(raw: string, country = '91'): string | null {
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
export const windowOpen = (t: Thread | null | undefined, now = Date.now()) => Boolean(t?.lastInboundAt && now - t.lastInboundAt < WINDOW_MS)
export const bodyOf = (t: Pick<Template, 'components'>) => t.components.find((c) => c.type === 'BODY')?.text ?? ''
export const paramCount = (t: Pick<Template, 'components'>) => new Set(bodyOf(t).match(/\{\{\d+\}\}/g) ?? []).size
export const needsImage = (t: Pick<Template, 'components'>) => t.components.some((c) => c.type === 'HEADER' && c.format === 'IMAGE')
export const fill = (text: string, params: string[], name = '') =>
  text.replace(/\{\{(\d+)\}\}/g, (m, n) => (params[Number(n) - 1] || m).replace(/\{name\}/g, name.split(/\s+/)[0] || 'there'))

// ---------- Import from the phone (vCard or CSV) ----------

export interface ImportRow { name: string; raw: string; waId: string | null }

/** Contacts exported from a phone (.vcf). Each card can have several numbers; every mobile becomes a row. */
export function parseVcf(text: string): ImportRow[] {
  const rows: ImportRow[] = []
  const unfolded = text.replace(/\r?\n[ \t]/g, '')
  for (const card of unfolded.split(/BEGIN:VCARD/i).slice(1)) {
    const fn = card.match(/^FN(?:;[^:\n]*)?:(.*)$/im)?.[1]?.trim()
    const n = card.match(/^N(?:;[^:\n]*)?:(.*)$/im)?.[1]?.split(';').filter(Boolean).reverse().join(' ').trim()
    const name = (fn || n || '').replace(/\\,/g, ',').slice(0, 120)
    const tels = [...card.matchAll(/^(?:item\d+\.)?TEL[^:\n]*:(.*)$/gim)].map((m) => m[1].trim())
    const seen = new Set<string>()
    for (const raw of tels) {
      const waId = normalisePhone(raw)
      const key = waId ?? raw
      if (seen.has(key)) continue
      seen.add(key)
      rows.push({ name, raw, waId })
    }
  }
  return rows
}

/** CSV with a name column and a phone/mobile column (header row required). */
export function parseCsv(text: string): ImportRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return []
  const split = (l: string) => {
    const out: string[] = []; let cur = ''; let q = false
    for (const ch of l) {
      if (ch === '"') q = !q
      else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch
    }
    out.push(cur)
    return out.map((x) => x.trim())
  }
  const head = split(lines[0]).map((h) => h.toLowerCase())
  const nameIdx = head.findIndex((h) => /name/.test(h))
  const phoneIdx = head.findIndex((h) => /phone|mobile|number|whatsapp/.test(h))
  if (phoneIdx < 0) return []
  return lines.slice(1).map((l) => {
    const c = split(l)
    return { name: (nameIdx >= 0 ? c[nameIdx] : '').slice(0, 120), raw: c[phoneIdx] ?? '', waId: normalisePhone(c[phoneIdx] ?? '') }
  })
}

// ---------- Firestore ----------

export async function listThreads(): Promise<Thread[]> {
  const snap = await getDocs(query(collection(db(), 'marketingWaThreads'), orderBy('lastMessageAt', 'desc'), limit(150)))
  return snap.docs.map((d) => {
    const x = d.data()
    return { waId: d.id, phone: x.phone ?? displayPhone(d.id), name: x.name ?? '', leadId: x.leadId ?? null, lastInboundAt: Number(x.lastInboundAt) || null, lastMessageAt: Number(x.lastMessageAt) || 0,
      lastText: x.lastText ?? '', lastDirection: x.lastDirection ?? 'in', unread: Number(x.unread) || 0, optedOut: x.optedOut === true }
  })
}
export async function listMessages(waId: string): Promise<Message[]> {
  const snap = await getDocs(query(collection(db(), 'marketingWaThreads', waId, 'messages'), orderBy('at', 'asc'), limit(300)))
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) }))
}
export async function listContacts(): Promise<Contact[]> {
  const snap = await getDocs(query(collection(db(), 'marketingContacts'), limit(3000)))
  return snap.docs.map((d) => ({ waId: d.id, ...(d.data() as Omit<Contact, 'waId'>) })).sort((a, b) => a.name.localeCompare(b.name))
}
export async function listOptOuts(): Promise<Set<string>> {
  return new Set((await getDocs(collection(db(), 'marketingWaOptOuts'))).docs.map((d) => d.id))
}
export async function saveContacts(rows: Omit<Contact, 'phone'>[], uid: string, existing: Set<string>): Promise<number> {
  let n = 0
  for (let i = 0; i < rows.length; i += 400) {
    const batch = writeBatch(db())
    for (const r of rows.slice(i, i + 400)) {
      const ref = doc(db(), 'marketingContacts', r.waId)
      const data = { name: r.name.slice(0, 120), phone: displayPhone(r.waId), waId: r.waId, tags: r.tags.slice(0, 10), optIn: r.optIn, optInNote: r.optInNote.slice(0, 200), source: r.source, updatedAt: serverTimestamp(), updatedBy: uid }
      if (existing.has(r.waId)) batch.update(ref, data)
      else batch.set(ref, { ...data, createdAt: serverTimestamp(), createdBy: uid })
      n++
    }
    await batch.commit()
  }
  return n
}
export const deleteContact = (waId: string) => deleteDoc(doc(db(), 'marketingContacts', waId))
export async function listTemplates(): Promise<Template[]> {
  return (await getDocs(collection(db(), 'marketingWaTemplates'))).docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Template, 'id'>) }))
}
export async function listBroadcasts(): Promise<Broadcast[]> {
  const snap = await getDocs(query(collection(db(), 'marketingWaBroadcasts'), orderBy('createdAt', 'desc'), limit(60)))
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Broadcast, 'id' | 'createdAt'>), createdAt: millis(d.get('createdAt')) }))
}
type BroadcastDraft = Pick<Broadcast, 'title' | 'template' | 'language' | 'params' | 'headerImageUrl' | 'tags' | 'festival'> & { status: 'draft' | 'review' }
export async function saveBroadcast(id: string | null, b: BroadcastDraft, uid: string): Promise<string> {
  const data = { ...b, title: b.title.slice(0, 120), params: b.params.slice(0, 10), tags: b.tags.slice(0, 10), festival: b.festival.slice(0, 80), updatedBy: uid, updatedAt: serverTimestamp() }
  if (id) { await updateDoc(doc(db(), 'marketingWaBroadcasts', id), data); return id }
  return (await addDoc(collection(db(), 'marketingWaBroadcasts'), { ...data, createdBy: uid, createdAt: serverTimestamp() })).id
}
export const deleteBroadcast = (id: string) => deleteDoc(doc(db(), 'marketingWaBroadcasts', id))
export async function getSettings(): Promise<WaSettings> {
  const x = (await getDoc(doc(db(), 'marketingSettings', 'whatsapp'))).data() ?? {}
  return {
    phoneNumberId: x.phoneNumberId ?? '', wabaId: x.wabaId ?? '', appId: x.appId ?? '',
    enquiryThanks: { enabled: x.enquiryThanks?.enabled === true, template: x.enquiryThanks?.template ?? 'prds_enquiry_thanks', language: x.enquiryThanks?.language ?? 'en' },
    autoAck: { enabled: x.autoAck?.enabled === true, text: x.autoAck?.text || DEFAULT_ACK },
    prices: { marketing: Number(x.prices?.marketing) || PRICES.marketing, utility: Number(x.prices?.utility) || PRICES.utility },
  }
}

export const api = {
  send: (r: { to: string; text?: string; template?: string; language?: string; params?: string[]; headerImageUrl?: string; name?: string }) => callServer<typeof r, { wamid: string; costInr: number }>('marketingWaSend', r),
  markRead: (waId: string) => callServer<{ waId: string }, { ok: boolean }>('marketingWaMarkRead', { waId }),
  sync: () => callServer<void, { count: number }>('marketingWaSyncTemplates'),
  submitStarters: () => callServer<void, { submitted: string[]; errors: string[] }>('marketingWaSubmitStarters'),
  test: () => callServer<void, { ok: boolean; message: string }>('marketingWaTest'),
  saveSettings: (s: Partial<WaSettings>) => callServer<Partial<WaSettings>, { ok: boolean }>('marketingWaSaveSettings', s),
  preview: (id: string) => callServer<{ id: string }, { count: number; priceInr: number; estimateInr: number; overLimit: boolean; max: number; sample: string[] }>('marketingWaBroadcastPreview', { id }),
  sendBroadcast: (id: string, expectCount: number, expectInr: number) => callServer<object, { sent: number; failed: number; costInr: number }>('marketingWaBroadcastSend', { id, expectCount, expectInr }),
  returnBroadcast: (id: string) => callServer<{ id: string }, { ok: boolean }>('marketingWaBroadcastReturn', { id }),
}
