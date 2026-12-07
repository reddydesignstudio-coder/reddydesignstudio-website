// One social post: image, caption, hashtags, platforms and time. The team saves drafts and sends them for approval;
// a super admin or admin approves (scheduled) or publishes now. Approved posts are read-only until taken back to draft.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { KINDS, type StudioImage } from '../images/data'
import { EDITABLE, STATUS, api, deletePost, savePost, type Platform, type PostDraft, type SocialPost } from './data'
import CostCheck from '../credits/CostCheck'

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
  const reel = post?.mediaType === 'reel'

  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])

  const draft = (): PostDraft => ({ ...d, hashtags: parseTags(tags) })
  const problems = (now: boolean) => {
    const p: string[] = []
    if (!d.platforms.length) p.push('Choose Facebook, Instagram or both.')
    if (!reel && !d.imageUrl) p.push('Choose an image.')
    if (reel && !post?.videoUrl) p.push('The reel video is not ready yet.')
    if (!d.caption.trim()) p.push('Write a caption.')
    if (!reel && d.platforms.includes('instagram') && !igOk(d.ratio)) p.push('Instagram feed posts need a 4:5 or 1:1 image (9:16 is for stories).')
    if (!now && !d.scheduledFor) p.push('Choose a date and time.')
    if (!now && d.scheduledFor && d.scheduledFor < Date.now()) p.push('The chosen time has passed.')
    return p
  }

  const save = async (next: 'draft' | 'review', quiet = false) => {
    if (!user) return null
    const newId = await savePost(id, { ...draft(), status: next }, user.uid)
    setId(newId)
    if (!quiet) { toast(next === 'review' ? 'Sent for approval.' : 'Draft saved.'); onSaved() }
    return newId
  }

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try { await fn() } catch (e) { toast(serverMissing(e) ? 'The marketing server is not deployed yet, so posts cannot be approved or published.' : errorText(e), 'error') } finally { setBusy(null) }
  }

  const approve = (now: boolean) => run(now ? 'now' : 'approve', async () => {
    const p = problems(now)
    if (p.length) { toast(p.join(' '), 'error'); return }
    const where = d.platforms.map((x) => (x === 'facebook' ? 'your Facebook Page' : 'Instagram @reddydesignstudio')).join(' and ')
    if (!(await confirm({
      title: now ? 'Publish this post now?' : 'Approve and schedule this post?',
      body: now ? `It will be posted publicly to ${where} straight away.` : `It will be posted publicly to ${where} on ${new Date(d.scheduledFor!).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. You can take it back to draft before then.`,
      confirmLabel: now ? 'Publish now' : 'Approve',
    }))) return
    const pid = await save('review', true)
    if (!pid) return
    const r = await api.approve(pid, now)
    toast(r.status === 'published' ? 'Published.' : 'Approved and scheduled.')
    onSaved(); onClose()
  })

  const writeCaption = () => run('ai', async () => {
    const img = pickable.find((i) => i.id === d.imageId)
    const about = [d.title, img?.idea].filter(Boolean).join('. ')
    if (about.trim().length < 5) { toast('Add a title or choose an image first, so Claude knows what to write about.', 'error'); return }
    if (!(await confirm({ title: 'Write the caption with Claude?', body: 'Claude writes a caption and hashtags. You can edit them before anything is posted.', confirmLabel: 'Write caption · ≈ ₹0.10', extra: <CostCheck area="claude" costInr={0.1} what="one caption" /> }))) return
    const r = await api.caption(about, KINDS.find((k) => k.id === d.kind)?.label ?? d.kind, d.platforms, d.festival || undefined)
    setD((x) => ({ ...x, caption: r.caption })); setTags(tagsText(r.hashtags))
    toast(`Caption written. It used ₹${r.costInr.toFixed(2)}.`)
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
              {reel ? (
                <div>
                  <p className="mb-1 text-sm font-semibold text-ink">Reel {post?.trial && <span className="ml-1 rounded-full bg-rose-900 px-2 py-0.5 text-xs font-medium text-white">Trial reel: shown to non-followers first</span>}</p>
                  <p className="text-sm text-stone">Made by the content plan. Watch it in the preview; change the caption, hashtags or time here.{post?.aiMade ? ' It is labelled as made with AI.' : ''}</p>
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
                    ✦ {busy === 'ai' ? 'Writing…' : 'Write with Claude (about ₹0.10)'}
                  </button>
                </div>
                <textarea id="post-caption" rows={6} className="a-input" maxLength={2200} value={d.caption} onChange={(e) => setD({ ...d, caption: e.target.value })}
                  placeholder="What is special about this space? End with a gentle call to action." />
                {d.festival && <p className="mt-1 text-xs text-rose-700">Festival post: {d.festival}</p>}
              </div>
              <div>
                <label htmlFor="post-tags" className="mb-1 block text-sm font-semibold text-ink">Hashtags</label>
                <input id="post-tags" className="a-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#hyderabadinteriors #villadesign" />
                <p className="mt-1 text-xs text-stone">{parseTags(tags).length}/30 · {fullText.length}/2,200 characters with hashtags</p>
              </div>
              <div>
                <label htmlFor="post-when" className="mb-1 block text-sm font-semibold text-ink">When</label>
                <input id="post-when" type="datetime-local" className="a-input sm:max-w-xs" value={toLocalInput(d.scheduledFor)}
                  onChange={(e) => setD({ ...d, scheduledFor: e.target.value ? new Date(e.target.value).getTime() : null })} />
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
              {reel && post?.videoUrl ? <video src={post.videoUrl} controls playsInline preload="metadata" className="aspect-[9/16] w-full bg-black object-contain" />
                : d.imageUrl ? <img src={d.imageUrl} alt="" className="w-full object-cover" style={{ aspectRatio: igOk(d.ratio) && d.ratio ? d.ratio.replace(':', '/') : '4/5' }} />
                : <div className="flex aspect-[4/5] items-center justify-center bg-stone-100 text-sm text-stone">Choose an image</div>}
              <p className="line-clamp-6 whitespace-pre-line px-3 py-2 text-xs text-ink"><b>reddydesignstudio</b> {fullText || <span className="text-stone">Your caption appears here.</span>}</p>
            </div>
            {post?.results?.facebook && <a className="block text-sm text-blue-700 underline" href={`https://www.facebook.com/${post.results.facebook.id}`} target="_blank" rel="noreferrer">See it on Facebook</a>}
            {post?.results?.instagram && <p className="text-sm text-emerald-700">Published on Instagram.</p>}
          </aside>
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-black/5 bg-[#f6f3ee]/95 px-5 py-3 backdrop-blur">
          {editable && id && <button type="button" className="mr-auto text-sm text-stone hover:text-red-700 hover:underline" disabled={busy !== null} onClick={remove}>Delete</button>}
          {editable && (
            <>
              <button type="button" className="a-btn" disabled={busy !== null} onClick={() => run('save', async () => { await save(d.status === 'review' ? 'review' : 'draft') })}>Save</button>
              {!admin && <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => run('review', async () => { const p = problems(false); if (p.length) { toast(p.join(' '), 'error'); return } await save('review'); onClose() })}>Send for approval</button>}
              {admin && <button type="button" className="a-btn" disabled={busy !== null} onClick={() => approve(true)}>{busy === 'now' ? 'Publishing…' : 'Publish now'}</button>}
              {admin && <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => approve(false)}><Glyph d={ICON.check} className="h-4 w-4" /> {busy === 'approve' ? 'Approving…' : 'Approve & schedule'}</button>}
            </>
          )}
          {(status === 'scheduled' || status === 'failed') && (
            <button type="button" className="a-btn" disabled={busy !== null} onClick={() => run('back', async () => { await api.unschedule(post!.id); toast('Back to draft.'); onSaved(); onClose() })}>Back to draft</button>
          )}
          {status === 'failed' && admin && (
            <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => run('retry', async () => { await api.approve(post!.id, true); toast('Published.'); onSaved(); onClose() })}>Try publishing again</button>
          )}
        </div>
      </div>
    </div>
  )
}
