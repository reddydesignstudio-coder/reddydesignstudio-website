import { getFirestore } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/https'
import { ROLES, type Role } from './config.js'

/** The caller's role, read from admins/{uid}. Admins added before roles existed are super admins. */
export async function roleOf(uid: string): Promise<Role | null> {
  const snap = await getFirestore().doc(`admins/${uid}`).get()
  if (!snap.exists) return null
  const r = snap.get('role')
  return ROLES.includes(r) ? (r as Role) : r === undefined ? 'super_admin' : null
}

/** Throws unless the signed-in caller has one of the given roles. Returns uid and role. */
export async function requireRole(request: CallableRequest, allowed: readonly Role[]): Promise<{ uid: string; role: Role }> {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Please sign in.')
  const role = await roleOf(uid)
  if (!role || !allowed.includes(role)) throw new HttpsError('permission-denied', 'Your role does not allow this.')
  return { uid, role }
}
