// Phase 8: AI reel & video studio.
// Paid steps happen only when a team member presses a button and confirms the shown price:
//   storyboard (Claude, about ₹0.50), one clip per scene (Kling, about ₹40 each), voiceover (Sarvam, a few rupees).
// Putting the reel together (ffmpeg) runs on the server and costs nothing extra. Nothing is published from here.
// Keys come from Secret Manager; every paid call reserves its cost against the monthly cap first (budget.ts).
import './init.js'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { defineSecret } from 'firebase-functions/params'
import { requireRole } from './roles.js'
import { markOut } from './alerts.js'
import { outOfCredit } from './creditsCore.js'
import { audit } from './audit.js'
import { reserveSpend, settleSpend } from './budget.js'
import type { Role } from './config.js'
import { claudeKey, paidCall } from './assistant.js'
import { QUALIFY_MODEL } from './assistantCore.js'
import {
  LANGUAGES, MAX_SCENES, assFor, MAX_VOICE_CHARS, MIN_SCENES, SPEAKERS, STORYBOARD_SCHEMA, STORYBOARD_SYSTEM, VOICE_MODEL,
  cleanCloudinary, cleanStoryboard, clipRequest, isStill, startFrameUrl, decodePng, ffmpegArgs, isCloudinaryAsset, missingForAssembly, parseTask,
  sceneKey, storyboardPrompt, toScenes, videoSettings, voiceCostInr, voiceKey, voiceRequest, voiceText, type Language, type Scene, type Speaker, type VideoSettings,
} from './reelsCore.js'

/** Kling's single API key ("api-key-kling-…"), sent as a Bearer token. It replaced the old Access Key + Secret Key pair. */
export const klingKey = defineSecret('KLING_API_KEY')
export const sarvamKey = defineSecret('SARVAM_API_KEY')
const TEAM: Role[] = ['super_admin', 'admin', 'marketing']
const db = () => getFirestore()
const run = promisify(execFile)
/** Liberation Sans Bold (SIL OFL), shipped with the functions for captions that ffmpeg draws itself. */
export const FONTS_DIR = fileURLToPath(new URL('../assets/fonts/', import.meta.url)).replace(/\/$/, '')

export async function settings(): Promise<VideoSettings> {
  return videoSettings((await db().doc('marketingSettings/video').get()).data())
}

// ---------- Providers ----------

export async function kling(cfg: VideoSettings, method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const base = (process.env.KLING_API_BASE || cfg.klingBase).replace(/\/$/, '')
  const res = await fetch(`${base}/${path}`, {
    method,
    headers: { authorization: `Bearer ${klingKey.value().trim()}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { status: res.status, json }
}

export function klingProblem(r: { status: number; json: Record<string, unknown> }): string | null {
  const code = Number(r.json.code ?? (r.status === 200 ? 0 : -1))
  if (r.status === 200 && code === 0) return null
  const msg = String(r.json.message ?? '').slice(0, 200)
  if (r.status === 401 || (code >= 1000 && code <= 1004)) return 'The Kling keys were refused. A super admin should check them in Secret Manager.'
  if (code >= 1100 && code <= 1103) return `Your Kling account cannot pay for this (${msg || 'no resource pack or balance'}). Top up Kling prepaid credits first.`
  if (r.status === 429) return 'Kling is busy. Try again in a minute.'
  return `Kling answered ${r.status}${msg ? `: ${msg}` : ''}.`
}

export async function cloudinaryUpload(c: { cloud: string; preset: string }, file: string | Blob, name: string): Promise<string> {
  const base = (process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com').replace(/\/$/, '')
  const form = new FormData()
  form.append('upload_preset', c.preset)
  if (typeof file === 'string') form.append('file', file)
  else form.append('file', file, name)
  const res = await fetch(`${base}/v1_1/${c.cloud}/video/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(240_000) })
  const j = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } }
  if (!res.ok || !isCloudinaryAsset(j.secure_url, c.cloud, 'video')) throw new Error(`Cloudinary did not take the file: ${j.error?.message ?? res.status}`)
  return j.secure_url
}

// ---------- Helpers ----------

export async function loadReel(id: unknown) {
  const rid = String(id ?? '')
  if (!/^[A-Za-z0-9]{10,40}$/.test(rid)) throw new HttpsError('invalid-argument', 'Unknown reel.')
  const ref = db().doc(`marketingReels/${rid}`)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('not-found', 'This reel was deleted.')
  return { ref, id: rid, data: snap.data()! }
}

export function cloud(v: unknown) {
  const c = cleanCloudinary(v)
  if (!c) throw new HttpsError('failed-precondition', 'Photo uploads (Cloudinary) are not set up on this site.')
  return c
}

/** Recomputes the reel's total cost and whether a paid step is still running. */
async function refreshTotals(ref: FirebaseFirestore.DocumentReference) {
  const d = (await ref.get()).data() ?? {}
  const clips = Object.values((d.clips ?? {}) as Record<string, { costInr?: number; status?: string }>)
  const total = clips.reduce((s, c) => s + (Number(c.costInr) || 0), 0) + (Number(d.voiceCostTotal) || 0)
  await ref.update({ costInr: Math.round(total * 100) / 100, busy: clips.some((c) => c.status === 'running') || d.status === 'assembling' })
}

/** Daily limit per person, the monthly budget reservation and the Kling request for one paid clip.
 *  If Kling does not start the clip, the reservation is released and nothing is recorded as spent. */
export async function startPaidClip(uid: string, cfg: VideoSettings, scene: Scene, purpose: string): Promise<{ taskId: string; path: string; reservationId: string }> {
  // Daily limit per person, so a slip of the finger cannot run up the bill.
  const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)
  const usageRef = db().doc(`marketingReelUsage/${uid}-${day}`)
  const used = await db().runTransaction(async (tx) => {
    const s = await tx.get(usageRef)
    const n = (s.exists ? Number(s.get('count')) : 0) + 1
    if (n <= cfg.dailyClipLimit) tx.set(usageRef, { uid, day, count: n, expiresAt: Timestamp.fromMillis(Date.now() + 3 * 86400000) })
    return n
  })
  if (used > cfg.dailyClipLimit) throw new HttpsError('resource-exhausted', `You have started ${cfg.dailyClipLimit} paid clips today. That is the daily limit.`)

  let reservation: { id: string }
  try {
    reservation = await reserveSpend('video', cfg.inrPerClip, { uid, purpose })
  } catch (e) {
    throw new HttpsError('resource-exhausted', `Video monthly limit: ${(e as Error).message}`)
  }
  const req = clipRequest(scene, cfg)
  let r: { status: number; json: Record<string, unknown> }
  try {
    r = await kling(cfg, 'POST', req.path, req.body)
  } catch (e) {
    await settleSpend(reservation.id, null)
    throw new HttpsError('unavailable', `Could not reach Kling (${(e as Error).name === 'TimeoutError' ? 'timed out' : 'network'}). Nothing was charged.`)
  }
  const problem = klingProblem(r)
  const taskId = String((r.json.data as { task_id?: unknown } | undefined)?.task_id ?? '')
  if (problem || !taskId) {
    await settleSpend(reservation.id, null)
    if (outOfCredit('kling', r.status, r.json)) await markOut('kling', problem ?? 'Kling has no units left.')
    throw new HttpsError('failed-precondition', problem ?? 'Kling did not start the clip.')
  }
  return { taskId, path: req.path, reservationId: reservation.id }
}

/** Every finished clip is also kept in the clip library, so it can be used in any later reel without paying again. */
async function addToLibrary(c: { url: string; visual: string; imageUrl: string; costInr: number; by: string; source: 'library' | 'reel'; reelId?: string }) {
  await db().collection('marketingClips').add({
    status: 'done', label: c.visual.slice(0, 80), url: c.url, visual: c.visual, imageUrl: c.imageUrl, costInr: c.costInr, source: c.source,
    reelId: c.reelId ?? null, by: c.by, createdAt: FieldValue.serverTimestamp(), endedAt: Date.now(),
  })
}

// ---------- Storyboard ----------

export const marketingReelStoryboard = onCall({ secrets: [claudeKey] }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  return writeStoryboard(uid, request.data)
})

/** Claude plans the reel's shots, captions and voiceover lines (also used by the automatic content plan). */
export async function writeStoryboard(uid: string, input: unknown) {
  const d = (input ?? {}) as { brief?: unknown; scenes?: unknown; language?: unknown; photos?: unknown }
  const brief = String(d.brief ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, 1200)
  if (brief.length < 10) throw new HttpsError('invalid-argument', 'Describe the reel in a sentence or two first.')
  const n = Math.min(MAX_SCENES, Math.max(MIN_SCENES, Math.round(Number(d.scenes) || 4)))
  const language = (d.language as string) in LANGUAGES ? (d.language as Language) : 'en-IN'
  const photos = (Array.isArray(d.photos) ? d.photos : []).slice(0, n).map((p) => String(p ?? '').slice(0, 300)).filter(Boolean)
  const { res, cost } = await paidCall({
    model: QUALIFY_MODEL,
    max_tokens: 3000,
    system: STORYBOARD_SYSTEM,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: STORYBOARD_SCHEMA as unknown as Record<string, unknown> } },
    messages: [{ role: 'user', content: storyboardPrompt({ brief, scenes: n, language, photos }) }],
  }, 1, { uid, purpose: 'reel storyboard' })
  const text = res.content.find((b) => b.type === 'text')
  let parsed: unknown = null
  try { parsed = text && text.type === 'text' ? JSON.parse(text.text) : null } catch { parsed = null }
  const s = cleanStoryboard(parsed)
  if (!s) throw new HttpsError('unavailable', `Claude did not return a storyboard (₹${cost.toFixed(2)} was used). Try again.`)
  return { ...s, costInr: cost }
}

// ---------- Clips ----------

export const marketingReelClip = onCall({ secrets: [klingKey] }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  return startReelClip(uid, (request.data as { id?: unknown })?.id, Number((request.data as { index?: unknown })?.index))
})

/** Starts the paid Kling clip for one scene of a reel (also used by the automatic content plan). */
export async function startReelClip(uid: string, reelId: unknown, index: number) {
  const { ref, id, data } = await loadReel(reelId)
  const scenes = toScenes(data.scenes)
  if (!Number.isInteger(index) || index < 0 || index >= scenes.length) throw new HttpsError('invalid-argument', 'Unknown scene.')
  const scene = scenes[index]
  if (scene.visual.length < 10) throw new HttpsError('invalid-argument', 'Describe the shot for this scene first.')
  if (scene.imageUrl && !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\//.test(scene.imageUrl)) throw new HttpsError('invalid-argument', 'The start photo must come from the image library.')
  const key = sceneKey(scene)
  const existing = (data.clips ?? {})[index] as { status?: string; key?: string } | undefined
  if (existing?.status === 'running') throw new HttpsError('failed-precondition', 'This clip is already being made.')
  if (existing?.status === 'done' && existing.key === key) throw new HttpsError('failed-precondition', 'This scene already has a clip for this shot. Change the shot to make a new one.')

  const cfg = await settings()
  const { taskId, path, reservationId } = await startPaidClip(uid, cfg, scene, `reel clip ${index + 1}: ${String(data.title ?? '').slice(0, 60)}`)
  await ref.update({
    [`clips.${index}`]: { status: 'running', taskId, path, key, visual: scene.visual, imageUrl: scene.imageUrl, reservationId, startedAt: Date.now(), by: uid, costInr: 0 },
    busy: true,
  })
  await audit('reel.clip.started', { id, index, taskId, estimateInr: cfg.inrPerClip, model: cfg.klingModel, mode: cfg.klingMode }, uid)
  return { ok: true, estimateInr: cfg.inrPerClip }
}

/** Asks Kling how a clip is doing. When it is ready, the clip is copied to Cloudinary (Kling's own links expire). */
export const marketingReelClipCheck = onCall({ secrets: [klingKey], timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const index = Number((request.data as { index?: unknown })?.index)
  const c = cloud((request.data as { cloudinary?: unknown })?.cloudinary)
  return checkReelClip(uid, (request.data as { id?: unknown })?.id, index, c)
})

/** Asks Kling about one running clip and, when it is ready, settles its cost and copies it to Cloudinary. */
export async function checkReelClip(uid: string, reelId: unknown, index: number, c: { cloud: string; preset: string }): Promise<{ state: string; url?: string; error?: string; note?: string }> {
  const { ref, id, data } = await loadReel(reelId)
  const clip = (data.clips ?? {})[index] as { status?: string; taskId?: string; path?: string; reservationId?: string; visual?: string; imageUrl?: string; by?: string } | undefined
  if (!clip || clip.status !== 'running' || !clip.taskId || !clip.path) return { state: clip?.status ?? 'none' }
  const cfg = await settings()
  let r: { status: number; json: Record<string, unknown> }
  try {
    r = await kling(cfg, 'GET', `${clip.path}/${encodeURIComponent(clip.taskId)}`)
  } catch {
    return { state: 'running' }
  }
  const problem = klingProblem(r)
  if (problem) return { state: 'running', note: problem }
  const t = parseTask(r.json)
  if (t.state === 'running') return { state: 'running' }

  // Claim the clip so two checks cannot settle it twice.
  const claimed = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    const cur = (s.get('clips') ?? {})[index]
    if (!cur || cur.status !== 'running' || cur.taskId !== clip.taskId) return false
    tx.update(ref, { [`clips.${index}.status`]: 'saving' })
    return true
  })
  if (!claimed) return { state: 'running' }

  if (t.state === 'failed') {
    // Kling does not charge for a clip it could not make, so the reservation is released.
    if (clip.reservationId) await settleSpend(clip.reservationId, null)
    await ref.update({ [`clips.${index}`]: { ...clip, status: 'failed', error: t.error, costInr: 0, endedAt: Date.now() } })
    await refreshTotals(ref)
    await audit('reel.clip.failed', { id, index, error: t.error }, uid)
    return { state: 'failed', error: t.error }
  }
  if (clip.reservationId) await settleSpend(clip.reservationId, cfg.inrPerClip)
  let url: string
  try {
    url = await cloudinaryUpload(c, t.url, `clip-${index + 1}.mp4`)
  } catch (e) {
    // Paid for, but the copy failed: keep Kling's link (valid for about 30 days) so the next check can retry the copy.
    await ref.update({ [`clips.${index}`]: { ...clip, status: 'running', reservationId: null, costInr: cfg.inrPerClip, klingUrl: t.url } })
    await refreshTotals(ref)
    return { state: 'running', note: (e as Error).message }
  }
  await ref.update({ [`clips.${index}`]: { ...clip, status: 'done', url, reservationId: null, costInr: cfg.inrPerClip, endedAt: Date.now() } })
  await refreshTotals(ref)
  const made = clip as { visual?: string; imageUrl?: string; by?: string }
  await addToLibrary({ url, visual: String(made.visual ?? ''), imageUrl: String(made.imageUrl ?? ''), costInr: cfg.inrPerClip, by: String(made.by ?? uid), source: 'reel', reelId: id })
  await audit('reel.clip.done', { id, index, costInr: cfg.inrPerClip }, uid)
  return { state: 'done', url }
}

// ---------- Clip library ----------
// Clips can be made ahead of time (for example to use prepaid Kling units before they expire) and kept on Cloudinary.
// Any saved clip can then be put into a scene of any reel for free.

const CLOUDINARY_PHOTO = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\//

export const marketingClipMake = onCall({ secrets: [klingKey] }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { visual?: unknown; imageUrl?: unknown; label?: unknown }
  const scene: Scene = { ...toScenes([{ visual: d.visual, imageUrl: d.imageUrl }])[0] }
  if (scene.visual.length < 10) throw new HttpsError('invalid-argument', 'Describe the shot first.')
  if (scene.imageUrl && !CLOUDINARY_PHOTO.test(scene.imageUrl)) throw new HttpsError('invalid-argument', 'The start photo must come from the image library.')
  const label = String(d.label ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, 80) || scene.visual.slice(0, 80)
  const cfg = await settings()
  const { taskId, path, reservationId } = await startPaidClip(uid, cfg, scene, `library clip: ${label.slice(0, 60)}`)
  const ref = await db().collection('marketingClips').add({
    status: 'running', label, visual: scene.visual, imageUrl: scene.imageUrl, taskId, path, reservationId, costInr: 0, source: 'library',
    reelId: null, by: uid, createdAt: FieldValue.serverTimestamp(), startedAt: Date.now(),
  })
  await audit('clip.started', { id: ref.id, taskId, estimateInr: cfg.inrPerClip, model: cfg.klingModel, mode: cfg.klingMode }, uid)
  return { id: ref.id, estimateInr: cfg.inrPerClip }
})

export const marketingClipCheck = onCall({ secrets: [klingKey], timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const c = cloud((request.data as { cloudinary?: unknown })?.cloudinary)
  const cid = String((request.data as { id?: unknown })?.id ?? '')
  if (!/^[A-Za-z0-9]{10,40}$/.test(cid)) throw new HttpsError('invalid-argument', 'Unknown clip.')
  const ref = db().doc(`marketingClips/${cid}`)
  const clip = (await ref.get()).data() as { status?: string; taskId?: string; path?: string; reservationId?: string | null } | undefined
  if (!clip) throw new HttpsError('not-found', 'This clip was deleted.')
  if (clip.status !== 'running' || !clip.taskId || !clip.path) return { state: clip.status ?? 'none' }
  const cfg = await settings()
  let r: { status: number; json: Record<string, unknown> }
  try {
    r = await kling(cfg, 'GET', `${clip.path}/${encodeURIComponent(clip.taskId)}`)
  } catch {
    return { state: 'running' }
  }
  const problem = klingProblem(r)
  if (problem) return { state: 'running', note: problem }
  const t = parseTask(r.json)
  if (t.state === 'running') return { state: 'running' }
  const claimed = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    if (s.get('status') !== 'running' || s.get('taskId') !== clip.taskId) return false
    tx.update(ref, { status: 'saving' })
    return true
  })
  if (!claimed) return { state: 'running' }
  if (t.state === 'failed') {
    if (clip.reservationId) await settleSpend(clip.reservationId, null)
    await ref.update({ status: 'failed', error: t.error, costInr: 0, reservationId: null, endedAt: Date.now() })
    await audit('clip.failed', { id: cid, error: t.error }, uid)
    return { state: 'failed', error: t.error }
  }
  if (clip.reservationId) await settleSpend(clip.reservationId, cfg.inrPerClip)
  let url: string
  try {
    url = await cloudinaryUpload(c, t.url, 'clip.mp4')
  } catch (e) {
    // Paid for, but the copy failed: keep Kling's link (valid for about 30 days) so the next check can retry the copy.
    await ref.update({ status: 'running', reservationId: null, costInr: cfg.inrPerClip, klingUrl: t.url })
    return { state: 'running', note: (e as Error).message }
  }
  await ref.update({ status: 'done', url, reservationId: null, costInr: cfg.inrPerClip, endedAt: Date.now() })
  await audit('clip.done', { id: cid, costInr: cfg.inrPerClip }, uid)
  return { state: 'done', url }
})

/** Puts a saved clip into one scene of a reel. Free: the clip was paid for when it was made. */
export const marketingReelUseClip = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const index = Number((request.data as { index?: unknown })?.index)
  const cid = String((request.data as { clipId?: unknown })?.clipId ?? '')
  if (!/^[A-Za-z0-9]{10,40}$/.test(cid)) throw new HttpsError('invalid-argument', 'Unknown clip.')
  const { ref, id, data } = await loadReel((request.data as { id?: unknown })?.id)
  if (data.status === 'assembling') throw new HttpsError('failed-precondition', 'This reel is being put together. Try again in a minute.')
  const scenes = toScenes(data.scenes)
  if (!Number.isInteger(index) || index < 0 || index >= scenes.length) throw new HttpsError('invalid-argument', 'Unknown scene.')
  if ((data.clips ?? {})[index]?.status === 'running') throw new HttpsError('failed-precondition', 'A clip is still being made for this scene.')
  const saved = (await db().doc(`marketingClips/${cid}`).get()).data()
  if (!saved || saved.status !== 'done' || typeof saved.url !== 'string') throw new HttpsError('failed-precondition', 'This clip is not ready.')
  const scene = scenes[index]
  await ref.update({
    [`clips.${index}`]: { status: 'done', url: saved.url, key: sceneKey(scene), visual: scene.visual, imageUrl: scene.imageUrl, costInr: 0, libraryClipId: cid, by: uid, endedAt: Date.now() },
  })
  await refreshTotals(ref)
  await audit('reel.clip.fromLibrary', { id, index, clipId: cid }, uid)
  return { url: saved.url }
})

// ---------- Voiceover ----------

export const marketingReelVoice = onCall({ secrets: [sarvamKey], timeoutSeconds: 120 }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const c = cloud((request.data as { cloudinary?: unknown })?.cloudinary)
  return makeReelVoice(uid, (request.data as { id?: unknown })?.id, c)
})

/** Reads the reel's voiceover with Sarvam (reused for free when the lines have not changed). */
export async function makeReelVoice(uid: string, reelId: unknown, c: { cloud: string; preset: string }): Promise<{ url: string; costInr: number; reused: boolean }> {
  const { ref, id, data } = await loadReel(reelId)
  const language: Language = data.language in LANGUAGES ? data.language : 'en-IN'
  const speaker: Speaker = data.speaker in SPEAKERS ? data.speaker : 'shubh'
  const text = voiceText(toScenes(data.scenes))
  if (text.length < 5) throw new HttpsError('invalid-argument', 'Write the voiceover lines first.')
  if (text.length > MAX_VOICE_CHARS) throw new HttpsError('invalid-argument', `The voiceover is too long (${text.length} characters; ${MAX_VOICE_CHARS} at most).`)
  const key = voiceKey(text, language, speaker)
  if (data.voice?.key === key && data.voice?.url) return { url: data.voice.url, costInr: 0, reused: true }

  const estimate = voiceCostInr(text.length)
  let reservation: { id: string }
  try {
    reservation = await reserveSpend('voice', Math.max(0.01, estimate), { uid, purpose: `reel voiceover: ${String(data.title ?? '').slice(0, 60)}` })
  } catch (e) {
    throw new HttpsError('resource-exhausted', `Voiceover monthly limit: ${(e as Error).message}`)
  }
  let res: Response
  try {
    res = await fetch(`${(process.env.SARVAM_API_BASE || 'https://api.sarvam.ai').replace(/\/$/, '')}/text-to-speech`, {
      method: 'POST',
      headers: { 'api-subscription-key': sarvamKey.value(), 'content-type': 'application/json' },
      body: JSON.stringify(voiceRequest(text, language, speaker)),
      signal: AbortSignal.timeout(90_000),
    })
  } catch (e) {
    await settleSpend(reservation.id, null)
    throw new HttpsError('unavailable', `Could not reach Sarvam (${(e as Error).name}). Nothing was charged.`)
  }
  const j = (await res.json().catch(() => ({}))) as { audios?: string[]; error?: { message?: string }; message?: string }
  const audio = res.ok ? j.audios?.[0] : undefined
  if (!audio) {
    await settleSpend(reservation.id, null)
    if (res.status === 401 || res.status === 403) throw new HttpsError('failed-precondition', 'The Sarvam key was refused. A super admin should check it in Secret Manager.')
    if (outOfCredit('sarvam', res.status, j)) {
      await markOut('sarvam', 'Sarvam says no credits are left.')
      throw new HttpsError('resource-exhausted', 'Sarvam credits are used up. The owner has been emailed; top up in the Sarvam dashboard, then try again.')
    }
    if (res.status === 429) throw new HttpsError('resource-exhausted', 'Sarvam is busy or out of credits. Try again later.')
    throw new HttpsError('unavailable', `Sarvam could not read the voiceover (${res.status}${j.error?.message ? `: ${j.error.message.slice(0, 150)}` : ''}).`)
  }
  await settleSpend(reservation.id, estimate)
  let url: string
  try {
    url = await cloudinaryUpload(c, new Blob([Buffer.from(audio, 'base64')], { type: 'audio/wav' }), 'voiceover.wav')
  } catch (e) {
    await ref.update({ voiceCostTotal: FieldValue.increment(estimate) })
    await refreshTotals(ref)
    throw new HttpsError('unavailable', `${(e as Error).message} (₹${estimate.toFixed(2)} was used.)`)
  }
  await ref.update({ voice: { url, key, model: VOICE_MODEL, chars: text.length, text, language, speaker, at: Date.now() }, voiceCostTotal: FieldValue.increment(estimate) })
  await refreshTotals(ref)
  await audit('reel.voice', { id, chars: text.length, costInr: estimate, language, speaker }, uid)
  return { url, costInr: estimate, reused: false }
}

// ---------- Assembly ----------

export const marketingReelAssemble = onCall({ timeoutSeconds: 540, memory: '2GiB', cpu: 2 }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: unknown; cloudinary?: unknown; overlays?: unknown; endCard?: unknown; useVoice?: unknown }
  const c = cloud(d.cloudinary)
  const endCard = decodePng(d.endCard)
  if (!endCard) throw new HttpsError('invalid-argument', 'The end card image is missing.')
  const overlays = (Array.isArray(d.overlays) ? d.overlays : []).map((o) => (o ? decodePng(o) : null))
  return assembleReel(uid, d.id, c, { overlays, endCard, useVoice: d.useVoice as boolean | undefined })
})

/** Puts the reel together with ffmpeg. Captions come as PNG overlays drawn in the browser, or (automatic reels)
 *  are drawn by ffmpeg from the scenes' on-screen text when `drawCaptions` is set. */
export async function assembleReel(uid: string, reelId: unknown, c: { cloud: string; preset: string },
  o: { overlays: (Buffer | null)[]; endCard: Buffer; useVoice?: boolean; drawCaptions?: boolean }): Promise<{ url: string }> {
  const d = { useVoice: o.useVoice }
  const { ref, id, data } = await loadReel(reelId)
  const scenes = toScenes(data.scenes)
  const clips = (data.clips ?? {}) as Record<string, { status: 'running' | 'done' | 'failed'; url?: string; key?: string }>
  const missing = missingForAssembly({ scenes, clips })
  if (missing.length) throw new HttpsError('failed-precondition', `Still needed: ${missing.join(', ')}.`)
  const endCard = o.endCard
  const overlays = o.overlays.slice(0, scenes.length)
  const useVoice = d.useVoice !== false && Boolean(data.voice?.url) && data.voice?.key === voiceKey(voiceText(scenes), data.language, data.speaker)
  if (d.useVoice === true && !useVoice) throw new HttpsError('failed-precondition', 'The voiceover is out of date. Make it again after changing the lines.')
  // A free 'still' scene uses its photo (cropped to 9:16 by Cloudinary) instead of a paid clip.
  const stills = scenes.map((s) => (isStill(s) ? s.move ?? 'push' : null))
  if (!scenes.every((s, i) => (stills[i] ? isCloudinaryAsset(s.imageUrl, c.cloud, 'image') : isCloudinaryAsset(clips[i]?.url, c.cloud, 'video')))) {
    throw new HttpsError('failed-precondition', 'A clip or photo is not on this studio’s Cloudinary account.')
  }
  const urls = scenes.map((s, i) => (stills[i] ? startFrameUrl(s.imageUrl) : clips[i].url!))
  const music = data.musicUrl && isCloudinaryAsset(data.musicUrl, c.cloud, 'video') ? String(data.musicUrl) : null

  const started = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    if (s.get('status') === 'assembling' && Date.now() - Number(s.get('assemblingAt') ?? 0) < 600_000) return false
    tx.update(ref, { status: 'assembling', assemblingAt: Date.now(), busy: true, error: null })
    return true
  })
  if (!started) throw new HttpsError('failed-precondition', 'This reel is already being put together.')

  const dir = await mkdtemp(join(tmpdir(), 'reel-'))
  try {
    const fetchTo = async (url: string, name: string) => {
      // CLOUDINARY_DELIVERY_BASE is set only in the emulator tests, where a fake Cloudinary serves the files.
      const from = process.env.CLOUDINARY_DELIVERY_BASE ? url.replace('https://res.cloudinary.com', process.env.CLOUDINARY_DELIVERY_BASE) : url
      const r = await fetch(from, { signal: AbortSignal.timeout(120_000) })
      if (!r.ok) throw new Error(`Could not download ${name} (${r.status}).`)
      const p = join(dir, name)
      await writeFile(p, Buffer.from(await r.arrayBuffer()))
      return p
    }
    const clipFiles = await Promise.all(urls.map((u, i) => fetchTo(u, stills[i] ? `photo${i}.jpg` : `clip${i}.mp4`)))
    const ovFiles = await Promise.all(scenes.map(async (_, i) => {
      const b = overlays[i]
      if (!b) return null
      const p = join(dir, `ov${i}.png`)
      await writeFile(p, b)
      return p
    }))
    const endFile = join(dir, 'end.png')
    await writeFile(endFile, endCard)
    const voiceFile = useVoice ? await fetchTo(data.voice.url, 'voice.wav') : null
    const musicFile = music ? await fetchTo(music, 'music') : null
    const out = join(dir, 'reel.mp4')
    let subs: { file: string; fontsDir: string } | null = null
    if (o.drawCaptions) {
      subs = { file: join(dir, 'captions.ass'), fontsDir: FONTS_DIR }
      await writeFile(subs.file, assFor(scenes))
    }
    const ffmpeg = createRequire(import.meta.url)('ffmpeg-static') as string
    await run(ffmpeg, ffmpegArgs({ clips: clipFiles, stills, overlays: ovFiles, endCard: endFile, voice: voiceFile, music: musicFile, out, preset: process.env.FFMPEG_PRESET || 'medium', subs }),
      { timeout: 420_000, maxBuffer: 10 * 1024 * 1024 })
    const file = new Blob([await readFile(out)], { type: 'video/mp4' })
    const url = await cloudinaryUpload(c, file, 'reel.mp4')
    await ref.update({ status: 'ready', videoUrl: url, withVoice: Boolean(voiceFile), withMusic: Boolean(musicFile), assembledAt: Date.now(), error: null })
    await refreshTotals(ref)
    await audit('reel.assembled', { id, scenes: scenes.length, voice: Boolean(voiceFile), music: Boolean(musicFile) }, uid)
    return { url }
  } catch (e) {
    const msg = String((e as { stderr?: string }).stderr || (e as Error).message).slice(0, 300)
    await ref.update({ status: 'failed', error: msg })
    await refreshTotals(ref)
    throw new HttpsError('internal', `The reel could not be put together: ${msg}`)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/** Kling's free resource-pack query (QPS ≤ 1), used by the hourly credit check. */
export async function klingAccountCosts(): Promise<{ status: number; json: Record<string, unknown> }> {
  const cfg = await settings()
  const now = Date.now()
  return kling(cfg, 'GET', `account/costs?start_time=${now - 365 * 86400000}&end_time=${now}`)
}

// ---------- Connection tests ----------

/** Lists one recent Kling task, which costs nothing, to prove the keys work. */
export async function testKling(): Promise<{ ok: boolean; message: string; account?: string }> {
  try {
    const cfg = await settings()
    const r = await kling(cfg, 'GET', 'v1/videos/text2video?pageNum=1&pageSize=1')
    const problem = klingProblem(r)
    if (problem) return { ok: false, message: problem }
    return { ok: true, message: `The Kling keys work. Clips use ${cfg.klingModel} (${cfg.klingMode}), recorded at ₹${cfg.inrPerClip} each.`, account: `Model ${cfg.klingModel} ${cfg.klingMode}` }
  } catch (e) {
    return { ok: false, message: `Could not reach Kling: ${(e as Error).message}` }
  }
}

export const marketingKlingTest = onCall({ secrets: [klingKey] }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  const r = await testKling()
  await db().doc('marketingIntegrations/videoGeneration').set({
    status: r.ok ? 'connected' : 'error', account: r.ok ? r.account : null, lastError: r.ok ? null : r.message, lastTestedAt: FieldValue.serverTimestamp(),
  }, { merge: true })
  await audit('integration.test', { id: 'videoGeneration', ok: r.ok, message: r.message }, uid)
  return { ok: r.ok, message: r.message }
})

/** Sarvam has no free check, so the test reads one word ("Namaste"), which costs about 2 paise and is recorded. */
export const marketingSarvamTest = onCall({ secrets: [sarvamKey] }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  let r: { ok: boolean; message: string; account?: string }
  let reservation: { id: string } | null = null
  try {
    reservation = await reserveSpend('voice', 0.03, { uid, purpose: 'Sarvam connection test' })
    const res = await fetch(`${(process.env.SARVAM_API_BASE || 'https://api.sarvam.ai').replace(/\/$/, '')}/text-to-speech`, {
      method: 'POST',
      headers: { 'api-subscription-key': sarvamKey.value(), 'content-type': 'application/json' },
      body: JSON.stringify(voiceRequest('Namaste', 'en-IN', 'shubh')),
      signal: AbortSignal.timeout(30_000),
    })
    const j = (await res.json().catch(() => ({}))) as { audios?: string[] }
    if (res.ok && j.audios?.[0]) {
      await settleSpend(reservation.id, voiceCostInr(7))
      r = { ok: true, message: `The Sarvam key works (${VOICE_MODEL}).`, account: VOICE_MODEL }
    } else {
      await settleSpend(reservation.id, null)
      r = { ok: false, message: res.status === 401 || res.status === 403 ? 'The Sarvam key was refused.' : `Sarvam answered ${res.status}.` }
    }
  } catch (e) {
    if (reservation) await settleSpend(reservation.id, null)
    r = { ok: false, message: `Sarvam test failed: ${(e as Error).message}` }
  }
  await db().doc('marketingIntegrations/voiceover').set({
    status: r.ok ? 'connected' : 'error', account: r.ok ? r.account : null, lastError: r.ok ? null : r.message, lastTestedAt: FieldValue.serverTimestamp(),
  }, { merge: true })
  await audit('integration.test', { id: 'voiceover', ok: r.ok, message: r.message }, uid)
  return { ok: r.ok, message: r.message }
})
