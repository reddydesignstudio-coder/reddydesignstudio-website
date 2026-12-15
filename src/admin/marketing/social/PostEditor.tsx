// One social post: image, caption, hashtags, platforms and time. The team saves drafts and sends them for approval;
// a super admin or admin approves (scheduled) or publishes now. Approved posts are read-only until taken back to draft.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { KINDS, type StudioImage } from '../images/data'
import { EDITABLE, STATUS, api, deletePost, savePost, uploadReelVideo, type Platform, type PostDraft, type SocialPost } from './data'
import CostCheck from '../credits/CostCheck'
import { festivalTime, nextBestTimes, whenText } from './bestTimes'
import { FESTIVALS } from './festivals'

const IG = 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-1.5h.01'
const FB = 'M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8Z'
const pad = (n: number) => String(n).padStart(2, '0')
const toLocalInput = (ms: number | null) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const tagsText = (t: string[]) => t.map((x) => `#${x}`).join(' ')
const parseTags = (s: string) => [...new Set(s.split(/[\s,]+/).map((x) => x.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean))].slice(0, 30)
const igOk = (r: string) => { const [w, h] = r.split(':').map(Number); return !(w > 0 && h > 0) || (w / h >= 0.79 && w / h <= 1.92) }

export default function PostEditor({ post, initial, images, onClose, onSaved }: {
  post: SocialPost | null; initial?: Partial<PostDraft>; images: StudioImage[]; onClose: () => void; onSaved: () => void
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const { user, role } = useAuth()
  const admin = role === 'super_admin' || role === 'admin'
  const [d, setD] = useState<PostDraft>(() => ({
    title: post?.title ?? '', caption: post?.caption ?? '', hashtags: post?.hashtags ?? [], platforms: post?.platforms ?? ['instagram', 'facebook'],
    imageUrl: post?.imageUrl ?? '', imageId: post?.imageId ?? '', ratio: post?.ratio ?? '', kind: post?.kind ?? 'interior', festival: post?.festival ?? '',
    scheduledFor: post?.scheduledFor ?? null, status: post?.status && EDITABLE.includes(post.status) ? post.status : 'draft', ...initial,
  }))
  const [tags, setTags] = useState(tagsText(d.hashtags))
  const [busy, setBusy] = useState<string | null>(null)
  const [id, setId] = useState<string | null>(post?.id ?? null)
  const status = post?.status ?? 'draft'
  const editable = EDITABLE.includes(status)
  const pickable = useMemo(() => images.filter((i) => i.status === 'saved' && i.url), [images])
  // Your own finished reel can be uploaded to a new post. Once saved, the video stays fixed.
  const [video, setVideo] = useState(post?.videoUrl || initial?.videoUrl || '')
  const reel = post?.mediaType === 'reel' || (!post && Boolean(video))
  const canUploadVideo = !post?.id && !id

  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])

  const draft = (): PostDraft => ({ ...d, hashtags: parseTags(tags), videoUrl: reel ? video : undefined })
  const problems = (now: boolean) => {
    const p: string[] = []
    if (!d.platforms.length) p.push('Choose Facebook, Instagram or both.')
    if (!reel && !d.imageUrl) p.push('Choose an image.')
    if (reel && !video) p.push('The reel video is not ready yet.')
    if (!d.caption.trim()) p.push('Write a caption.')
    if (!reel && d.platforms.includes('instagram') && !igOk(d.ratio)) p.push('Instagram feed posts need a 4:5 or 1:1 image (9:16 is for stories).')
    if (!now && !d.scheduledFor) p.push('Choose a date and time.')
    if (!now && d.scheduledFor && d.scheduledFor < Date.now()) p.push('The chosen time has passed.')
    return p
  }

  const save = async (next: 'draft' | 'review', quiet = false, over: Partial<PostDraft> = {}) => {
    if (!user) return null
    const newId = await savePost(id, { ...draft(), ...over, status: next }, user.uid)
    setId(newId)
    if (!quiet) { toast(next === 'review' ? 'Sent for approval.' : 'Draft saved.'); onSaved() }
    return newId
  }

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try { await fn() } catch (e) { toast(serverMissing(e) ? 'The marketing server is not deployed yet, so posts cannot be approved or published.' : errorText(e), 'error') } finally { setBusy(null) }
  }

  // "Post" first asks when: the recommended time (the content plan's slot, or the next best slot from the study),
  // now, or another time. Then it asks once more before anything is approved.
  const planned = Boolean(post?.planItemId && post.scheduledFor && post.scheduledFor > Date.now() + 5 * 60_000)
  const best = useMemo(() => nextBestTimes(reel ? 'reel' : 'photo', Date.now()), [reel])
  // A festival greeting goes out at 9 AM on the festival day (the Hyderabad study avoids festival evenings).
  const festDay = useMemo(() => {
    const f = d.festival ? FESTIVALS.find((x) => x.name === d.festival && festivalTime(x.date) > Date.now() + 30 * 60_000) : undefined
    return f ? { at: festivalTime(f.date), label: `${f.name} morning (festival evenings are quiet online)` } : undefined
  }, [d.festival])
  const recommended = planned ? { at: post!.scheduledFor!, label: 'From your content plan' } : festDay ?? best[0]
  const [choosing, setChoosing] = useState(false)
  const [pick, setPick] = useState<'best' | 'now' | 'other'>('best')
  const [other, setOther] = useState<number | null>(null)

  const approve = (now: boolean, at: number | null = d.scheduledFor) => run(now ? 'now' : 'approve', async () => {
    const p = problems(now).filter((x) => now || !/date and time|has passed/.test(x))
    if (!now && !at) p.push('Choose a date and time.')
    if (!now && at && at < Date.now()) p.push('The chosen time has passed.')
    if (p.length) { toast(p.join(' '), 'error'); return }
    const where = d.platforms.map((x) => (x === 'facebook' ? 'your Facebook Page' : 'Instagram @reddydesignstudio')).join(' and ')
    if (!(await confirm({
      title: now ? 'Publish this post now?' : 'Approve and schedule this post?',
      body: now ? `It will be posted publicly to ${where} straight away.` : `It will be posted publicly to ${where} on ${whenText(at!)}. You can take it back to draft before then.`,
      confirmLabel: now ? 'Publish now' : 'Approve',
    }))) return
    const pid = await save('review', true, now ? {} : { scheduledFor: at })
    if (!pid) return
    const r = await api.approve(pid, now)
    toast(r.status === 'published' ? 'Published.' : 'Approved and scheduled.')
    setChoosing(false); onSaved(); onClose()
  })
  const postChosen = () => {
    if (pick === 'now') return approve(true)
    return approve(false, pick === 'best' ? recommended?.at ?? null : other)
  }

  const writeCaption = () => run('ai', async () => {
    const img = pickable.find((i) => i.id === d.imageId)
    const about = [d.title, img?.idea].filter(Boolean).join('. ')
    if (about.trim().length < 5) { toast('Add a title or choose an image first, so Claude knows what to write about.', 'error'); return }
    if (!(await confirm({ title: 'Write the caption with Claude?', body: 'Claude writes a caption and hashtags. You can edit them before anything is posted.', confirmLabel: 'Write caption · ≈ ₹0.10', extra: <CostCheck area="claude" costInr={0.1} what="one caption" /> }))) return
    const r = await api.caption(about, KINDS.find((k) => k.id === d.kind)?.label ?? d.kind, d.platforms, d.festival || undefined)
    setD((x) => ({ ...x, caption: r.caption })); setTags(tagsText(r.hashtags))
    toast(`Caption written. It used ₹${r.costInr.toFixed(2)}.`)
  })

  // Keeps the person's own caption and only fills the hashtags.
  const writeTags = () => run('tags', async () => {
    const img = pickable.find((i) => i.id === d.imageId)
    const about = [d.title, d.caption.trim() || img?.idea].filter(Boolean).join('. ')
    if (about.trim().length < 5) { toast('Add a title or a caption first, so Claude knows what the post is about.', 'error'); return }
    if (!(await confirm({ title: 'Suggest hashtags with Claude?', body: 'Claude picks 10 to 15 hashtags: Hyderabad area tags, design tags and your studio tag. Your caption stays as it is.', confirmLabel: 'Suggest hashtags · ≈ ₹0.10', extra: <CostCheck area="claude" costInr={0.1} what="hashtag suggestions" /> }))) return
    const r = await api.caption(about, KINDS.find((k) => k.id === d.kind)?.label ?? d.kind, d.platforms, d.festival || undefined)
    setTags(tagsText(r.hashtags))
    toast(`${r.hashtags.length} hashtags added. It used ₹${r.costInr.toFixed(2)}.`)
  })

  const remove = () => run('delete', async () => {
    if (!id || !(await confirm({ title: 'Delete this draft?', body: 'This cannot be undone.', confirmLabel: 'Delete' }))) return
    await deletePost(id); toast('Draft deleted.'); onSaved(); onClose()
  })

  const togglePlatform = (p: Platform) => setD((x) => ({ ...x, platforms: x.platforms.includes(p) ? x.platforms.filter((y) => y !== p) : [...x.platforms, p] }))
  const fullText = [d.caption.trim(), tagsText(parseTags(tags))].filter(Boolean).join('\n\n')

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Social post" onClick={onClose}>
      <div className="max-h-[96vh] w-full max-w-5xl overflow-y-auto rounded-t-3xl bg-[#f6f3ee] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-black/5 bg-[#f6f3ee]/95 px-5 py-3 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate font-display text-xl text-ink">{d.title || (post ? 'Post' : 'New post')}</h2>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[status].cls}`}>{STATUS[status].label}</span>
          </div>
          <button type="button" className="rounded-full p-2 text-stone hover:bg-black/5" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0 space-y-4">
            {post?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">Last attempt failed: {post.error}</p>}
            <fieldset disabled={!editable} className="space-y-4 disabled:opacity-80">
              <div>
                <label htmlFor="post-title" className="mb-1 block text-sm font-semibold text-ink">Title <span className="font-normal text-stone">(for your team; not posted)</span></label>
                <input id="post-title" className="a-input" maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="e.g. Kokapet villa at dusk" />
              </div>
              {canUploadVideo && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Post type">
                  <button type="button" aria-pressed={!video} onClick={() => setVideo('')}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${!video ? 'bg-violet-600 text-white shadow' : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>Photo post</button>
                  <label className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition ${video ? 'bg-gradient-to-r from-fuchsia-500 to-orange-400 text-white shadow' : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>
                    {busy === 'video' ? 'Uploading video…' : video ? 'Reel video ✓ (choose another)' : 'Upload a reel video'}
                    <input type="file" accept="video/mp4,video/quicktime" className="sr-only" disabled={busy !== null}
                      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run('video', async () => { setVideo(await uploadReelVideo(f)); setD((x) => ({ ...x, ratio: '9:16' })); toast('Video uploaded. Check it in the preview.') }) }} />
                  </label>
                  {!video && (
                    <input type="url" className="a-input min-w-0 flex-1 !py-1.5 text-sm" aria-label="Or paste a reel video link" placeholder="or paste a reel link (Reel studio → Copy link)"
                      onChange={(e) => { const v = e.target.value.trim(); if (/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/video\/upload\/.+/.test(v) && v.length < 500) { setVideo(v); setD((x) => ({ ...x, ratio: '9:16' })) } }} />
                  )}
                </div>
              )}
              {reel ? (
                <div>
                  <p className="mb-1 text-sm font-semibold text-ink">Reel {post?.trial && <span className="ml-1 rounded-full bg-rose-900 px-2 py-0.5 text-xs font-medium text-white">Trial reel: shown to non-followers first</span>}</p>
                  <p className="text-sm text-stone">{post?.planItemId ? 'Made by the content plan. ' : ''}Watch it in the preview; change the caption, hashtags or time here.{post?.aiMade ? ' It is labelled as made with AI.' : ''}{canUploadVideo ? ' Vertical 9:16, 3 to 90 seconds. The video cannot be swapped after the post is saved.' : ''}</p>
                </div>
              ) : (
              <div>
                <p className="mb-1 text-sm font-semibold text-ink">Image</p>
                {!pickable.length ? (
                  <p className="rounded-xl bg-white p-3 text-sm text-stone ring-1 ring-black/5">No images yet. Add some in the <Link to="/admin/marketing/images" className="text-violet-700 underline">image studio</Link> (upload, design or make with AI).</p>
                ) : (
                  <ul className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto rounded-2xl bg-white p-2 ring-1 ring-black/5 sm:grid-cols-6">
                    {pickable.map((i) => (
                      <li key={i.id}>
                        <button type="button" onClick={() => setD({ ...d, imageUrl: i.url!, imageId: i.id, ratio: i.ratio || d.ratio, kind: i.kind })} aria-pressed={d.imageId === i.id}
                          className={`block w-full overflow-hidden rounded-xl ring-2 transition ${d.imageId === i.id ? 'ring-violet-600' : 'ring-transparent hover:ring-black/20'}`}>
                          <img src={i.url!} alt={i.idea} className="aspect-square w-full object-cover" loading="lazy" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              )}
              <div>
                <p className="mb-1 text-sm font-semibold text-ink">Post to</p>
                <div className="flex flex-wrap gap-2">
                  {(['instagram', 'facebook'] as Platform[]).map((p) => (
                    <button key={p} type="button" aria-pressed={d.platforms.includes(p)} onClick={() => togglePlatform(p)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${d.platforms.includes(p) ? (p === 'instagram' ? 'bg-gradient-to-r from-fuchsia-500 to-orange-400 text-white shadow' : 'bg-blue-600 text-white shadow') : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>
                      <Glyph d={p === 'instagram' ? IG : FB} className="h-4 w-4" />{p === 'instagram' ? 'Instagram' : 'Facebook'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="post-caption" className="text-sm font-semibold text-ink">Caption</label>
                  <button type="button" className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1 text-xs font-medium text-white shadow-sm hover:bg-violet-700 disabled:opacity-50" disabled={busy !== null} onClick={writeCaption}>
                    ✦ {busy === 'ai' ? 'Writing…' : 'Write caption + hashtags with Claude (about ₹0.10)'}
                  </button>
                </div>
                <textarea id="post-caption" rows={6} className="a-input" maxLength={2200} value={d.caption} onChange={(e) => setD({ ...d, caption: e.target.value })}
                  placeholder="What is special about this space? End with a gentle call to action." />
                {d.festival && <p className="mt-1 text-xs text-rose-700">Festival post: {d.festival}</p>}
              </div>
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="post-tags" className="block text-sm font-semibold text-ink">Hashtags</label>
                  <button type="button" disabled={!editable || busy !== null} onClick={writeTags}
                    className="rounded-full bg-gradient-to-r from-sky-500 to-indigo-600 px-3 py-1 text-xs font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50">
                    # {busy === 'tags' ? 'Choosing…' : 'Hashtags with Claude (about ₹0.10)'}
                  </button>
                </div>
                <input id="post-tags" className="a-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#hyderabadinteriors #villadesign" />
                <p className="mt-1 text-xs text-stone">{parseTags(tags).length}/30 · {fullText.length}/2,200 characters with hashtags</p>
              </div>
              <div>
                <label htmlFor="post-when" className="mb-1 block text-sm font-semibold text-ink">When</label>
                <input id="post-when" type="datetime-local" className="a-input sm:max-w-xs" value={toLocalInput(d.scheduledFor)}
                  onChange={(e) => setD({ ...d, scheduledFor: e.target.value ? new Date(e.target.value).getTime() : null })} />
                {recommended && d.scheduledFor !== recommended.at && (
                  <button type="button" className="mt-1 block text-xs font-medium text-emerald-700 underline" onClick={() => setD({ ...d, scheduledFor: recommended.at })}>
                    Use the recommended time: {whenText(recommended.at)}
                  </button>
                )}
              </div>
            </fieldset>
          </div>

          {/* Preview */}
          <aside className="min-w-0 space-y-3">
            <p className="text-sm font-semibold text-ink">Preview</p>
            <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
              <div className="flex items-center gap-2 px-3 py-2">
                <img src="/logo-dark.png" alt="" className="h-7 w-7 rounded-full ring-1 ring-black/10" />
                <span className="text-sm font-semibold">reddydesignstudio</span>
              </div>
              {reel && video ? <video src={video} controls playsInline preload="metadata" className="aspect-[9/16] w-full bg-black object-contain" />
                : d.imageUrl ? <img src={d.imageUrl} alt="" className="w-full object-cover" style={{ aspectRatio: igOk(d.ratio) && d.ratio ? d.ratio.replace(':', '/') : '4/5' }} />
                : <div className="flex aspect-[4/5] items-center justify-center bg-stone-100 text-sm text-stone">Choose an image</div>}
              <p className="line-clamp-6 whitespace-pre-line px-3 py-2 text-xs text-ink"><b>reddydesignstudio</b> {fullText || <span className="text-stone">Your caption appears here.</span>}</p>
            </div>
            {post?.results?.facebook && <a className="block text-sm text-blue-700 underline" href={`https://www.facebook.com/${post.results.facebook.id}`} target="_blank" rel="noreferrer">See it on Facebook</a>}
            {post?.results?.instagram && <p className="text-sm text-emerald-700">Published on Instagram.</p>}
          </aside>
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-black/5 bg-[#f6f3ee]/95 px-5 py-3 backdrop-blur">
          {choosing && (
            <div className="max-h-[70vh] w-full overflow-y-auto" role="group" aria-labelledby="post-when-title">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 id="post-when-title" className="font-semibold text-ink">When should it go out?</h3>
                <button type="button" className="text-sm text-stone hover:text-ink" onClick={() => setChoosing(false)}>Cancel</button>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                {recommended && (
                  <label className={`cursor-pointer rounded-2xl p-3 ring-2 transition ${pick === 'best' ? 'bg-emerald-50 ring-emerald-500' : 'ring-black/10 hover:bg-neutral-50'}`}>
                    <input type="radio" name="post-when-pick" className="sr-only" checked={pick === 'best'} onChange={() => setPick('best')} />
                    <span className="mb-1 inline-block rounded-full bg-emerald-600 px-2 py-0.5 text-[0.68rem] font-semibold text-white">Recommended</span>
                    <span className="block text-base font-semibold text-ink">{whenText(recommended.at)}</span>
                    <span className="block text-xs text-stone">{recommended.label} · best time to reach new people in Hyderabad</span>
                  </label>
                )}
                <label className={`cursor-pointer rounded-2xl p-3 ring-2 transition ${pick === 'now' ? 'bg-sky-50 ring-sky-500' : 'ring-black/10 hover:bg-neutral-50'}`}>
                  <input type="radio" name="post-when-pick" className="sr-only" checked={pick === 'now'} onChange={() => setPick('now')} />
                  <span className="block text-base font-semibold text-ink">Post now</span>
                  <span className="block text-xs text-stone">Goes out straight away{reel ? '. Reels can take a few minutes' : ''}.</span>
                </label>
                <label className={`cursor-pointer rounded-2xl p-3 ring-2 transition ${pick === 'other' ? 'bg-violet-50 ring-violet-500' : 'ring-black/10 hover:bg-neutral-50'}`}>
                  <input type="radio" name="post-when-pick" className="sr-only" checked={pick === 'other'} onChange={() => setPick('other')} />
                  <span className="block text-base font-semibold text-ink">Pick another time</span>
                  <input type="datetime-local" aria-label="Another date and time" className="a-input mt-1 w-full min-w-0" value={toLocalInput(other)}
                    onFocus={() => setPick('other')} onChange={(e) => setOther(e.target.value ? new Date(e.target.value).getTime() : null)} />
                </label>
              </div>
              {best.length > 1 && !planned && (
                <p className="mt-2 text-xs text-stone">Other good times: {best.slice(1).map((b, i) => (
                  <button key={b.at} type="button" className="font-medium text-violet-700 underline" onClick={() => { setPick('other'); setOther(b.at) }}>{whenText(b.at)}{i < best.length - 2 ? ', ' : ''}</button>
                ))}</p>
              )}
              <div className="mt-3 flex justify-end">
                <button type="button" className="a-btn-primary" disabled={busy !== null || (pick === 'other' && !other)} onClick={postChosen}>
                  {busy === 'now' ? 'Publishing…' : busy === 'approve' ? 'Approving…' : pick === 'now' ? 'Publish now' : 'Approve & schedule'}
                </button>
              </div>
            </div>
          )}
          {!choosing && (<>
          {editable && id && <button type="button" className="mr-auto text-sm text-stone hover:text-red-700 hover:underline" disabled={busy !== null} onClick={remove}>Delete</button>}
          {editable && (
            <>
              <button type="button" className="a-btn" disabled={busy !== null} onClick={() => run('save', async () => { await save(d.status === 'review' ? 'review' : 'draft') })}>Save</button>
              {!admin && <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => run('review', async () => { const p = problems(false); if (p.length) { toast(p.join(' '), 'error'); return } await save('review'); onClose() })}>Send for approval</button>}
              {admin && <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => { setPick(recommended ? 'best' : 'other'); setOther(d.scheduledFor && d.scheduledFor > Date.now() ? d.scheduledFor : null); setChoosing(true) }}><Glyph d={ICON.check} className="h-4 w-4" /> Post…</button>}
            </>
          )}
          {(status === 'scheduled' || status === 'failed') && (
            <button type="button" className="a-btn" disabled={busy !== null} onClick={() => run('back', async () => { await api.unschedule(post!.id); toast('Back to draft.'); onSaved(); onClose() })}>Back to draft</button>
          )}
          {status === 'failed' && admin && (
            <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => run('retry', async () => { await api.approve(post!.id, true); toast('Published.'); onSaved(); onClose() })}>Try publishing again</button>
          )}
          </>)}
        </div>
      </div>
    </div>
  )
}
