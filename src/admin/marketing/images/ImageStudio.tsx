// Phase 6: AI image studio. Pick a kind, describe the image, choose a shape, then press "Make image".
// Each image costs real money (Gemini), so nothing is made without that press. The person then adds the
// PRDS logo and tagline here in the browser (free), and saves it to the library or discards it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import PostDesigner, { type DesignSource } from './PostDesigner'
import { PageTitle, Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { uploadImage, uploadsConfigured } from '../../../lib/images'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import { ESTIMATE_INR, KINDS, LOOK_IDS, LOOK_LABEL, RATIOS, TAGLINE, addToLibrary, api, listImages, type Generated, type Kind, type Look, type Ratio, type Size, type StudioImage } from './data'
import CostCheck from '../credits/CostCheck'
import PromptBuilder from '../prompt/PromptBuilder'
import { outsidePrompt, type Shape } from '../prompt/compose'
import { FORMATS } from '../prompt/options'
import FestivalStudio from './FestivalStudio'

type LogoStyle = 'full' | 'white' | 'dark' | 'none'
type Corner = 'left' | 'right'
interface Brand { logo: LogoStyle; corner: Corner; tagline: boolean }
const LOGOS: { id: LogoStyle; label: string; src?: string }[] = [
  { id: 'full', label: 'Logo + name + phone', src: '/watermark.png' },
  { id: 'white', label: 'White mark', src: '/logo-light.png' },
  { id: 'dark', label: 'Dark mark', src: '/logo-dark.png' },
  { id: 'none', label: 'No logo' },
]
const DOWNLOAD = 'M12 4v11m-5-5 5 5 5-5M5 20h14'
const day = (ms: number) => (ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '')

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not load image.')); i.src = src })
}

/** Draws the made image with the chosen logo and tagline. Runs in the browser; costs nothing. */
async function compose(src: string, b: Brand): Promise<string> {
  const img = await loadImg(src)
  const c = document.createElement('canvas')
  c.width = img.naturalWidth; c.height = img.naturalHeight
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0)
  const logo = LOGOS.find((l) => l.id === b.logo)
  if (!logo?.src && !b.tagline) return c.toDataURL('image/jpeg', 0.92)
  const W = c.width, H = c.height, pad = Math.round(Math.min(W, H) * 0.045)
  const light = b.logo !== 'dark'
  // A soft shade along the bottom keeps a white logo readable on bright photos.
  if (light) {
    const shade = g.createLinearGradient(0, H * 0.72, 0, H)
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.45)')
    g.fillStyle = shade; g.fillRect(0, H * 0.72, W, H * 0.28)
  }
  let y = H - pad
  if (b.tagline) {
    const size = Math.max(12, Math.round(Math.min(W, H) * 0.026))
    g.font = `500 ${size}px "Jost Variable", "Montserrat Variable", sans-serif`
    g.fillStyle = light ? 'rgba(255,255,255,0.95)' : 'rgba(26,24,22,0.95)'
    g.textBaseline = 'alphabetic'
    g.textAlign = b.corner === 'left' ? 'left' : 'right'
    g.fillText(TAGLINE, b.corner === 'left' ? pad : W - pad, y)
    y -= size * 1.6
  }
  if (logo?.src) {
    const l = await loadImg(logo.src)
    const w = Math.round(W * (logo.id === 'full' ? 0.34 : 0.12))
    const h = Math.round((w * l.naturalHeight) / l.naturalWidth)
    g.drawImage(l, b.corner === 'left' ? pad : W - pad - w, Math.round(y - h), w, h)
  }
  return c.toDataURL('image/jpeg', 0.92)
}

/** Shrinks a starting photo to at most 1600 px so the request stays small. */
async function shrink(file: File): Promise<{ mimeType: string; data: string; preview: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Choose a JPG, PNG or WebP photo.')
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImg(url)
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const preview = c.toDataURL('image/jpeg', 0.86)
    return { mimeType: 'image/jpeg', data: preview.split(',')[1], preview }
  } finally { URL.revokeObjectURL(url) }
}

type Tab = 'ai' | 'festival' | 'design'

export default function ImageStudio() {
  const toast = useToast()
  // ?festival=Christmas (from the dashboard reminder) opens the Festival studio on that festival.
  const [tab, setTab] = useState<Tab>(() => (typeof location !== 'undefined' && new URLSearchParams(location.search).get('festival') ? 'festival' : 'ai'))
  const [library, setLibrary] = useState<StudioImage[] | null>(null)
  const [source, setSource] = useState<DesignSource | null>(null)
  const loadLibrary = useCallback(() => {
    listImages().then(setLibrary).catch((e) => { setLibrary([]); toast(errorText(e), 'error') })
  }, [toast])
  useEffect(loadLibrary, [loadLibrary])
  const design = (s: DesignSource) => { setSource(s); setTab('design'); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <>
      <PageTitle
        title="AI image studio"
        intro="Make images with AI, or bring your own site photos and images from other tools. Turn any of them into a branded post with your logo, services, a short description, Instagram and phone. Only AI images cost money, and only when you press Make image."
      />
      <div className="mb-5 flex flex-wrap gap-1.5" role="tablist" aria-label="Studio sections">
        {([['ai', 'Make with AI'], ['festival', 'Festival studio'], ['design', 'Design a branded post']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${tab === id ? 'bg-ink text-white shadow' : 'bg-white text-ink ring-1 ring-black/10 hover:ring-black/25'}`}>{label}</button>
        ))}
      </div>
      {tab === 'ai' ? <AiMaker onSaved={loadLibrary} /> : tab === 'festival' ? <FestivalStudio onSaved={loadLibrary} onDesign={design} /> : <PostDesigner source={source} library={library ?? []} onSaved={loadLibrary} />}
      <Library items={library} onChange={loadLibrary} onDesign={(i) => design({ url: i.url!, kind: i.kind, idea: i.idea, fromId: i.id })} />
    </>
  )
}

function AiMaker({ onSaved }: { onSaved: () => void }) {
  const toast = useToast()
  // ?kind=presenter (from the AI presenter page) starts on a portrait for a talking video.
  const wantPresenter = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kind') === 'presenter'
  const [kind, setKind] = useState<Kind>(wantPresenter ? 'presenter' : 'interior')
  const [idea, setIdea] = useState('')
  const [ratio, setRatio] = useState<Ratio>(wantPresenter ? '9:16' : '4:5')
  const [size, setSize] = useState<Size>('1K')
  const [text, setText] = useState('')
  const [ref, setRef] = useState<{ mimeType: string; data: string; preview: string } | null>(null)
  const [busy, setBusy] = useState<'make' | 'save' | null>(null)
  const [made, setMade] = useState<(Generated & { ratio: Ratio }) | null>(null)
  const [brand, setBrand] = useState<Brand>({ logo: 'full', corner: 'right', tagline: false })
  const [preview, setPreview] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [building, setBuilding] = useState(false)
  const [look, setLook] = useState<Look>('photo')
  const k = KINDS.find((x) => x.id === kind)!

  const raw = made ? `data:${made.mimeType};base64,${made.data}` : null
  useEffect(() => {
    if (!raw) { setPreview(null); return }
    let live = true
    compose(raw, brand).then((p) => live && setPreview(p)).catch(() => live && setPreview(raw))
    return () => { live = false }
  }, [raw, brand])

  const confirm = useConfirm()
  const make = async () => {
    if (!(await confirm({
      title: 'Make this image?',
      body: `Gemini makes one ${size === '1K' ? 'standard' : 'high'} quality image. You can still throw it away afterwards, but the money is spent.`,
      confirmLabel: `Make image · about ₹${ESTIMATE_INR[size]}`,
      extra: <CostCheck area="images" costInr={ESTIMATE_INR[size]} what="one AI image" />,
    }))) return
    setBusy('make')
    try {
      const r = await api.generate({ kind, look, idea, ratio, size, text: kind === 'festival' ? text : '', reference: ref ? { mimeType: ref.mimeType, data: ref.data } : null })
      setMade({ ...r, ratio })
      setOffline(false)
      toast(`Image ready. It used ₹${r.costInr.toFixed(2)}.`)
    } catch (e) {
      if (serverMissing(e)) setOffline(true)
      toast(serverMissing(e) ? 'The marketing server is not deployed yet, so images cannot be made.' : errorText(e), 'error')
    } finally { setBusy(null) }
  }

  const save = async () => {
    if (!made || !preview) return
    setBusy('save')
    try {
      const blob = await (await fetch(preview)).blob()
      const up = await uploadImage(new File([blob], `prds-ai-${made.id}.jpg`, { type: 'image/jpeg' }))
      await api.decide(made.id, 'saved', up.src, brand.logo !== 'none' || brand.tagline)
      toast('Saved to the image library.')
      setMade(null)
      onSaved()
    } catch (e) { toast(errorText(e), 'error') } finally { setBusy(null) }
  }

  const discard = async () => {
    if (!made) return
    try { await api.decide(made.id, 'discarded') } catch { /* recorded best-effort */ }
    setMade(null)
  }

  const pickRef = async (f: File | undefined) => {
    if (!f) return
    try { setRef(await shrink(f)) } catch (e) { toast(errorText(e), 'error') }
  }

  const ready = idea.trim().length >= 5 && !busy

  return (
    <>
      {building && (
        <PromptBuilder target="image" onClose={() => setBuilding(false)} onUse={(t, r) => {
          setIdea(t)
          setKind(r.occasion !== 'none' ? 'festival' : r.space === 'commercial' ? 'other' : r.space)
          setLook((LOOK_IDS as readonly string[]).includes(r.look) ? (r.look as Look) : 'photo')
          const fmt = FORMATS.find((f) => f.id === r.format)
          if (fmt) setRatio(fmt.ratio)
          setBuilding(false)
          toast(fmt ? `Prompt filled in and shape set to ${fmt.ratio} for ${fmt.label}. Check the quality, then press Make image.` : 'Prompt filled in. Check the shape and quality, then press Make image.')
        }} />
      )}
      {offline && (
        <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          Images can be made once the marketing server is deployed and a Gemini API key is stored. Until then you can explore the options below.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)]">
        {/* ---------- Create ---------- */}
        <section className="min-w-0 space-y-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6" aria-label="Make an image">
          <div>
            <h2 className="mb-2 text-sm font-semibold text-ink">1. What kind of image?</h2>
            <div className="grid grid-cols-3 gap-2">
              {KINDS.map((x) => (
                <button key={x.id} type="button" aria-pressed={kind === x.id} onClick={() => setKind(x.id)}
                  className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl p-3 text-xs font-medium transition ${kind === x.id ? `bg-gradient-to-br ${x.cls} text-white shadow-md` : 'bg-stone-50 text-ink ring-1 ring-black/5 hover:ring-black/20'}`}>
                  <span className="h-6 w-6"><Glyph d={x.d} /></span>
                  <span className="truncate">{x.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="img-idea" className="mb-2 block text-sm font-semibold text-ink">2. Describe it</label>
            {kind !== 'presenter' && (
              <button type="button" onClick={() => setBuilding(true)}
                className="mb-2 flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 p-3 text-left text-white shadow-md transition hover:brightness-110">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20"><Glyph d={ICON.edit} className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Build it step by step</span>
                  <span className="block truncate text-xs text-white/90">Style, colours, decor, light, camera. Free.</span>
                </span>
                <Glyph d={ICON.arrow} className="h-5 w-5 shrink-0" />
              </button>
            )}
            <textarea id="img-idea" rows={idea.length > 200 ? 8 : 3} className="a-input w-full" maxLength={800} value={idea} onChange={(e) => setIdea(e.target.value)}
              placeholder="For example: a calm living room with a teak ceiling, beige sofa and a view of the city" />
            {idea.trim().length >= 5 && (
              <button type="button" className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 ring-1 ring-emerald-200 hover:ring-emerald-400"
                onClick={() => navigator.clipboard.writeText(outsidePrompt(idea, 'chat', ratio as Shape, look))
                  .then(() => toast('Copied with the quality and shape words. Paste it into ChatGPT, Gemini or another AI app.'), () => toast('Copy did not work. Select the text and copy it by hand.', 'error'))}>
                <Glyph d={ICON.copy} className="h-3.5 w-3.5" />Copy for another AI app · free
              </button>
            )}
            {look !== 'photo' && (
              <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-fuchsia-50 px-3 py-1 text-xs text-fuchsia-900 ring-1 ring-fuchsia-200">
                Look: {LOOK_LABEL[look]} <button type="button" className="underline" onClick={() => setLook('photo')}>Use a real photo look</button>
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {k.ideas.map((s) => (
                <button key={s} type="button" onClick={() => setIdea(s)}
                  className="rounded-full bg-stone-100 px-3 py-1 text-left text-xs text-ink/80 transition hover:bg-stone-200">{s}</button>
              ))}
            </div>
          </div>

          {kind === 'festival' && (
            <div>
              <label htmlFor="img-text" className="mb-2 block text-sm font-semibold text-ink">Greeting on the image <span className="font-normal text-stone">(optional)</span></label>
              <input id="img-text" className="a-input w-full" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} placeholder="Happy Sankranti" />
              <p className="mt-1 text-xs text-stone">Short words work best. Check the spelling on the result before saving.</p>
            </div>
          )}

          <div>
            <h2 className="mb-2 text-sm font-semibold text-ink">3. Shape</h2>
            <div className="grid grid-cols-4 gap-2">
              {RATIOS.map((r) => (
                <button key={r.id} type="button" aria-pressed={ratio === r.id} onClick={() => setRatio(r.id)}
                  className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${ratio === r.id ? 'bg-ink text-white shadow-md' : 'bg-stone-50 text-ink ring-1 ring-black/5 hover:ring-black/20'}`}>
                  <span className="flex h-9 items-center justify-center">
                    <span className={`block rounded-[3px] border-2 ${ratio === r.id ? 'border-white' : 'border-ink/60'}`} style={{ width: r.w >= r.h ? 32 : (32 * r.w) / r.h, height: r.h >= r.w ? 32 : (32 * r.h) / r.w }} />
                  </span>
                  <span className="text-xs font-semibold">{r.id}</span>
                  <span className={`text-[0.65rem] leading-tight ${ratio === r.id ? 'text-white/80' : 'text-stone'}`}>{r.use}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h2 className="mb-2 text-sm font-semibold text-ink">4. Quality</h2>
              <div className="flex gap-1.5">
                {(['1K', '2K'] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}
                    className={`flex-1 rounded-xl px-3 py-2 text-xs font-medium transition ${size === s ? 'bg-violet-600 text-white shadow' : 'bg-stone-50 ring-1 ring-black/5 hover:ring-black/20'}`}>
                    {s === '1K' ? 'Standard' : 'High'}<span className="block opacity-80">about ₹{ESTIMATE_INR[s]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="mb-2 text-sm font-semibold text-ink">Starting photo <span className="font-normal text-stone">(optional)</span></h2>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="img-ref" onChange={(e) => { pickRef(e.target.files?.[0]); e.target.value = '' }} />
              {ref ? (
                <div className="flex items-center gap-2">
                  <img src={ref.preview} alt="Starting photo" className="h-12 w-12 rounded-lg object-cover" />
                  <button type="button" className="text-xs text-stone underline" onClick={() => setRef(null)}>Remove</button>
                </div>
              ) : (
                <label htmlFor="img-ref" className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-black/15 px-3 py-2.5 text-xs text-stone transition hover:border-black/30 hover:text-ink">
                  <Glyph d={ICON.plus} className="h-4 w-4" /> Use one of your photos
                </label>
              )}
            </div>
          </div>

          <button type="button" className="a-btn-primary w-full justify-center py-3 text-base" disabled={!ready} onClick={make}>
            {busy === 'make' ? 'Making your image… (up to a minute)' : `Make image · about ₹${ESTIMATE_INR[size]}`}
          </button>
          <p className="text-center text-xs text-stone">Paid to Google only when you press the button. The server stops at your monthly image limit.</p>
        </section>

        {/* ---------- Result ---------- */}
        <section className="min-w-0 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6" aria-label="Result">
          {!made ? (
            <div className="flex h-full min-h-[14rem] flex-col sm:min-h-[22rem] items-center justify-center rounded-2xl bg-gradient-to-br from-violet-50 via-amber-50 to-sky-50 p-8 text-center">
              {busy === 'make' ? <Spinner /> : <span className={`h-14 w-14 rounded-2xl bg-gradient-to-br ${k.cls} p-3 text-white shadow-lg`}><Glyph d={k.d} /></span>}
              <p className="mt-4 font-medium text-ink">{busy === 'make' ? 'Google is painting your image…' : 'Your image will appear here'}</p>
              <p className="mt-1 max-w-sm text-sm text-stone">Then add your logo and tagline, and save it to the library for posts and ads.</p>
            </div>
          ) : (
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_15rem]">
              <div className="flex min-w-0 items-start justify-center rounded-2xl bg-stone-100 p-3">
                {preview ? <img src={preview} alt={idea} className="max-h-[70vh] w-auto max-w-full rounded-xl shadow-md" /> : <Spinner />}
              </div>
              <div className="min-w-0 space-y-4">
                <div>
                  <h2 className="mb-2 text-sm font-semibold text-ink">Logo</h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LOGOS.map((l) => (
                      <button key={l.id} type="button" aria-pressed={brand.logo === l.id} onClick={() => setBrand({ ...brand, logo: l.id })}
                        className={`rounded-xl px-2 py-2 text-xs font-medium transition ${brand.logo === l.id ? 'bg-ink text-white' : 'bg-stone-50 ring-1 ring-black/5 hover:ring-black/20'}`}>{l.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="mb-2 text-sm font-semibold text-ink">Corner</h2>
                  <div className="flex gap-1.5">
                    {(['left', 'right'] as const).map((c) => (
                      <button key={c} type="button" aria-pressed={brand.corner === c} onClick={() => setBrand({ ...brand, corner: c })}
                        className={`flex-1 rounded-xl px-2 py-2 text-xs font-medium transition ${brand.corner === c ? 'bg-ink text-white' : 'bg-stone-50 ring-1 ring-black/5 hover:ring-black/20'}`}>Bottom {c}</button>
                    ))}
                  </div>
                </div>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={brand.tagline} onChange={(e) => setBrand({ ...brand, tagline: e.target.checked })} />
                  <span>Add tagline<span className="block text-xs text-stone">{TAGLINE}</span></span>
                </label>
                <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs text-violet-900">This image used ₹{made.costInr.toFixed(2)}.</p>
                <div className="grid gap-2">
                  <button type="button" className="a-btn-primary justify-center" disabled={busy !== null || !preview || !uploadsConfigured} onClick={save}>
                    {busy === 'save' ? 'Saving…' : 'Save to library'}
                  </button>
                  {!uploadsConfigured && <p className="text-xs text-stone">Saving needs the Cloudinary photo settings. You can still download it.</p>}
                  {preview && <a className="a-btn justify-center" href={preview} download={`prds-${made.id}.jpg`}><Glyph d={DOWNLOAD} className="h-4 w-4" /> Download</a>}
                  <button type="button" className="a-btn justify-center" disabled={busy !== null} onClick={make}>Try again (about ₹{ESTIMATE_INR[size]})</button>
                  <button type="button" className="text-sm text-stone underline-offset-2 hover:text-red-700 hover:underline" disabled={busy !== null} onClick={discard}>Discard</button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  )
}

const SOURCE_LABEL = { ai: 'AI', upload: 'Your photo', design: 'Branded post' } as const

function Library({ items, onChange, onDesign }: { items: StudioImage[] | null; onChange: () => void; onDesign: (i: StudioImage) => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const [uploading, setUploading] = useState<string | null>(null)
  const [upKind, setUpKind] = useState<Kind>('interior')
  const upload = async (files: FileList | null) => {
    if (!files?.length || !user) return
    const list = [...files].slice(0, 20)
    let done = 0
    try {
      for (const f of list) {
        setUploading(`Uploading ${done + 1} of ${list.length}…`)
        const up = await uploadImage(f)
        const r = up.width && up.height ? (up.width / up.height > 1.2 ? '16:9' : up.width / up.height < 0.7 ? '9:16' : up.width / up.height < 0.95 ? '4:5' : '1:1') : ''
        await addToLibrary({ source: 'upload', kind: upKind, idea: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 200), ratio: r, url: up.src, branded: false, uid: user.uid })
        done++
      }
      toast(`${done} photo${done === 1 ? '' : 's'} added to the library.`)
    } catch (e) { toast(`${done} added. ${errorText(e)}`, 'error') } finally { setUploading(null); onChange() }
  }
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const saved = useMemo(() => (items ?? []).filter((i) => i.status === 'saved' && i.url), [items])
  const shown = filter === 'all' ? saved : saved.filter((i) => i.kind === filter)
  const spent = useMemo(() => {
    const month = new Date().toISOString().slice(0, 7)
    return (items ?? []).filter((i) => i.source === 'ai' && new Date(i.createdAt).toISOString().slice(0, 7) === month).reduce((s, i) => s + (i.costInr || 0), 0)
  }, [items])

  return (
    <section className="mt-8" aria-label="Image library">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl text-ink">Image library</h2>
          <p className="text-sm text-stone">{items ? `${saved.length} saved · ₹${spent.toFixed(2)} spent on AI images this month` : 'Loading…'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 shadow-sm ring-1 ring-black/5">
          <label htmlFor="up-kind" className="pl-1 text-xs text-stone">Add photos as</label>
          <select id="up-kind" className="a-input !w-auto !py-1 text-xs" value={upKind} onChange={(e) => setUpKind(e.target.value as Kind)}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <input id="lib-upload" type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!!uploading || !uploadsConfigured} onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
          <label htmlFor="lib-upload" className={`a-btn-primary cursor-pointer py-1.5 text-sm ${uploading || !uploadsConfigured ? 'pointer-events-none opacity-50' : ''}`}>
            <Glyph d={ICON.plus} className="h-4 w-4" /> {uploading ?? 'Upload photos'}
          </label>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          {([{ id: 'all', label: 'All' }, ...KINDS] as { id: Kind | 'all'; label: string }[]).map((x) => (
            <button key={x.id} type="button" aria-pressed={filter === x.id} onClick={() => setFilter(x.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${filter === x.id ? 'bg-ink text-white' : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>{x.label}</button>
          ))}
        </div>
      </div>
      {items === null ? <Spinner /> : !shown.length ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-stone ring-1 ring-black/5">No saved images yet. Images you save appear here, ready for posts and ads.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {shown.map((i) => {
            const kk = KINDS.find((x) => x.id === i.kind)
            return (
              <li key={i.id} className="group min-w-0 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                <a href={i.url!} target="_blank" rel="noreferrer" className="block bg-stone-100">
                  <img src={i.url!} alt={i.idea} loading="lazy" className="aspect-square w-full object-cover transition group-hover:scale-[1.02]" />
                </a>
                <div className="space-y-1.5 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full bg-gradient-to-r ${kk?.cls ?? ''} px-2 py-0.5 text-[0.65rem] font-semibold text-white`}>{kk?.label}</span>
                    <span className="text-[0.65rem] text-stone">{SOURCE_LABEL[i.source] ?? 'AI'} · {day(i.createdAt)}</span>
                  </div>
                  <p className="line-clamp-2 text-xs text-ink/80">{i.idea}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {i.source !== 'design' && (
                      <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline" onClick={() => onDesign(i)}>
                        <Glyph d={ICON.edit} className="h-3.5 w-3.5" /> Design a post
                      </button>
                    )}
                    <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline"
                      onClick={() => navigator.clipboard?.writeText(i.url!).then(() => toast('Link copied.'))}>
                      <Glyph d={ICON.copy} className="h-3.5 w-3.5" /> Copy link
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
