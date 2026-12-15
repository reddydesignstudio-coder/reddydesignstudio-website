// Captions and the end card are drawn in the browser (with the site's own fonts and logo) as 1080 × 1920 PNGs,
// and the server lays them over the clips. Free.
import { BRAND, TAGLINE } from '../images/data'

const W = 1080
const H = 1920

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not load the logo.')); i.src = src })
}
async function fonts() {
  await Promise.all(['500 40px "Jost Variable"', '400 40px "Tenor Sans"'].map((f) => document.fonts?.load(f).catch(() => null)))
}
function canvas() {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  return { c, g: c.getContext('2d')! }
}
function wrap(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = line ? `${line} ${w}` : w
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = w } else line = t
  }
  if (line) lines.push(line)
  return lines.slice(0, 3)
}
function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fill()
}
const png = (c: HTMLCanvasElement) => c.toDataURL('image/png').split(',')[1]

export interface CaptionLook {
  logo: boolean
  /** The brand frame on the whole reel: logo, name and services at the top; phone and Instagram at the bottom. */
  frame?: boolean
  /** Adds a small "AI design concept" note above the phone number. */
  ai?: boolean
}

/** Instagram covers about the bottom fifth of a reel with its caption and buttons, so the footer sits above that. */
const FOOT_Y = H - 360

/** The brand frame: soft dark fades at the top and bottom so the words read over any photo. */
async function drawFrame(g: CanvasRenderingContext2D, ai: boolean) {
  const top = g.createLinearGradient(0, 0, 0, 440)
  top.addColorStop(0, 'rgba(20,19,18,0.82)'); top.addColorStop(0.55, 'rgba(20,19,18,0.5)'); top.addColorStop(1, 'rgba(20,19,18,0)')
  g.fillStyle = top; g.fillRect(0, 0, W, 440)
  const bot = g.createLinearGradient(0, FOOT_Y - 200, 0, H)
  bot.addColorStop(0, 'rgba(20,19,18,0)'); bot.addColorStop(0.35, 'rgba(20,19,18,0.6)'); bot.addColorStop(1, 'rgba(20,19,18,0.85)')
  g.fillStyle = bot; g.fillRect(0, FOOT_Y - 200, W, H - FOOT_Y + 200)
  const logo = await loadImg('/logo-light.png')
  g.drawImage(logo, (W - 150) / 2, 56, 150, 150)
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 10
  g.fillStyle = '#F6F3EE'; g.font = '400 46px "Tenor Sans", "Jost Variable", sans-serif'
  g.fillText('PRASHANTH REDDY DESIGN STUDIO', W / 2, 262)
  g.fillStyle = '#F0D4B2'; g.font = '600 27px "Jost Variable", sans-serif'
  g.fillText(BRAND.services.map((x) => x.toUpperCase()).join('  ·  '), W / 2, 314)
  g.font = '500 36px "Jost Variable", sans-serif'; g.fillStyle = '#FFFFFF'
  g.textAlign = 'left'; g.fillText(BRAND.phone, 60, FOOT_Y)
  g.textAlign = 'right'; g.fillText(BRAND.instagram, W - 60, FOOT_Y)
  if (ai) { g.textAlign = 'left'; g.font = '400 24px "Jost Variable", sans-serif'; g.fillStyle = 'rgba(246,243,238,0.75)'; g.fillText('AI design concept', 60, FOOT_Y - 52) }
  g.shadowBlur = 0
}

/** One clip's overlay: the brand frame (or the small white PRDS mark) and the scene's words in a soft band near the bottom. */
export async function drawCaption(text: string, look: CaptionLook): Promise<HTMLCanvasElement> {
  await fonts()
  const { c, g } = canvas()
  if (look.frame) await drawFrame(g, Boolean(look.ai))
  else if (look.logo) {
    const logo = await loadImg('/logo-light.png')
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 18
    g.drawImage(logo, 64, 96, 120, 120)
    g.shadowBlur = 0
  }
  const t = text.trim()
  if (t) {
    g.font = '500 64px "Jost Variable", sans-serif'
    const lines = wrap(g, t, W - 220)
    const lh = 78
    const boxH = lines.length * lh + 56
    const boxW = Math.max(...lines.map((l) => g.measureText(l).width)) + 96
    const y = (look.frame ? FOOT_Y - 120 : H - 420) - boxH
    g.fillStyle = 'rgba(28,27,25,0.62)'
    round(g, (W - boxW) / 2, y, boxW, boxH, 28)
    g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle'
    lines.forEach((l, i) => g.fillText(l, W / 2, y + 28 + lh / 2 + i * lh))
  }
  return c
}

/** The last 3 seconds: logo, studio name, services, tagline, phone and Instagram on charcoal. */
export async function drawEndCard(): Promise<HTMLCanvasElement> {
  await fonts()
  const { c, g } = canvas()
  const grad = g.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, '#24221F'); grad.addColorStop(1, '#141311')
  g.fillStyle = grad; g.fillRect(0, 0, W, H)
  const logo = await loadImg('/logo-light.png')
  g.drawImage(logo, (W - 300) / 2, 440, 300, 300)
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  g.fillStyle = '#F6F3EE'; g.font = '400 76px "Tenor Sans", "Jost Variable", sans-serif'
  g.fillText('PRASHANTH REDDY', W / 2, 880)
  g.font = '400 50px "Jost Variable", sans-serif'; g.fillStyle = 'rgba(246,243,238,0.72)'
  g.fillText('DESIGN STUDIO', W / 2, 960)
  g.fillStyle = '#C99A78'; g.fillRect(W / 2 - 60, 1010, 120, 4)
  // Shrink a line until it fits inside the card's margins.
  const fit = (text: string, size: number, weight: number, y: number) => {
    let px = size
    do { g.font = `${weight} ${px}px "Jost Variable", sans-serif` } while (g.measureText(text).width > W - 140 && --px > 18)
    g.fillText(text, W / 2, y)
  }
  g.fillStyle = '#C99A78'
  fit(BRAND.services.map((s) => s.toUpperCase()).join('  ·  '), 34, 500, 1090)
  g.fillStyle = 'rgba(246,243,238,0.9)'
  fit(TAGLINE, 38, 500, 1170)
  g.font = '500 64px "Jost Variable", sans-serif'; g.fillStyle = '#FFFFFF'
  g.fillText(BRAND.phone, W / 2, 1400)
  g.font = '400 46px "Jost Variable", sans-serif'; g.fillStyle = 'rgba(246,243,238,0.8)'
  g.fillText(`Instagram ${BRAND.instagram}`, W / 2, 1480)
  return c
}

export async function captionPng(text: string, look: CaptionLook): Promise<string | null> {
  if (!text.trim() && !look.logo && !look.frame) return null
  return png(await drawCaption(text, look))
}
export const endCardPng = async () => png(await drawEndCard())

/** The "AI presenter" badge put on every talking video (top-left corner), so no one mistakes the presenter for a real person. */
export async function drawPresenterBadge(): Promise<string> {
  await fonts()
  const c = document.createElement('canvas'); c.width = 400; c.height = 96
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 400, 0)
  grad.addColorStop(0, 'rgba(124,58,237,0.92)'); grad.addColorStop(1, 'rgba(219,39,119,0.92)')
  g.fillStyle = grad
  round(g, 0, 0, 400, 96, 48)
  g.fillStyle = '#ffffff'
  g.font = '500 44px "Jost Variable", system-ui, sans-serif'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText('✦ AI presenter', 200, 50)
  return png(c)
}
