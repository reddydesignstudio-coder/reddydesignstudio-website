// AI presenter: a fictional person who talks to camera about PRDS and its services.
// 1. Pick (or make) a presenter photo in the image library and give the presenter a name and voice (free).
// 2. Write what they should say; Sarvam reads it in English, Telugu or Hindi and Kling makes the photo speak (paid, confirmed
//    after the balance and cost are shown). 3. Every finished video carries an "AI presenter" badge on screen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { listImages, type StudioImage } from '../images/data'
import CostCheck from '../credits/CostCheck'
import { drawPresenterBadge } from './draw'
import {
  INR_PER_CHAR, LANGUAGES, MAX_SCRIPT_CHARS, MAX_TALK_SECONDS, SPEAKERS, deleteTalk, estimateSeconds, listPresenters, listTalks, presenterApi,
  talkCostInr, talkUnits, type Language, type Presenter, type Speaker, type Talk, type TalkMode,
} from './data'

const rupees = (n: number) => `₹${n.toFixed(n < 10 ? 2 : 0)}`
const IDEAS = [
  'Namaste! I’m {name} from Prashanth Reddy Design Studio in Hyderabad. We design homes, interiors, gardens and furniture that feel like you, and we build them too. Visit our Madhapur studio or message us to book a free first meeting.',
  'Planning a villa or a G+2 home? At PRDS we take you from the first sketch and approvals to the day you move in, with one team and one clear budget. Message us today.',
]

let badgeCache: Promise<string> | null = null
const badge = () => (badgeCache ??= drawPresenterBadge())

function useTalks() {
  const [talks, setTalks] = useState<Talk[] | null>(null)
  const [offline, setOffline] = useState(false)
  const toast = useToast()
  const load = useCallback(() => listTalks().then(setTalks).catch(() => setTalks([])), [])
  useEffect(() => { load() }, [load])
  const running = useMemo(() => (talks ?? []).filter((t) => t.status === 'running').map((t) => t.id), [talks])
  const checking = useRef(false)
  const check = useCallback(async () => {
    if (checking.current) return
    checking.current = true
    try {
      const b = await badge()
      for (const id of running) {
        const r = await presenterApi.check(id, b)
        if (r.state === 'done') toast('A talking video is ready.')
        if (r.state === 'failed') toast(`A talking video could not be made: ${r.error ?? 'unknown reason'}. Only the voice was charged.`, 'error')
      }
      await load()
    } catch (e) { if (serverMissing(e)) setOffline(true) } finally { checking.current = false }
  }, [running, load, toast])
  useEffect(() => {
    if (!running.length) return
    const t = setInterval(check, 15_000)
    return () => clearInterval(t)
  }, [running, check])
  return { talks, load, offline, setOffline }
}

export default function PresenterStudio() {
  const toast = useToast()
  const confirm = useConfirm()
  const { role } = useAuth()
  const admin = role === 'super_admin' || role === 'admin'
  const [presenters, setPresenters] = useState<Presenter[] | null>(null)
  const [photos, setPhotos] = useState<StudioImage[]>([])
  const [editing, setEditing] = useState<(Omit<Presenter, 'id'> & { id?: string }) | null>(null)
  const [pickId, setPickId] = useState<string>('')
  const { talks, load: loadTalks, offline, setOffline } = useTalks()
  const [script, setScript] = useState('')
  const [title, setTitle] = useState('')
  const [language, setLanguage] = useState<Language>('en-IN')
  const [speaker, setSpeaker] = useState<Speaker>('priya')
  const [mode, setMode] = useState<TalkMode>('std')
  const [busy, setBusy] = useState<string | null>(null)

  const loadPresenters = useCallback(() => listPresenters().then((l) => { setPresenters(l); setPickId((id) => id || l[0]?.id || '') }).catch(() => setPresenters([])), [])
  useEffect(() => {
    loadPresenters()
    listImages().then((l) => setPhotos(l.filter((i) => i.status === 'saved' && i.url))).catch(() => setPhotos([]))
  }, [loadPresenters])
  const picked = presenters?.find((p) => p.id === pickId) ?? null
  useEffect(() => { if (picked) { setLanguage(picked.language); setSpeaker(picked.speaker) } }, [picked])

  const portraits = useMemo(() => [...photos].sort((a, b) => Number(b.kind === 'presenter') - Number(a.kind === 'presenter')).slice(0, 24), [photos])
  const seconds = estimateSeconds(script.trim().length, language)
  const units = talkUnits(seconds, mode)
  const videoInr = talkCostInr(seconds, mode)
  const voiceInr = Math.max(0.01, Math.round(script.trim().length * INR_PER_CHAR * 100) / 100)
  const tooLong = script.trim().length > MAX_SCRIPT_CHARS || seconds > MAX_TALK_SECONDS + 10

  const fail = (e: unknown) => {
    if (serverMissing(e)) { setOffline(true); toast('The marketing server is not deployed yet (it needs the Blaze plan).', 'error') } else toast(errorText(e), 'error')
  }

  const savePresenter = async () => {
    if (!editing) return
    if (editing.name.trim().length < 2) { toast('Give the presenter a name.', 'error'); return }
    if (!editing.imageUrl) { toast('Choose a photo for the presenter.', 'error'); return }
    setBusy('save')
    try {
      const r = await presenterApi.save(editing)
      toast('Presenter saved.')
      setEditing(null); setPickId(r.id); await loadPresenters()
    } catch (e) { fail(e) } finally { setBusy(null) }
  }

  const make = async () => {
    if (!picked) { toast('Choose or add a presenter first.', 'error'); return }
    if (script.trim().length < 20) { toast('Write what the presenter should say (a sentence or two at least).', 'error'); return }
    if (tooLong) { toast(`Keep it to about a minute (${MAX_SCRIPT_CHARS} characters).`, 'error'); return }
    const ok = await confirm({
      title: `Make a talking video with ${picked.name}?`,
      body: `Sarvam reads the script (${LANGUAGES.find((l) => l.id === language)?.label}), then Kling makes ${picked.name} say it: about ${seconds} seconds at ${mode === 'pro' ? '1080p' : '720p'}. It takes 2 to 10 minutes. The video gets an “AI presenter” badge.`,
      confirmLabel: `Make video · ≈ ${rupees(videoInr + voiceInr)}`,
      extra: (
        <>
          <CostCheck area="video" costInr={videoInr} units={units} what={`${seconds} s talking video`} />
          <CostCheck area="voice" costInr={voiceInr} what="the voice" />
          <p className="mt-2 text-xs text-stone">The final cost follows the real length of the voice. If Kling fails, only the voice is charged.</p>
        </>
      ),
    })
    if (!ok) return
    setBusy('make')
    try {
      const r = await presenterApi.start({ presenterId: picked.id, script: script.trim(), language, speaker, mode, title: title.trim() })
      toast(`Started: ${Math.round(r.seconds)} seconds, about ${rupees(r.estimateInr + r.voiceInr)}. It appears below when ready.`)
      await loadTalks()
    } catch (e) { fail(e) } finally { setBusy(null) }
  }

  const removeTalk = async (t: Talk) => {
    if (!(await confirm({ title: 'Delete this talking video?', body: 'Money spent on it is not refunded.', confirmLabel: 'Delete', danger: true }))) return
    try { await deleteTalk(t.id); await loadTalks() } catch (e) { toast(errorText(e), 'error') }
  }

  if (!presenters) return <Spinner />

  return (
    <div className="space-y-6">
      {offline && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">The marketing server is not deployed yet, so videos can’t be made. Presenters and scripts can be prepared once it is.</p>}

      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
        <div className="bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-4 text-white">
          <h2 className="font-display text-2xl">1. Your presenter</h2>
          <p className="text-sm text-white/85">A made-up person who speaks for PRDS. Use an AI portrait, not a photo of a real person, unless they have agreed.</p>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {presenters.map((p) => (
              <button key={p.id} type="button" aria-pressed={pickId === p.id} onClick={() => setPickId(p.id)}
                className={`overflow-hidden rounded-2xl text-left ring-2 transition ${pickId === p.id ? 'ring-violet-600 shadow-md' : 'ring-transparent hover:ring-violet-200'}`}>
                <img src={p.imageUrl} alt="" className="aspect-[3/4] w-full bg-stone-100 object-cover" loading="lazy" />
                <span className="block bg-stone-50 px-3 py-2">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-stone">{SPEAKERS.find((s) => s.id === p.speaker)?.label.split(' ·')[0]} · {LANGUAGES.find((l) => l.id === p.language)?.label}</span>
                </span>
              </button>
            ))}
            <button type="button" onClick={() => setEditing({ name: '', imageUrl: '', language: 'en-IN', speaker: 'priya', style: '' })}
              className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-violet-300 text-sm font-medium text-violet-700 hover:bg-violet-50">
              <span className="text-3xl">+</span>New presenter
            </button>
          </div>
          {picked && !editing && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="a-btn" onClick={() => setEditing({ ...picked })}>Edit {picked.name}</button>
              {admin && <button type="button" className="a-btn" onClick={async () => {
                if (!(await confirm({ title: `Remove ${picked.name}?`, body: 'Videos already made are kept.', confirmLabel: 'Remove', danger: true }))) return
                try { await presenterApi.remove(picked.id); setPickId(''); await loadPresenters() } catch (e) { fail(e) }
              }}>Remove</button>}
            </div>
          )}
          {editing && (
            <div className="space-y-4 rounded-2xl bg-violet-50/60 p-4 ring-1 ring-violet-100">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm">Name<input className="a-input mt-1 w-full" maxLength={40} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Priya" /></label>
                <label className="text-sm">Voice<select className="a-input mt-1 w-full" value={editing.speaker} onChange={(e) => setEditing({ ...editing, speaker: e.target.value as Speaker })}>
                  {SPEAKERS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
                <label className="text-sm">Usual language<select className="a-input mt-1 w-full" value={editing.language} onChange={(e) => setEditing({ ...editing, language: e.target.value as Language })}>
                  {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
              </div>
              <label className="block text-sm">How they move (optional)<input className="a-input mt-1 w-full" maxLength={300} value={editing.style} onChange={(e) => setEditing({ ...editing, style: e.target.value })} placeholder="Calm and confident, gentle hand gestures" /></label>
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">Photo (face the camera, head and shoulders)</span>
                  <Link to="/admin/marketing/images?kind=presenter" className="text-sm font-medium text-violet-700 underline">Make a presenter portrait in the Image studio ↗</Link>
                </div>
                {portraits.length ? (
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                    {portraits.map((i) => (
                      <button key={i.id} type="button" aria-pressed={editing.imageUrl === i.url} aria-label={i.idea || 'Library photo'} onClick={() => setEditing({ ...editing, imageUrl: i.url! })}
                        className={`overflow-hidden rounded-xl ring-2 ${editing.imageUrl === i.url ? 'ring-violet-600' : 'ring-transparent hover:ring-violet-200'}`}>
                        <img src={i.url!} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                      </button>
                    ))}
                  </div>
                ) : <p className="text-sm text-stone">No saved images yet. Make a presenter portrait in the Image studio first (about ₹6).</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={savePresenter}>{busy === 'save' ? 'Saving…' : 'Save presenter · free'}</button>
                <button type="button" className="a-btn" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
        <div className="bg-gradient-to-r from-fuchsia-500 to-pink-600 px-5 py-4 text-white">
          <h2 className="font-display text-2xl">2. What {picked?.name ?? 'they'} should say</h2>
          <p className="text-sm text-white/85">Up to about a minute. Short and warm works best: who you are, one service, and how to reach you.</p>
        </div>
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2">
            {IDEAS.map((x, i) => (
              <button key={i} type="button" className="rounded-full bg-pink-50 px-3 py-1 text-xs text-pink-800 ring-1 ring-pink-200 hover:bg-pink-100"
                onClick={() => setScript(x.replace('{name}', picked?.name ?? 'Priya'))}>Idea {i + 1}: {x.replace('{name}', picked?.name ?? 'Priya').slice(0, 48)}…</button>
            ))}
          </div>
          <label className="block text-sm">Title (for you)<input className="a-input mt-1 w-full" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Studio introduction" /></label>
          <label className="block text-sm">Script
            <textarea className="a-input mt-1 w-full" rows={6} value={script} onChange={(e) => setScript(e.target.value)} maxLength={MAX_SCRIPT_CHARS + 50}
              placeholder="Namaste! I’m Priya from Prashanth Reddy Design Studio…" />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">Language<select className="a-input mt-1 w-full" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
              {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
            <label className="text-sm">Voice<select className="a-input mt-1 w-full" value={speaker} onChange={(e) => setSpeaker(e.target.value as Speaker)}>
              {SPEAKERS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
            <fieldset className="text-sm"><legend>Quality</legend>
              <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
                {([['std', 'Standard 720p'], ['pro', 'High 1080p']] as const).map(([k, t]) => (
                  <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
                    className={`rounded-lg px-2 py-1.5 text-xs font-medium ${mode === k ? 'bg-white shadow' : 'text-stone'}`}>{t}</button>
                ))}
              </div>
            </fieldset>
          </div>
          <p className="text-xs text-stone">Write Telugu or Hindi scripts in their own script (తెలుగు, हिन्दी) for the most natural voice.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Length', `≈ ${seconds} s`, 'from-sky-500 to-indigo-600'],
              ['Kling', `${units} units`, 'from-fuchsia-500 to-pink-600'],
              ['Video', `≈ ${rupees(videoInr)}`, 'from-violet-500 to-purple-700'],
              ['Voice', `≈ ${rupees(voiceInr)}`, 'from-emerald-500 to-teal-600'],
            ].map(([k, v, tone]) => (
              <div key={k} className={`rounded-2xl bg-gradient-to-br ${tone} px-3 py-2 text-white`}>
                <span className="block text-[0.7rem] uppercase tracking-wide text-white/80">{k}</span>
                <span className="block text-lg font-semibold">{v}</span>
              </div>
            ))}
          </div>
          {tooLong && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900">That’s longer than a minute. Shorten the script, or split it into two videos.</p>}
          <button type="button" className="a-btn-primary w-full justify-center py-3 text-base" disabled={busy !== null || !picked || tooLong || script.trim().length < 20} onClick={make}>
            {busy === 'make' ? 'Starting… (the voice is being read)' : `Make talking video · ≈ ${rupees(videoInr + voiceInr)}`}
          </button>
          <p className="text-center text-xs text-stone">You see the balance and the cost before anything is spent. Nothing is posted from here.</p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">3. Talking videos</h2>
        {!talks ? <Spinner /> : !talks.length ? <p className="rounded-2xl bg-stone-50 p-6 text-center text-sm text-stone">No talking videos yet.</p> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {talks.map((t) => (
              <article key={t.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                {t.status === 'done' && t.url
                  ? <video src={t.url} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[28rem] w-full bg-black object-contain" />
                  : <div className="relative aspect-[9/16] max-h-[28rem] w-full bg-stone-100">
                    {t.imageUrl && <img src={t.imageUrl} alt="" className="h-full w-full object-cover opacity-60" />}
                    <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-medium ${t.status === 'failed' ? 'bg-rose-600 text-white' : 'animate-pulse bg-violet-600 text-white'}`}>
                      {t.status === 'failed' ? 'Could not be made' : 'Being made… 2–10 min'}
                    </span>
                  </div>}
                <div className="space-y-1 p-3 text-sm">
                  <p className="font-medium">{t.title}</p>
                  <p className="text-xs text-stone">{t.presenterName} · {LANGUAGES.find((l) => l.id === t.language)?.label} · {Math.round(t.seconds)} s · {t.mode === 'pro' ? '1080p' : '720p'} · {rupees(t.status === 'running' ? t.estimateInr + t.voiceCostInr : t.costInr)}{t.status === 'running' ? ' (estimate)' : ''}</p>
                  {t.status === 'failed' && t.error && <p className="text-xs text-rose-800">{t.error}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {t.url && <a className="a-btn !py-1 text-xs" href={t.url} download target="_blank" rel="noreferrer">Download</a>}
                    {t.url && <button type="button" className="a-btn !py-1 text-xs" onClick={() => { navigator.clipboard?.writeText(t.url!); toast('Link copied.') }}>Copy link</button>}
                    {admin && t.status !== 'running' && t.status !== 'saving' && <button type="button" className="a-btn !py-1 text-xs" onClick={() => removeTalk(t)}>Delete</button>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <p className="text-xs text-stone">When you post one, keep “AI presenter” in the caption too. Meta may also add its own “AI info” label.</p>
      </section>
    </div>
  )
}
