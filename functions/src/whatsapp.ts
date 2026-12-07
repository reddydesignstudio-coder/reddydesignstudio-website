// Phase 9: WhatsApp manager on the official WhatsApp Business Platform (Cloud API).
// Rules enforced here, on the server:
//  - marketing messages (festival greetings) go only to contacts marked as having agreed, never to anyone who replied STOP;
//  - a greeting to many people is sent only after a super admin or admin approves it, seeing the number of people and the cost;
//  - free-form replies only inside the 24-hour window after the person last wrote (WhatsApp's own rule, and free);
//  - every paid message reserves its cost against the monthly WhatsApp limit first;
//  - the Meta token and app secret stay in Secret Manager; the webhook checks Meta's signature on every call.
import './init.js'
import { createHmac } from 'node:crypto'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, onRequest, HttpsError } from 'firebase-functions/https'
import { onDocumentCreated } from 'firebase-functions/firestore'
import { defineSecret } from 'firebase-functions/params'
import { logger } from 'firebase-functions'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { reserveSpend, settleSpend } from './budget.js'
import type { Role } from './config.js'
import { appSecret, graphBase, secrets as metaSecrets, token } from './meta.js'
import { GRAPH_VERSION } from './metaCore.js'
import { findDuplicate, nextNumber } from './leads.js'
import { leadCode, phoneKey } from './leadsCore.js'
import { recordRun } from './jobs.js'
import {
  MAX_BROADCAST, START_WORDS, STARTER_TEMPLATES, STOP_WORDS, cleanLanguage, cleanTemplateName, displayPhone, normalisePhone,
  parseWebhook, statusWins, templateMessage, templateNeeds, templatePrice, textMessage, validSignature, waSettings, windowOpen,
  type Template, type WaSettings,
} from './whatsappCore.js'

const VERIFY = defineSecret('WHATSAPP_VERIFY_TOKEN')
const secrets = metaSecrets
const ADMINS: Role[] = ['super_admin', 'admin']
const TEAM: Role[] = ['super_admin', 'admin', 'marketing']
const STAFF: Role[] = ['super_admin', 'admin', 'marketing', 'sales']
const db = () => getFirestore()

class WaError extends Error { constructor(message: string, readonly code?: number) { super(message) } }

async function settings(): Promise<WaSettings & { appId: string }> {
  const raw = (await db().doc('marketingSettings/whatsapp').get()).data()
  return { ...waSettings(raw), appId: /^\d{5,25}$/.test(String(raw?.appId ?? '')) ? String(raw!.appId) : '' }
}
async function ready() {
  const s = await settings()
  if (!s.phoneNumberId || !s.wabaId) throw new HttpsError('failed-precondition', 'Enter the WhatsApp phone number ID and account ID in WhatsApp → Settings first.')
  return s
}

/** Graph API call with a JSON body (the WhatsApp endpoints document JSON). */
async function wa<T = Record<string, unknown>>(method: 'GET' | 'POST', path: string, body?: unknown, query: Record<string, string> = {}): Promise<T> {
  const t = token()
  const q = new URLSearchParams(query)
  const secret = appSecret()
  if (secret) q.set('appsecret_proof', createHmac('sha256', secret).update(t).digest('hex'))
  const res = await fetch(`${graphBase()}/${GRAPH_VERSION}/${path}?${q}`, {
    method, headers: { authorization: `Bearer ${t}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30_000),
  })
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; error_user_msg?: string; code?: number; error_data?: { details?: string } } }
  if (!res.ok || json.error) {
    const e = json.error ?? {}
    throw new WaError((e.error_data?.details || e.error_user_msg || e.message || `Meta returned HTTP ${res.status}.`).slice(0, 300), e.code)
  }
  return json as T
}

function plain(e: unknown): string {
  const m = (e as Error).message ?? String(e)
  const code = (e as WaError).code
  if (code === 131047 || /re-engagement/i.test(m)) return 'More than 24 hours have passed since this person last wrote, so only an approved template can be sent.'
  if (code === 131026) return 'This number is not on WhatsApp or cannot receive messages.'
  if (code === 132001) return 'The template does not exist in this language or is not approved yet.'
  if (code === 131049) return 'Meta held back this marketing message to protect the person from too many messages. Nothing was charged.'
  if (code === 190) return 'The Meta token has expired or was refused. A super admin should store a new one.'
  return m
}

async function optedOut(waId: string): Promise<boolean> {
  return (await db().doc(`marketingWaOptOuts/${waId}`).get()).exists
}

async function loadTemplate(name: unknown, language: unknown): Promise<Template> {
  const n = cleanTemplateName(name)
  const l = cleanLanguage(language)
  if (!n || !l) throw new HttpsError('invalid-argument', 'Choose a template.')
  const snap = await db().doc(`marketingWaTemplates/${n}__${l}`).get()
  if (!snap.exists) throw new HttpsError('failed-precondition', 'This template is not known yet. Press "Get templates from Meta" first.')
  const t = snap.data() as Template
  if (t.status !== 'APPROVED') throw new HttpsError('failed-precondition', `Meta has not approved "${n}" yet (status: ${t.status.toLowerCase()}).`)
  if (t.category !== 'MARKETING' && t.category !== 'UTILITY') throw new HttpsError('failed-precondition', 'Only marketing and utility templates can be sent from here.')
  return t
}

/** Records an outgoing message in the person's conversation and the index used by delivery updates. */
async function recordOut(waId: string, wamid: string, m: { type: string; text: string; template?: string; category?: string; costInr: number; ledgerId?: string | null; by: string; broadcastId?: string }) {
  const thread = db().doc(`marketingWaThreads/${waId}`)
  const batch = db().batch()
  batch.set(thread.collection('messages').doc(wamid), { direction: 'out', status: 'sent', at: Date.now(), error: null, ...m, ledgerId: m.ledgerId ?? null })
  batch.set(db().doc(`marketingWaMessageIndex/${wamid}`), { waId, at: FieldValue.serverTimestamp() })
  batch.set(thread, { waId, phone: displayPhone(waId), lastMessageAt: Date.now(), lastText: m.text.slice(0, 200), lastDirection: 'out' }, { merge: true })
  await batch.commit()
}

/**
 * Sends one message. Free text needs an open 24-hour window. Templates check consent:
 * marketing needs a contact who agreed; utility needs a contact who agreed or a lead (they asked to be contacted).
 */
export async function sendOne(waId: string, o: {
  uid: string; text?: string; template?: Template; params?: string[]; headerImageUrl?: string | null; name?: string; skipReserve?: boolean; broadcastId?: string; stopConfirmation?: boolean
}): Promise<{ wamid: string; costInr: number }> {
  const s = await ready()
  if (!o.stopConfirmation && await optedOut(waId)) throw new HttpsError('failed-precondition', 'This person replied STOP. They will not get messages until they write START.')
  const thread = (await db().doc(`marketingWaThreads/${waId}`).get()).data()
  const open = windowOpen(Number(thread?.lastInboundAt) || null)
  if (o.text !== undefined) {
    if (!open) throw new HttpsError('failed-precondition', 'More than 24 hours have passed since this person last wrote. Send an approved template instead.')
    const r = await wa<{ messages?: { id: string }[] }>('POST', `${s.phoneNumberId}/messages`, textMessage(waId, o.text)).catch((e) => { throw new HttpsError('failed-precondition', plain(e)) })
    const wamid = r.messages?.[0]?.id ?? `out-${Date.now()}`
    await recordOut(waId, wamid, { type: 'text', text: o.text, costInr: 0, by: o.uid })
    return { wamid, costInr: 0 }
  }
  const t = o.template!
  const contact = (await db().doc(`marketingContacts/${waId}`).get()).data()
  const agreed = contact?.optIn === true
  if (t.category === 'MARKETING' && !agreed) throw new HttpsError('failed-precondition', 'Marketing messages go only to contacts marked as having agreed to WhatsApp messages.')
  if (t.category === 'UTILITY' && !agreed && !(await findDuplicate(waId.slice(-10), ''))) {
    throw new HttpsError('failed-precondition', 'This number is neither a lead nor a contact who agreed to messages.')
  }
  const need = templateNeeds(t)
  const params = (o.params ?? []).slice(0, need.bodyParams)
  if (params.length < need.bodyParams) throw new HttpsError('invalid-argument', `This template needs ${need.bodyParams} filled-in value(s).`)
  if (need.headerImage && !o.headerImageUrl) throw new HttpsError('invalid-argument', 'This template needs an image.')
  const price = templatePrice(t.category, s, open)
  let ledger: string | null = null
  if (price > 0 && !o.skipReserve) {
    try { ledger = (await reserveSpend('whatsapp', price, { uid: o.uid, purpose: `WhatsApp ${t.name} to ${displayPhone(waId)}` })).id } catch (e) { throw new HttpsError('resource-exhausted', `WhatsApp monthly limit: ${(e as Error).message}`) }
  }
  let wamid: string
  try {
    const r = await wa<{ messages?: { id: string }[] }>('POST', `${s.phoneNumberId}/messages`, templateMessage(waId, t, { params, headerImageUrl: o.headerImageUrl, name: o.name ?? contact?.name }))
    wamid = r.messages?.[0]?.id ?? `out-${Date.now()}`
  } catch (e) {
    if (ledger) await settleSpend(ledger, null)
    throw new HttpsError('failed-precondition', plain(e))
  }
  if (ledger) await settleSpend(ledger, price)
  const body = t.components.find((c) => c.type === 'BODY')?.text ?? t.name
  const filled = body.replace(/\{\{(\d+)\}\}/g, (m, n) => (params[Number(n) - 1] ?? m).replace(/\{name\}/g, (o.name ?? contact?.name ?? '').split(/\s+/)[0] || 'there'))
  await recordOut(waId, wamid, { type: 'template', text: filled, template: t.name, category: t.category, costInr: price, ledgerId: ledger, by: o.uid, ...(o.broadcastId ? { broadcastId: o.broadcastId } : {}) })
  return { wamid, costInr: price }
}

/* ---------------- Settings, test and templates ---------------- */

export const marketingWaSaveSettings = onCall(async (request) => {
  const { uid, role } = await requireRole(request, ADMINS)
  const d = (request.data ?? {}) as Record<string, unknown>
  const cur = (await db().doc('marketingSettings/whatsapp').get()).data() ?? {}
  const digits = (v: unknown) => String(v ?? '').trim()
  for (const [k, label] of [['phoneNumberId', 'phone number ID'], ['wabaId', 'WhatsApp Business Account ID'], ['appId', 'Meta app ID']] as const) {
    if (d[k] !== undefined && digits(d[k]) && !/^\d{5,25}$/.test(digits(d[k]))) throw new HttpsError('invalid-argument', `The ${label} should be a number.`)
  }
  const next: Record<string, unknown> = {
    phoneNumberId: d.phoneNumberId !== undefined ? digits(d.phoneNumberId) : cur.phoneNumberId ?? '',
    wabaId: d.wabaId !== undefined ? digits(d.wabaId) : cur.wabaId ?? '',
    appId: d.appId !== undefined ? digits(d.appId) : cur.appId ?? '',
    enquiryThanks: d.enquiryThanks !== undefined ? waSettings({ enquiryThanks: d.enquiryThanks }).enquiryThanks : cur.enquiryThanks ?? null,
    autoAck: d.autoAck !== undefined ? waSettings({ autoAck: d.autoAck }).autoAck : cur.autoAck ?? null,
    prices: cur.prices ?? null,
    updatedAt: FieldValue.serverTimestamp(), updatedBy: uid,
  }
  // Prices are what the ledger records per message; only a super admin may change them.
  if (d.prices !== undefined) {
    if (role !== 'super_admin') throw new HttpsError('permission-denied', 'Only a super admin can change message prices.')
    next.prices = waSettings({ prices: d.prices }).prices
  }
  await db().doc('marketingSettings/whatsapp').set(next)
  await audit('whatsapp.settings', { ...next, updatedAt: null }, uid)
  return { ok: true }
})

export const marketingWaTest = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  let r: { ok: boolean; message: string; account?: string }
  try {
    const s = await ready()
    const p = await wa<{ display_phone_number?: string; verified_name?: string; quality_rating?: string; name_status?: string }>('GET', s.phoneNumberId, undefined, { fields: 'display_phone_number,verified_name,quality_rating,name_status' })
    const w = await wa<{ name?: string; currency?: string }>('GET', s.wabaId, undefined, { fields: 'name,currency' })
    r = { ok: true, message: `Connected: ${p.verified_name ?? 'WhatsApp number'} (${p.display_phone_number ?? s.phoneNumberId}), quality ${String(p.quality_rating ?? 'unknown').toLowerCase()}, billed in ${w.currency ?? 'unknown currency'}.`, account: `${p.verified_name ?? ''} ${p.display_phone_number ?? ''}`.trim() }
  } catch (e) {
    r = { ok: false, message: e instanceof HttpsError ? e.message : plain(e) }
  }
  await db().doc('marketingIntegrations/whatsapp').set({ status: r.ok ? 'connected' : 'error', account: r.ok ? r.account : null, lastError: r.ok ? null : r.message, lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
  await audit('integration.test', { id: 'whatsapp', ok: r.ok, message: r.message }, uid)
  return { ok: r.ok, message: r.message }
})

export async function syncTemplates(): Promise<number> {
  const s = await ready()
  const r = await wa<{ data: (Template & { id: string })[] }>('GET', `${s.wabaId}/message_templates`, undefined, { fields: 'name,language,status,category,components', limit: '200' })
  const batch = db().batch()
  const seen = new Set<string>()
  for (const t of r.data ?? []) {
    const id = `${t.name}__${t.language}`
    seen.add(id)
    batch.set(db().doc(`marketingWaTemplates/${id}`), { name: t.name, language: t.language, status: t.status, category: t.category, components: t.components ?? [], syncedAt: FieldValue.serverTimestamp() })
  }
  for (const d of (await db().collection('marketingWaTemplates').get()).docs) if (!seen.has(d.id)) batch.delete(d.ref)
  await batch.commit()
  return seen.size
}

export const marketingWaSyncTemplates = onCall({ secrets }, async (request) => {
  await requireRole(request, TEAM)
  try { return { count: await syncTemplates() } } catch (e) { throw e instanceof HttpsError ? e : new HttpsError('failed-precondition', plain(e)) }
})

/** Image templates need a sample image uploaded to Meta first (Resumable Upload API). Free. */
async function sampleHandle(appId: string): Promise<string> {
  if (!appId) throw new HttpsError('failed-precondition', 'Enter the Meta app ID in WhatsApp → Settings (needed to send Meta a sample image).')
  const img = Buffer.from(await (await fetch(process.env.WA_SAMPLE_IMAGE_URL || 'https://reddydesignstudio.com/share-image.jpg', { signal: AbortSignal.timeout(20_000) }).catch(() => { throw new HttpsError('unavailable', 'Could not load the sample image.') })).arrayBuffer())
  const session = await wa<{ id: string }>('POST', `${appId}/uploads`, undefined, { file_length: String(img.length), file_type: 'image/jpeg', file_name: 'prds-sample.jpg' })
  const res = await fetch(`${graphBase()}/${GRAPH_VERSION}/${session.id}`, { method: 'POST', headers: { authorization: `OAuth ${token()}`, file_offset: '0' }, body: img })
  const j = (await res.json().catch(() => ({}))) as { h?: string; error?: { message?: string } }
  if (!j.h) throw new HttpsError('failed-precondition', `Meta did not take the sample image: ${j.error?.message ?? res.status}`)
  return j.h
}

/** Sends PRDS's starter templates to Meta for review. Free; Meta approves or rejects each one. */
export const marketingWaSubmitStarters = onCall({ secrets }, async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const s = await ready()
  const existing = new Set((await db().collection('marketingWaTemplates').get()).docs.map((d) => d.get('name')))
  const done: string[] = []
  const errors: string[] = []
  let handle: string | null = null
  for (const t of STARTER_TEMPLATES) {
    if (existing.has(t.name)) continue
    try {
      let components: unknown = t.components
      if (t.components.some((c) => 'format' in c && c.format === 'IMAGE')) {
        handle ??= await sampleHandle(s.appId)
        components = JSON.parse(JSON.stringify(t.components).replace('{sample}', handle))
      }
      await wa('POST', `${s.wabaId}/message_templates`, { name: t.name, language: t.language, category: t.category, components })
      done.push(t.name)
    } catch (e) {
      errors.push(`${t.name}: ${e instanceof HttpsError ? e.message : plain(e)}`)
    }
  }
  await syncTemplates().catch(() => 0)
  await audit('whatsapp.templates.submitted', { done, errors }, uid)
  return { submitted: done, errors }
})

/* ---------------- Sending ---------------- */

/** One message to one person: a free reply (inside 24 hours) or an approved template. */
export const marketingWaSend = onCall({ secrets }, async (request) => {
  const { uid, role } = await requireRole(request, STAFF)
  const d = (request.data ?? {}) as { to?: unknown; text?: unknown; template?: unknown; language?: unknown; params?: unknown; headerImageUrl?: unknown; name?: unknown }
  const waId = normalisePhone(d.to)
  if (!waId) throw new HttpsError('invalid-argument', 'This is not a valid mobile number.')
  if (role === 'sales') {
    // Sales staff message only people on their own leads.
    const lead = await db().collection('marketingLeads').where('phoneKey', '==', phoneKey(waId)).where('assignedTo', '==', uid).limit(1).get()
    if (lead.empty) throw new HttpsError('permission-denied', 'You can message only people on leads assigned to you.')
  }
  if (typeof d.text === 'string') {
    const text = d.text.trim()
    if (!text) throw new HttpsError('invalid-argument', 'Write a message first.')
    const r = await sendOne(waId, { uid, text })
    await audit('whatsapp.reply', { to: waId }, uid)
    return r
  }
  const t = await loadTemplate(d.template, d.language)
  if (t.category === 'MARKETING' && role === 'sales') throw new HttpsError('permission-denied', 'Marketing messages are sent by the marketing team.')
  const header = typeof d.headerImageUrl === 'string' && /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[^\s?#]+$/.test(d.headerImageUrl) ? d.headerImageUrl : null
  const params = (Array.isArray(d.params) ? d.params : []).map((p) => String(p ?? '').slice(0, 300))
  const r = await sendOne(waId, { uid, template: t, params, headerImageUrl: header, name: typeof d.name === 'string' ? d.name : undefined })
  await audit('whatsapp.template', { to: waId, template: t.name, costInr: r.costInr }, uid)
  return r
})

async function broadcastAudience(b: FirebaseFirestore.DocumentData): Promise<{ waId: string; name: string }[]> {
  const tags: string[] = Array.isArray(b.tags) ? b.tags.map(String) : []
  const snap = await db().collection('marketingContacts').where('optIn', '==', true).get()
  const outs = new Set((await db().collection('marketingWaOptOuts').get()).docs.map((d) => d.id))
  return snap.docs
    .filter((c) => !outs.has(c.id) && (!tags.length || (c.get('tags') as string[] ?? []).some((t) => tags.includes(t))))
    .map((c) => ({ waId: c.id, name: String(c.get('name') ?? '') }))
}

export const marketingWaBroadcastPreview = onCall(async (request) => {
  await requireRole(request, TEAM)
  const id = String((request.data as { id?: unknown })?.id ?? '')
  const snap = await db().doc(`marketingWaBroadcasts/${id}`).get()
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown greeting.')
  const b = snap.data()!
  const t = await loadTemplate(b.template, b.language)
  const people = await broadcastAudience(b)
  const s = await settings()
  const price = templatePrice(t.category, s)
  return { count: people.length, priceInr: price, estimateInr: Math.round(people.length * price * 100) / 100, overLimit: people.length > MAX_BROADCAST, max: MAX_BROADCAST, sample: people.slice(0, 5).map((p) => p.name || displayPhone(p.waId)) }
})

/** Sends an approved greeting to every contact who agreed. Admin only, after seeing the count and cost. */
export const marketingWaBroadcastSend = onCall({ secrets, timeoutSeconds: 540 }, async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const d = (request.data ?? {}) as { id?: unknown; expectCount?: unknown; expectInr?: unknown }
  const ref = db().doc(`marketingWaBroadcasts/${String(d.id ?? '')}`)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown greeting.')
  const b = snap.data()!
  if (b.status !== 'review') throw new HttpsError('failed-precondition', 'Send it for approval first.')
  const t = await loadTemplate(b.template, b.language)
  const people = await broadcastAudience(b)
  const s = await ready()
  const price = templatePrice(t.category, s)
  const total = Math.round(people.length * price * 100) / 100
  if (people.length === 0) throw new HttpsError('failed-precondition', 'No contacts have agreed to WhatsApp messages for these groups.')
  if (people.length > MAX_BROADCAST) throw new HttpsError('failed-precondition', `${people.length} people is more than the ${MAX_BROADCAST} allowed in one greeting. Choose fewer groups.`)
  if (Number(d.expectCount) !== people.length || Math.abs(Number(d.expectInr) - total) > 0.01) {
    throw new HttpsError('aborted', `The list changed since you looked (${people.length} people, ₹${total.toFixed(2)} now). Check again and confirm.`)
  }
  const claimed = await db().runTransaction(async (tx) => {
    const cur = await tx.get(ref)
    if (cur.get('status') !== 'review') return false
    tx.update(ref, { status: 'sending', approvedBy: uid, approvedAt: FieldValue.serverTimestamp(), audience: people.length, priceInr: price })
    return true
  })
  if (!claimed) throw new HttpsError('failed-precondition', 'This greeting is already being sent.')
  let reservation: { id: string }
  try {
    reservation = await reserveSpend('whatsapp', total, { uid, purpose: `WhatsApp greeting "${String(b.title).slice(0, 60)}" to ${people.length}` })
  } catch (e) {
    await ref.update({ status: 'review', approvedBy: null })
    throw new HttpsError('resource-exhausted', `WhatsApp monthly limit: ${(e as Error).message}`)
  }
  await audit('whatsapp.broadcast.approved', { id: ref.id, count: people.length, estimateInr: total, template: t.name }, uid)
  let sent = 0
  const failures: string[] = []
  for (const p of people) {
    try {
      await sendOne(p.waId, { uid, template: t, params: (b.params ?? []).map(String), headerImageUrl: b.headerImageUrl || null, name: p.name, skipReserve: true, broadcastId: ref.id })
      sent++
    } catch (e) {
      failures.push(`${p.name || displayPhone(p.waId)}: ${(e as Error).message}`.slice(0, 160))
    }
    await new Promise((r) => setTimeout(r, 120))
  }
  const cost = Math.round(sent * price * 100) / 100
  await settleSpend(reservation.id, cost)
  await ref.update({ status: sent ? 'sent' : 'failed', sentCount: sent, failedCount: failures.length, failures: failures.slice(0, 30), costInr: cost, sentAt: FieldValue.serverTimestamp() })
  await audit('whatsapp.broadcast.sent', { id: ref.id, sent, failed: failures.length, costInr: cost }, uid)
  return { sent, failed: failures.length, costInr: cost }
})

/** Takes a greeting back to draft (admins), before it is sent. */
export const marketingWaBroadcastReturn = onCall(async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const ref = db().doc(`marketingWaBroadcasts/${String((request.data as { id?: unknown })?.id ?? '')}`)
  await db().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    if (!s.exists || s.get('status') !== 'review') throw new HttpsError('failed-precondition', 'Only greetings waiting for approval can be sent back.')
    tx.update(ref, { status: 'draft', updatedBy: uid, updatedAt: FieldValue.serverTimestamp() })
  })
  return { ok: true }
})

/* ---------------- Webhook: incoming messages and delivery updates ---------------- */

async function leadForInbound(waId: string, name: string, text: string): Promise<string | null> {
  const existing = await findDuplicate(phoneKey(waId), '')
  if (existing) return existing
  return db().runTransaction(async (tx) => {
    const link = db().doc(`marketingLeadLinks/wa-${waId}`)
    const l = await tx.get(link)
    if (l.exists) return String(l.get('leadId'))
    const n = await nextNumber(tx)
    const id = leadCode(n)
    const lead = db().doc(`marketingLeads/${id}`)
    tx.set(lead, {
      fullName: (name || displayPhone(waId)).slice(0, 120), phone: displayPhone(waId), phoneKey: phoneKey(waId), email: '', emailKey: '', location: '', services: [], projectType: '',
      plotSize: '', constructionArea: '', budget: '', startDate: '', message: `First WhatsApp message: ${text}`.slice(0, 4000), source: 'whatsapp', campaign: '', attribution: null, enquiryId: null,
      leadNumber: n, status: 'NEW', temperature: null, duplicateOf: null, assignedTo: null, assignedName: '', followUpAt: null, lastContactAt: null,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: 'system', updatedBy: 'system',
    })
    tx.set(link, { leadId: id, at: FieldValue.serverTimestamp() })
    tx.set(lead.collection('activities').doc(), { type: 'created', text: 'Wrote to the studio on WhatsApp.', by: 'system', byName: 'WhatsApp', at: FieldValue.serverTimestamp() })
    tx.set(db().doc(`marketingNotifications/new-${id}`), { kind: 'new', leadId: id, text: `New WhatsApp lead: ${name || displayPhone(waId)} (${id}).`, at: FieldValue.serverTimestamp(), readAt: null })
    return id
  })
}

export async function handleWebhook(body: unknown): Promise<{ messages: number; statuses: number }> {
  const s = await settings()
  const { messages, statuses } = parseWebhook(body, s.phoneNumberId)
  for (const m of messages) {
    const thread = db().doc(`marketingWaThreads/${m.waId}`)
    const msg = thread.collection('messages').doc(m.id)
    if ((await msg.get()).exists) continue // Meta can deliver the same webhook twice.
    const leadId = await leadForInbound(m.waId, m.name, m.text)
    const prev = (await thread.get()).data()
    await msg.set({ direction: 'in', type: m.type, text: m.text, mediaId: m.mediaId, at: m.at, status: 'received' })
    await thread.set({
      waId: m.waId, phone: displayPhone(m.waId), name: m.name || prev?.name || '', leadId, lastInboundAt: m.at, lastMessageAt: m.at,
      lastText: m.text.slice(0, 200), lastDirection: 'in', unread: FieldValue.increment(1),
    }, { merge: true })
    if (STOP_WORDS.test(m.text)) {
      await db().doc(`marketingWaOptOuts/${m.waId}`).set({ at: FieldValue.serverTimestamp(), text: m.text.slice(0, 60) })
      await thread.set({ optedOut: true }, { merge: true })
      await audit('whatsapp.optout', { waId: m.waId }, null)
      await sendOne(m.waId, { uid: 'system', text: 'You will not get more messages from Prashanth Reddy Design Studio. Write START any time to hear from us again.', stopConfirmation: true }).catch(() => null)
      continue
    }
    if (START_WORDS.test(m.text)) {
      await db().doc(`marketingWaOptOuts/${m.waId}`).delete()
      await thread.set({ optedOut: false }, { merge: true })
      await audit('whatsapp.optin', { waId: m.waId }, null)
    }
    // A free acknowledgement, at most once a day per person, if switched on.
    if (s.autoAck.enabled && !(prev?.ackAt && Date.now() - Number(prev.ackAt) < 86400000)) {
      const ok = await sendOne(m.waId, { uid: 'system', text: s.autoAck.text }).then(() => true).catch((e) => { logger.warn('auto-ack failed', (e as Error).message); return false })
      if (ok) await thread.set({ ackAt: Date.now() }, { merge: true })
      await recordRun('waAutoAck', ok, ok ? 'Auto-reply sent.' : 'Auto-reply not sent.', ok ? null : 'See function logs.')
    }
  }
  for (const st of statuses) {
    const idx = await db().doc(`marketingWaMessageIndex/${st.id}`).get()
    if (!idx.exists) continue
    const ref = db().doc(`marketingWaThreads/${idx.get('waId')}/messages/${st.id}`)
    await db().runTransaction(async (tx) => {
      const cur = await tx.get(ref)
      if (!cur.exists || !statusWins(cur.get('status'), st.status)) return
      tx.update(ref, { status: st.status, error: st.error, [`${st.status}At`]: st.at })
    })
    // Meta does not charge for a message that failed, so its single-message reservation is released.
    if (st.status === 'failed') {
      const m = (await ref.get()).data()
      if (m?.ledgerId && !m.refunded) { await settleSpend(m.ledgerId, null); await ref.update({ refunded: true, costInr: 0 }) }
    }
  }
  return { messages: messages.length, statuses: statuses.length }
}

export const marketingWaWebhook = onRequest({ secrets: [...secrets, VERIFY], maxInstances: 5 }, async (req, res) => {
  if (req.method === 'GET') {
    const ok = req.query['hub.mode'] === 'subscribe' && VERIFY.value() && req.query['hub.verify_token'] === VERIFY.value()
    if (ok) { res.status(200).send(String(req.query['hub.challenge'] ?? '')); return }
    res.status(403).send('Forbidden'); return
  }
  if (req.method !== 'POST') { res.status(405).send('Method not allowed'); return }
  if (!validSignature(req.rawBody, req.get('x-hub-signature-256'), appSecret())) { res.status(401).send('Bad signature'); return }
  try {
    await handleWebhook(req.body)
  } catch (e) {
    logger.error('WhatsApp webhook failed', (e as Error).message)
  }
  res.status(200).send('OK')
})

/* ---------------- Thank-you to new enquiries (off until switched on) ---------------- */

export const marketingWaLeadWelcome = onDocumentCreated({ document: 'marketingLeads/{id}', secrets }, async (event) => {
  const lead = event.data?.data()
  if (!lead || !['website', 'facebook', 'instagram'].includes(String(lead.source))) return
  const s = await settings()
  if (!s.enquiryThanks.enabled || !s.phoneNumberId) return
  const waId = normalisePhone(lead.phone)
  if (!waId) return
  const ref = event.data!.ref
  const note = (text: string) => ref.collection('activities').add({ type: 'note', text, by: 'system', byName: 'WhatsApp', at: FieldValue.serverTimestamp() })
  try {
    const t = await loadTemplate(s.enquiryThanks.template, s.enquiryThanks.language)
    if (t.category !== 'UTILITY') throw new HttpsError('failed-precondition', 'The thank-you template must be a utility template.')
    const first = String(lead.fullName ?? '').split(/\s+/)[0] || 'there'
    const r = await sendOne(waId, { uid: 'system', template: t, params: [first, 'Prashanth Reddy Design Studio'].slice(0, templateNeeds(t).bodyParams), name: String(lead.fullName ?? '') })
    await note(`WhatsApp thank-you sent (${t.name}, ₹${r.costInr.toFixed(2)}).`)
    await recordRun('waThanks', true, `Thank-you sent for ${event.params.id}.`)
  } catch (e) {
    await note(`WhatsApp thank-you not sent: ${(e as Error).message}`.slice(0, 300))
    await recordRun('waThanks', false, `Thank-you not sent for ${event.params.id}.`, (e as Error).message)
  }
})

/** Clears the unread count when someone opens a conversation. */
export const marketingWaMarkRead = onCall(async (request) => {
  await requireRole(request, STAFF)
  const waId = normalisePhone((request.data as { waId?: unknown })?.waId)
  if (!waId) throw new HttpsError('invalid-argument', 'Unknown conversation.')
  await db().doc(`marketingWaThreads/${waId}`).set({ unread: 0, readAt: Timestamp.now() }, { merge: true })
  return { ok: true }
})
