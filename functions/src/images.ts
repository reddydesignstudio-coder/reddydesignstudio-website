// Phase 6: AI image studio. Images are made only when a team member presses "Make image".
// The Gemini key is read from Secret Manager here and never reaches the browser. Every call reserves its
// cost against the monthly image limit first (budget.ts) and records the real cost afterwards.
// Nothing is published: a made image is shown to the person, who saves it to the library or discards it.
import './init.js'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { defineSecret } from 'firebase-functions/params'
import { markOut } from './alerts.js'
import { outOfCredit } from './creditsCore.js'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { reserveSpend, settleSpend } from './budget.js'
import type { Role } from './config.js'
import {
  HOURLY_LIMIT, IMAGE_MODEL, KINDS, RESERVE_INR, buildPrompt, cleanRequest, cleanSavedUrl, costInr, pickImage, requestBody,
  type GenerateResponse,
} from './imagesCore.js'

export const geminiKey = defineSecret('GEMINI_API_KEY')
const TEAM: Role[] = ['super_admin', 'admin', 'marketing']
const db = () => getFirestore()
const base = () => (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com').replace(/\/$/, '')

async function gemini(method: 'GET' | 'POST', path: string, body?: unknown, timeoutMs = 110_000): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`${base()}/v1beta/${path}`, {
    method,
    headers: { 'x-goog-api-key': geminiKey.value(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  })
  let json: unknown = null
  try { json = await res.json() } catch { /* empty body */ }
  return { status: res.status, json }
}

const apiError = (j: unknown) => ((j as { error?: { message?: string } })?.error?.message ?? '').slice(0, 200)

export const marketingImageGenerate = onCall({ secrets: [geminiKey], timeoutSeconds: 150, memory: '512MiB' }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  return generateImage(uid, request.data)
})

/** Makes one image with Gemini inside the monthly image limit (also used by the automatic content plan). */
export async function generateImage(uid: string, input: unknown): Promise<{ id: string; mimeType: string; data: string; costInr: number }> {
  const r = cleanRequest(input)
  if (typeof r === 'string') throw new HttpsError('invalid-argument', r)

  // Rate limit per person per hour.
  const now = Date.now()
  const hourRef = db().doc(`marketingImageUsage/${uid}-${Math.floor(now / 3600000)}`)
  const used = await db().runTransaction(async (tx) => {
    const s = await tx.get(hourRef)
    const n = (s.exists ? Number(s.get('count')) : 0) + 1
    if (n <= HOURLY_LIMIT) tx.set(hourRef, { uid, count: n, expiresAt: Timestamp.fromMillis(now + 2 * 86400000) })
    return n
  })
  if (used > HOURLY_LIMIT) throw new HttpsError('resource-exhausted', `You have made ${HOURLY_LIMIT} images this hour. Please wait a little.`)

  let reservation: { id: string }
  try {
    reservation = await reserveSpend('images', RESERVE_INR[r.size], { uid, purpose: `image: ${KINDS[r.kind]}` })
  } catch (e) {
    throw new HttpsError('resource-exhausted', `Image monthly limit: ${(e as Error).message}`)
  }

  let res: { status: number; json: unknown }
  try {
    res = await gemini('POST', `models/${IMAGE_MODEL}:generateContent`, requestBody(r))
  } catch (e) {
    await settleSpend(reservation.id, null)
    throw new HttpsError('unavailable', `Could not reach Google (${(e as Error).name === 'TimeoutError' ? 'timed out' : 'network'}). Nothing was charged; try again.`)
  }
  if (res.status !== 200) {
    await settleSpend(reservation.id, null)
    if (res.status === 400 && /api key/i.test(apiError(res.json))) throw new HttpsError('failed-precondition', 'The Gemini API key was refused. A super admin should check it in Secret Manager.')
    if (res.status === 401 || res.status === 403) throw new HttpsError('failed-precondition', 'The Gemini API key was refused or has no access to this model.')
    if (outOfCredit('gemini', res.status, res.json)) {
      await markOut('gemini', 'Google stopped image making: the Gemini spend cap is reached.')
      throw new HttpsError('resource-exhausted', 'The Gemini spend cap for this month is reached. The owner has been emailed.')
    }
    if (res.status === 429) throw new HttpsError('resource-exhausted', 'Google is busy or the Gemini quota is used up. Try again in a minute.')
    if (res.status === 400) throw new HttpsError('invalid-argument', `Google could not make this image: ${apiError(res.json) || 'bad request'}.`)
    throw new HttpsError('unavailable', `Google could not make the image right now (${res.status}). Try again shortly.`)
  }

  const out = res.json as GenerateResponse
  const cost = costInr(out.usageMetadata)
  // Google bills for the tokens it used even when it returns no image, so the real cost is always recorded.
  await settleSpend(reservation.id, cost)
  const picked = pickImage(out)
  const ref = db().collection('marketingImages').doc()
  await ref.set({
    kind: r.kind, look: r.look, idea: r.idea, text: r.text, ratio: r.ratio, size: r.size, hasReference: Boolean(r.reference), prompt: buildPrompt(r),
    model: IMAGE_MODEL, costInr: cost, status: 'error' in picked ? 'failed' : 'new', error: 'error' in picked ? picked.error : null,
    url: null, branded: false, uid, createdAt: FieldValue.serverTimestamp(), decidedAt: null, decidedBy: null,
  })
  await audit('image.generated', { id: ref.id, kind: r.kind, size: r.size, costInr: cost, ok: !('error' in picked) }, uid)
  if ('error' in picked) throw new HttpsError('aborted', `${picked.error} (₹${cost.toFixed(2)} was used.)`)
  return { id: ref.id, mimeType: picked.mimeType, data: picked.data, costInr: cost }
}

/** Records what the person did with a made image: saved to the library (with its Cloudinary address) or discarded. */
export const marketingImageDecide = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: unknown; decision?: unknown; url?: unknown; branded?: unknown }
  const id = String(d.id ?? '')
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) throw new HttpsError('invalid-argument', 'Unknown image.')
  const ref = db().doc(`marketingImages/${id}`)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown image.')
  if (d.decision === 'saved') {
    const url = cleanSavedUrl(d.url)
    if (!url) throw new HttpsError('invalid-argument', 'The saved image address is not a Cloudinary image.')
    await ref.update({ status: 'saved', url, branded: d.branded === true, decidedAt: FieldValue.serverTimestamp(), decidedBy: uid })
  } else if (d.decision === 'discarded') {
    await ref.update({ status: 'discarded', decidedAt: FieldValue.serverTimestamp(), decidedBy: uid })
  } else throw new HttpsError('invalid-argument', 'Choose save or discard.')
  await audit(`image.${d.decision}`, { id }, uid)
  return { ok: true }
})

/** Connection test for the Integrations page: reads the model's details, which is free. */
export async function testGemini(): Promise<{ ok: boolean; message: string; account?: string }> {
  try {
    const r = await gemini('GET', `models/${IMAGE_MODEL}`, undefined, 20_000)
    if (r.status === 200) return { ok: true, message: `The key works and ${IMAGE_MODEL} is available.`, account: `Model: ${IMAGE_MODEL}` }
    if (r.status === 404) return { ok: false, message: `The key works, but ${IMAGE_MODEL} is not available to it.` }
    if (r.status === 400 || r.status === 401 || r.status === 403) return { ok: false, message: 'The Gemini API key was refused.' }
    return { ok: false, message: `Google answered ${r.status}: ${apiError(r.json)}` }
  } catch (e) {
    return { ok: false, message: `Could not reach Google: ${(e as Error).message}` }
  }
}

export const marketingGeminiTest = onCall({ secrets: [geminiKey] }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  const r = await testGemini()
  await db().doc('marketingIntegrations/imageGeneration').set({
    status: r.ok ? 'connected' : 'error', account: r.ok ? r.account : null, lastError: r.ok ? null : r.message, lastTestedAt: FieldValue.serverTimestamp(),
  }, { merge: true })
  await audit('integration.test', { id: 'imageGeneration', ok: r.ok, message: r.message }, uid)
  return { ok: r.ok, message: r.message }
})
