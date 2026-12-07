// AI presenter — pure helpers (no network, no database), tested in presenterCore.test.ts.
// A fictional presenter photo (made in the image studio) is made to speak a script: Sarvam reads the script in
// English, Telugu or Hindi, and Kling's Avatar API animates the photo to that voice. Every video is marked
// "AI presenter" on screen, so nobody mistakes the presenter for a real member of the studio.
import { LANGUAGES, SPEAKERS, type Language, type Speaker } from './reelsCore.js'

export type TalkMode = 'std' | 'pro'
/** Kling Avatar price list (Dec 2026): 720p 0.4 units a second, 1080p 0.8 units a second. */
export const AVATAR_UNITS_PER_SECOND: Record<TalkMode, number> = { std: 0.4, pro: 0.8 }
/** What one Kling unit costs on the Advanced Trial Package (US$9.80 for 100 units ≈ ₹9), rounded up. */
export const INR_PER_KLING_UNIT = 9.2
export const MIN_TALK_SECONDS = 3
/** Kept short on purpose: a minute at 720p is about 24 units (≈ ₹220). Kling itself allows up to 300 seconds. */
export const MAX_TALK_SECONDS = 60
export const MAX_SCRIPT_CHARS = 1000
export const AVATAR_PATH = 'v1/videos/avatar/image2video'
/** Talking videos one person may start in a day. */
export const DAILY_TALK_LIMIT = 4

/** Roughly how fast Sarvam reads each language at normal pace, in characters a second (used only for the estimate). */
const CHARS_PER_SECOND: Record<Language, number> = { 'en-IN': 15, 'hi-IN': 14, 'te-IN': 12 }

const clean = (v: unknown, max: number) => String(v ?? '').replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
export const round2 = (n: number) => Math.round(n * 100) / 100
const CLOUDINARY_PHOTO = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[^\s"'<>]+$/

export function estimateSeconds(chars: number, language: Language): number {
  return Math.max(MIN_TALK_SECONDS, Math.ceil(chars / CHARS_PER_SECOND[language]) + 1)
}

export function talkUnits(seconds: number, mode: TalkMode): number {
  return round2(Math.ceil(Math.max(0, seconds)) * AVATAR_UNITS_PER_SECOND[mode])
}

export function talkCostInr(seconds: number, mode: TalkMode, inrPerUnit = INR_PER_KLING_UNIT): number {
  return round2(talkUnits(seconds, mode) * inrPerUnit)
}

/** Length of a WAV file in seconds, read from its header (Sarvam sends 24 kHz WAV). Null if it is not a WAV. */
export function wavSeconds(buf: Uint8Array): number | null {
  if (buf.length < 44) return null
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const tag = (o: number) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3])
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null
  let byteRate = 0
  let o = 12
  while (o + 8 <= buf.length) {
    const id = tag(o)
    const size = dv.getUint32(o + 4, true)
    if (id === 'fmt ') byteRate = dv.getUint32(o + 16, true)
    // Streamed WAVs may say 0 or 0xFFFFFFFF for the data size: use what is actually there.
    if (id === 'data') return byteRate > 0 ? round2(Math.min(size || Infinity, buf.length - o - 8) / byteRate) : null
    o += 8 + size + (size % 2)
  }
  return null
}

export interface Presenter { name: string; imageUrl: string; language: Language; speaker: Speaker; style: string }

/** Checks a presenter the team saves. Returns a friendly message or the cleaned presenter. */
export function cleanPresenter(d: unknown): Presenter | string {
  const x = (d ?? {}) as Record<string, unknown>
  const name = clean(x.name, 40)
  if (name.length < 2) return 'Give the presenter a name.'
  const imageUrl = String(x.imageUrl ?? '').trim()
  if (!CLOUDINARY_PHOTO.test(imageUrl) || imageUrl.length > 500) return 'Choose the presenter’s photo from the image library.'
  const language = (Object.keys(LANGUAGES) as Language[]).find((l) => l === x.language) ?? 'en-IN'
  const speaker = (Object.keys(SPEAKERS) as Speaker[]).find((s) => s === x.speaker)
  if (!speaker) return 'Choose a voice.'
  return { name, imageUrl, language, speaker, style: clean(x.style, 300) }
}

export interface TalkRequest { presenterId: string; script: string; language: Language; speaker: Speaker; mode: TalkMode; title: string }

export function cleanTalk(d: unknown): TalkRequest | string {
  const x = (d ?? {}) as Record<string, unknown>
  const presenterId = String(x.presenterId ?? '')
  if (!/^[A-Za-z0-9]{10,40}$/.test(presenterId)) return 'Choose a presenter.'
  const script = clean(x.script, MAX_SCRIPT_CHARS + 1)
  if (script.length < 20) return 'Write what the presenter should say (a sentence or two at least).'
  if (script.length > MAX_SCRIPT_CHARS) return `The script is too long (${MAX_SCRIPT_CHARS} characters at most, about a minute).`
  const language = (Object.keys(LANGUAGES) as Language[]).find((l) => l === x.language)
  if (!language) return 'Choose a language.'
  const speaker = (Object.keys(SPEAKERS) as Speaker[]).find((s) => s === x.speaker)
  if (!speaker) return 'Choose a voice.'
  const mode: TalkMode = x.mode === 'pro' ? 'pro' : 'std'
  if (estimateSeconds(script.length, language) > MAX_TALK_SECONDS + 10) return `The script is too long for one video (${MAX_TALK_SECONDS} seconds at most).`
  return { presenterId, script, language, speaker, mode, title: clean(x.title, 80) || script.slice(0, 60) }
}

/** How the presenter moves. Kept calm and natural; Kling decides the lip movement from the voice. */
export function avatarPrompt(style: string): string {
  const base = 'The person speaks warmly and naturally to the camera, like a friendly design consultant. Small natural head movements and expressions, relaxed shoulders, steady camera, no text on screen.'
  return style ? `${base} ${style}`.slice(0, 2500) : base
}

export function avatarRequest(imageUrl: string, audioUrl: string, mode: TalkMode, style: string) {
  return { path: AVATAR_PATH, body: { image: imageUrl, sound_file: audioUrl, mode, prompt: avatarPrompt(style) } }
}

/** What Kling says it charged, in units (only on the finished task); null when it does not say. */
export function chargedUnits(json: unknown): number | null {
  const d = (json as { data?: { final_unit_deduction?: unknown } })?.data
  const n = Number(d?.final_unit_deduction)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Puts the browser-drawn "AI presenter" badge in the top-left corner and keeps the sound as it is. */
export function badgeArgs(video: string, badge: string, out: string, preset = 'medium'): string[] {
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-i', video, '-i', badge,
    '-filter_complex', "[1:v][0:v]scale2ref=w='main_w*0.36':h='ow*0.24'[b][v];[v][b]overlay=x='main_w*0.04':y='main_h*0.03',format=yuv420p[out]",
    '-map', '[out]', '-map', '0:a?', '-c:v', 'libx264', '-preset', preset, '-crf', '21', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out,
  ]
}
