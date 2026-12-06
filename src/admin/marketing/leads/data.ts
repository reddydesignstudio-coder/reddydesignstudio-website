// Lead CRM reads and writes. Firestore security rules decide who may do what (see firestore.rules).
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
  type Transaction,
} from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { normalise } from '../../../lib/data'
import type { Enquiry } from '../../../lib/types'
import type { Attribution } from '../../../lib/attribution'
import type { AdminRole } from '../../../context/AuthContext'
import { emailKey, findDuplicate, leadCode, leadFromEnquiry, phoneKey, type Activity, type Lead } from './model'

function db() {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}

export interface Actor {
  uid: string
  name: string
  role: AdminRole
}

export const isLeadManager = (role: AdminRole | null) => role === 'super_admin' || role === 'admin' || role === 'marketing'

export async function listLeads(actor: Actor): Promise<Lead[]> {
  const col = collection(db(), 'marketingLeads')
  const q = isLeadManager(actor.role) ? query(col, orderBy('createdAt', 'desc')) : query(col, where('assignedTo', '==', actor.uid))
  const snap = await getDocs(q)
  return snap.docs.map((d) => normalise<Lead>(d.id, d.data())).sort((a, b) => b.createdAt - a.createdAt)
}

export async function getLead(id: string): Promise<Lead | null> {
  const snap = await getDoc(doc(db(), 'marketingLeads', id))
  return snap.exists() ? normalise<Lead>(snap.id, snap.data()) : null
}

export async function listActivities(id: string): Promise<Activity[]> {
  const snap = await getDocs(query(collection(db(), 'marketingLeads', id, 'activities'), orderBy('at', 'desc')))
  return snap.docs.map((d) => normalise<Activity>(d.id, d.data()))
}

/** Admin accounts a lead can be assigned to (visible to super admins and admins). */
export async function listAssignees(): Promise<{ uid: string; label: string; role: string }[]> {
  const snap = await getDocs(collection(db(), 'admins'))
  return snap.docs
    .map((d) => ({ uid: d.id, label: String(d.get('name') || d.get('email') || d.id), role: String(d.get('role') || 'super_admin') }))
    .filter((a) => a.role !== 'viewer')
    .sort((a, b) => a.label.localeCompare(b.label))
}

function activity(tx: Transaction | ReturnType<typeof writeBatch>, leadId: string, actor: Actor, type: Activity['type'], text: string) {
  const ref = doc(collection(db(), 'marketingLeads', leadId, 'activities'))
  ;(tx as Transaction).set(ref, { type, text: text.slice(0, 2000), by: actor.uid, byName: actor.name.slice(0, 120), at: serverTimestamp() })
}

type NewLeadFields = Omit<Lead, 'id' | 'leadNumber' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'status' | 'temperature' | 'duplicateOf' | 'followUpAt' | 'lastContactAt' | 'assignedTo' | 'assignedName'> &
  Partial<Pick<Lead, 'assignedTo' | 'assignedName' | 'followUpAt'>>

/** Takes the next lead number inside a transaction. */
async function nextNumber(tx: Transaction): Promise<number> {
  const counter = doc(db(), 'marketingCounters', 'leads')
  const snap = await tx.get(counter)
  const n = snap.exists() ? Number(snap.get('next')) : 1
  tx.set(counter, { next: n + 1 })
  return n
}

function newLeadDoc(fields: NewLeadFields, n: number, actor: Actor, duplicateOf: string | null) {
  return {
    ...fields,
    leadNumber: n,
    status: 'NEW',
    temperature: null,
    duplicateOf,
    assignedTo: fields.assignedTo ?? null,
    assignedName: fields.assignedName ?? '',
    followUpAt: fields.followUpAt ?? null,
    lastContactAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
    updatedBy: actor.uid,
  }
}

/** Adds a lead entered by hand (direct enquiry, referral, phone call). Returns its id. */
export async function createLead(fields: NewLeadFields, actor: Actor, existing: Lead[]): Promise<string> {
  const duplicateOf = findDuplicate({ phoneKey: fields.phoneKey, emailKey: fields.emailKey }, existing)
  return runTransaction(db(), async (tx) => {
    const n = await nextNumber(tx)
    const id = leadCode(n)
    tx.set(doc(db(), 'marketingLeads', id), newLeadDoc(fields, n, actor, duplicateOf))
    activity(tx, id, actor, 'created', `Added by hand (${fields.source}).`)
    if (duplicateOf) activity(tx, id, actor, 'duplicate', `Same phone or email as ${duplicateOf}. Kept as a separate lead for review.`)
    return id
  })
}

/**
 * Brings website enquiries that are not leads yet into the CRM, one lead per enquiry.
 * Safe to run any number of times, by several people at once. Returns how many were added.
 * After the Blaze upgrade the server does this automatically the moment an enquiry arrives.
 */
export async function syncEnquiries(actor: Actor, existing: Lead[]): Promise<number> {
  const enquiries = (await getDocs(query(collection(db(), 'enquiries'), orderBy('createdAt', 'asc')))).docs.map((d) => normalise<Enquiry>(d.id, d.data()))
  const linked = new Set(existing.map((l) => l.enquiryId).filter(Boolean))
  const known = [...existing]
  let added = 0
  for (const e of enquiries) {
    if (linked.has(e.id)) continue
    const attrSnap = await getDoc(doc(db(), 'enquiryAttribution', e.id))
    const attribution = attrSnap.exists() ? (normalise<Attribution & { id: string }>(attrSnap.id, attrSnap.data()) as Partial<Attribution>) : null
    if (attribution) delete (attribution as Record<string, unknown>).id
    delete (attribution as Record<string, unknown> | null)?.createdAt
    const fields = leadFromEnquiry(e, attribution)
    const duplicateOf = findDuplicate({ phoneKey: fields.phoneKey, emailKey: fields.emailKey }, known)
    const id = await runTransaction(db(), async (tx) => {
      const link = doc(db(), 'marketingLeadLinks', e.id)
      if ((await tx.get(link)).exists()) return null
      const n = await nextNumber(tx)
      const leadId = leadCode(n)
      tx.set(doc(db(), 'marketingLeads', leadId), newLeadDoc(fields, n, actor, duplicateOf))
      tx.set(link, { leadId, at: serverTimestamp() })
      activity(tx, leadId, actor, 'created', `Website enquiry received${e.createdAt ? ` on ${new Date(e.createdAt).toLocaleDateString('en-IN')}` : ''}${attribution?.sourcePage ? `, after viewing ${attribution.sourcePage}` : ''}.`)
      if (duplicateOf) activity(tx, leadId, actor, 'duplicate', `Same phone or email as ${duplicateOf}. Kept as a separate lead for review.`)
      return leadId
    })
    if (id) {
      added++
      known.push({ id, leadNumber: Number.MAX_SAFE_INTEGER, phoneKey: fields.phoneKey, emailKey: fields.emailKey } as Lead)
    }
  }
  return added
}


/** Saves a change to a lead and records it in the lead's activity history. */
export async function updateLead(lead: Lead, patch: Partial<Lead>, actor: Actor, log: { type: Activity['type']; text: string } | null): Promise<void> {
  const b = writeBatch(db())
  const { id, ...rest } = { ...lead, ...patch }
  const data: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(rest)) data[k] = v === undefined ? null : v
  data.phoneKey = phoneKey(String(data.phone ?? ''))
  data.emailKey = emailKey(String(data.email ?? ''))
  data.updatedAt = serverTimestamp()
  data.updatedBy = actor.uid
  // createdAt must stay exactly as stored; rewrite it from the server value we read.
  delete data.createdAt
  b.update(doc(db(), 'marketingLeads', id), data as Record<string, never>)
  if (log) activity(b, id, actor, log.type, log.text)
  await b.commit()
}

