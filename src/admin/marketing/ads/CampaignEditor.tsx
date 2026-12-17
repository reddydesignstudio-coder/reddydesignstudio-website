// Step-by-step campaign creator. Saves drafts on the server; "Send to Meta" creates everything paused.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { Spinner, errorText, useToast } from '../../components/ui'
import { inr } from '../format'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { AREA_PRESETS, COUNTRIES, CTA_LABEL, NRI_SUGGESTIONS, TARGET_LABEL, whereText, type Target, type TargetKind, type TargetOption, WA_DEFAULT_GREETING, WA_DEFAULT_PREFILL, api, fileToBase64, getCampaign, getSummary, starterSpec, type Cta, type LeadForm, type Spec } from './data'

const STEPS = [
  { id: 'audience', label: 'Audience', d: ICON.users, cls: 'from-sky-500 to-indigo-500' },
  { id: 'budget', label: 'Budget & dates', d: ICON.calendar, cls: 'from-amber-500 to-orange-500' },
  { id: 'ads', label: 'Ads', d: ICON.star, cls: 'from-fuchsia-600 to-pink-500' },
  { id: 'form', label: 'Replies', d: ICON.note, cls: 'from-violet-500 to-purple-600' },
  { id: 'review', label: 'Review', d: ICON.check, cls: 'from-emerald-500 to-green-600' },
] as const
type Step = (typeof STEPS)[number]['id']

const dateVal = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const fromDate = (v: string, end = false) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, end ? 23 : 0, end ? 59 : 0).getTime() }
const days = (s: Spec) => Math.max(1, Math.round((s.endAt - s.startAt) / 86400000))

export default function CampaignEditor() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const { role } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [spec, setSpec] = useState<Spec | null>(null)
  const [docId, setDocId] = useState<string | null>(isNew ? null : id!)
  const [state, setState] = useState<string>('DRAFT')
  const [step, setStep] = useState<Step>('audience')
  const [busy, setBusy] = useState<string | null>(null)
  const [forms, setForms] = useState<LeadForm[] | null>(null)
  const [freeInr, setFreeInr] = useState<number | null>(null)
  const [preview, setPreview] = useState<{ index: number; format: string; src: string | null } | null>(null)
  const admin = role === 'super_admin' || role === 'admin'

  useEffect(() => {
    if (isNew) setSpec(starterSpec())
    else getCampaign(id!).then((c) => {
      if (!c || !c.spec) { toast('Campaign not found.', 'error'); navigate('/admin/marketing/facebook-ads'); return }
      setSpec(c.spec); setState(c.state)
    }).catch((e) => toast(errorText(e), 'error'))
    getSummary().then((s) => s && setFreeInr(Math.max(0, s.capInr - Math.max(s.committedInr, s.monthStats.spendInr)))).catch(() => undefined)
  }, [id, isNew, navigate, toast])

  const set = (patch: Partial<Spec>) => setSpec((s) => (s ? { ...s, ...patch } : s))
  const problems = useMemo(() => (spec ? check(spec) : []), [spec])

  const loadForms = async (create = false) => {
    setBusy(create ? 'form-create' : 'forms')
    try { setForms((await api.forms(create)).forms); if (create) toast('Lead form created on your Facebook Page.') }
    catch (e) { toast(serverMissing(e) ? 'The marketing server is not deployed yet, so forms cannot be loaded.' : errorText(e), 'error'); setForms((f) => f ?? []) }
    finally { setBusy(null) }
  }
  const wa = spec?.destination === 'whatsapp'
  useEffect(() => { if (step === 'form' && !wa && forms === null) loadForms() }, [step, wa]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!spec) return <Spinner />

  const save = async (andPush: boolean) => {
    setBusy(andPush ? 'push' : 'save')
    try {
      const r = await api.saveDraft(docId, spec)
      setDocId(r.id)
      if (!andPush) { toast(r.problems.length ? 'Draft saved. Some steps still need finishing.' : 'Draft saved.'); if (isNew) navigate(`/admin/marketing/facebook-ads/${r.id}`, { replace: true }); return }
      if (r.problems.length) { toast(r.problems[0], 'error'); return }
      await api.push(r.id)
      toast('Sent to Meta, paused. A super admin can now approve it.')
      navigate('/admin/marketing/facebook-ads')
    } catch (e) {
      toast(serverMissing(e) ? 'The marketing server is not deployed yet (it needs the Blaze plan). Nothing was saved.' : errorText(e), 'error')
    } finally { setBusy(null) }
  }

  const upload = async (i: number, f: File | undefined) => {
    if (!f) return
    if (!/^image\/(jpeg|png)$/.test(f.type) || f.size > 8 * 1024 * 1024) return toast('Choose a JPG or PNG under 8 MB.', 'error')
    setBusy(`img-${i}`)
    try {
      const r = await api.upload(f.name, await fileToBase64(f))
      set({ creatives: spec.creatives.map((c, j) => (j === i ? { ...c, imageHash: r.hash, imageUrl: r.url } : c)) })
      toast('Image uploaded to your Meta ad account.')
    } catch (e) { toast(serverMissing(e) ? 'The marketing server is not deployed yet.' : errorText(e), 'error') }
    finally { setBusy(null) }
  }

  const sendVideo = async (i: number) => {
    const url = (spec.creatives[i].videoUrl ?? '').trim()
    if (!/^https:\/\/res\.cloudinary\.com\/[\w-]+\/video\/upload\/\S+\.(mp4|mov)$/i.test(url)) return toast('Paste a Cloudinary video link ending in .mp4.', 'error')
    setBusy(`vid-${i}`)
    try {
      const r = await api.uploadVideo(url)
      set({ creatives: spec.creatives.map((c, j) => (j === i ? { ...c, videoId: r.videoId, videoUrl: url, imageUrl: c.imageHash ? c.imageUrl : (r.thumbnailUrl || c.imageUrl) } : c)) })
      toast(r.ready ? 'Video sent to your Meta ad account.' : 'Video sent. Meta is still processing it; that is fine, carry on.')
    } catch (e) { toast(serverMissing(e) ? 'The marketing server is not deployed yet.' : errorText(e), 'error') }
    finally { setBusy(null) }
  }

  const showPreview = async (index: number, format: string) => {
    setPreview({ index, format, src: null })
    try { setPreview({ index, format, src: (await api.preview({ spec, index, format })).src }) }
    catch (e) { setPreview(null); toast(serverMissing(e) ? 'Previews need the marketing server (after Blaze).' : errorText(e), 'error') }
  }

  const stepIndex = STEPS.findIndex((s) => s.id === step)
  const perDay = spec.budgetInr / days(spec)
  const locked = state === 'ACTIVE' || state === 'ARCHIVED'

  return (
    <>
      <p className="mb-3 text-sm"><Link className="text-stone hover:text-ink" to="/admin/marketing/facebook-ads">← All campaigns</Link></p>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-[20rem]">
          <label htmlFor="c-name" className="text-xs font-medium uppercase tracking-wider text-stone">Campaign name</label>
          <input id="c-name" className="mt-1 w-full border-0 border-b-2 border-transparent bg-transparent px-0 font-display text-2xl focus:border-clay focus:outline-none focus:ring-0 sm:text-3xl" maxLength={200}
            value={spec.name} disabled={locked} onChange={(e) => set({ name: e.target.value })} />
          <p className="text-xs text-stone">{wa ? 'WhatsApp chat campaign' : 'Leads campaign · Instant form'} · {state === 'DRAFT' ? 'Draft' : state === 'READY' ? 'On Meta, paused, waiting for approval. Saving changes turns it back into a draft.' : state}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="a-btn" disabled={!!busy || locked} onClick={() => save(false)}>{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
          <button type="button" className="a-btn-primary" disabled={!!busy || locked || problems.length > 0} title={problems[0]} onClick={() => save(true)}>
            {busy === 'push' ? 'Sending…' : 'Send to Meta (paused)'}
          </button>
        </div>
      </div>
      {locked && <p className="mb-4 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900">This campaign is {state.toLowerCase()}. Pause it (or duplicate it) to make changes.</p>}

      {/* Step bar */}
      <ol className="mb-6 grid grid-cols-5 gap-2">
        {STEPS.map((s, i) => {
          const on = s.id === step
          const passed = i < stepIndex
          const todo = passed && s.id !== 'review' && stepTodo(s.id, spec)
          const done = passed && !todo
          return (
            <li key={s.id}>
              <button type="button" onClick={() => setStep(s.id)} aria-current={on ? 'step' : undefined}
                className={`flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-3 text-xs font-medium transition sm:flex-row sm:justify-center sm:gap-2 sm:text-sm ${on ? `bg-gradient-to-br text-white shadow-lg ${s.cls}` : done ? 'bg-white text-ink ring-1 ring-emerald-200' : todo ? 'bg-white text-ink ring-1 ring-amber-300' : 'bg-white text-stone ring-1 ring-black/[0.06] hover:text-ink'}`}>
                <span className={`flex h-7 w-7 items-center justify-center rounded-full ${on ? 'bg-white/25' : done ? 'bg-emerald-500 text-white' : todo ? 'bg-amber-400 font-bold text-white' : 'bg-neutral-100'}`}>
                  {todo ? <span aria-label="needs finishing">!</span> : <Glyph d={done ? ICON.check : s.d} className="h-4 w-4" />}
                </span>
                <span className="text-center leading-tight">{s.label}</span>
              </button>
            </li>
          )
        })}
      </ol>

      <fieldset disabled={locked} className="min-w-0">
        {step === 'audience' && (
          <Panel title="Who should see the ads?">
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Where">
              {([['areas', '📍 Around Hyderabad', 'Circles around areas of the city'], ['countries', '✈️ NRIs abroad', 'Whole countries, e.g. Telugu people living in the US']] as const).map(([g, label, hint]) => {
                const on = (spec.geo ?? 'areas') === g
                return (
                  <button key={g} type="button" aria-pressed={on} onClick={() => set(g === 'countries' ? { geo: g, countries: spec.countries?.length ? spec.countries : ['US'] } : { geo: g })}
                    className={`rounded-2xl px-4 py-3 text-left ring-1 ring-inset transition ${on ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow ring-transparent' : 'bg-white text-ink ring-black/[0.08] hover:ring-sky-300'}`}>
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className={`block text-xs ${on ? 'text-white/85' : 'text-stone'}`}>{hint}</span>
                  </button>
                )
              })}
            </div>
            {spec.geo === 'countries' ? (
              <>
                <p className="text-sm font-medium">Countries <span className="font-normal text-stone">(people who live there)</span></p>
                <div className="flex flex-wrap gap-2">
                  {COUNTRIES.map(([code, name, flag]) => {
                    const list = spec.countries ?? []
                    const on = list.includes(code)
                    return (
                      <button key={code} type="button" aria-pressed={on} onClick={() => set({ countries: on ? list.filter((x) => x !== code) : [...list, code] })}
                        className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition hover:-translate-y-px ${on ? 'bg-indigo-600 text-white ring-indigo-600 shadow' : 'bg-indigo-50 text-indigo-800 ring-indigo-200'}`}>
                        {on ? '✓ ' : ''}{flag} {name}
                      </button>
                    )
                  })}
                </div>
              </>
            ) : (<>
            <p className="text-sm font-medium">Areas</p>
            <div className="flex flex-wrap gap-2">
              {AREA_PRESETS.map((a) => {
                const on = spec.areas.some((x) => x.name === a.name)
                return (
                  <button key={a.name} type="button" aria-pressed={on}
                    onClick={() => set({ areas: on ? spec.areas.filter((x) => x.name !== a.name) : [...spec.areas, a] })}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition hover:-translate-y-px ${on ? 'bg-sky-600 text-white ring-sky-600 shadow' : 'bg-sky-50 text-sky-800 ring-sky-200'}`}>
                    {on ? '✓ ' : '+ '}{a.name}
                  </button>
                )
              })}
            </div>
            {spec.areas.map((a, i) => (
              <div key={a.name} className="flex flex-wrap items-center gap-3 rounded-2xl bg-sky-50/60 px-4 py-3">
                <span className="min-w-[12rem] flex-1 text-sm font-medium">{a.name}</span>
                <label className="flex items-center gap-2 text-sm text-stone" htmlFor={`r-${i}`}>Radius
                  <input id={`r-${i}`} type="range" min={1} max={50} value={a.radiusKm} className="w-40 accent-sky-600"
                    onChange={(e) => set({ areas: spec.areas.map((x, j) => (j === i ? { ...x, radiusKm: Number(e.target.value) } : x)) })} />
                  <strong className="w-12 text-ink">{a.radiusKm} km</strong>
                </label>
              </div>
            ))}
            </>)}
            <TargetPicker targets={spec.targets ?? []} nri={spec.geo === 'countries'} onChange={(targets) => set({ targets })} />
            <ReachEstimate spec={spec} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-neutral-50 p-4">
                <p className="text-sm font-medium">Ages <strong className="ml-1 text-indigo-700">{spec.ageMin}–{spec.ageMax}</strong></p>
                <label className="mt-2 flex items-center gap-2 text-xs text-stone">From
                  <input type="range" min={18} max={65} value={spec.ageMin} className="flex-1 accent-indigo-600" onChange={(e) => set({ ageMin: Math.min(Number(e.target.value), spec.ageMax) })} /></label>
                <label className="mt-1 flex items-center gap-2 text-xs text-stone">To
                  <input type="range" min={18} max={65} value={spec.ageMax} className="flex-1 accent-indigo-600" onChange={(e) => set({ ageMax: Math.max(Number(e.target.value), spec.ageMin) })} /></label>
                <p className="mt-2 text-[0.72rem] text-stone">Kept exactly as chosen: Meta's automatic audience widening is switched off.</p>
              </div>
              <div className="rounded-2xl bg-neutral-50 p-4">
                <p className="text-sm font-medium">Show on</p>
                <div className="mt-2 flex gap-2">
                  {([['facebook', 'Facebook', 'bg-blue-600 ring-blue-600', 'bg-blue-50 text-blue-700 ring-blue-200'], ['instagram', 'Instagram', 'bg-gradient-to-r from-fuchsia-500 to-orange-400 ring-transparent', 'bg-pink-50 text-pink-700 ring-pink-200']] as const).map(([k, label, on, off]) => (
                    <button key={k} type="button" aria-pressed={spec[k]} onClick={() => set({ [k]: !spec[k] } as Partial<Spec>)}
                      className={`flex-1 rounded-xl px-3 py-3 text-sm font-semibold ring-1 ring-inset transition ${spec[k] ? `${on} text-white shadow` : off}`}>{spec[k] ? '✓ ' : ''}{label}</button>
                  ))}
                </div>
                <p className="mt-2 text-[0.72rem] text-stone">Meta places the ads in feeds, stories and reels on the chosen apps.</p>
              </div>
            </div>
            <Next onClick={() => setStep('budget')} />
          </Panel>
        )}

        {step === 'budget' && (
          <Panel title="How much, and for how long?">
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 p-5">
                <label htmlFor="c-budget" className="text-sm font-medium">Total budget for this campaign</label>
                <div className="mt-2 flex items-center gap-2">
                  <span className="font-display text-3xl text-amber-900">₹</span>
                  <input id="c-budget" type="number" min={100} step={100} inputMode="numeric" className="a-input max-w-[10rem] text-xl font-semibold"
                    value={spec.budgetInr} onChange={(e) => set({ budgetInr: Math.max(0, Number(e.target.value)) })} />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[500, 1000, 1500, 2000].map((v) => (
                    <button key={v} type="button" onClick={() => set({ budgetInr: v })}
                      className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset ${spec.budgetInr === v ? 'bg-amber-500 text-white ring-amber-500' : 'bg-white text-amber-900 ring-amber-200'}`}>{inr(v)}</button>
                  ))}
                </div>
                <p className="mt-3 text-sm text-amber-900">About <strong>{inr(Math.round(perDay))}</strong> a day over {days(spec)} days. Meta never spends more than the total.</p>
                {freeInr !== null && (
                  <p className={`mt-2 text-xs ${spec.budgetInr > freeInr ? 'font-semibold text-red-700' : 'text-stone'}`}>
                    {inr(freeInr)} of this month's ad budget is free to approve.{spec.budgetInr > freeInr ? ' This budget is more than that, so it cannot be approved this month.' : ''}
                  </p>
                )}
              </div>
              <div className="rounded-2xl bg-neutral-50 p-5">
                <p className="text-sm font-medium">Dates</p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <label className="text-xs text-stone">Start<input type="date" className="a-input mt-1" value={dateVal(spec.startAt)} onChange={(e) => e.target.value && set({ startAt: fromDate(e.target.value) })} /></label>
                  <label className="text-xs text-stone">End<input type="date" className="a-input mt-1" value={dateVal(spec.endAt)} onChange={(e) => e.target.value && set({ endAt: fromDate(e.target.value, true) })} /></label>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[['2 weeks', 14], ['30 days', 30]].map(([l, n]) => (
                    <button key={l} type="button" className="rounded-full bg-white px-3 py-1 text-sm ring-1 ring-black/[0.08] hover:ring-black/20"
                      onClick={() => { const s = new Date(); s.setDate(s.getDate() + 1); s.setHours(0, 0, 0, 0); set({ startAt: s.getTime(), endAt: s.getTime() + (n as number) * 86400000 - 60000 }) }}>{l} from tomorrow</button>
                  ))}
                  <button type="button" className="rounded-full bg-white px-3 py-1 text-sm ring-1 ring-black/[0.08] hover:ring-black/20"
                    onClick={() => { const n = new Date(); const s = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); set({ startAt: s.getTime(), endAt: new Date(n.getFullYear(), n.getMonth() + 1, 0, 23, 59).getTime() }) }}>Rest of this month</button>
                </div>
                <p className="mt-3 text-[0.72rem] text-stone">Nothing runs on these dates until a super admin approves the campaign.</p>
              </div>
            </div>
            <Next onClick={() => setStep('ads')} />
          </Panel>
        )}

        {step === 'ads' && (
          <Panel title="The ads people will see">
            <div className="grid gap-4 xl:grid-cols-2">
              {spec.creatives.map((c, i) => {
                const upd = (patch: Partial<typeof c>) => set({ creatives: spec.creatives.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
                return (
                  <div key={i} className="overflow-hidden rounded-2xl ring-1 ring-black/[0.08]">
                    <div className="flex items-center justify-between bg-gradient-to-r from-fuchsia-600 to-pink-500 px-4 py-2 text-white">
                      <input aria-label={`Ad ${i + 1} name`} className="min-w-0 flex-1 border-0 bg-transparent p-0 font-semibold text-white placeholder:text-white/70 focus:ring-0" value={c.name} maxLength={80} onChange={(e) => upd({ name: e.target.value })} />
                      {spec.creatives.length > 1 && <button type="button" className="text-xs text-white/85 hover:text-white" onClick={() => set({ creatives: spec.creatives.filter((_, j) => j !== i) })}>Remove</button>}
                    </div>
                    <div className="grid gap-3 p-4 sm:grid-cols-[9rem_1fr]">
                      <label className={`group relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed text-center text-xs transition ${c.imageUrl ? 'border-transparent' : 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 hover:border-fuchsia-400'}`}>
                        {c.imageUrl ? <img src={c.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <><Glyph d={ICON.plus} className="mb-1 h-6 w-6" />Upload image<br /><span className="text-[0.65rem] opacity-70">JPG/PNG, 1080 px+ (or a video's cover)</span></>}
                        {busy === `img-${i}` && <span className="absolute inset-0 flex items-center justify-center bg-white/70">Uploading…</span>}
                        {c.videoId && <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[0.65rem] font-semibold text-white">▶ Video</span>}
                        {c.imageUrl && <span className="absolute inset-x-0 bottom-0 bg-black/50 py-1 text-[0.65rem] text-white opacity-0 transition group-hover:opacity-100">Change image</span>}
                        <input type="file" accept="image/jpeg,image/png" className="sr-only" onChange={(e) => upload(i, e.target.files?.[0])} />
                      </label>
                      <div className="space-y-2">
                        <Field label="Headline" count={`${c.headline.length}/40`} warn={c.headline.length > 40}>
                          <input className="a-input" maxLength={255} value={c.headline} onChange={(e) => upd({ headline: e.target.value })} />
                        </Field>
                        {wa ? (
                          <p className="text-sm"><span className="font-medium">Button</span><span className="mt-1 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 font-semibold text-emerald-800">WhatsApp: Send message</span></p>
                        ) : (
                          <Field label="Button">
                            <select className="a-input" value={c.cta} onChange={(e) => upd({ cta: e.target.value as Cta })}>
                              {(Object.keys(CTA_LABEL) as Cta[]).map((k) => <option key={k} value={k}>{CTA_LABEL[k]}</option>)}
                            </select>
                          </Field>
                        )}
                      </div>
                      <div className="sm:col-span-2 rounded-xl bg-fuchsia-50/60 p-3">
                        <Field label="Video or reel (optional)" count={c.videoId ? '✓ On Meta' : 'Cloudinary .mp4 link'}>
                          <div className="flex flex-wrap gap-2">
                            <input className="a-input min-w-0 flex-1 basis-60" placeholder="https://res.cloudinary.com/…/video/upload/….mp4" value={c.videoUrl ?? ''}
                              onChange={(e) => upd({ videoUrl: e.target.value, videoId: e.target.value === c.videoUrl ? c.videoId : '' })} />
                            <button type="button" className="a-btn" disabled={busy === `vid-${i}` || !(c.videoUrl ?? '').trim()} onClick={() => sendVideo(i)}>{busy === `vid-${i}` ? 'Sending…' : 'Send video to Meta'}</button>
                            {c.videoId && <button type="button" className="text-xs text-stone hover:text-ink" onClick={() => upd({ videoId: '', videoUrl: '' })}>Use the image instead</button>}
                          </div>
                        </Field>
                        <p className="mt-1 text-[0.7rem] text-stone">With a video, the image above is its cover. Meta picks a cover from the video if you don't upload one.</p>
                      </div>
                      <div className="sm:col-span-2 space-y-2">
                        <Field label="Main text" count={`${c.primaryText.length} characters · first 125 show before "See more"`}>
                          <textarea className="a-input min-h-[160px]" maxLength={2200} value={c.primaryText} onChange={(e) => upd({ primaryText: e.target.value })} />
                        </Field>
                        <Field label="Description (optional)">
                          <input className="a-input" maxLength={255} value={c.description} onChange={(e) => upd({ description: e.target.value })} />
                        </Field>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
            {spec.creatives.length < 5 && (
              <button type="button" className="a-btn" onClick={() => set({ creatives: [...spec.creatives, { ...spec.creatives[0], name: `Ad ${spec.creatives.length + 1}`, imageHash: '', imageUrl: '', videoId: '', videoUrl: '' }] })}>
                <Glyph d={ICON.plus} className="h-4 w-4" />Add another ad
              </button>
            )}
            <p className="text-xs text-stone">AI-written headlines and text arrive with the AI marketing assistant (Phase 5). Images can come from the AI image studio (Phase 6) or your project photos.</p>
            <Next onClick={() => setStep('form')} />
          </Panel>
        )}

        {step === 'form' && (
          <Panel title="Where do people reply?">
            <div className="grid gap-2 sm:grid-cols-2">
              {([['whatsapp', 'WhatsApp chat', 'Opens a chat with +91 88860 23222, with your first message typed in for them. Best for quick, warm conversations.', 'bg-emerald-600 ring-emerald-600'], ['form', 'Instant form', 'Opens the Dream space quiz inside Facebook or Instagram. Answers come into the Lead CRM automatically.', 'bg-violet-600 ring-violet-600']] as const).map(([k, label, text, on]) => {
                const chosen = (spec.destination ?? 'form') === k
                return (
                  <button key={k} type="button" aria-pressed={chosen} onClick={() => set(k === 'whatsapp' ? { destination: k, waGreeting: spec.waGreeting || WA_DEFAULT_GREETING, waPrefill: spec.waPrefill || WA_DEFAULT_PREFILL } : { destination: k })}
                    className={`rounded-2xl p-4 text-left ring-1 ring-inset transition hover:-translate-y-px ${chosen ? `${on} text-white shadow-lg` : 'bg-white ring-black/[0.08]'}`}>
                    <p className="font-semibold">{chosen ? '✓ ' : ''}{label}</p>
                    <p className={`mt-1 text-xs ${chosen ? 'text-white/85' : 'text-stone'}`}>{text}</p>
                  </button>
                )
              })}
            </div>
            {wa ? (
              <div className="space-y-3 rounded-2xl bg-emerald-50 p-4">
                <Field label="Message typed in for them" count={`${(spec.waPrefill ?? '').length}/200`}>
                  <input className="a-input" maxLength={200} value={spec.waPrefill ?? ''} onChange={(e) => set({ waPrefill: e.target.value })} />
                </Field>
                <Field label="Your greeting, shown before they send it" count={`${(spec.waGreeting ?? '').length}/300`}>
                  <textarea className="a-input min-h-[80px]" maxLength={300} value={spec.waGreeting ?? ''} onChange={(e) => set({ waGreeting: e.target.value })} />
                </Field>
                <p className="text-xs text-emerald-900/80">The chat goes to the WhatsApp number linked to your Facebook Page (Page settings → Linked accounts → WhatsApp). Chats arrive in the WhatsApp Business app on your phone; add them to the Lead CRM by hand for now.</p>
              </div>
            ) : (<>
            <p className="text-sm text-stone">When someone taps the button, Meta opens this form inside Facebook or Instagram. Their answers come into the Lead CRM automatically.</p>
            {forms === null || busy === 'forms' ? <Spinner /> : (
              <div className="grid gap-2 sm:grid-cols-2">
                {forms.map((f) => {
                  const on = spec.leadFormId === f.id
                  return (
                    <button key={f.id} type="button" onClick={() => set({ leadFormId: f.id, leadFormName: f.name })} aria-pressed={on}
                      className={`rounded-2xl p-4 text-left ring-1 ring-inset transition hover:-translate-y-px ${on ? 'bg-violet-600 text-white ring-violet-600 shadow-lg' : 'bg-white ring-black/[0.08]'}`}>
                      <p className="font-semibold">{on ? '✓ ' : ''}{f.name}</p>
                      <p className={`text-xs ${on ? 'text-white/85' : 'text-stone'}`}>{f.status === 'ACTIVE' ? 'Active' : f.status} · {f.leads} leads so far</p>
                    </button>
                  )
                })}
                {!forms.length && <p className="text-sm text-stone">No lead forms on your Page yet.</p>}
              </div>
            )}
            <div className="rounded-2xl bg-violet-50 p-4">
              <p className="text-sm font-semibold text-violet-900">Dream space quiz</p>
              <p className="mt-1 text-xs text-violet-900/80">Six quick taps (what we're designing, style, stage, help needed, budget, start time), then city, name, phone and the best time to call. Meta adds a review step so leads are more serious. Links to your privacy policy. Creating it is free.</p>
              {admin
                ? <button type="button" className="a-btn mt-3" disabled={busy === 'form-create'} onClick={() => loadForms(true)}>{busy === 'form-create' ? 'Creating…' : 'Create this form on my Page'}</button>
                : <p className="mt-2 text-xs text-stone">An admin can create it.</p>}
            </div>
            </>)}
            <Next onClick={() => setStep('review')} />
          </Panel>
        )}

        {step === 'review' && (
          <Panel title="Check and send">
            {problems.length > 0 ? (
              <ul className="space-y-1 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
                {problems.map((p) => <li key={p}>• {p}</li>)}
              </ul>
            ) : <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900">Everything is ready. Sending creates the campaign on Meta, paused. It spends nothing until a super admin approves it.</p>}
            <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {[
                [spec.geo === 'countries' ? 'Countries' : 'Areas', whereText(spec)],
                ...((spec.targets ?? []).length ? [['Only people', (spec.targets ?? []).map((t) => `${TARGET_LABEL[t.kind]}: ${t.name}`).join(' · ')] as [string, string]] : []),
                ['People', `Ages ${spec.ageMin}–${spec.ageMax} · ${[spec.facebook && 'Facebook', spec.instagram && 'Instagram'].filter(Boolean).join(' + ')}`],
                ['Budget', `${inr(spec.budgetInr)} total · about ${inr(Math.round(perDay))}/day`],
                ['Dates', `${new Date(spec.startAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} – ${new Date(spec.endAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`],
                ['Ads', `${spec.creatives.length} (${spec.creatives.filter((c) => c.videoId).length} video, ${spec.creatives.filter((c) => !c.videoId && c.imageHash).length} image)`],
                wa ? ['Replies', `WhatsApp chat · "${spec.waPrefill ?? ''}"`] : ['Lead form', spec.leadFormName || '—'],
              ].map(([k, v]) => <div key={k} className="rounded-xl bg-neutral-50 px-3 py-2"><dt className="text-[0.7rem] uppercase tracking-wider text-stone">{k}</dt><dd>{v}</dd></div>)}
            </dl>
            <div>
              <p className="mb-2 text-sm font-medium">Meta's preview</p>
              <div className="flex flex-wrap gap-2">
                {spec.creatives.map((c, i) => [['MOBILE_FEED_STANDARD', 'Facebook feed'], ['INSTAGRAM_STANDARD', 'Instagram feed'], ['INSTAGRAM_STORY', 'Instagram story']].map(([f, l]) => (
                  <button key={`${i}-${f}`} type="button" disabled={!c.imageHash && !c.videoId} onClick={() => showPreview(i, f)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset disabled:opacity-40 ${preview?.index === i && preview.format === f ? 'bg-ink text-white ring-ink' : 'bg-white ring-black/[0.08]'}`}>{c.name}: {l}</button>
                )))}
              </div>
              {preview && (
                <div className="mt-3 flex justify-center rounded-2xl bg-neutral-100 p-4">
                  {preview.src ? <iframe title="Ad preview" src={preview.src} className="h-[640px] w-[360px] rounded-xl bg-white" sandbox="allow-scripts allow-same-origin" /> : <Spinner />}
                </div>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="a-btn" disabled={!!busy} onClick={() => save(false)}>Save draft</button>
              <button type="button" className="a-btn-primary" disabled={!!busy || problems.length > 0} onClick={() => save(true)}>{busy === 'push' ? 'Sending…' : 'Send to Meta (paused)'}</button>
            </div>
          </Panel>
        )}
      </fieldset>
    </>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-7">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Field({ label, count, warn, children }: { label: string; count?: string; warn?: boolean; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 flex justify-between gap-2 font-medium">{label}{count && <span className={`text-[0.7rem] font-normal ${warn ? 'text-amber-700' : 'text-stone'}`}>{count}</span>}</span>
      {children}
    </label>
  )
}

const Next = ({ onClick }: { onClick: () => void }) => (
  <div className="flex justify-end"><button type="button" className="a-btn-primary" onClick={onClick}>Next<Glyph d={ICON.arrow} className="h-4 w-4" /></button></div>
)

/** Same checks as the server (functions/src/metaCore.ts validateSpec), so problems show while editing. */
/** True when a step still has something to finish (drives the amber "!" in the step bar). */
function stepTodo(id: Step, s: Spec): boolean {
  if (id === 'audience') return !hasWhere(s) || (!s.facebook && !s.instagram)
  if (id === 'budget') return !(s.budgetInr >= 100) || !(s.endAt > s.startAt) || s.endAt - s.startAt > 92 * 86400000 || s.endAt < Date.now()
  if (id === 'ads') return !s.creatives.length || s.creatives.some((c) => !hasPicture(c) || !c.primaryText.trim() || !c.headline.trim())
  if (id === 'form') return s.destination === 'whatsapp' ? !(s.waPrefill ?? '').trim() : !s.leadFormId
  return false
}

function check(s: Spec): string[] {
  const p: string[] = []
  if (!s.name.trim()) p.push('Give the campaign a name.')
  if (!hasWhere(s)) p.push(s.geo === 'countries' ? 'Choose at least one country.' : 'Choose at least one area.')
  if (!s.facebook && !s.instagram) p.push('Show the ads on Facebook, Instagram or both.')
  if (!(s.budgetInr >= 100)) p.push('The budget must be at least ₹100.')
  if (!(s.endAt > s.startAt)) p.push('The end date must be after the start date.')
  else if (s.endAt - s.startAt > 92 * 86400000) p.push('Run the campaign for at most three months at a time.')
  if (s.endAt < Date.now()) p.push('The end date has already passed.')
  if (!s.creatives.length) p.push('Add at least one ad (image and text).')
  s.creatives.forEach((c, i) => {
    if (!hasPicture(c)) p.push(c.videoId ? `Ad ${i + 1} needs a cover picture for its video.` : `Ad ${i + 1} needs an image or video.`)
    if (!c.primaryText.trim()) p.push(`Ad ${i + 1} needs its main text.`)
    if (!c.headline.trim()) p.push(`Ad ${i + 1} needs a headline.`)
  })
  if (s.destination === 'whatsapp') { if (!(s.waPrefill ?? '').trim()) p.push('Write the WhatsApp message typed in for people.') }
  else if (!s.leadFormId) p.push('Choose the lead form.')
  return p
}

const hasWhere = (s: Spec) => (s.geo === 'countries' ? Boolean(s.countries?.length) : s.areas.length > 0)

const fmtPeople = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} K` : String(n))

/** Pick behaviours, interests and languages from Meta's own search. Within a kind any one matches; across kinds people must match each. */
function TargetPicker({ targets, nri, onChange }: { targets: Target[]; nri: boolean; onChange: (t: Target[]) => void }) {
  const toast = useToast()
  const [kind, setKind] = useState<TargetKind>('behaviors')
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<TargetOption[] | null>(null)
  const [busy, setBusy] = useState(false)
  const search = async (k: TargetKind, text: string) => {
    setKind(k); setQ(text); setBusy(true)
    try { setHits((await api.targetSearch(k, text)).options) } catch (e) { toast(errorText(e), 'error'); setHits(null) } finally { setBusy(false) }
  }
  const has = (t: Target) => targets.some((x) => x.kind === t.kind && x.id === t.id)
  const toggle = (t: Target) => onChange(has(t) ? targets.filter((x) => !(x.kind === t.kind && x.id === t.id)) : [...targets, { kind: t.kind, id: t.id, name: t.name }])
  const tone: Record<TargetKind, string> = { behaviors: 'bg-amber-50 text-amber-900 ring-amber-200', interests: 'bg-fuchsia-50 text-fuchsia-900 ring-fuchsia-200', locales: 'bg-emerald-50 text-emerald-900 ring-emerald-200' }
  return (
    <div className="rounded-2xl bg-neutral-50 p-4">
      <p className="text-sm font-medium">Only people who… <span className="font-normal text-stone">(optional)</span></p>
      <p className="mt-0.5 text-[0.72rem] text-stone">Options come from Meta's own list. People must match every kind you pick (behaviour, interest, language); within a kind, any one is enough.</p>
      {targets.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {targets.map((t) => (
            <button key={`${t.kind}-${t.id}`} type="button" onClick={() => toggle(t)} title="Remove"
              className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset ${tone[t.kind]}`}>
              <span className="mr-1 text-[0.7rem] uppercase tracking-wide opacity-70">{TARGET_LABEL[t.kind]}</span>{t.name} ✕
            </button>
          ))}
        </div>
      )}
      {nri && (
        <div className="mt-3 flex flex-wrap gap-2">
          {NRI_SUGGESTIONS.map((x) => (
            <button key={x.label} type="button" onClick={() => search(x.kind, x.q)}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-50">🔎 {x.label}</button>
          ))}
        </div>
      )}
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) search(kind, q.trim()) }}>
        <select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as TargetKind)} className="a-input w-auto">
          {(Object.keys(TARGET_LABEL) as TargetKind[]).map((k) => <option key={k} value={k}>{TARGET_LABEL[k]}</option>)}
        </select>
        <input aria-label="Search Meta's list" value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === 'locales' ? 'e.g. Telugu' : kind === 'behaviors' ? 'e.g. lived in India' : 'e.g. real estate'} className="a-input min-w-[12rem] flex-1" />
        <button type="submit" className="a-btn" disabled={busy}>{busy ? <Spinner /> : 'Search'}</button>
      </form>
      {hits && (
        <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
          {hits.length === 0 && <li className="text-sm text-stone">Nothing found in Meta's list. Try other words.</li>}
          {hits.map((h) => (
            <li key={`${h.kind}-${h.id}`}>
              <button type="button" onClick={() => toggle(h)} aria-pressed={has(h)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ring-1 ring-inset transition ${has(h) ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white ring-black/[0.06] hover:ring-indigo-300'}`}>
                <span className="flex-1"><span className="font-medium">{has(h) ? '✓ ' : '+ '}{h.name}</span>{h.path && <span className={`block text-[0.7rem] ${has(h) ? 'text-white/80' : 'text-stone'}`}>{h.path}</span>}</span>
                {h.size != null && <span className={`text-xs ${has(h) ? 'text-white/85' : 'text-stone'}`}>up to {fmtPeople(h.size)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Meta's estimate of how many people the audience covers (worldwide numbers come from Meta, never guessed). */
function ReachEstimate({ spec }: { spec: Spec }) {
  const toast = useToast()
  const [r, setR] = useState<{ lower: number | null; upper: number | null; key: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const key = JSON.stringify([spec.geo, spec.areas, spec.countries, spec.targets, spec.ageMin, spec.ageMax, spec.facebook, spec.instagram])
  const run = async () => {
    setBusy(true)
    try { setR({ ...(await api.reach(spec)), key }) } catch (e) { toast(errorText(e), 'error') } finally { setBusy(false) }
  }
  const fresh = r && r.key === key
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 px-4 py-3">
      <span className="text-sm">👥 Audience size:{' '}
        <strong className="text-indigo-800">{fresh ? (r.lower != null && r.upper != null ? `${fmtPeople(r.lower)} – ${fmtPeople(r.upper)} people` : 'Meta gave no estimate') : '—'}</strong>
      </span>
      <button type="button" className="a-btn ml-auto" onClick={run} disabled={busy}>{busy ? <Spinner /> : fresh ? 'Check again' : 'Ask Meta'}</button>
    </div>
  )
}

/** An image ad needs its uploaded image; a video ad needs a cover (uploaded, or the one Meta picked). */
const hasPicture = (c: Spec['creatives'][number]) => Boolean(c.videoId ? c.imageHash || /^https:\/\//.test(c.imageUrl) : c.imageHash)
