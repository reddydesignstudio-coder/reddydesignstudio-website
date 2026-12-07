// Phase 7: social content studio. The team writes drafts in the Admin Panel; only a super admin or admin can
// approve one, and only then is it published to the Facebook Page and Instagram, at once or at its scheduled time
// (checked every 15 minutes by marketingMetaLeadsPoll). Nothing is ever published without that approval.
import './init.js'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { graph, loadIds, pageToken, secrets as metaSecrets } from './meta.js'
import { claudeKey, paidCall } from './assistant.js'
import { QUALIFY_MODEL } from './assistantCore.js'
import { CAPTION_SCHEMA, CAPTION_SYSTEM, PLATFORMS, captionPrompt, checkPost, cleanCaption, fbReelFinishParams, fbUploadState, fullCaption, igReelParams, isReel, jpegUrl, remaining, type Platform, type Post } from './socialCore.js'
import { GRAPH_VERSION } from './metaCore.js'

const db = () => getFirestore()
const ADMINS = ['super_admin', 'admin'] as const
const TEAM = ['super_admin', 'admin', 'marketing'] as const
const ms = (v: unknown): number | null => (v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : null)

function toPost(x: FirebaseFirestore.DocumentData): Post {
  return {
    title: String(x.title ?? ''), caption: String(x.caption ?? ''), hashtags: Array.isArray(x.hashtags) ? x.hashtags : [],
    platforms: (Array.isArray(x.platforms) ? x.platforms : []).filter((p: string) => (PLATFORMS as readonly string[]).includes(p)),
    imageUrl: String(x.imageUrl ?? ''), ratio: String(x.ratio ?? ''), scheduledFor: ms(x.scheduledFor), status: x.status ?? 'draft', results: x.results ?? {},
    mediaType: x.mediaType === 'reel' ? 'reel' : 'image', videoUrl: String(x.videoUrl ?? ''), trial: x.trial === true, aiMade: x.aiMade === true,
  }
}

const sleep = (n: number) => new Promise((r) => setTimeout(r, n))

/** Publishes one approved post to every platform it still needs. Safe to retry. */
export async function publishPost(id: string, by: string | null): Promise<{ ok: boolean; error?: string }> {
  const ref = db().doc(`marketingPosts/${id}`)
  // Claim the post so two runs never publish it twice.
  const post = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    if (!s.exists) return null
    const st = s.get('status')
    if (st !== 'scheduled' && st !== 'failed') return null
    tx.update(ref, { status: 'publishing', publishingAt: FieldValue.serverTimestamp() })
    return toPost(s.data()!)
  })
  if (!post) return { ok: false, error: 'This post is not approved for publishing.' }
  const results: Record<string, unknown> = { ...(post.results ?? {}) }
  const errors: string[] = []
  try {
    const ids = await loadIds()
    const pt = await pageToken(ids.pageId)
    const text = fullCaption(post)
    for (const p of remaining(post) as Platform[]) {
      try {
        if (isReel(post)) {
          results[p] = { id: p === 'facebook' ? await publishFbReel(ids.pageId, post, text, pt) : await publishIgReel(ids.instagramUserId, post, text, pt), at: Date.now() }
        } else if (p === 'facebook') {
          const r = await graph<{ id: string; post_id?: string }>('POST', `${ids.pageId}/photos`, { url: post.imageUrl, message: text, published: true }, pt)
          results.facebook = { id: r.post_id ?? r.id, at: Date.now() }
        } else {
          if (!ids.instagramUserId) throw new Error('No Instagram account ID is saved in Integrations.')
          const c = await graph<{ id: string }>('POST', `${ids.instagramUserId}/media`, { image_url: jpegUrl(post.imageUrl), caption: text }, pt)
          for (let i = 0; i < 6; i++) {
            const st = await graph<{ status_code?: string }>('GET', c.id, { fields: 'status_code' }, pt)
            if (st.status_code === 'FINISHED' || !st.status_code) break
            if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error('Instagram could not process the image.')
            await sleep(2000)
          }
          const r = await graph<{ id: string }>('POST', `${ids.instagramUserId}/media_publish`, { creation_id: c.id }, pt)
          results.instagram = { id: r.id, at: Date.now() }
        }
      } catch (e) {
        errors.push(`${p === 'facebook' ? 'Facebook' : 'Instagram'}: ${(e as Error).message}`)
      }
    }
  } catch (e) {
    errors.push((e as Error).message)
  }
  const ok = errors.length === 0
  await ref.update({
    status: ok ? 'published' : 'failed', results, error: ok ? null : errors.join(' ').slice(0, 500),
    publishedAt: ok ? FieldValue.serverTimestamp() : null,
  })
  await audit(ok ? 'post.published' : 'post.publish_failed', { id, platforms: post.platforms, errors }, by)
  return ok ? { ok } : { ok, error: errors.join(' ') }
}

/** Instagram Reel: make the container, wait for Instagram to process the video (up to about 4 minutes), publish. */
async function publishIgReel(igUserId: string, post: Post, caption: string, pt: string): Promise<string> {
  if (!igUserId) throw new Error('No Instagram account ID is saved in Integrations.')
  const c = await graph<{ id: string }>('POST', `${igUserId}/media`, igReelParams(post, caption), pt)
  for (let i = 0; i < 48; i++) {
    const st = await graph<{ status_code?: string; status?: string }>('GET', c.id, { fields: 'status_code,status' }, pt)
    if (st.status_code === 'FINISHED') break
    if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error(`Instagram could not process the video${st.status ? ` (${String(st.status).slice(0, 120)})` : ''}.`)
    if (i === 47) throw new Error('Instagram took too long to process the video. Press “Try publishing again” in a few minutes.')
    await sleep(Number(process.env.REEL_POLL_MS) || 5000)
  }
  const r = await graph<{ id: string }>('POST', `${igUserId}/media_publish`, { creation_id: c.id }, pt)
  return r.id
}

/** Facebook Reel: start an upload, let Facebook fetch the video from Cloudinary, then publish. */
async function publishFbReel(pageId: string, post: Post, caption: string, pt: string): Promise<string> {
  const start = await graph<{ video_id: string; upload_url?: string }>('POST', `${pageId}/video_reels`, { upload_phase: 'start' }, pt)
  const ruploadBase = (process.env.META_RUPLOAD_BASE || 'https://rupload.facebook.com').replace(/\/$/, '')
  const uploadUrl = start.upload_url && !process.env.META_RUPLOAD_BASE ? start.upload_url : `${ruploadBase}/video-upload/${GRAPH_VERSION}/${start.video_id}`
  const up = await fetch(uploadUrl, { method: 'POST', headers: { authorization: `OAuth ${pt}`, file_url: post.videoUrl ?? '' }, signal: AbortSignal.timeout(120_000) })
  const uj = (await up.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } }
  if (!up.ok || uj.success === false) throw new Error(`Facebook did not take the video: ${uj.error?.message ?? up.status}.`)
  for (let i = 0; i < 24; i++) {
    const st = fbUploadState(await graph('GET', start.video_id, { fields: 'status' }, pt))
    if (st === 'done') break
    if (st === 'failed') throw new Error('Facebook could not upload the video.')
    if (i === 23) throw new Error('Facebook took too long to receive the video. Press “Try publishing again” in a few minutes.')
    await sleep(Number(process.env.REEL_POLL_MS) || 5000)
  }
  await graph('POST', `${pageId}/video_reels`, fbReelFinishParams(start.video_id, post, caption), pt)
  return start.video_id
}

/** Called every 15 minutes: publishes approved posts whose time has come. */
export async function publishDuePosts(): Promise<number> {
  // One equality filter only, so no composite index is needed; the time check happens here.
  const snap = await db().collection('marketingPosts').where('status', '==', 'scheduled').limit(200).get()
  const due = snap.docs.filter((d) => (ms(d.get('scheduledFor')) ?? Infinity) <= Date.now()).slice(0, 10)
  let n = 0
  const started = Date.now()
  for (const d of due) {
    // Reels can take a few minutes each; leave the rest for the next run rather than hit the time limit.
    if (Date.now() - started > 300_000) break
    if ((await publishPost(d.id, null)).ok) n++
  }
  return n
}

/** Approve a post: schedule it, or publish it now. Super admins and admins only. */
export const marketingPostApprove = onCall({ secrets: metaSecrets, timeoutSeconds: 540 }, async (request) => {
  const { uid } = await requireRole(request, [...ADMINS])
  const d = (request.data ?? {}) as { id?: unknown; publishNow?: unknown }
  const id = String(d.id ?? '')
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) throw new HttpsError('invalid-argument', 'Unknown post.')
  const publishNow = d.publishNow === true
  const ref = db().doc(`marketingPosts/${id}`)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('not-found', 'Unknown post.')
  const st = snap.get('status')
  if (!['draft', 'review', 'failed'].includes(st)) throw new HttpsError('failed-precondition', 'This post is already approved or published.')
  const post = toPost(snap.data()!)
  const problems = checkPost(post, Date.now(), publishNow)
  if (problems.length) throw new HttpsError('failed-precondition', problems.join(' '))
  await ref.update({ status: 'scheduled', approvedBy: uid, approvedAt: FieldValue.serverTimestamp(), error: null, ...(publishNow ? { scheduledFor: Timestamp.now() } : {}) })
  await audit('post.approved', { id, publishNow, platforms: post.platforms, scheduledFor: publishNow ? 'now' : post.scheduledFor }, uid)
  if (!publishNow) return { ok: true, status: 'scheduled' }
  const r = await publishPost(id, uid)
  if (!r.ok) throw new HttpsError('unavailable', `Not published. ${r.error ?? ''} You can fix it and try again.`)
  return { ok: true, status: 'published' }
})

/** Take an approved (scheduled) post back to draft, for example to change it. */
export const marketingPostUnschedule = onCall(async (request) => {
  const { uid } = await requireRole(request, [...TEAM])
  const id = String((request.data as { id?: unknown })?.id ?? '')
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) throw new HttpsError('invalid-argument', 'Unknown post.')
  const ref = db().doc(`marketingPosts/${id}`)
  const ok = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    if (!s.exists || !['scheduled', 'failed'].includes(s.get('status'))) return false
    tx.update(ref, { status: 'draft', approvedBy: null, approvedAt: null })
    return true
  })
  if (!ok) throw new HttpsError('failed-precondition', 'Only a scheduled or failed post can go back to draft.')
  await audit('post.unscheduled', { id }, uid)
  return { ok: true }
})

/** Caption and hashtag suggestions from Claude (Haiku), inside the Claude monthly limit. */
export const marketingPostCaption = onCall({ secrets: [claudeKey] }, async (request) => {
  const { uid } = await requireRole(request, [...TEAM])
  return writeCaption(uid, request.data)
})

/** Caption and hashtags from Claude (Haiku), inside the Claude monthly limit (also used by the content plan). */
export async function writeCaption(uid: string, input: unknown): Promise<{ caption: string; hashtags: string[]; costInr: number }> {
  const d = (input ?? {}) as { about?: unknown; kind?: unknown; platforms?: unknown; festival?: unknown }
  const about = String(d.about ?? '').trim().slice(0, 800)
  if (about.length < 5) throw new HttpsError('invalid-argument', 'Describe the image in a few words first.')
  const platforms = (Array.isArray(d.platforms) ? d.platforms : []).map(String).filter((p) => (PLATFORMS as readonly string[]).includes(p))
  const { res, cost } = await paidCall({
    model: QUALIFY_MODEL,
    max_tokens: 1200,
    system: CAPTION_SYSTEM,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: CAPTION_SCHEMA as unknown as Record<string, unknown> } },
    messages: [{ role: 'user', content: captionPrompt({ about, kind: String(d.kind ?? 'design').slice(0, 40), platforms, festival: d.festival ? String(d.festival).slice(0, 80) : undefined }) }],
  }, 0.5, { uid, purpose: 'caption' })
  const text = res.content.find((b) => b.type === 'text')
  let parsed: unknown = null
  try { parsed = text && text.type === 'text' ? JSON.parse(text.text) : null } catch { parsed = null }
  const c = cleanCaption(parsed)
  if (!c) throw new HttpsError('unavailable', 'Claude did not return a caption. Try again.')
  return { ...c, costInr: cost }
}
