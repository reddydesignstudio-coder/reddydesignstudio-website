// Content plan: dated posts, reels and ad reminders at the best times for reaching new people in Hyderabad.
// - When "auto-make" is on, each item is made 2 days before its time (image, AI reel or AI presenter), inside the
//   monthly plan limit and each provider's own monthly limit. It then waits as a post "for approval": nothing is ever
//   published until a super admin or admin approves it.
// - Every week the next week's items are added (topics from Claude, or a built-in topic list if Claude is not reachable).
// Runs inside the 15-minute scheduler (marketingMetaLeadsPoll), so no extra scheduler job is needed.
import './init.js'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { onDocumentUpdated } from 'firebase-functions/firestore'
import { logger } from 'firebase-functions'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import type { Role } from './config.js'
import { claudeKey, paidCall } from './assistant.js'
import { QUALIFY_MODEL } from './assistantCore.js'
import { generateImage, geminiKey } from './images.js'
import { assembleReel, checkReelClip, klingKey, makeReelVoice, sarvamKey, startReelClip, writeStoryboard } from './reels.js'
import { checkTalk, startTalk } from './presenter.js'
import { writeCaption } from './social.js'
import { decodePng } from './reelsCore.js'
import {
  AI_NOTE, PLAN_V1, WEEK_SCHEMA, WEEK_SYSTEM, buildWeek, captionAboutFor, cleanItem, cleanWeekIdeas, dueToMake, estimateInr, fitsLimit,
  imageRequestFor, monthKey, planSettings, reelBriefFor, slotId, weekPrompt, weekToAdd, withAiNote,
  type PlanItem, type PlanSettings, type PlanStatus,
} from './planCore.js'

export const PLAN_UID = 'content-plan'
export const planSecrets = [claudeKey, geminiKey, klingKey, sarvamKey]
const TEAM: Role[] = ['super_admin', 'admin', 'marketing']
const ADMINS: Role[] = ['super_admin', 'admin']
const ID = /^[A-Za-z0-9_-]{4,60}$/
const db = () => getFirestore()
const col = () => db().collection('marketingPlanItems')
const ms = (v: unknown): number => (v instanceof Timestamp ? v.toMillis() : Number(v) || 0)

type Stored = PlanItem & { id: string; status: PlanStatus; postId: string; reelId: string; talkId: string; costInr: number; madeMonth: string; error: string | null; makingAt: number }

function toItem(id: string, x: FirebaseFirestore.DocumentData): Stored {
  return {
    id, slot: ms(x.slot), format: x.format, make: x.make, area: String(x.area ?? ''), title: String(x.title ?? ''), hook: String(x.hook ?? ''),
    brief: String(x.brief ?? ''), script: String(x.script ?? ''), language: x.language ?? 'en-IN', imageKind: x.imageKind ?? 'interior',
    festival: String(x.festival ?? ''), photoUrls: Array.isArray(x.photoUrls) ? x.photoUrls.map(String) : [], status: x.status ?? 'planned',
    postId: String(x.postId ?? ''), reelId: String(x.reelId ?? ''), talkId: String(x.talkId ?? ''), costInr: Number(x.costInr) || 0,
    madeMonth: String(x.madeMonth ?? ''), error: x.error ?? null, makingAt: Number(x.makingAt) || 0,
  }
}

const itemData = (i: PlanItem) => ({
  slot: Timestamp.fromMillis(i.slot), format: i.format, make: i.make, area: i.area, title: i.title, hook: i.hook, brief: i.brief, script: i.script,
  language: i.language, imageKind: i.imageKind, festival: i.festival, photoUrls: i.photoUrls,
})

export async function loadPlanSettings(): Promise<PlanSettings> {
  return planSettings((await db().doc('marketingSettings/plan').get()).data())
}

const cloudOf = (s: PlanSettings) => {
  if (!s.cloudinary) throw new HttpsError('failed-precondition', 'Turn auto-make on from the Content plan page first (it saves the upload settings).')
  return s.cloudinary
}

async function download(url: string, maxBytes: number): Promise<Buffer> {
  const from = process.env.CLOUDINARY_DELIVERY_BASE ? url.replace('https://res.cloudinary.com', process.env.CLOUDINARY_DELIVERY_BASE) : url
  const r = await fetch(from, { signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`Could not download ${url.split('/').pop()} (${r.status}).`)
  const b = Buffer.from(await r.arrayBuffer())
  if (b.length > maxBytes) throw new Error('The file is too large.')
  return b
}

/** PNG copy of a Cloudinary image (the end card and badge were saved by the browser as PNG). */
const pngUrl = (url: string) => url.replace('/image/upload/', '/image/upload/f_png/').replace('/f_png/f_png/', '/f_png/')

export async function cloudinaryImageUpload(c: { cloud: string; preset: string }, base64: string, mimeType: string): Promise<string> {
  const apiBase = (process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com').replace(/\/$/, '')
  const form = new FormData()
  form.append('upload_preset', c.preset)
  form.append('file', `data:${mimeType};base64,${base64}`)
  const res = await fetch(`${apiBase}/v1_1/${c.cloud}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(120_000) })
  const j = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } }
  if (!res.ok || !j.secure_url || !j.secure_url.startsWith(`https://res.cloudinary.com/${c.cloud}/image/upload/`)) throw new Error(`Cloudinary did not take the image: ${j.error?.message ?? res.status}`)
  return j.secure_url
}

/** What the plan has spent this month (IST), from the items made this month. */
async function spentThisMonth(now: number): Promise<number> {
  const snap = await col().where('madeMonth', '==', monthKey(now)).get()
  return snap.docs.reduce((s, d) => s + (Number(d.get('costInr')) || 0), 0)
}

async function createPost(i: Stored, p: { caption: string; hashtags: string[]; imageUrl?: string; imageId?: string; videoUrl?: string; aiMade: boolean }) {
  const ref = await db().collection('marketingPosts').add({
    title: i.title.slice(0, 120), caption: (p.aiMade ? withAiNote(p.caption) : p.caption).slice(0, 2200), hashtags: p.hashtags.slice(0, 30),
    platforms: ['instagram', 'facebook'], imageUrl: p.imageUrl ?? '', imageId: p.imageId ?? '', ratio: p.videoUrl ? '9:16' : '4:5',
    kind: p.videoUrl ? 'reel' : i.imageKind, festival: i.festival, scheduledFor: Timestamp.fromMillis(i.slot), status: 'review',
    mediaType: p.videoUrl ? 'reel' : 'image', videoUrl: p.videoUrl ?? '', trial: i.format === 'trial', aiMade: p.aiMade, planItemId: i.id,
    createdBy: PLAN_UID, createdAt: FieldValue.serverTimestamp(), updatedBy: PLAN_UID, updatedAt: FieldValue.serverTimestamp(),
  })
  return ref.id
}

const fail = async (id: string, e: unknown) => {
  const msg = String((e as Error)?.message ?? e).slice(0, 300)
  await col().doc(id).update({ status: 'failed', error: msg, updatedAt: FieldValue.serverTimestamp() })
  await audit('plan.failed', { id, error: msg }, PLAN_UID)
  return msg
}

/* ---------------- Making one item ---------------- */

/** Starts making one item. Images finish at once; reels and presenter videos continue in later runs. */
export async function makeItem(id: string, s: PlanSettings, by = PLAN_UID): Promise<PlanStatus> {
  const ref = col().doc(id)
  const claimed = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists || !['planned', 'failed', 'needs_you'].includes(snap.get('status')) || snap.get('make') === 'manual') return null
    tx.update(ref, { status: 'making', makingAt: Date.now(), error: null, madeMonth: monthKey(Date.now()), updatedAt: FieldValue.serverTimestamp() })
    return toItem(snap.id, snap.data()!)
  })
  if (!claimed) throw new HttpsError('failed-precondition', 'This item is already made or being made.')
  const i = claimed
  try {
    const c = cloudOf(s)
    if (i.make === 'image') {
      let imageUrl = i.photoUrls[0] ?? '', imageId = '', cost = 0
      const aiMade = !imageUrl
      if (aiMade) {
        const g = await generateImage(PLAN_UID, imageRequestFor(i))
        cost += g.costInr
        imageUrl = await cloudinaryImageUpload(c, g.data, g.mimeType)
        imageId = g.id
        await db().doc(`marketingImages/${g.id}`).update({ status: 'saved', url: imageUrl, decidedAt: FieldValue.serverTimestamp(), decidedBy: PLAN_UID })
      }
      const cap = await writeCaption(PLAN_UID, { about: captionAboutFor(i), kind: i.imageKind, platforms: ['instagram', 'facebook'], festival: i.festival || undefined })
      cost += cap.costInr
      const postId = await createPost(i, { caption: cap.caption, hashtags: cap.hashtags, imageUrl, imageId, aiMade })
      await ref.update({ status: 'ready', postId, costInr: Math.round(cost * 100) / 100, updatedAt: FieldValue.serverTimestamp() })
      await audit('plan.made', { id, postId, costInr: cost }, by)
      return 'ready'
    }
    if (i.make === 'presenter' && s.presenterId && s.badgeUrl) {
      const p = (await db().doc(`marketingPresenters/${s.presenterId}`).get()).data()
      if (p) {
        const r = await startTalk(PLAN_UID, { presenterId: s.presenterId, script: i.script, language: p.language ?? 'en-IN', speaker: p.speaker, mode: 'std', title: i.title }, c)
        await ref.update({ status: 'waiting', talkId: r.id, costInr: r.voiceInr, updatedAt: FieldValue.serverTimestamp() })
        await audit('plan.started', { id, talkId: r.id }, by)
        return 'waiting'
      }
    }
    // A retry after a failed clip reuses the reel and its finished clips, so nothing is paid twice.
    if (i.reelId) {
      const old = (await db().doc(`marketingReels/${i.reelId}`).get()).data()
      if (old) {
        const clips = (old.clips ?? {}) as Record<string, { status?: string }>
        for (let n = 0; n < (old.scenes ?? []).length; n++) if (!['done', 'running', 'saving'].includes(clips[n]?.status ?? '')) await startReelClip(PLAN_UID, i.reelId, n)
        await ref.update({ status: 'waiting', updatedAt: FieldValue.serverTimestamp() })
        return 'waiting'
      }
    }
    // AI reel (also used for a presenter item when no presenter or badge is saved yet).
    const brief = i.make === 'presenter' ? `${reelBriefFor(i)}\nNarration idea: ${i.script}` : reelBriefFor(i)
    const sb = await writeStoryboard(PLAN_UID, { brief, scenes: 3, language: i.language, photos: i.photoUrls.slice(0, 3).map(() => 'a real project photo') })
    const scenes = sb.scenes.map((x, n) => ({ ...x, imageUrl: i.photoUrls[n] ?? '' }))
    const reel = await db().collection('marketingReels').add({
      title: i.title.slice(0, 120), brief: brief.slice(0, 1200), language: i.language, speaker: 'shubh', scenes, caption: sb.caption, hashtags: sb.hashtags,
      musicUrl: '', status: 'draft', uid: PLAN_UID, planItemId: id, createdAt: FieldValue.serverTimestamp(), updatedBy: PLAN_UID, updatedAt: FieldValue.serverTimestamp(),
    })
    await ref.update({ reelId: reel.id, costInr: sb.costInr, updatedAt: FieldValue.serverTimestamp() })
    for (let n = 0; n < scenes.length; n++) await startReelClip(PLAN_UID, reel.id, n)
    await ref.update({ status: 'waiting', updatedAt: FieldValue.serverTimestamp() })
    await audit('plan.started', { id, reelId: reel.id }, by)
    return 'waiting'
  } catch (e) {
    await fail(id, e)
    return 'failed'
  }
}

/** Moves a reel or presenter video along: checks clips, makes the voiceover, then hands over for putting together. */
async function advance(i: Stored, s: PlanSettings): Promise<void> {
  const ref = col().doc(i.id)
  try {
    const c = cloudOf(s)
    if (i.talkId) {
      if (!s.badgeUrl) throw new Error('The "AI presenter" badge is missing. Turn auto-make off and on again on the Content plan page.')
      const badge = decodePng((await download(pngUrl(s.badgeUrl), 500_000)).toString('base64'), 500_000)
      if (!badge) throw new Error('The saved "AI presenter" badge is not a PNG image.')
      const r = await checkTalk(PLAN_UID, i.talkId, c, badge)
      if (r.state === 'failed') throw new Error(`Kling could not make the presenter video: ${r.error ?? 'unknown reason'}.`)
      if (r.state !== 'done' || !r.url) return
      const talk = (await db().doc(`marketingTalks/${i.talkId}`).get()).data() ?? {}
      const cap = await writeCaption(PLAN_UID, { about: `${captionAboutFor(i)}. An AI presenter says: ${i.script}`, kind: 'reel', platforms: ['instagram', 'facebook'] })
      const postId = await createPost(i, { caption: cap.caption, hashtags: cap.hashtags, videoUrl: r.url, aiMade: true })
      const cost = (Number(talk.costInr) || 0) + cap.costInr
      await ref.update({ status: 'ready', postId, costInr: Math.round(cost * 100) / 100, updatedAt: FieldValue.serverTimestamp() })
      await audit('plan.made', { id: i.id, postId, costInr: cost }, PLAN_UID)
      return
    }
    if (!i.reelId) throw new Error('The reel for this item is missing.')
    const reelRef = db().doc(`marketingReels/${i.reelId}`)
    let reel = (await reelRef.get()).data()
    if (!reel) throw new Error('The reel for this item was deleted.')
    const clips = (reel.clips ?? {}) as Record<string, { status?: string; error?: string }>
    for (const [n, cl] of Object.entries(clips)) if (cl.status === 'running') await checkReelClip(PLAN_UID, i.reelId, Number(n), c)
    reel = (await reelRef.get()).data()!
    const now = Object.values((reel.clips ?? {}) as Record<string, { status?: string; error?: string }>)
    const failed = now.find((cl) => cl.status === 'failed')
    if (failed) throw new Error(`A clip failed: ${failed.error ?? 'unknown reason'}. Press "Make again" to retry.`)
    if (now.length < (reel.scenes ?? []).length || now.some((cl) => cl.status !== 'done')) return
    await makeReelVoice(PLAN_UID, i.reelId, c)
    await ref.update({ status: 'assemble', updatedAt: FieldValue.serverTimestamp() })
  } catch (e) {
    await fail(i.id, e)
  }
}

/** Puts an automatic reel together (ffmpeg draws the captions) and creates its post for approval. */
export async function finishReel(id: string): Promise<void> {
  const ref = col().doc(id)
  const i = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists || snap.get('status') !== 'assemble') return null
    tx.update(ref, { status: 'making', makingAt: Date.now() })
    return toItem(snap.id, snap.data()!)
  })
  if (!i) return
  try {
    const s = await loadPlanSettings()
    const c = cloudOf(s)
    if (!s.endCardUrl) throw new Error('The end card is missing. Turn auto-make off and on again on the Content plan page.')
    const endCard = decodePng((await download(pngUrl(s.endCardUrl), 3_000_000)).toString('base64'))
    if (!endCard) throw new Error('The saved end card is not a PNG image.')
    const r = await assembleReel(PLAN_UID, i.reelId, c, { overlays: [], endCard, drawCaptions: true })
    const reel = (await db().doc(`marketingReels/${i.reelId}`).get()).data() ?? {}
    const postId = await createPost(i, { caption: String(reel.caption ?? i.title), hashtags: Array.isArray(reel.hashtags) ? reel.hashtags : [], videoUrl: r.url, aiMade: true })
    const cost = i.costInr + (Number(reel.costInr) || 0)
    await ref.update({ status: 'ready', postId, costInr: Math.round(cost * 100) / 100, updatedAt: FieldValue.serverTimestamp() })
    await audit('plan.made', { id, postId, costInr: cost }, PLAN_UID)
  } catch (e) {
    await fail(id, e)
  }
}

/* ---------------- Next week ---------------- */

/** Adds next week's items once the plan has less than 10 days left. Returns how many were added. */
export async function addNextWeek(now: number): Promise<number> {
  const last = await col().orderBy('slot', 'desc').limit(1).get()
  if (last.empty) return 0 // The plan has not been started yet.
  const monday = weekToAdd(ms(last.docs[0].get('slot')), now)
  if (monday === null) return 0
  const weekIndex = Math.floor(monday / (7 * 86_400_000))
  const slots = buildWeek(monday, null, weekIndex).filter((y) => y.format !== 'festival' && y.format !== 'ad').map((y) => ({ format: y.format, area: y.area }))
  let ideas: { title: string; hook: string; brief: string }[] | null = null
  try {
    const recent = (await col().orderBy('slot', 'desc').limit(20).get()).docs.map((d) => String(d.get('title') ?? ''))
    const { res } = await paidCall({
      model: QUALIFY_MODEL, max_tokens: 2000, system: WEEK_SYSTEM, thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema: WEEK_SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: 'user', content: weekPrompt(slots, recent) }],
    }, 1, { uid: PLAN_UID, purpose: 'next week of the content plan' })
    const t = res.content.find((b) => b.type === 'text')
    ideas = cleanWeekIdeas(t && t.type === 'text' ? JSON.parse(t.text) : null, slots.length)
  } catch (e) {
    logger.info('Content plan: Claude topics unavailable, using the topic list', (e as Error).message)
  }
  let added = 0
  for (const item of buildWeek(monday, ideas, weekIndex)) {
    try {
      await col().doc(slotId(item.slot, item.format)).create({ ...itemData(item), status: 'planned', source: ideas ? 'weekly-claude' : 'weekly-list', costInr: 0, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
      added++
    } catch { /* already there */ }
  }
  if (added) await audit('plan.week.added', { monday, added, topics: ideas ? 'claude' : 'list' }, PLAN_UID)
  return added
}

/* ---------------- The 15-minute run ---------------- */

export async function runPlan(now = Date.now()): Promise<{ added: number; started: number; advanced: number; skippedForLimit: number }> {
  const s = await loadPlanSettings()
  const out = { added: 0, started: 0, advanced: 0, skippedForLimit: 0 }
  if (s.autoPlan) out.added = await addNextWeek(now)
  // Anything stuck in "making" for over 20 minutes was interrupted (for example by a time limit): let it be retried.
  const stuck = await col().where('status', '==', 'making').get()
  for (const d of stuck.docs) if (now - (Number(d.get('makingAt')) || 0) > 20 * 60_000) await fail(d.id, 'Interrupted while making. Press "Make again".')
  if (!s.autoMake) return out
  const waiting = await col().where('status', '==', 'waiting').get()
  for (const d of waiting.docs) { await advance(toItem(d.id, d.data()), s); out.advanced++ }
  const planned = await col().where('status', '==', 'planned').get()
  const due = dueToMake(planned.docs.map((d) => toItem(d.id, d.data())), now, s.leadHours)
  let spent = await spentThisMonth(now)
  for (const i of due.slice(0, s.perRun)) {
    const est = estimateInr(i)
    if (!fitsLimit(spent, est, s.monthlyLimitInr)) {
      out.skippedForLimit++
      await col().doc(i.id).update({ status: 'needs_you', error: `The monthly content plan limit (₹${s.monthlyLimitInr}) would be passed. Raise it, or make this one yourself.` })
      continue
    }
    spent += est
    await makeItem(i.id, s)
    out.started++
  }
  return out
}

/* ---------------- Callables ---------------- */

/** Loads the agreed first four weeks. Items that already exist are left as they are. */
export const marketingPlanLoad = onCall(async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  let added = 0
  for (const { id, ...item } of PLAN_V1) {
    try {
      await col().doc(id).create({ ...itemData(item), status: 'planned', source: 'plan-v1', costInr: 0, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
      added++
    } catch { /* already loaded */ }
  }
  await audit('plan.loaded', { added }, uid)
  return { added, total: PLAN_V1.length }
})

export const marketingPlanSettings = onCall(async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const d = (request.data ?? {}) as Record<string, unknown>
  const cur = (await db().doc('marketingSettings/plan').get()).data() ?? {}
  const next = planSettings({ ...cur, ...d })
  if (next.autoMake && (!next.cloudinary || !next.endCardUrl)) throw new HttpsError('failed-precondition', 'Auto-make needs the upload settings and end card. Turn it on from the Content plan page.')
  const value = { ...next, updatedBy: uid, updatedAt: FieldValue.serverTimestamp() }
  await db().doc('marketingSettings/plan').set(value)
  await audit('plan.settings', { autoMake: next.autoMake, autoPlan: next.autoPlan, monthlyLimitInr: next.monthlyLimitInr, presenterId: next.presenterId }, uid)
  return next
})

/** Adds or edits an item. Made items (ready) cannot be edited here: edit their post instead. */
export const marketingPlanSave = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: unknown; item?: unknown }
  const item = cleanItem(d.item, Date.now())
  if (typeof item === 'string') throw new HttpsError('invalid-argument', item)
  if (d.id) {
    const id = String(d.id)
    if (!ID.test(id)) throw new HttpsError('invalid-argument', 'Unknown item.')
    const ref = col().doc(id)
    const ok = await db().runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists || !['planned', 'needs_you', 'failed', 'skipped'].includes(snap.get('status'))) return false
      tx.update(ref, { ...itemData(item), status: 'planned', error: null, updatedBy: uid, updatedAt: FieldValue.serverTimestamp() })
      return true
    })
    if (!ok) throw new HttpsError('failed-precondition', 'This item is already made or being made. Change its post instead.')
    await audit('plan.edited', { id }, uid)
    return { id }
  }
  const ref = await col().add({ ...itemData(item), status: 'planned', source: 'manual', costInr: 0, createdBy: uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
  await audit('plan.added', { id: ref.id }, uid)
  return { id: ref.id }
})

/** Skip or restore an item, or tick off an ad reminder. */
export const marketingPlanAction = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: unknown; action?: unknown }
  const id = String(d.id ?? '')
  if (!ID.test(id)) throw new HttpsError('invalid-argument', 'Unknown item.')
  const ref = col().doc(id)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown item.')
  const st = snap.get('status') as PlanStatus
  const to: Record<string, [PlanStatus[], PlanStatus]> = {
    skip: [['planned', 'needs_you', 'failed'], 'skipped'], restore: [['skipped'], 'planned'], done: [['planned', 'needs_you', 'ready', 'failed'], 'done'], undone: [['done'], 'planned'],
  }
  const rule = to[String(d.action)]
  if (!rule) throw new HttpsError('invalid-argument', 'Unknown action.')
  if (!rule[0].includes(st)) throw new HttpsError('failed-precondition', 'That cannot be done to this item now.')
  const back = d.action === 'undone' && snap.get('postId') ? 'ready' : rule[1]
  await ref.update({ status: back, error: null, updatedBy: uid, updatedAt: FieldValue.serverTimestamp() })
  await audit(`plan.${String(d.action)}`, { id }, uid)
  return { status: back }
})

/** Make one item now instead of waiting for its time (admins; inside the same limits). */
export const marketingPlanMakeNow = onCall({ secrets: planSecrets, timeoutSeconds: 300, memory: '1GiB' }, async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const id = String((request.data as { id?: unknown })?.id ?? '')
  if (!ID.test(id)) throw new HttpsError('invalid-argument', 'Unknown item.')
  const s = await loadPlanSettings()
  cloudOf(s)
  const snap = await col().doc(id).get()
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown item.')
  const item = toItem(id, snap.data()!)
  const spent = await spentThisMonth(Date.now())
  if (!fitsLimit(spent, estimateInr(item), s.monthlyLimitInr)) throw new HttpsError('resource-exhausted', `This would pass the monthly content plan limit (₹${s.monthlyLimitInr}; ₹${Math.round(spent)} used).`)
  const status = await makeItem(id, s, uid)
  const after = (await col().doc(id).get()).data() ?? {}
  if (status === 'failed') throw new HttpsError('aborted', String(after.error ?? 'It could not be made.'))
  return { status }
})

/** Runs the 15-minute job now: checks on items being made and starts those that are due. */
export const marketingPlanRunNow = onCall({ secrets: planSecrets, timeoutSeconds: 540, memory: '1GiB' }, async (request) => {
  const { uid } = await requireRole(request, ADMINS)
  const r = await runPlan()
  await audit('plan.run', r, uid)
  return r
})

/** When an automatic reel's clips and voiceover are ready, it is put together here (ffmpeg needs more memory). */
export const marketingPlanAssemble = onDocumentUpdated({ document: 'marketingPlanItems/{id}', memory: '2GiB', cpu: 2, timeoutSeconds: 540 }, async (event) => {
  const before = event.data?.before.get('status')
  const after = event.data?.after.get('status')
  if (after === 'assemble' && before !== 'assemble') await finishReel(event.params.id)
})

export { AI_NOTE }
