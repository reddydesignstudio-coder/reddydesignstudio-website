// Phase 10: the automation centre. Each automatic job checks its switch here and records its last run,
// so the team can see what ran, when, and whether it worked. Switches that already lived elsewhere
// (AI lead rating, WhatsApp thank-you and auto-reply) are read from their own settings, not copied.
import './init.js'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { automation, type JobId } from './analyticsCore.js'

const db = () => getFirestore()

export async function loadAutomation(): Promise<Record<JobId, boolean>> {
  const [a, assistant, wa] = await Promise.all([
    db().doc('marketingSettings/automation').get(),
    db().doc('marketingSettings/assistant').get(),
    db().doc('marketingSettings/whatsapp').get(),
  ])
  const raw: Record<string, unknown> = { ...(a.data() ?? {}) }
  raw.autoQualify = assistant.exists ? assistant.get('autoQualify') !== false : true
  raw.waThanks = wa.get('enquiryThanks.enabled') === true
  raw.waAutoAck = wa.get('autoAck.enabled') === true
  return automation(raw)
}

export async function jobOn(id: JobId): Promise<boolean> {
  try {
    return (await loadAutomation())[id]
  } catch (e) {
    logger.warn('automation settings unreadable; job skipped', id, (e as Error).message)
    return false
  }
}

/** Records the last run of a job. Never throws: a logging failure must not break the job itself. */
export async function recordRun(id: JobId, ok: boolean, summary: string, error: string | null = null): Promise<void> {
  try {
    await db().doc(`marketingJobRuns/${id}`).set({
      lastRunAt: Date.now(), ok, summary: summary.slice(0, 300), error: error ? error.slice(0, 300) : null,
      ...(ok ? { lastOkAt: Date.now() } : { lastErrorAt: Date.now() }),
    }, { merge: true })
  } catch (e) {
    logger.warn('could not record job run', id, (e as Error).message)
  }
}
