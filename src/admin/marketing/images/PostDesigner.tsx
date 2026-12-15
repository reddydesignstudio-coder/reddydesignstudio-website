// Post designer: turns any photo (a site photo, an image from another AI tool, or one from the library) into a
// branded post. Two layouts: "Centred" (logo top centre, studio name and services under it, the photo, tagline at
// the bottom, phone bottom left and Instagram bottom right) and "Classic" (logo top left with name, services and
// tagline, Instagram bottom left, phone bottom right). The logo is always the real logo file, never redrawn.
// Drawn in the browser, so it costs nothing.
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { errorText, useToast } from '../../components/ui'
import { uploadImage, uploadsConfigured } from '../../../lib/images'
import { Glyph, ICON } from '../leads/look'
import { BRAND, KINDS, TAGLINE, addToLibrary, type Kind, type StudioImage } from './data'

export interface DesignSource { url: string; kind: Kind; idea: string; fromId?: string }
type Shape = '4:5' | '1:1' | '9:16'
type Theme = 'dark' | 'light' | 'marigold' | 'rangoli'
type Layout = 'centred' | 'classic'
interface Design { layout?: Layout; shape: Shape; theme: Theme; headline: string; body: string; services: boolean; tagline: boolean }

const SIZE: Record<Shape, [number, number]> = { '4:5': [1080, 1350], '1:1': [1080, 1080], '9:16': [1080, 1920] }
interface Look { name: string; bg: string; swatch: string; text: string; soft: string; accent: string; logo: string; paint?: (g: CanvasRenderingContext2D, W: number, H: number) => void }
const THEME: Record<Theme, Look> = {
  dark: { name: 'Charcoal', bg: '#1C1B19', swatch: '#1C1B19', text: '#F6F3EE', soft: 'rgba(246,243,238,0.72)', accent: '#C99A78', logo: '/logo-light.png' },
  light: { name: 'Ivory', bg: '#F6F3EE', swatch: '#F6F3EE', text: '#1C1B19', soft: 'rgba(28,27,25,0.7)', accent: '#8A5A3F', logo: '/logo-dark.png' },
  // Festive looks: same layout, a warm background with marigold garlands and rangoli/mandala corners.
  marigold: { name: 'Marigold', bg: '#B4232F', swatch: 'linear-gradient(135deg,#9F1239,#EA580C,#F59E0B)', text: '#FFF8EC', soft: 'rgba(255,248,236,0.85)', accent: '#FDE68A', logo: '/logo-light.png', paint: paintMarigold },
  rangoli: { name: 'Rangoli', bg: '#FFF6E5', swatch: 'linear-gradient(135deg,#FFF6E5,#FDE68A,#F9A8D4)', text: '#6B1D2E', soft: 'rgba(107,29,46,0.78)', accent: '#C2410C', logo: '/logo-dark.png', paint: paintRangoli },
}
/** Themes offered first for festival posts. */
const FESTIVE: Theme[] = ['marigold', 'rangoli']

/** A mandala: rings of petals around a centre, stroked or filled. */
function mandala(g: CanvasRenderingContext2D, x: number, y: number, r: number, colours: string[], alpha: number) {
  g.save(); g.translate(x, y); g.globalAlpha = alpha
  const rings = [[r, 16, 0.32], [r * 0.72, 12, 0.36], [r * 0.46, 8, 0.4]] as const
  rings.forEach(([rr, n, w], k) => {
    g.fillStyle = colours[k % colours.length]
    for (let i = 0; i < n; i++) {
      g.save(); g.rotate((i / n) * Math.PI * 2 + k * 0.2)
      g.beginPath(); g.ellipse(0, -rr * 0.62, rr * w * 0.5, rr * 0.38, 0, 0, Math.PI * 2); g.fill(); g.restore()
    }
  })
  g.fillStyle = colours[colours.length - 1]; g.beginPath(); g.arc(0, 0, r * 0.16, 0, Math.PI * 2); g.fill()
  g.restore()
}

/** A marigold garland (toran) hanging along the top edge. */
function toran(g: CanvasRenderingContext2D, W: number, colours: string[], leaf: string) {
  const step = 36
  g.save()
  for (let x = step / 2, i = 0; x < W; x += step, i++) {
    const drop = 14 + 10 * Math.sin((x / W) * Math.PI * 6) ** 2
    g.fillStyle = colours[i % colours.length]
    g.beginPath(); g.arc(x, drop, 13, 0, Math.PI * 2); g.fill()
    if (i % 3 === 1) { g.fillStyle = leaf; g.beginPath(); g.ellipse(x, drop + 26, 7, 14, 0, 0, Math.PI * 2); g.fill() }
  }
  g.restore()
}

function paintMarigold(g: CanvasRenderingContext2D, W: number, H: number) {
  const lg = g.createLinearGradient(0, 0, W * 0.4, H)
  lg.addColorStop(0, '#9F1239'); lg.addColorStop(0.55, '#C2410C'); lg.addColorStop(1, '#D97706')
  g.fillStyle = lg; g.fillRect(0, 0, W, H)
  const glow = g.createRadialGradient(W / 2, H * 0.12, 20, W / 2, H * 0.12, W * 0.6)
  glow.addColorStop(0, 'rgba(253,230,138,0.35)'); glow.addColorStop(1, 'rgba(253,230,138,0)')
  g.fillStyle = glow; g.fillRect(0, 0, W, H)
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) mandala(g, x, y, 190, ['#FDE68A', '#FDBA74', '#FFFFFF'], 0.16)
  toran(g, W, ['#F59E0B', '#FBBF24', '#EA580C'], '#15803D')
}

function paintRangoli(g: CanvasRenderingContext2D, W: number, H: number) {
  g.fillStyle = '#FFF6E5'; g.fillRect(0, 0, W, H)
  const glow = g.createRadialGradient(W / 2, H * 0.1, 20, W / 2, H * 0.1, W * 0.7)
  glow.addColorStop(0, 'rgba(253,230,138,0.55)'); glow.addColorStop(1, 'rgba(253,230,138,0)')
  g.fillStyle = glow; g.fillRect(0, 0, W, H)
  const sets = [['#DB2777', '#F59E0B', '#0D9488'], ['#7C3AED', '#EA580C', '#DB2777'], ['#0D9488', '#DB2777', '#F59E0B'], ['#EA580C', '#7C3AED', '#0D9488']]
  // Top corners bolder; bottom ones smaller and lighter so the phone and Instagram stay easy to read.
  ;[[0, 0, 200, 0.32], [W, 0, 200, 0.32], [0, H, 150, 0.2], [W, H, 150, 0.2]].forEach(([x, y, r, a], i) => mandala(g, x, y, r, sets[i], a))
  toran(g, W, ['#F59E0B', '#EA580C', '#FBBF24'], '#15803D')
}
const IG = 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-1.5h.01'
const EXAMPLES: Record<Kind, [string, string]> = {
  interior: ['Warm, calm and made for family', 'A living room in Jubilee Hills with a teak ceiling, soft beige upholstery and layered lighting. Every detail was designed around how the family spends its evenings.'],
  exterior: ['A home that changes with the light', 'Stone, timber and deep shadows on a 400 sq yd plot in Kokapet. Designed for Hyderabad’s sun, with shaded balconies and cross ventilation.'],
  landscape: ['A courtyard to slow down in', 'Frangipani, natural stone and a quiet water feature turn the centre of this home into its favourite room.'],
  furniture: ['Made to measure, built to last', 'A custom walnut dining table for eight, with hand-finished joinery and cane chairs designed in our studio.'],
  festival: ['Warm wishes from all of us', 'May this festive season fill your home with light, laughter and togetherness.'],
  presenter: ['Meet your design partner', 'From the first sketch to the day you move in, PRDS designs and builds homes, interiors and gardens in Hyderabad.'],
  other: ['Designed around you', 'Every project starts with listening: how you live, what you love and what your space should feel like.'],
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const i = new Image(); i.crossOrigin = 'anonymous'
    i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not load this photo.')); i.src = src
  })
}

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const lines: string[] = []
  for (const para of text.split(/\n+/)) {
    let line = ''
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w
      if (g.measureText(t).width > maxW && line) { lines.push(line); line = w } else line = t
    }
    if (line) lines.push(line)
  }
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '…') }
  return lines
}

function icon(g: CanvasRenderingContext2D, d: string, x: number, y: number, size: number, color: string) {
  g.save(); g.translate(x, y); g.scale(size / 24, size / 24)
  g.strokeStyle = color; g.lineWidth = 1.9; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(d)); g.restore()
}

/** Draws the branded post. Exported for the preview harness and tests. */
export async function drawPost(photoUrl: string, d: Design): Promise<HTMLCanvasElement> {
  const [W, H] = SIZE[d.shape]
  const t = THEME[d.theme]
  await Promise.all(['500 40px "Jost Variable"', '400 40px "Jost Variable"', '400 40px "Tenor Sans"'].map((f) => document.fonts?.load(f).catch(() => null)))
  const [photo, logo] = await Promise.all([loadImg(photoUrl), loadImg(t.logo)])
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  const P = 56
  g.fillStyle = t.bg; g.fillRect(0, 0, W, H)
  t.paint?.(g, W, H)
  g.textBaseline = 'alphabetic'

  const centred = (d.layout ?? 'centred') === 'centred'
  let top: number
  let footY: number
  if (centred) {
    // Top centre: logo, then the studio name, then the services.
    const L = 128
    g.drawImage(logo, (W - L) / 2, P - 10, L, L)
    g.textAlign = 'center'
    let y = P - 10 + L + 50
    g.fillStyle = t.text; g.font = '400 40px "Tenor Sans", "Jost Variable", sans-serif'
    g.fillText('PRASHANTH REDDY DESIGN STUDIO', W / 2, y)
    if (d.services) {
      g.font = '500 24px "Jost Variable", sans-serif'; g.fillStyle = t.accent
      y += 42
      g.fillText(BRAND.services.map((s) => s.toUpperCase()).join('  ·  '), W / 2, y)
    }
    top = y + 30

    // Bottom: tagline, then a line, then phone (left) and Instagram (right).
    const footH = 92
    footY = H - footH
    g.strokeStyle = t.accent; g.globalAlpha = 0.5; g.lineWidth = 2
    g.beginPath(); g.moveTo(P, footY); g.lineTo(W - P, footY); g.stroke(); g.globalAlpha = 1
    g.font = '500 30px "Jost Variable", sans-serif'; g.fillStyle = t.text
    const fy = footY + 58
    icon(g, ICON.phone, P, fy - 27, 34, t.accent)
    g.textAlign = 'left'; g.fillText(BRAND.phone, P + 48, fy)
    g.textAlign = 'right'; g.fillText(BRAND.instagram, W - P, fy)
    icon(g, IG, W - P - g.measureText(BRAND.instagram).width - 48, fy - 27, 34, t.accent)
    if (d.tagline) {
      g.textAlign = 'center'; g.font = '500 26px "Jost Variable", sans-serif'; g.fillStyle = t.accent
      g.fillText(TAGLINE, W / 2, footY - 28)
      footY -= 62
    }
  } else {
    // Top: logo, name, services, tagline.
    const L = 112
    g.drawImage(logo, P, P - 6, L, L)
    g.fillStyle = t.text; g.font = '400 40px "Tenor Sans", "Jost Variable", sans-serif'; g.textAlign = 'left'
    g.fillText('PRASHANTH REDDY', P + L + 26, P + 44)
    g.font = '400 30px "Jost Variable", sans-serif'; g.fillStyle = t.soft
    g.fillText('DESIGN STUDIO', P + L + 28, P + 88)
    let y = P + L + 26
    if (d.services) {
      g.font = '500 24px "Jost Variable", sans-serif'; g.fillStyle = t.accent
      y += 30
      g.fillText(BRAND.services.map((s) => s.toUpperCase()).join('  ·  '), P, y)
    }
    if (d.tagline) {
      g.font = '400 22px "Jost Variable", sans-serif'; g.fillStyle = t.soft
      y += 34
      g.fillText(TAGLINE, P, y)
    }
    top = y + 30

    // Bottom: Instagram and phone.
    const footH = 96
    footY = H - footH
    g.strokeStyle = t.accent; g.globalAlpha = 0.5; g.lineWidth = 2
    g.beginPath(); g.moveTo(P, footY); g.lineTo(W - P, footY); g.stroke(); g.globalAlpha = 1
    g.font = '500 30px "Jost Variable", sans-serif'; g.fillStyle = t.text
    const fy = footY + 60
    icon(g, IG, P, fy - 27, 34, t.accent)
    g.textAlign = 'left'; g.fillText(BRAND.instagram, P + 48, fy)
    g.textAlign = 'right'; g.fillText(BRAND.phone, W - P, fy)
    icon(g, ICON.phone, W - P - g.measureText(BRAND.phone).width - 48, fy - 27, 34, t.accent)
  }

  // Middle: description under the photo.
  const tx = centred ? W / 2 : P
  g.textAlign = centred ? 'center' : 'left'
  g.font = '500 46px "Jost Variable", sans-serif'
  const head = d.headline.trim() ? wrap(g, d.headline.trim(), W - 2 * P, 2) : []
  g.font = '400 29px "Jost Variable", sans-serif'
  const bodyLines = d.body.trim() ? wrap(g, d.body.trim(), W - 2 * P, d.shape === '1:1' ? 3 : 5) : []
  const textH = (head.length ? head.length * 56 + 10 : 0) + bodyLines.length * 42
  const textTop = footY - 34 - textH
  const photoBottom = (textH ? textTop - 34 : footY - 34)

  // Photo, cropped to fill its frame.
  const fw = W - 2 * P, fh = Math.max(200, photoBottom - top)
  const s = Math.max(fw / photo.naturalWidth, fh / photo.naturalHeight)
  const sw = fw / s, sh = fh / s
  g.save()
  g.beginPath(); g.roundRect(P, top, fw, fh, 22); g.clip()
  g.drawImage(photo, (photo.naturalWidth - sw) / 2, (photo.naturalHeight - sh) / 2, sw, sh, P, top, fw, fh)
  g.restore()

  let ty = textTop
  g.fillStyle = t.text; g.font = '500 46px "Jost Variable", sans-serif'
  for (const l of head) { ty += 50; g.fillText(l, tx, ty); ty += 6 }
  if (head.length) ty += 10
  g.fillStyle = t.soft; g.font = '400 29px "Jost Variable", sans-serif'
  for (const l of bodyLines) { ty += 42; g.fillText(l, tx, ty - 6) }
  return c
}

export default function PostDesigner({ source, library, onSaved }: { source: DesignSource | null; library: StudioImage[]; onSaved: () => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const [photo, setPhoto] = useState<DesignSource | null>(source)
  const [d, setD] = useState<Design>({ layout: 'centred', shape: '4:5', theme: 'dark', headline: '', body: '', services: true, tagline: true })
  const [kind, setKind] = useState<Kind>(source?.kind ?? 'interior')
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Festival posts start on a festive background; other kinds go back to Charcoal if a festive one was on.
  const pickKind = (k: Kind) => {
    setKind(k)
    setD((v) => (k === 'festival' && !FESTIVE.includes(v.theme) ? { ...v, theme: 'marigold' } : k !== 'festival' && FESTIVE.includes(v.theme) ? { ...v, theme: 'dark' } : v))
  }
  useEffect(() => { if (source) { setPhoto(source); pickKind(source.kind) } }, [source])
  useEffect(() => {
    if (!photo) { setPreview(null); return }
    let live = true
    drawPost(photo.url, d).then((c) => live && setPreview(c.toDataURL('image/jpeg', 0.9))).catch((e) => live && toast(errorText(e), 'error'))
    return () => { live = false }
  }, [photo, d, toast])

  const pickFile = (f?: File) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast('Choose a JPG, PNG or WebP photo.', 'error'); return }
    setPhoto({ url: URL.createObjectURL(f), kind, idea: f.name.replace(/\.[^.]+$/, '') })
  }

  const save = async () => {
    if (!preview || !photo || !user) return
    setBusy(true)
    try {
      const blob = await (await fetch(preview)).blob()
      const up = await uploadImage(new File([blob], 'prds-post.jpg', { type: 'image/jpeg' }))
      await addToLibrary({ source: 'design', kind, idea: d.headline || d.body || photo.idea, ratio: d.shape, url: up.src, branded: true, uid: user.uid, fromId: photo.fromId })
      toast('Post saved to the library.')
      onSaved()
    } catch (e) { toast(errorText(e), 'error') } finally { setBusy(false) }
  }

  const pickable = library.filter((i) => i.status === 'saved' && i.url && i.source !== 'design')

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)]">
      <section className="min-w-0 space-y-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6" aria-label="Design a post">
        <div>
          <h2 className="mb-2 text-sm font-semibold text-ink">1. Photo</h2>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} id="post-file" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = '' }} />
            <label htmlFor="post-file" className="a-btn cursor-pointer"><Glyph d={ICON.plus} className="h-4 w-4" /> From this device</label>
            <button type="button" className="a-btn" aria-expanded={picking} onClick={() => setPicking(!picking)}>From the library ({pickable.length})</button>
          </div>
          {picking && (
            <ul className="mt-3 grid max-h-64 grid-cols-4 gap-2 overflow-y-auto rounded-2xl bg-stone-50 p-2">
              {pickable.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => { setPhoto({ url: i.url!, kind: i.kind, idea: i.idea, fromId: i.id }); pickKind(i.kind); setPicking(false) }}
                    className={`block w-full overflow-hidden rounded-xl ring-2 ${photo?.fromId === i.id ? 'ring-violet-600' : 'ring-transparent hover:ring-black/20'}`}>
                    <img src={i.url!} alt={i.idea} className="aspect-square w-full object-cover" loading="lazy" />
                  </button>
                </li>
              ))}
              {!pickable.length && <li className="col-span-4 p-3 text-center text-xs text-stone">No photos in the library yet.</li>}
            </ul>
          )}
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold text-ink">2. What is it?</h2>
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => (
              <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => pickKind(k.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${kind === k.id ? `bg-gradient-to-r ${k.cls} text-white shadow` : 'bg-stone-50 ring-1 ring-black/10 hover:ring-black/25'}`}>{k.label}</button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="post-head" className="text-sm font-semibold text-ink">3. Description</label>
            <button type="button" className="text-xs font-medium text-violet-700 hover:underline" onClick={() => setD({ ...d, headline: EXAMPLES[kind][0], body: EXAMPLES[kind][1] })}>Fill an example</button>
          </div>
          <input id="post-head" className="a-input w-full" maxLength={70} placeholder="Headline, e.g. Warm, calm and made for family" value={d.headline} onChange={(e) => setD({ ...d, headline: e.target.value })} />
          <textarea aria-label="Description" rows={4} className="a-input w-full" maxLength={320} placeholder="A few lines about the space: where it is, materials, what makes it special."
            value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
          <p className="text-right text-[0.7rem] text-stone">{d.body.length}/320</p>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold text-ink">Layout</h2>
          <div className="flex gap-1.5">
            {([['centred', 'Logo top centre'], ['classic', 'Logo top left']] as [Layout, string][]).map(([l, label]) => (
              <button key={l} type="button" aria-pressed={(d.layout ?? 'centred') === l} onClick={() => setD({ ...d, layout: l })}
                className={`flex-1 rounded-xl px-2 py-2 text-xs font-semibold transition ${(d.layout ?? 'centred') === l ? 'bg-ink text-white' : 'bg-stone-50 ring-1 ring-black/5 hover:ring-black/20'}`}>{label}</button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h2 className="mb-2 text-sm font-semibold text-ink">4. Shape</h2>
            <div className="flex gap-1.5">
              {(['4:5', '1:1', '9:16'] as Shape[]).map((s) => (
                <button key={s} type="button" aria-pressed={d.shape === s} onClick={() => setD({ ...d, shape: s })}
                  className={`flex-1 rounded-xl px-2 py-2 text-xs font-semibold transition ${d.shape === s ? 'bg-ink text-white' : 'bg-stone-50 ring-1 ring-black/5 hover:ring-black/20'}`}>{s}</button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold text-ink">Colours</h2>
            <div className="grid grid-cols-2 gap-1.5">
              {((kind === 'festival' ? [...FESTIVE, 'dark', 'light'] : ['dark', 'light', ...FESTIVE]) as Theme[]).map((th) => (
                <button key={th} type="button" aria-pressed={d.theme === th} onClick={() => setD({ ...d, theme: th })}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-medium ring-2 transition ${d.theme === th ? 'ring-violet-600' : 'ring-black/5 hover:ring-black/20'}`}
                  style={{ background: THEME[th].swatch, color: THEME[th].text }}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: THEME[th].accent }} />{THEME[th].name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={d.services} onChange={(e) => setD({ ...d, services: e.target.checked })} /> Services</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={d.tagline} onChange={(e) => setD({ ...d, tagline: e.target.checked })} /> Tagline</label>
        </div>
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">Free: designed in your browser. Your logo file is placed as is. {BRAND.phone} and Instagram {BRAND.instagram} are added at the bottom.</p>
      </section>

      <section className="min-w-0 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6" aria-label="Post preview">
        {!photo ? (
          <div className="flex min-h-[14rem] flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 via-amber-50 to-violet-50 p-8 text-center sm:min-h-[22rem]">
            <span className="h-14 w-14 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 p-3 text-white shadow-lg"><Glyph d={ICON.edit} /></span>
            <p className="mt-4 font-medium text-ink">Choose a photo to start</p>
            <p className="mt-1 max-w-sm text-sm text-stone">A site photo, an image from another AI tool, or one from your library. Your logo, services, description, Instagram and phone are laid out for you.</p>
          </div>
        ) : (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_13rem]">
            <div className="flex min-w-0 justify-center rounded-2xl bg-stone-100 p-3">
              {preview ? <img src={preview} alt="Post preview" className="max-h-[75vh] w-auto max-w-full rounded-xl shadow-md" /> : <p className="p-10 text-sm text-stone">Drawing…</p>}
            </div>
            <div className="grid content-start gap-2">
              <button type="button" className="a-btn-primary justify-center" disabled={busy || !preview || !uploadsConfigured} onClick={save}>{busy ? 'Saving…' : 'Save to library'}</button>
              {!uploadsConfigured && <p className="text-xs text-stone">Saving needs the Cloudinary photo settings. You can still download it.</p>}
              {preview && <a className="a-btn justify-center" href={preview} download="prds-post.jpg">Download</a>}
              <button type="button" className="text-sm text-stone hover:text-ink hover:underline" onClick={() => setPhoto(null)}>Choose another photo</button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
