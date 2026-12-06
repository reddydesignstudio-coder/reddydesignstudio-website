import { getFirestore, FieldValue } from 'firebase-admin/firestore'

/** Appends an entry to the marketing audit log. Browsers cannot write or change these entries. */
export async function audit(action: string, details: Record<string, unknown>, uid: string | null): Promise<void> {
  await getFirestore().collection('marketingAuditLogs').add({ action, details, uid, at: FieldValue.serverTimestamp() })
}
