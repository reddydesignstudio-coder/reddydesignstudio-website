// Content plan: every planned post, reel and ad reminder at its best time (IST), week by week.
// Items are made automatically 2 days ahead when auto-make is on, then wait as posts for approval. Nothing is
// published without an admin's approval. Next week's items are added by the server every week.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { listPosts, videoPoster, type SocialPost } from '../social/data'
import PostEditor from '../social/PostEditor'
import { listImages, type StudioImage } from '../images/data'
import { listPresenters, type Presenter } from '../video/data'
import CostCheck from '../credits/CostCheck'
import {
  AREAS, FORMAT, MAKE_LABEL, STATUS, api, dayText, estimateInr, getPlanSettings, istDay, listPlan, reminders, saveBrandAssets, timeText, uploadSettings, weekOf,
  type ItemDraft, type PlanItem, type PlanSettings, type PlanFormat, type PlanMake,
} from './data'

const panel = 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5'
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: n < 10 ? 2 : 0 })}`
const monthNow = () => istDay(Date.now()).slice(0, 7)
const WEEK_TONES = ['from-pink-500 to-rose-500', 'from-sky-500 to-indigo-500', 'from-amber-400 to-orange-500', 'from-emerald-500 to-teal-500']

export default function PlanPage() {
  const toast = useToast()
  const confirm = useConfirm()
  const { role } = useAuth()
  const admin = role === 'super_admin' || role === 'admin'
  const team = admin || role === 'marketing'
  const [params] = useSearchParams()
  const focus = params.get('item')
  const [items, setItems] = useState<PlanItem[] | null>(null)
  const [posts, setPosts] = useState<SocialPost[]>([])
  const [images, setImages] = useState<StudioImage[]>([])
  const [presenters, setPresenters] = useState<Presenter[]>([])
  const [settings, setSettings] = useState<PlanSettings | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string | null; draft: ItemDraft } | null>(null)
  const [openPost, setOpenPost] = useState<SocialPost | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [limitText, setLimitText] = useState('')

  const load = useCallback(() => {
    listPlan().then(setItems).catch((e) => { setItems([]); toast(errorText(e), 'error') })
    listPosts().then(setPosts).catch(() => setPosts([]))
    listImages().then(setImages).catch(() => setImages([]))
    if (admin) {
      getPlanSettings().then((s) => { setSettings(s); setLimitText(String(s.monthlyLimitInr)) }).catch(() => setSettings(null))
      listPresenters().then(setPresenters).catch(() => setPresenters([]))
    }
  }, [toast, admin])
  useEffect(load, [load])
  useEffect(() => {
    if (!focus || !items) return
    const t = setTimeout(() => document.getElementById(`item-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200)
    return () => clearTimeout(t)
  }, [focus, items])

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try { await fn() } catch (e) { toast(serverMissing(e) ? 'The marketing server is not deployed yet (it needs the Blaze plan), so this cannot run yet.' : errorText(e), 'error') } finally { setBusy(null) }
  }

  const now = Date.now()
  const month = monthNow()
  const spent = (items ?? []).filter((i) => i.madeMonth === month).reduce((s, i) => s + i.costInr, 0)
  const limit = settings?.monthlyLimitInr ?? 1500
  const due = useMemo(() => reminders(items ?? [], posts, now, Boolean(settings?.autoMake)), [items, posts, now, settings])
  const shown = (items ?? []).filter((i) => showPast || i.slot > now - 86_400_000).sort((a, b) => a.slot - b.slot)
  const weeks = useMemo(() => {
    const m = new Map<string, PlanItem[]>()
    for (const i of shown) { const k = weekOf(i.slot); if (!m.has(k)) m.set(k, []); m.get(k)!.push(i) }
    return [...m.entries()]
  }, [shown])
  const left = (items ?? []).filter((i) => i.slot > now && !['skipped', 'done'].includes(i.status))
  const counts = { reels: left.filter((i) => i.format === 'reel' || i.format === 'trial').length, posts: left.filter((i) => i.format === 'photo' || i.format === 'festival').length, ads: left.filter((i) => i.format === 'ad').length }

  const toggleAuto = () => run('auto', async () => {
    if (!settings) return
    if (settings.autoMake) {
      await api.settings({ autoMake: false }); toast('Auto-make is off. Items now wait for you to make them.'); load(); return
    }
    if (!(await confirm({
      title: 'Make planned posts and reels automatically?',
      body: `Each item is made 2 days before its time with AI (about ₹13 a photo, ₹80 to ₹125 a reel), up to ${inr(limit)} a month. Each one then waits for your approval: nothing is posted until you approve it.`,
      confirmLabel: 'Turn on auto-make', extra: <CostCheck area="video" costInr={125} what="one AI reel" />,
    }))) return
    const assets = settings.endCardUrl && settings.badgeUrl ? { endCardUrl: settings.endCardUrl, badgeUrl: settings.badgeUrl } : await saveBrandAssets()
    await api.settings({ autoMake: true, cloudinary: uploadSettings(), ...assets })
    toast('Auto-make is on.'); load()
  })

  const saveLimit = () => run('limit', async () => {
    const n = Math.round(Number(limitText))
    if (!Number.isFinite(n) || n < 0 || n > 20000) { toast('Enter a monthly limit between ₹0 and ₹20,000.', 'error'); return }
    await api.settings({ monthlyLimitInr: n }); toast('Monthly limit saved.'); load()
  })

  const makeNow = (i: PlanItem) => run(`make-${i.id}`, async () => {
    const est = estimateInr(i)
    if (!(await confirm({ title: `Make "${i.title}" now?`, body: `It is made with AI now instead of 2 days before its time, and then waits for your approval. About ${inr(est)}.`, confirmLabel: `Make now · about ${inr(est)}`,
      extra: <CostCheck area={i.make === 'image' ? 'images' : 'video'} costInr={est} what={FORMAT[i.format].label.toLowerCase()} /> }))) return
    const r = await api.makeNow(i.id)
    toast(r.status === 'ready' ? 'Made. Its post is waiting for your approval.' : 'Started. Reels take 5 to 15 minutes; check back soon.'); load()
  })

  const act = (i: PlanItem, a: 'skip' | 'restore' | 'done' | 'undone') => run(`${a}-${i.id}`, async () => { await api.action(i.id, a); load() })

  const blank = (): ItemDraft => {
    const t = new Date(now + 3 * 86_400_000); t.setHours(20, 30, 0, 0)
    return { slot: t.getTime(), format: 'reel', make: 'ai-reel', area: AREAS[0], title: '', hook: '', brief: '', script: '', language: 'en-IN', imageKind: 'interior', festival: '', photoUrls: [] }
  }

  return (
    <>
      <PageTitle title="Content plan" intro="Every post, reel and ad at its best time for reaching new people in Hyderabad (all times IST). Items are made 2 days ahead and wait for your approval; next week is added every week."
        actions={<>
          {team && <button type="button" className="a-btn" onClick={() => setEditing({ id: null, draft: blank() })}><Glyph d={ICON.plus} className="h-4 w-4" /> Add item</button>}
          {admin && <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => run('run', async () => { const r = await api.runNow(); toast(`${r.started} started, ${r.advanced} checked, ${r.added} added for next week.`); load() })}>{busy === 'run' ? 'Running…' : 'Run now'}</button>}
        </>} />

      {items === null ? <Spinner /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className={`${panel} bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white ring-0`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">Auto-make</h2>
                  <p className="mt-1 text-sm text-white/85">{settings?.autoMake ? 'On: each item is made 2 days before its time, then waits for your approval.' : 'Off: items wait for you to press Make.'}</p>
                </div>
                {admin && settings && (
                  <button type="button" role="switch" aria-checked={settings.autoMake} aria-label="Auto-make" disabled={busy !== null} onClick={toggleAuto}
                    className={`relative h-8 w-14 shrink-0 rounded-full transition ${settings.autoMake ? 'bg-emerald-400' : 'bg-white/30'}`}>
                    <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${settings.autoMake ? 'left-7' : 'left-1'}`} />
                  </button>
                )}
              </div>
              {admin && settings && (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-sm text-white/90">Monthly limit (₹)
                    <span className="mt-1 flex gap-2"><input id="plan-limit" inputMode="numeric" className="a-input min-w-0 text-ink" value={limitText} onChange={(e) => setLimitText(e.target.value)} />
                      <button type="button" className="rounded-xl bg-white px-3 text-sm font-semibold text-violet-700" onClick={saveLimit}>Save</button></span>
                  </label>
                  <label className="text-sm text-white/90">Presenter for presenter reels
                    <select id="plan-presenter" className="a-input mt-1 w-full min-w-0 text-ink" value={settings.presenterId} onChange={(e) => run('presenter', async () => { await api.settings({ presenterId: e.target.value }); load() })}>
                      <option value="">None (use an AI reel)</option>
                      {presenters.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </label>
                </div>
              )}
              {!admin && <p className="mt-3 text-xs text-white/80">Only an admin can switch this.</p>}
            </section>

            <section className={panel}>
              <h2 className="font-semibold">This month</h2>
              <p className="mt-2 text-3xl font-semibold tracking-tight">{inr(spent)} <span className="text-base font-normal text-stone">of {inr(limit)}</span></p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-100"><div className={`h-full rounded-full ${spent > limit * 0.8 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, limit ? (spent / limit) * 100 : 0)}%` }} /></div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-pink-50 p-2"><p className="text-xl font-semibold text-pink-700">{counts.reels}</p><p className="text-xs text-pink-900">reels ahead</p></div>
                <div className="rounded-2xl bg-teal-50 p-2"><p className="text-xl font-semibold text-teal-700">{counts.posts}</p><p className="text-xs text-teal-900">posts ahead</p></div>
                <div className="rounded-2xl bg-indigo-50 p-2"><p className="text-xl font-semibold text-indigo-700">{counts.ads}</p><p className="text-xs text-indigo-900">ad reminders</p></div>
              </div>
            </section>

            <section className={panel}>
              <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Reminders now</h2>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold text-white ${due.some((r) => r.urgent) ? 'bg-rose-500' : 'bg-emerald-500'}`}>{due.length ? `${due.length}` : 'All clear'}</span></div>
              {!due.length && <p className="mt-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">Nothing to create or post right now.</p>}
              <ul className="mt-3 space-y-2">
                {due.slice(0, 4).map((r) => (
                  <li key={r.id} className={`rounded-2xl p-2.5 ring-1 ${r.urgent ? 'bg-rose-50/70 ring-rose-200' : 'ring-black/[0.06]'}`}>
                    <p className="text-sm font-medium"><span className={`mr-1.5 inline-block rounded-full px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase ${r.step === 'create' ? 'bg-violet-100 text-violet-800' : 'bg-sky-100 text-sky-800'}`}>{r.step === 'create' ? 'Create' : 'Post'}</span>{r.title}</p>
                    <p className="truncate text-xs text-stone">{r.when} · {r.detail}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {!items.length ? (
            <section className={`${panel} text-center`}>
              <h2 className="text-xl font-semibold">No plan yet</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm text-stone">Load the agreed first four weeks: 11 reels, 6 photo and festival posts and 2 ad reminders, from 14 December to 10 January, each at its best time and aimed at one Hyderabad area. After that, the next week is added every week.</p>
              {admin ? <button type="button" className="a-btn-primary mt-4" disabled={busy !== null} onClick={() => run('load', async () => { const r = await api.load(); toast(`${r.added} items added.`); load() })}>{busy === 'load' ? 'Loading…' : 'Load the 4-week plan'}</button>
                : <p className="mt-3 text-sm text-stone">An admin can load it.</p>}
            </section>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> Show past items</label>
                <span className="flex flex-wrap gap-2 text-xs text-stone">{(Object.keys(FORMAT) as PlanFormat[]).map((f) => <span key={f} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-full ${FORMAT[f].dot}`} />{FORMAT[f].label}</span>)}</span>
              </div>
              <div className="space-y-6">
                {weeks.map(([wk, list], n) => (
                  <section key={wk} className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
                    <div className={`bg-gradient-to-r ${WEEK_TONES[n % WEEK_TONES.length]} px-5 py-3 text-white`}>
                      <h2 className="text-lg font-semibold">Week of {dayText(Date.parse(`${wk}T12:00:00+05:30`))}</h2>
                      <p className="text-xs text-white/85">{list.length} item{list.length === 1 ? '' : 's'} · about {inr(list.reduce((s, i) => s + (i.costInr || estimateInr(i)), 0))}</p>
                    </div>
                    <ul className="divide-y divide-black/5">
                      {list.map((i) => {
                        const post = posts.find((p) => p.id === i.postId)
                        const editable = ['planned', 'needs_you', 'failed', 'skipped'].includes(i.status)
                        return (
                          <li key={i.id} id={`item-${i.id}`} className={`grid gap-3 px-5 py-4 sm:grid-cols-[8.5rem_minmax(0,1fr)] ${focus === i.id ? 'bg-amber-50' : ''} ${i.status === 'skipped' ? 'opacity-60' : ''}`}>
                            <div>
                              <p className="whitespace-nowrap text-2xl font-semibold tracking-tight">{timeText(i.slot)}</p>
                              <p className="text-sm text-stone">{dayText(i.slot)}</p>
                            </div>
                            <div className="min-w-0">
                              <div className="mb-1.5 flex flex-wrap gap-1.5">
                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${FORMAT[i.format].cls}`}>{FORMAT[i.format].label}</span>
                                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-900">{i.area}</span>
                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[i.status].cls}`}>{post?.status === 'published' ? 'Posted' : post?.status === 'scheduled' ? 'Approved · scheduled' : STATUS[i.status].label}</span>
                                {i.make !== 'manual' && <span className="rounded-full bg-stone-50 px-2.5 py-0.5 text-xs text-stone ring-1 ring-black/5">{i.costInr ? inr(i.costInr) : `≈ ${inr(estimateInr(i))}`}</span>}
                              </div>
                              <h3 className="text-base font-semibold leading-snug">{i.title}</h3>
                              {i.hook && <p className="text-sm font-medium text-ink/80">Opening line: “{i.hook}”</p>}
                              <p className="mt-0.5 text-sm text-stone">{i.brief}</p>
                              <p className="mt-0.5 text-xs text-stone">{MAKE_LABEL[i.make]}{i.photoUrls.length ? ` · uses ${i.photoUrls.length} of your photo${i.photoUrls.length === 1 ? '' : 's'}` : ''}</p>
                              {i.error && <p className="mt-2 rounded-xl bg-amber-50 p-2 text-sm text-amber-900 ring-1 ring-amber-200">{i.error}</p>}
                              <div className="mt-3 flex flex-wrap gap-2">
                                {post && <button type="button" className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3 py-1.5 text-sm font-medium text-white" onClick={() => setOpenPost(post)}>
                                  {post.mediaType === 'reel' && post.videoUrl ? <img src={videoPoster(post.videoUrl)} alt="" className="h-5 w-4 rounded object-cover" /> : null}Open post{post.status === 'review' ? ' to approve' : ''}</button>}
                                {admin && i.make !== 'manual' && ['planned', 'needs_you', 'failed'].includes(i.status) && <button type="button" className="rounded-full bg-violet-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50" disabled={busy !== null} onClick={() => makeNow(i)}>{busy === `make-${i.id}` ? 'Making…' : i.status === 'failed' ? 'Make again' : 'Make now'}</button>}
                                {i.format === 'ad' && team && i.status !== 'done' && <a href="/admin/marketing/facebook-ads" className="rounded-full bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white">Open ads</a>}
                                {team && i.format === 'ad' && i.status !== 'done' && i.status !== 'skipped' && <button type="button" className="a-btn py-1.5" onClick={() => act(i, 'done')}>Mark done</button>}
                                {team && i.status === 'done' && <button type="button" className="a-btn py-1.5" onClick={() => act(i, 'undone')}>Not done</button>}
                                {team && editable && i.status !== 'skipped' && <button type="button" className="a-btn py-1.5" onClick={() => setEditing({ id: i.id, draft: { ...i } })}>Edit</button>}
                                {team && ['planned', 'needs_you', 'failed'].includes(i.status) && <button type="button" className="a-btn py-1.5" onClick={() => act(i, 'skip')}>Skip</button>}
                                {team && i.status === 'skipped' && <button type="button" className="a-btn py-1.5" onClick={() => act(i, 'restore')}>Restore</button>}
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {editing && <ItemEditor key={editing.id ?? 'new'} id={editing.id} initial={editing.draft} images={images} busy={busy !== null} onClose={() => setEditing(null)}
        onSave={(d) => run('save', async () => { await api.save(editing.id, d); toast(editing.id ? 'Saved.' : 'Added to the plan.'); setEditing(null); load() })} />}
      {openPost && <PostEditor post={openPost} images={images} onClose={() => setOpenPost(null)} onSaved={load} />}
    </>
  )
}

/* ---------------- Add or edit one item ---------------- */

const pad = (n: number) => String(n).padStart(2, '0')
/** datetime-local value in IST, whatever the computer's time zone. */
const toIstInput = (ms: number) => { const d = new Date(ms + 330 * 60_000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }
const fromIstInput = (v: string) => Date.parse(`${v}:00+05:30`)

function ItemEditor({ id, initial, images, busy, onClose, onSave }: { id: string | null; initial: ItemDraft; images: StudioImage[]; busy: boolean; onClose: () => void; onSave: (d: ItemDraft) => void }) {
  const [d, setD] = useState<ItemDraft>(initial)
  const photos = images.filter((i) => i.status === 'saved' && i.url && i.source !== 'ai')
  const setFormat = (f: PlanFormat) => setD({ ...d, format: f, make: f === 'ad' ? 'manual' : f === 'photo' || f === 'festival' ? 'image' : d.make === 'presenter' ? 'presenter' : 'ai-reel' })
  const togglePhoto = (url: string) => setD({ ...d, photoUrls: d.photoUrls.includes(url) ? d.photoUrls.filter((u) => u !== url) : [...d.photoUrls, url].slice(0, 3) })
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Plan item" onClick={onClose}>
      <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[#f6f3ee] p-5 shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-2"><h2 className="font-display text-xl">{id ? 'Edit plan item' : 'Add to the plan'}</h2>
          <button type="button" className="rounded-full p-2 text-stone hover:bg-black/5" aria-label="Close" onClick={onClose}>✕</button></div>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Format">
            {(Object.keys(FORMAT) as PlanFormat[]).map((f) => <button key={f} type="button" role="radio" aria-checked={d.format === f} onClick={() => setFormat(f)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${d.format === f ? FORMAT[f].cls : 'bg-white ring-1 ring-black/10'}`}>{FORMAT[f].label}</button>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">When (IST)<input id="item-when" type="datetime-local" className="a-input mt-1" value={toIstInput(d.slot)} onChange={(e) => e.target.value && setD({ ...d, slot: fromIstInput(e.target.value) })} /></label>
            <label className="text-sm font-semibold">Area<select id="item-area" className="a-input mt-1" value={d.area} onChange={(e) => setD({ ...d, area: e.target.value })}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
          </div>
          {(d.format === 'reel' || d.format === 'trial') && (
            <div className="flex flex-wrap gap-2">{(['ai-reel', 'presenter'] as PlanMake[]).map((m) => <button key={m} type="button" aria-pressed={d.make === m} onClick={() => setD({ ...d, make: m })}
              className={`rounded-full px-3 py-1 text-sm ${d.make === m ? 'bg-ink text-white' : 'bg-white ring-1 ring-black/10'}`}>{MAKE_LABEL[m]}</button>)}</div>
          )}
          <label className="block text-sm font-semibold">Title<input id="item-title" className="a-input mt-1" maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></label>
          {d.format !== 'ad' && <label className="block text-sm font-semibold">Opening line<input id="item-hook" className="a-input mt-1" maxLength={160} value={d.hook} onChange={(e) => setD({ ...d, hook: e.target.value })} /></label>}
          <label className="block text-sm font-semibold">{d.format === 'ad' ? 'What to do' : 'What it should show'}<textarea id="item-brief" rows={3} className="a-input mt-1" maxLength={1200} value={d.brief} onChange={(e) => setD({ ...d, brief: e.target.value })} /></label>
          {d.make === 'presenter' && <label className="block text-sm font-semibold">What the presenter says<textarea id="item-script" rows={4} className="a-input mt-1" maxLength={600} value={d.script} onChange={(e) => setD({ ...d, script: e.target.value })} /></label>}
          {d.make !== 'manual' && d.make !== 'presenter' && (
            <div>
              <p className="text-sm font-semibold">Your own photos <span className="font-normal text-stone">(optional, up to 3; used instead of AI images)</span></p>
              {!photos.length ? <p className="mt-1 text-sm text-stone">Upload project photos in the image studio’s library to use them here.</p> : (
                <ul className="mt-1 grid grid-cols-4 gap-2 sm:grid-cols-6">{photos.slice(0, 24).map((p) => (
                  <li key={p.id}><button type="button" aria-pressed={d.photoUrls.includes(p.url!)} onClick={() => togglePhoto(p.url!)}
                    className={`block w-full overflow-hidden rounded-xl ring-2 ${d.photoUrls.includes(p.url!) ? 'ring-violet-600' : 'ring-transparent'}`}><img src={p.url!} alt={p.idea} className="aspect-square w-full object-cover" loading="lazy" /></button></li>
                ))}</ul>
              )}
            </div>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="a-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="a-btn-primary" disabled={busy} onClick={() => onSave(d)}>{id ? 'Save' : 'Add to plan'}</button>
        </div>
      </div>
    </div>
  )
}
