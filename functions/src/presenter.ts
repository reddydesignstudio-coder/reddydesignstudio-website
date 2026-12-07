// AI presenter: a fictional person who talks to camera about PRDS and its services.
// One press makes one talking video: Sarvam reads the script (English, Telugu or Hindi), then Kling's Avatar API
// animates the presenter's photo to that voice. Both costs are reserved against the monthly limits before anything
// is paid for, and the browser shows the balance and cost first. Every finished video gets an "AI presenter"
// badge on screen. Nothing is published from here.
import './init.js'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { markOut } from './alerts.js'
import { outOfCredit } from './creditsCore.js'
import { reserveSpend, settleSpend } from './budget.js'
import type { Role } from './config.js'
import { cloud, cloudinaryUpload, kling, klingKey, klingProblem, sarvamKey, settings } from './reels.js'
import { decodePng, parseTask, voiceCostInr, voiceRequest, VOICE_MODEL } from './reelsCore.js'
import {
  AVATAR_PATH, DAILY_TALK_LIMIT, INR_PER_KLING_UNIT, MAX_TALK_SECONDS, MIN_TALK_SECONDS, avatarRequest, badgeArgs, chargedUnits,
  cleanPresenter, cleanTalk, estimateSeconds, round2, talkCostInr, talkUnits, wavSeconds, type TalkMode,
} from './presenterCore.js'

const TEAM: Role[] = ['super_admin', 'admin', 'marketing']
const db = () => getFirestore()
const run = promisify(execFile)
const ID = /^[A-Za-z0-9]{10,40}$/

async function inrPerUnit(): Promise<number> {
  const n = Number((await db().doc('marketingSettings/video').get()).get('inrPerUnit'))
  return Number.isFinite(n) && n > 0 && n <= 100 ? n : INR_PER_KLING_UNIT
}

// ---------- Presenters (free) ----------

export const marketingPresenterSave = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const id = String((request.data as { id?: unknown })?.id ?? '')
  const p = cleanPresenter(request.data)
  if (typeof p === 'string') throw new HttpsError('invalid-argument', p)
  const ref = id ? db().doc(`marketingPresenters/${id}`) : db().collection('marketingPresenters').doc()
  if (id && (!ID.test(id) || !(await ref.get()).exists)) throw new HttpsError('not-found', 'This presenter was deleted.')
  await ref.set({ ...p, updatedBy: uid, updatedAt: Date.now(), ...(id ? {} : { createdBy: uid, createdAt: FieldValue.serverTimestamp() }) }, { merge: true })
  await audit(id ? 'presenter.updated' : 'presenter.created', { id: ref.id, name: p.name }, uid)
  return { id: ref.id }
})

export const marketingPresenterDelete = onCall(async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  const id = String((request.data as { id?: unknown })?.id ?? '')
  if (!ID.test(id)) throw new HttpsError('invalid-argument', 'Unknown presenter.')
  await db().doc(`marketingPresenters/${id}`).delete()
  await audit('presenter.deleted', { id }, uid)
  return { ok: true }
})

// ---------- Talking videos (paid) ----------

/** Reads the script aloud with Sarvam. Returns the WAV bytes, or throws a friendly error (nothing is charged then). */
async function speak(text: string, language: Parameters<typeof voiceRequest>[1], speaker: Parameters<typeof voiceRequest>[2]): Promise<Buffer> {
  let res: Response
  try {
    res = await fetch(`${(process.env.SARVAM_API_BASE || 'https://api.sarvam.ai').replace(/\/$/, '')}/text-to-speech`, {
      method: 'POST',
      headers: { 'api-subscription-key': sarvamKey.value(), 'content-type': 'application/json' },
      body: JSON.stringify(voiceRequest(text, language, speaker)),
      signal: AbortSignal.timeout(90_000),
    })
  } catch (e) {
    throw new HttpsError('unavailable', `Could not reach Sarvam (${(e as Error).name}). Nothing was charged.`)
  }
  const j = (await res.json().catch(() => ({}))) as { audios?: string[]; error?: { message?: string } }
  const audio = res.ok ? j.audios?.[0] : undefined
  if (audio) return Buffer.from(audio, 'base64')
  if (res.status === 401 || res.status === 403) throw new HttpsError('failed-precondition', 'The Sarvam key was refused. A super admin should check it in Secret Manager.')
  if (outOfCredit('sarvam', res.status, j)) {
    await markOut('sarvam', 'Sarvam says no credits are left.')
    throw new HttpsError('resource-exhausted', 'Sarvam credits are used up. The owner has been emailed; top up in the Sarvam dashboard, then try again.')
  }
  throw new HttpsError('unavailable', `Sarvam could not read the script (${res.status}${j.error?.message ? `: ${j.error.message.slice(0, 150)}` : ''}).`)
}

export const marketingTalkStart = onCall({ secrets: [klingKey, sarvamKey], timeoutSeconds: 180 }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const c = cloud((request.data as { cloudinary?: unknown })?.cloudinary)
  return startTalk(uid, request.data, c)
})

/** Reads the script with Sarvam and asks Kling for the talking video (also used by the automatic content plan). */
export async function startTalk(uid: string, input: unknown, c: { cloud: string; preset: string }) {
  const t = cleanTalk(input)
  if (typeof t === 'string') throw new HttpsError('invalid-argument', t)
  const presenter = (await db().doc(`marketingPresenters/${t.presenterId}`).get()).data()
  if (!presenter) throw new HttpsError('not-found', 'This presenter was deleted.')
  const p = cleanPresenter(presenter)
  if (typeof p === 'string') throw new HttpsError('failed-precondition', p)

  // A daily limit per person, so a slip of the finger cannot run up the bill.
  const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)
  const usageRef = db().doc(`marketingReelUsage/${uid}-talk-${day}`)
  const used = await db().runTransaction(async (tx) => {
    const s = await tx.get(usageRef)
    const n = (s.exists ? Number(s.get('count')) : 0) + 1
    if (n <= DAILY_TALK_LIMIT) tx.set(usageRef, { uid, day, count: n, kind: 'talk', expiresAt: Timestamp.fromMillis(Date.now() + 3 * 86400000) })
    return n
  })
  if (used > DAILY_TALK_LIMIT) throw new HttpsError('resource-exhausted', `You have started ${DAILY_TALK_LIMIT} talking videos today. That is the daily limit.`)

  const cfg = await settings()
  const perUnit = await inrPerUnit()
  // Reserve the video first, at the longest this script could be, so nothing is spent if the limit is reached.
  const maxSeconds = Math.min(MAX_TALK_SECONDS + 10, Math.ceil(estimateSeconds(t.script.length, t.language) * 1.4))
  let video: { id: string }
  try {
    video = await reserveSpend('video', talkCostInr(maxSeconds, t.mode, perUnit), { uid, purpose: `AI presenter: ${t.title.slice(0, 60)}` })
  } catch (e) {
    throw new HttpsError('resource-exhausted', `Video monthly limit: ${(e as Error).message}`)
  }
  const voiceInr = Math.max(0.01, voiceCostInr(t.script.length))
  let voice: { id: string }
  try {
    voice = await reserveSpend('voice', voiceInr, { uid, purpose: `AI presenter voice: ${t.title.slice(0, 50)}` })
  } catch (e) {
    await settleSpend(video.id, null)
    throw new HttpsError('resource-exhausted', `Voiceover monthly limit: ${(e as Error).message}`)
  }

  let wav: Buffer
  try {
    wav = await speak(t.script, t.language, t.speaker)
  } catch (e) {
    await settleSpend(voice.id, null)
    await settleSpend(video.id, null)
    throw e
  }
  await settleSpend(voice.id, voiceInr)
  const seconds = wavSeconds(wav)
  const fail = async (msg: string, code: 'failed-precondition' | 'unavailable' = 'failed-precondition'): Promise<never> => {
    await settleSpend(video.id, null)
    await audit('talk.failed', { title: t.title, error: msg, voiceInr }, uid)
    throw new HttpsError(code, `${msg} (The voice used ₹${voiceInr.toFixed(2)}; the video was not charged.)`)
  }
  if (seconds === null) return fail('Sarvam sent audio in an unexpected format.')
  if (seconds < MIN_TALK_SECONDS || seconds > MAX_TALK_SECONDS + 10) return fail(`The voice is ${Math.round(seconds)} seconds long; a talking video can be ${MIN_TALK_SECONDS} to ${MAX_TALK_SECONDS} seconds. Shorten the script.`)

  let audioUrl: string
  try {
    audioUrl = await cloudinaryUpload(c, new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'presenter-voice.wav')
  } catch (e) {
    return fail((e as Error).message, 'unavailable')
  }
  const req = avatarRequest(p.imageUrl, audioUrl, t.mode, p.style)
  let r: { status: number; json: Record<string, unknown> }
  try {
    r = await kling(cfg, 'POST', req.path, req.body)
  } catch (e) {
    return fail(`Could not reach Kling (${(e as Error).name === 'TimeoutError' ? 'timed out' : 'network'}).`, 'unavailable')
  }
  const problem = klingProblem(r)
  const taskId = String((r.json.data as { task_id?: unknown } | undefined)?.task_id ?? '')
  if (problem || !taskId) {
    if (outOfCredit('kling', r.status, r.json)) await markOut('kling', problem ?? 'Kling has no units left.')
    return fail(problem ?? 'Kling did not start the video.')
  }
  const estimateInr = talkCostInr(seconds, t.mode, perUnit)
  const ref = await db().collection('marketingTalks').add({
    status: 'running', title: t.title, presenterId: t.presenterId, presenterName: p.name, imageUrl: p.imageUrl, script: t.script,
    language: t.language, speaker: t.speaker, mode: t.mode, seconds, units: talkUnits(seconds, t.mode), audioUrl, voiceModel: VOICE_MODEL,
    voiceCostInr: voiceInr, estimateInr, costInr: voiceInr, taskId, reservationId: video.id, by: uid,
    createdAt: FieldValue.serverTimestamp(), startedAt: Date.now(),
  })
  await audit('talk.started', { id: ref.id, taskId, seconds, mode: t.mode, estimateInr, voiceInr }, uid)
  return { id: ref.id, seconds, estimateInr, voiceInr }
}

export const marketingTalkCheck = onCall({ secrets: [klingKey], timeoutSeconds: 300, memory: '1GiB' }, async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: unknown; cloudinary?: unknown; badge?: unknown }
  const c = cloud(d.cloudinary)
  const tid = String(d.id ?? '')
  if (!ID.test(tid)) throw new HttpsError('invalid-argument', 'Unknown video.')
  const badge = decodePng(d.badge, 500_000)
  if (!badge) throw new HttpsError('invalid-argument', 'The "AI presenter" badge is missing.')
  return checkTalk(uid, tid, c, badge)
})

/** Asks Kling about a talking video; when ready, settles its cost, burns in the badge and copies it to Cloudinary. */
export async function checkTalk(uid: string, tid: string, c: { cloud: string; preset: string }, badge: Buffer): Promise<{ state: string; url?: string; error?: string; note?: string }> {
  const ref = db().doc(`marketingTalks/${tid}`)
  const talk = (await ref.get()).data() as { status?: string; taskId?: string; reservationId?: string | null; seconds?: number; mode?: TalkMode; voiceCostInr?: number; klingUrl?: string; videoCostInr?: number } | undefined
  if (!talk) throw new HttpsError('not-found', 'This video was deleted.')
  if (talk.status !== 'running' || !talk.taskId) return { state: talk.status ?? 'none' }
  const cfg = await settings()

  let klingUrl = talk.klingUrl ?? null
  let videoInr = talk.videoCostInr ?? null
  if (!klingUrl) {
    let r: { status: number; json: Record<string, unknown> }
    try {
      r = await kling(cfg, 'GET', `${AVATAR_PATH}/${encodeURIComponent(talk.taskId)}`)
    } catch {
      return { state: 'running' }
    }
    const problem = klingProblem(r)
    if (problem) return { state: 'running', note: problem }
    const t = parseTask(r.json)
    if (t.state === 'running') return { state: 'running' }
    const claimed = await db().runTransaction(async (tx) => {
      const s = await tx.get(ref)
      if (s.get('status') !== 'running' || s.get('taskId') !== talk.taskId || s.get('klingUrl')) return false
      tx.update(ref, { status: 'saving' })
      return true
    })
    if (!claimed) return { state: 'running' }
    if (t.state === 'failed') {
      if (talk.reservationId) await settleSpend(talk.reservationId, null)
      await ref.update({ status: 'failed', error: t.error, reservationId: null, costInr: talk.voiceCostInr ?? 0, endedAt: Date.now() })
      await audit('talk.failed', { id: tid, error: t.error }, uid)
      return { state: 'failed', error: t.error }
    }
    // Record what Kling says it charged when it says so; otherwise the per-second price list.
    const units = chargedUnits(r.json)
    const perUnit = await inrPerUnit()
    videoInr = units !== null ? round2(units * perUnit) : talkCostInr(talk.seconds ?? 0, talk.mode ?? 'std', perUnit)
    if (talk.reservationId) await settleSpend(talk.reservationId, videoInr)
    klingUrl = t.url
    await ref.update({ klingUrl, videoCostInr: videoInr, reservationId: null, costInr: round2((talk.voiceCostInr ?? 0) + videoInr), ...(units !== null ? { units } : {}) })
  } else {
    // Paid already; only the badge and the copy are left (an earlier copy failed).
    const claimed = await db().runTransaction(async (tx) => {
      const s = await tx.get(ref)
      if (s.get('status') !== 'running') return false
      tx.update(ref, { status: 'saving' })
      return true
    })
    if (!claimed) return { state: 'running' }
  }

  const dir = await mkdtemp(join(tmpdir(), 'talk-'))
  try {
    // KLING_DELIVERY_BASE is set only in the emulator tests, where the fake Kling serves the files.
    const from = process.env.KLING_DELIVERY_BASE ? klingUrl.replace(/^https:\/\/[^/]+/, process.env.KLING_DELIVERY_BASE) : klingUrl
    const res = await fetch(from, { signal: AbortSignal.timeout(120_000) })
    if (!res.ok) throw new Error(`Could not download the video from Kling (${res.status}).`)
    const raw = join(dir, 'raw.mp4')
    const png = join(dir, 'badge.png')
    const out = join(dir, 'talk.mp4')
    await writeFile(raw, Buffer.from(await res.arrayBuffer()))
    await writeFile(png, badge)
    const ffmpeg = createRequire(import.meta.url)('ffmpeg-static') as string
    await run(ffmpeg, badgeArgs(raw, png, out, process.env.FFMPEG_PRESET || 'medium'), { timeout: 240_000, maxBuffer: 10 * 1024 * 1024 })
    const url = await cloudinaryUpload(c, new Blob([await readFile(out)], { type: 'video/mp4' }), 'ai-presenter.mp4')
    await ref.update({ status: 'done', url, endedAt: Date.now(), error: null })
    await audit('talk.done', { id: tid, videoInr }, uid)
    return { state: 'done', url }
  } catch (e) {
    // Paid for, but the badge or copy failed: keep Kling's link (valid for about 30 days) so the next check can retry.
    const msg = String((e as { stderr?: string }).stderr || (e as Error).message).slice(0, 300)
    await ref.update({ status: 'running', error: msg })
    return { state: 'running', note: msg }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
