// Phase 7: social content studio (posts list) and content calendar. Both share the post editor.
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useToast } from '../../components/ui'
import { Glyph, ICON } from '../leads/look'
import { listImages, type StudioImage } from '../images/data'
import { listIdeas, type Idea } from '../assistant/data'
import { FESTIVALS, type Festival } from './festivals'
import PostEditor from './PostEditor'
import { bestOn, festivalTime } from './bestTimes'
import { EDITABLE, STATUS, dayKey, deleteEvent, listEvents, listPosts, movePost, saveEvent, videoPoster, type CalendarEvent, type PostDraft, type PostStatus, type SocialPost } from './data'

const IG = 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-1.5h.01'
const FB = 'M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8Z'
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'No date yet')
// A picked day starts at that weekday's best time from the Hyderabad study, not a fixed hour.
const atPeak = bestOn
const fmtDay = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) }

function useSocial() {
  const toast = useToast()
  const [posts, setPosts] = useState<SocialPost[] | null>(null)
  const [images, setImages] = useState<StudioImage[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const load = useCallback(() => {
    listPosts().then(setPosts).catch((e) => { setPosts([]); toast(errorText(e), 'error') })
    listImages().then(setImages).catch(() => setImages([]))
    listEvents().then(setEvents).catch(() => setEvents([]))
  }, [toast])
  useEffect(load, [load])
  return { posts, images, events, load }
}

type Editing = { post: SocialPost | null; initial?: Partial<PostDraft> } | null

function festivalDraft(f: Festival): Partial<PostDraft> {
  return { title: f.name, festival: f.name, kind: 'festival', scheduledFor: festivalTime(f.date) }
}

/* ---------------- Social posts ---------------- */

const FILTERS: { id: 'all' | PostStatus; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'draft', label: 'Drafts' }, { id: 'review', label: 'Waiting for approval' },
  { id: 'scheduled', label: 'Scheduled' }, { id: 'published', label: 'Published' }, { id: 'failed', label: 'Failed' },
]

export function SocialPage() {
  const { posts, images, load } = useSocial()
  const { role } = useAuth()
  const admin = role === 'super_admin' || role === 'admin'
  const [filter, setFilter] = useState<'all' | PostStatus>('all')
  const [editing, setEditing] = useState<Editing>(null)
  const [ideas, setIdeas] = useState<Idea[]>([])
  useEffect(() => { listIdeas().then((l) => setIdeas(l.filter((i) => i.status === 'approved' && ['post', 'festival', 'image'].includes(i.kind)))).catch(() => setIdeas([])) }, [])
  const today = dayKey(Date.now())
  const upcoming = FESTIVALS.filter((f) => f.date >= today).slice(0, 4)
  const count = (s: 'all' | PostStatus) => (posts ?? []).filter((p) => s === 'all' || p.status === s).length
  const shown = (posts ?? []).filter((p) => filter === 'all' || p.status === filter)
  const waiting = count('review')
  const usedIdeas = new Set((posts ?? []).map((p) => p.title))

  return (
    <>
      <PageTitle title="Social posts" intro="Plan Facebook and Instagram posts with images from your library. The team prepares and sends posts for approval; nothing is posted until a super admin or admin approves it."
        actions={<button type="button" className="a-btn-primary" onClick={() => setEditing({ post: null })}><Glyph d={ICON.plus} className="h-4 w-4" /> New post</button>} />

      {admin && waiting > 0 && (
        <button type="button" onClick={() => setFilter('review')} className="mb-5 flex w-full items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-4 text-left text-white shadow-md">
          <span className="text-lg">{waiting} post{waiting === 1 ? ' is' : 's are'} waiting for your approval.</span>
          <span className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-orange-700">Review</span>
        </button>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {upcoming.map((f) => (
          <div key={f.date + f.name} className="flex min-w-0 flex-col rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 p-4 text-white shadow-sm">
            <p className="text-xs uppercase tracking-wide text-white/80">{fmtDay(f.date)}{f.shifts ? ' · may shift' : ''}</p>
            <p className="mt-0.5 truncate text-lg font-medium">{f.name}</p>
            <p className="mt-1 line-clamp-2 flex-1 text-xs text-white/85">{f.idea}</p>
            <button type="button" className="mt-3 self-start rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-white" onClick={() => setEditing({ post: null, initial: festivalDraft(f) })}>Plan a post</button>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Post status">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${filter === f.id ? 'bg-ink text-white shadow' : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>
            {f.label} <span className="opacity-60">{count(f.id)}</span>
          </button>
        ))}
      </div>

      {posts === null ? <Spinner /> : !shown.length ? (
        <p className="rounded-2xl bg-white p-8 text-center text-sm text-stone ring-1 ring-black/5">No posts here yet. Press <b>New post</b>, or plan one for a festival above.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {shown.map((p) => (
            <li key={p.id} className="min-w-0">
              <button type="button" onClick={() => setEditing({ post: p })} className="group block w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-black/5 transition hover:shadow-md">
                {p.mediaType === 'reel' && p.videoUrl ? (
                  <div className="relative"><img src={videoPoster(p.videoUrl)} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                    <span className="absolute left-2 top-2 rounded-full bg-pink-600 px-2 py-0.5 text-[0.7rem] font-semibold text-white">{p.trial ? 'Trial reel' : 'Reel'}</span></div>
                ) : p.imageUrl ? <img src={p.imageUrl} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" /> : <div className="flex aspect-[4/3] items-center justify-center bg-stone-100 text-xs text-stone">No image yet</div>}
                <div className="space-y-1.5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-medium ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
                    <span className="flex gap-1 text-stone">
                      {p.platforms.includes('instagram') && <Glyph d={IG} className="h-4 w-4 text-fuchsia-600" />}
                      {p.platforms.includes('facebook') && <Glyph d={FB} className="h-4 w-4 text-blue-600" />}
                    </span>
                  </div>
                  <p className="truncate font-medium text-ink">{p.title || 'Untitled post'}</p>
                  <p className="line-clamp-2 text-xs text-stone">{p.caption || 'No caption yet'}</p>
                  <p className="flex items-center gap-1 text-xs text-ink/70"><Glyph d={ICON.calendar} className="h-3.5 w-3.5" />{p.status === 'published' ? `Posted ${when(p.publishedAt)}` : when(p.scheduledFor)}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {ideas.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-1 font-display text-2xl text-ink">Approved ideas</h2>
          <p className="mb-3 text-sm text-stone">From the AI assistant's idea library. Turn one into a post draft.</p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ideas.map((i) => (
              <li key={i.id} className="flex min-w-0 flex-col rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
                <p className="font-medium text-ink">{i.title}</p>
                <p className="mt-1 line-clamp-3 flex-1 text-xs text-stone">{i.caption}</p>
                <button type="button" disabled={usedIdeas.has(i.title)} className="mt-3 self-start rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white disabled:bg-stone-300"
                  onClick={() => setEditing({ post: null, initial: { title: i.title, caption: i.caption, hashtags: i.hashtags.map((h) => h.replace(/^#/, '')), kind: i.kind === 'festival' ? 'festival' : 'interior', festival: i.kind === 'festival' ? i.title : '', scheduledFor: i.suggestedDate ? atPeak(i.suggestedDate) : null } })}>
                  {usedIdeas.has(i.title) ? 'Already a post' : 'Turn into a post'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && <PostEditor post={editing.post} initial={editing.initial} images={images} onClose={() => setEditing(null)} onSaved={load} />}
    </>
  )
}

/* ---------------- Content calendar ---------------- */

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function CalendarPage() {
  const toast = useToast()
  const { user } = useAuth()
  const { posts, images, events, load } = useSocial()
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [editing, setEditing] = useState<Editing>(null)
  const [eventForm, setEventForm] = useState<(Omit<CalendarEvent, 'id'> & { id?: string }) | null>(null)
  const [dragOver, setDragOver] = useState<string | null>(null)
  const today = dayKey(Date.now())

  const days = useMemo(() => {
    const first = new Date(month)
    const lead = (first.getDay() + 6) % 7
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - lead)
    const n = Math.ceil((lead + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7) * 7
    return Array.from({ length: n }, (_, i) => { const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i); return { key: dayKey(d.getTime()), inMonth: d.getMonth() === first.getMonth(), n: d.getDate() } })
  }, [month])

  const byDay = useMemo(() => {
    const m = new Map<string, { posts: SocialPost[]; fests: Festival[]; events: CalendarEvent[] }>()
    const get = (k: string) => { if (!m.has(k)) m.set(k, { posts: [], fests: [], events: [] }); return m.get(k)! }
    for (const p of posts ?? []) { const t = p.status === 'published' ? p.publishedAt : p.scheduledFor; if (t) get(dayKey(t)).posts.push(p) }
    for (const f of FESTIVALS) get(f.date).fests.push(f)
    for (const e of events) get(e.date).events.push(e)
    return m
  }, [posts, events])

  const drop = async (e: DragEvent, key: string) => {
    e.preventDefault(); setDragOver(null)
    const id = e.dataTransfer.getData('text/post')
    const p = posts?.find((x) => x.id === id)
    if (!p || !user) return
    if (!EDITABLE.includes(p.status)) { toast('Approved posts move only after going back to draft.', 'error'); return }
    const old = p.scheduledFor ? new Date(p.scheduledFor) : null
    const [y, mo, d] = key.split('-').map(Number)
    const at = new Date(y, mo - 1, d, old?.getHours() ?? 10, old?.getMinutes() ?? 0).getTime()
    try { await movePost(p.id, at, user.uid); toast(`Moved to ${fmtDay(key)}.`); load() } catch (err) { toast(errorText(err), 'error') }
  }

  const saveEv = async () => {
    if (!eventForm || !user) return
    if (!eventForm.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(eventForm.date)) { toast('Add a title and a date.', 'error'); return }
    try { await saveEvent(eventForm, user.uid); toast('Event saved.'); setEventForm(null); load() } catch (e) { toast(errorText(e), 'error') }
  }

  const label = month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const agenda = days.filter((d) => d.inMonth && byDay.get(d.key))

  return (
    <>
      <PageTitle title="Content calendar" intro="Festivals, studio events and every planned post in one view. Click a day to plan a post; drag a draft to another day to move it."
        actions={<>
          <button type="button" className="a-btn" onClick={() => setEventForm({ title: '', date: today, note: '' })}>Add studio event</button>
          <button type="button" className="a-btn-primary" onClick={() => setEditing({ post: null, initial: { scheduledFor: atPeak(today) } })}><Glyph d={ICON.plus} className="h-4 w-4" /> New post</button>
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className="a-btn px-3" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
        <h2 className="min-w-[10rem] text-center font-display text-2xl text-ink">{label}</h2>
        <button type="button" className="a-btn px-3" aria-label="Next month" onClick={() => shift(1)}>›</button>
        <button type="button" className="a-btn" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)) }}>Today</button>
        <div className="ml-auto flex flex-wrap gap-3 text-xs text-stone">
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" />Festival</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-teal-500" />Studio event</span>
          {(['draft', 'review', 'scheduled', 'published'] as PostStatus[]).map((s) => <span key={s} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-full ${STATUS[s].dot}`} />{STATUS[s].label}</span>)}
        </div>
      </div>

      {eventForm && (
        <div className="mb-4 grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:grid-cols-[minmax(0,1fr)_11rem_minmax(0,1fr)_auto] sm:items-end">
          <label className="text-sm">Event<input className="a-input mt-1" maxLength={80} value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} placeholder="e.g. Studio anniversary" /></label>
          <label className="text-sm">Date<input type="date" className="a-input mt-1" value={eventForm.date} onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })} /></label>
          <label className="text-sm">Note<input className="a-input mt-1" maxLength={300} value={eventForm.note} onChange={(e) => setEventForm({ ...eventForm, note: e.target.value })} placeholder="Optional" /></label>
          <div className="flex gap-2">
            {eventForm.id && <button type="button" className="a-btn" onClick={async () => { await deleteEvent(eventForm.id!); setEventForm(null); load() }}>Delete</button>}
            <button type="button" className="a-btn" onClick={() => setEventForm(null)}>Cancel</button>
            <button type="button" className="a-btn-primary" onClick={saveEv}>Save</button>
          </div>
        </div>
      )}

      {posts === null ? <Spinner /> : (
        <>
          {/* Month grid (tablet and desktop) */}
          <div className="hidden overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5 md:block">
            <div className="grid grid-cols-7 border-b border-black/5 bg-stone-50 text-center text-xs font-semibold uppercase tracking-wide text-stone">
              {WEEKDAYS.map((w) => <div key={w} className="py-2">{w}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const it = byDay.get(d.key)
                return (
                  <div key={d.key} onDragOver={(e) => { e.preventDefault(); setDragOver(d.key) }} onDragLeave={() => setDragOver(null)} onDrop={(e) => drop(e, d.key)}
                    className={`group min-h-[7.5rem] min-w-0 border-b border-r border-black/5 p-1.5 transition ${d.inMonth ? '' : 'bg-stone-50/70 text-stone/60'} ${dragOver === d.key ? 'bg-violet-50 ring-2 ring-inset ring-violet-400' : ''}`}>
                    <div className="mb-1 flex items-center justify-between">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${d.key === today ? 'bg-ink text-white' : ''}`}>{d.n}</span>
                      <button type="button" aria-label={`Plan a post on ${fmtDay(d.key)}`} className="rounded-full p-0.5 text-stone opacity-0 transition hover:bg-black/5 hover:text-ink focus:opacity-100 group-hover:opacity-100"
                        onClick={() => setEditing({ post: null, initial: { scheduledFor: atPeak(d.key) } })}><Glyph d={ICON.plus} className="h-4 w-4" /></button>
                    </div>
                    <div className="space-y-1">
                      {it?.fests.map((f) => (
                        <button key={f.name} type="button" title={`${f.idea}${f.shifts ? ' (date may shift)' : ''}`} onClick={() => setEditing({ post: null, initial: festivalDraft(f) })}
                          className="block w-full truncate rounded-md bg-rose-100 px-1.5 py-0.5 text-left text-[0.7rem] font-medium text-rose-800 hover:bg-rose-200">✦ {f.name}</button>
                      ))}
                      {it?.events.map((e) => (
                        <button key={e.id} type="button" onClick={() => setEventForm(e)} className="block w-full truncate rounded-md bg-teal-100 px-1.5 py-0.5 text-left text-[0.7rem] font-medium text-teal-800 hover:bg-teal-200">{e.title}</button>
                      ))}
                      {it?.posts.map((p) => (
                        <button key={p.id} type="button" draggable={EDITABLE.includes(p.status)} onDragStart={(e) => e.dataTransfer.setData('text/post', p.id)} onClick={() => setEditing({ post: p })}
                          className={`flex w-full items-center gap-1 truncate rounded-md bg-white px-1.5 py-0.5 text-left text-[0.7rem] text-ink ring-1 ring-black/10 hover:ring-black/25 ${EDITABLE.includes(p.status) ? 'cursor-grab' : ''}`}>
                          <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS[p.status].dot}`} />
                          <span className="truncate">{p.title || 'Untitled post'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Agenda (phones) */}
          <ul className="space-y-2 md:hidden">
            {!agenda.length && <li className="rounded-2xl bg-white p-6 text-center text-sm text-stone ring-1 ring-black/5">Nothing planned this month.</li>}
            {agenda.map((d) => {
              const it = byDay.get(d.key)!
              return (
                <li key={d.key} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5">
                  <p className={`mb-2 text-sm font-semibold ${d.key === today ? 'text-violet-700' : 'text-ink'}`}>{fmtDay(d.key)}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {it.fests.map((f) => <button key={f.name} type="button" onClick={() => setEditing({ post: null, initial: festivalDraft(f) })} className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-medium text-rose-800">✦ {f.name}</button>)}
                    {it.events.map((e) => <button key={e.id} type="button" onClick={() => setEventForm(e)} className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-medium text-teal-800">{e.title}</button>)}
                    {it.posts.map((p) => <button key={p.id} type="button" onClick={() => setEditing({ post: p })} className="flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs text-ink"><span className={`h-2 w-2 rounded-full ${STATUS[p.status].dot}`} />{p.title || 'Untitled post'}</button>)}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {editing && <PostEditor post={editing.post} initial={editing.initial} images={images} onClose={() => setEditing(null)} onSaved={load} />}
    </>
  )
}

export default SocialPage
