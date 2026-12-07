// Lead CRM on the server (works after the Blaze upgrade):
//  - every new website enquiry becomes exactly one lead, the moment it arrives;
//  - campaign details saved just after the enquiry are added to that lead;
//  - once a day, in-app reminders for follow-ups due and leads not contacted within 24 hours.
// Nothing here sends a message to a customer, rejects a lead or deletes anything.
import './init.js'
import { getFirestore, FieldValue, Timestamp, type Transaction } from 'firebase-admin/firestore'
import { onDocumentCreated } from 'firebase-functions/firestore'
import { onSchedule } from 'firebase-functions/scheduler'
import { logger } from 'firebase-functions'
import { jobOn, recordRun } from './jobs.js'
import { claudeKey } from './assistant.js'
import { cleanAttribution, istDay, leadCode, leadFromEnquiry, remindersFor, sourceFromAttribution, type AttributionData } from './leadsCore.js'

const SYSTEM = { by: 'system', byName: 'Website' }

export async function nextNumber(tx: Transaction): Promise<number> {
  const ref = getFirestore().doc('marketingCounters/leads')
  const snap = await tx.get(ref)
  const n = snap.exists ? Number(snap.get('next')) || 1 : 1
  tx.set(ref, { next: n + 1 })
  return n
}

/** The earliest other lead with the same phone (10 digits) or email. Flags only; never merges. */
export async function findDuplicate(phoneKey: string, emailKey: string): Promise<string | null> {
  const col = getFirestore().collection('marketingLeads')
  const found: { id: string; n: number }[] = []
  if (phoneKey.length >= 10) (await col.where('phoneKey', '==', phoneKey).limit(5).get()).forEach((d) => found.push({ id: d.id, n: Number(d.get('leadNumber')) }))
  if (emailKey.includes('@')) (await col.where('emailKey', '==', emailKey).limit(5).get()).forEach((d) => found.push({ id: d.id, n: Number(d.get('leadNumber')) }))
  found.sort((a, b) => a.n - b.n)
  return found[0]?.id ?? null
}

/** Creates the lead for one enquiry unless it already has one. Returns the lead id, or null if it existed. */
export async function leadForEnquiry(enquiryId: string, enquiry: Record<string, unknown>): Promise<string | null> {
  const db = getFirestore()
  const attrSnap = await db.doc(`enquiryAttribution/${enquiryId}`).get()
  const attribution = attrSnap.exists ? cleanAttribution(attrSnap.data()) : null
  const fields = leadFromEnquiry(enquiryId, enquiry, attribution)
  const duplicateOf = await findDuplicate(fields.phoneKey, fields.emailKey)
  const created = enquiry.createdAt instanceof Timestamp ? enquiry.createdAt : null
  return db.runTransaction(async (tx) => {
    const link = db.doc(`marketingLeadLinks/${enquiryId}`)
    if ((await tx.get(link)).exists) return null
    const n = await nextNumber(tx)
    const id = leadCode(n)
    const lead = db.doc(`marketingLeads/${id}`)
    tx.set(lead, {
      ...fields, leadNumber: n, status: 'NEW', temperature: null, duplicateOf, assignedTo: null, assignedName: '', followUpAt: null, lastContactAt: null,
      createdAt: created ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: 'system', updatedBy: 'system',
    })
    tx.set(link, { leadId: id, at: FieldValue.serverTimestamp() })
    tx.set(lead.collection('activities').doc(), { type: 'created', text: `Website enquiry received${attribution?.sourcePage ? `, after viewing ${attribution.sourcePage}` : ''}.`, ...SYSTEM, at: FieldValue.serverTimestamp() })
    if (duplicateOf) tx.set(lead.collection('activities').doc(), { type: 'duplicate', text: `Same phone or email as ${duplicateOf}. Kept as a separate lead for review.`, ...SYSTEM, at: FieldValue.serverTimestamp() })
    tx.set(db.doc(`marketingNotifications/new-${id}`), { kind: 'new', leadId: id, text: `New website lead: ${fields.fullName} (${id}).`, at: FieldValue.serverTimestamp(), readAt: null })
    return id
  })
}

/** Adds campaign details to the lead when they arrive after the lead was made. Never overwrites details already there. */
export async function attachAttribution(enquiryId: string, data: Record<string, unknown>): Promise<boolean> {
  const db = getFirestore()
  const link = await db.doc(`marketingLeadLinks/${enquiryId}`).get()
  if (!link.exists) return false
  const attribution: AttributionData | null = cleanAttribution(data)
  const ref = db.doc(`marketingLeads/${String(link.get('leadId'))}`)
  return db.runTransaction(async (tx) => {
    const lead = await tx.get(ref)
    if (!lead.exists || lead.get('attribution')) return false
    const patch: FirebaseFirestore.DocumentData = { attribution, updatedAt: FieldValue.serverTimestamp(), updatedBy: 'system' }
    // Only correct the source if nobody has changed it from the default.
    if (lead.get('source') === 'website') patch.source = sourceFromAttribution(attribution)
    if (!lead.get('campaign') && attribution?.utmCampaign) patch.campaign = attribution.utmCampaign.slice(0, 150)
    tx.update(ref, patch)
    return true
  })
}

/** Writes today's reminders. One per lead, kind and day, so running twice never doubles them. */
export async function writeReminders(now = Date.now()): Promise<number> {
  const db = getFirestore()
  const col = db.collection('marketingLeads')
  const [due, fresh] = await Promise.all([
    col.where('followUpAt', '<=', now + 86400000).get(),
    col.where('status', '==', 'NEW').get(),
  ])
  const seen = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>()
  for (const d of [...due.docs, ...fresh.docs]) seen.set(d.id, d)
  const day = istDay(now)
  let written = 0
  const batch = db.batch()
  for (const [id, d] of seen) {
    const c = d.get('createdAt')
    const createdAtMs = c instanceof Timestamp ? c.toMillis() : Number(c) || now
    for (const r of remindersFor(id, { fullName: d.get('fullName'), status: d.get('status'), followUpAt: d.get('followUpAt'), lastContactAt: d.get('lastContactAt'), createdAtMs }, now)) {
      batch.set(db.doc(`marketingNotifications/${r.kind}-${id}-${day}`), { kind: r.kind, leadId: id, text: r.text, assignedTo: d.get('assignedTo') ?? null, at: FieldValue.serverTimestamp(), readAt: null }, { merge: false })
      written++
      if (written >= 450) break
    }
    if (written >= 450) break
  }
  if (written) await batch.commit()
  return written
}

export const marketingLeadFromEnquiry = onDocumentCreated('enquiries/{id}', async (event) => {
  if (!event.data) return
  try {
    const id = await leadForEnquiry(event.params.id, event.data.data())
    logger.info(id ? `Enquiry ${event.params.id} became lead ${id}.` : `Enquiry ${event.params.id} already had a lead.`)
    await recordRun('enquiryToLead', true, id ? `Enquiry became lead ${id}.` : 'Enquiry already had a lead.')
  } catch (e) {
    await recordRun('enquiryToLead', false, `Enquiry ${event.params.id} could not become a lead.`, (e as Error).message)
    throw e
  }
})

export const marketingLeadAttribution = onDocumentCreated('enquiryAttribution/{id}', async (event) => {
  if (!event.data) return
  await attachAttribution(event.params.id, event.data.data())
})

/** 9:00 every morning, India time. Also makes the weekly and monthly reports when they are switched on (Phase 10). */
export const marketingLeadReminders = onSchedule({ schedule: '0 9 * * *', timeZone: 'Asia/Kolkata', retryCount: 0, secrets: [claudeKey], timeoutSeconds: 300 }, async () => {
  if (await jobOn('leadReminders')) {
    try {
      const n = await writeReminders()
      logger.info(`Wrote ${n} lead reminders.`)
      await recordRun('leadReminders', true, `${n} reminder${n === 1 ? '' : 's'} written.`)
    } catch (e) {
      await recordRun('leadReminders', false, 'Reminders not written.', (e as Error).message)
    }
  }
  const { autoReports } = await import('./analytics.js')
  await autoReports()
})
