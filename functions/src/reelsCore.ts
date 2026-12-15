// Phase 8: AI reel & video studio — pure helpers (no network, no database), tested in reelsCore.test.ts.
// Kling makes the video clips, Sarvam reads the voiceover, Claude writes the storyboard and ffmpeg puts it together.
import { createHmac } from 'node:crypto'

export const CLIP_SECONDS = 5
export const MIN_SCENES = 2
export const MAX_SCENES = 6
export const END_CARD_SECONDS = 3
export const W = 1080
export const H = 1920

/** Defaults, overridden by the server-only document marketingSettings/video (edited by a super admin in Firestore). */
export const VIDEO_DEFAULTS = {
  klingBase: 'https://api-singapore.klingai.com',
  klingModel: 'kling-v3',
  klingMode: 'std' as 'std' | 'pro',
  /** Kling's list price for a 5 second standard clip is about US$0.42 (₹37). Recorded per clip; check it against your Kling bill. */
  inrPerClip: 40,
  /** Paid clips one person may start in a day. */
  dailyClipLimit: 8,
}
export type VideoSettings = typeof VIDEO_DEFAULTS

export function videoSettings(raw: unknown): VideoSettings {
  const s = (raw ?? {}) as Record<string, unknown>
  const base = typeof s.klingBase === 'string' && /^https:\/\/[a-z0-9.-]+klingai\.com$/.test(s.klingBase) ? s.klingBase : VIDEO_DEFAULTS.klingBase
  const model = typeof s.klingModel === 'string' && /^[a-z0-9.-]{3,40}$/.test(s.klingModel) ? s.klingModel : VIDEO_DEFAULTS.klingModel
  const mode = s.klingMode === 'pro' ? 'pro' : 'std'
  const price = Number(s.inrPerClip)
  const limit = Number(s.dailyClipLimit)
  return {
    klingBase: base,
    klingModel: model,
    klingMode: mode,
    inrPerClip: Number.isFinite(price) && price > 0 && price <= 500 ? price : VIDEO_DEFAULTS.inrPerClip,
    dailyClipLimit: Number.isInteger(limit) && limit > 0 && limit <= 50 ? limit : VIDEO_DEFAULTS.dailyClipLimit,
  }
}

// ---------- Kling ----------

export interface Scene {
  visual: string
  onScreenText: string
  voiceover: string
  /** Optional start frame: a saved library photo (Cloudinary). Kling then animates that real photo. */
  imageUrl: string
  /** 'still' = a free camera move over the photo made by ffmpeg (no Kling clip). Default 'ai'. */
  motion?: 'ai' | 'still'
  /** The camera move for a free 'still' scene. */
  move?: Move
}

/** Free camera moves over a still photo (ffmpeg zoompan, no AI). */
export const MOVES = ['push', 'pull', 'left', 'right', 'rise', 'drift'] as const
export type Move = typeof MOVES[number]
export const isStill = (s: Pick<Scene, 'motion' | 'imageUrl'>) => s.motion === 'still' && Boolean(s.imageUrl)

/** Longest shot description (Kling accepts up to 2,500 characters; the prompt builder stays well under). */
export const VISUAL_MAX = 900

const NEGATIVE = 'text, letters, watermark, logo, distorted architecture, warped lines, people faces close-up, blurry, low quality, cartoon'

/** Cloudinary crops the start frame to 9:16 JPEG on the fly so Kling gets the right shape. */
export function startFrameUrl(url: string): string {
  return url.replace('/image/upload/', '/image/upload/c_fill,g_auto,ar_9:16,w_1080,f_jpg,q_90/')
}

export function clipPrompt(s: Pick<Scene, 'visual'>): string {
  return `${s.visual.trim()} Slow, smooth cinematic camera move, natural light, photorealistic architecture and interior design, vertical 9:16 reel shot, no text on screen.`
}

/** The Kling request for one scene: image-to-video when a start photo is given, otherwise text-to-video. */
export function clipRequest(s: Scene, cfg: Pick<VideoSettings, 'klingModel' | 'klingMode'>): { path: string; body: Record<string, unknown> } {
  const common = { model_name: cfg.klingModel, prompt: clipPrompt(s), negative_prompt: NEGATIVE, mode: cfg.klingMode, duration: String(CLIP_SECONDS) }
  if (s.imageUrl) return { path: 'v1/videos/image2video', body: { ...common, image: startFrameUrl(s.imageUrl) } }
  return { path: 'v1/videos/text2video', body: { ...common, aspect_ratio: '9:16' } }
}

export type TaskState = { state: 'running' } | { state: 'done'; url: string } | { state: 'failed'; error: string }

export function parseTask(json: unknown): TaskState {
  const d = (json as { data?: { task_status?: string; task_status_msg?: string; task_result?: { videos?: { url?: string }[] } } })?.data
  const st = d?.task_status
  if (st === 'succeed') {
    const url = d?.task_result?.videos?.[0]?.url
    return url && /^https:\/\//.test(url) ? { state: 'done', url } : { state: 'failed', error: 'Kling finished but sent no video.' }
  }
  if (st === 'failed') return { state: 'failed', error: (d?.task_status_msg || 'Kling could not make this clip.').slice(0, 200) }
  return { state: 'running' }
}

// ---------- Voiceover (Sarvam Bulbul) ----------

export const LANGUAGES = { 'en-IN': 'English (Indian)', 'te-IN': 'Telugu', 'hi-IN': 'Hindi' } as const
export type Language = keyof typeof LANGUAGES
export const SPEAKERS = { shubh: 'Shubh (male)', aditya: 'Aditya (male)', rahul: 'Rahul (male)', priya: 'Priya (female)', ritu: 'Ritu (female)', kavya: 'Kavya (female)' } as const
export type Speaker = keyof typeof SPEAKERS
export const VOICE_MODEL = 'bulbul:v3'
/** Bulbul v3 costs ₹30 per 10,000 characters. */
export const INR_PER_CHAR = 0.003
export const MAX_VOICE_CHARS = 2500

export function voiceText(scenes: Pick<Scene, 'voiceover'>[]): string {
  return scenes.map((s) => s.voiceover.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
}

export const voiceCostInr = (chars: number) => Math.round(chars * INR_PER_CHAR * 100) / 100

export function voiceRequest(text: string, language: Language, speaker: Speaker) {
  return { text, language_code: language, speaker, model: VOICE_MODEL, pace: 1, speech_sample_rate: 24000, output_audio_codec: 'wav' }
}

// ---------- Storyboard (Claude) ----------

export const STORYBOARD_SYSTEM = `You plan short vertical video reels (Instagram Reels / Facebook Reels) for Prashanth Reddy Design Studio (PRDS), an architecture, interior design, landscape and turnkey construction studio in Hyderabad, India. Tagline: "YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!"
Every scene is one ${CLIP_SECONDS} second AI video clip. Write each scene's "visual" as a camera shot description for a video model: subject, materials, light, and one slow camera move. Never ask for text, logos or faces in the shot.
"onScreenText" is a short caption burned onto the clip (2 to 6 words). "voiceover" is what the narrator says during that scene: about 10 to 14 words, so it fits ${CLIP_SECONDS} seconds.
Voice: warm, confident and specific, never pushy. Describe only what you are told; never invent awards, prices, client names, locations or figures. The last scene ends with a gentle call to action (for example "Planning your home? Call Prashanth Reddy Design Studio.").
Also write a social caption (40 to 100 words, no hashtags) and 8 to 15 hashtags without the # sign.`

export const STORYBOARD_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'A short working title, up to 8 words.' },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: { visual: { type: 'string' }, onScreenText: { type: 'string' }, voiceover: { type: 'string' } },
        required: ['visual', 'onScreenText', 'voiceover'],
        additionalProperties: false,
      },
    },
    caption: { type: 'string' },
    hashtags: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'scenes', 'caption', 'hashtags'],
  additionalProperties: false,
} as const

export function storyboardPrompt(r: { brief: string; scenes: number; language: Language; photos: string[] }): string {
  const lines = [
    `Plan a reel with exactly ${r.scenes} scenes.`,
    `What the reel is about: ${r.brief}`,
    `Narration language: ${LANGUAGES[r.language]}. Write "voiceover" in that language (Telugu or Hindi in their own script); keep "onScreenText", the caption and hashtags in English.`,
  ]
  if (r.photos.length) lines.push(`Real project photos will be animated for these scenes, in order. Describe a camera move that suits each photo:\n${r.photos.map((p, i) => `Scene ${i + 1}: ${p}`).join('\n')}`)
  return lines.join('\n')
}

const clip = (v: unknown, n: number) => String(v ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, n)

export function cleanStoryboard(v: unknown): { title: string; scenes: Omit<Scene, 'imageUrl'>[]; caption: string; hashtags: string[] } | null {
  const o = v as { title?: unknown; scenes?: unknown; caption?: unknown; hashtags?: unknown } | null
  if (!o || !Array.isArray(o.scenes) || o.scenes.length < 1) return null
  const scenes = o.scenes.slice(0, MAX_SCENES).map((s: { visual?: unknown; onScreenText?: unknown; voiceover?: unknown }) => ({
    visual: clip(s?.visual, VISUAL_MAX), onScreenText: clip(s?.onScreenText, 60), voiceover: clip(s?.voiceover, 300),
  })).filter((s) => s.visual)
  if (!scenes.length) return null
  const hashtags = (Array.isArray(o.hashtags) ? o.hashtags : []).map((h) => clip(h, 60).replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean).slice(0, 30)
  return { title: clip(o.title, 80) || 'New reel', scenes, caption: clip(o.caption, 2000), hashtags }
}

// ---------- Saved reel documents ----------

export interface Reel {
  title: string
  brief: string
  language: Language
  speaker: Speaker
  scenes: Scene[]
  musicUrl: string
  status: 'draft' | 'assembling' | 'ready' | 'failed'
  clips: Record<string, { status: 'running' | 'done' | 'failed'; url?: string; error?: string; key?: string }>
  voice: { url: string; key: string } | null
}

/** A clip or voiceover is reused only while the text it was made from is unchanged. */
export function sceneKey(s: Pick<Scene, 'visual' | 'imageUrl'>): string {
  return createHmac('sha256', 'scene').update(`${s.visual.trim()}\n${s.imageUrl}`).digest('hex').slice(0, 16)
}
export function voiceKey(text: string, language: string, speaker: string): string {
  return createHmac('sha256', 'voice').update(`${language}\n${speaker}\n${text}`).digest('hex').slice(0, 16)
}

export function toScenes(v: unknown): Scene[] {
  return (Array.isArray(v) ? v : []).slice(0, MAX_SCENES).map((s: Partial<Scene>) => {
    const out: Scene = { visual: clip(s?.visual, VISUAL_MAX), onScreenText: clip(s?.onScreenText, 60), voiceover: clip(s?.voiceover, 300), imageUrl: clip(s?.imageUrl, 500) }
    if (s?.motion === 'still') { out.motion = 'still'; out.move = MOVES.includes(s.move as Move) ? (s.move as Move) : 'push' }
    return out
  })
}

/** What is still missing before the reel can be put together. Empty list = ready. */
export function missingForAssembly(r: Pick<Reel, 'scenes' | 'clips'>): string[] {
  const out: string[] = []
  if (r.scenes.length < MIN_SCENES) out.push(`at least ${MIN_SCENES} scenes`)
  r.scenes.forEach((s, i) => {
    if (s.motion === 'still') { if (!s.imageUrl) out.push(`a photo for scene ${i + 1}`); return }
    const c = r.clips?.[i]
    if (!c || c.status !== 'done' || !c.url) out.push(`the clip for scene ${i + 1}`)
    else if (c.key !== sceneKey(s)) out.push(`a new clip for scene ${i + 1} (its shot was changed)`)
  })
  return out
}

// ---------- Cloudinary ----------

export function cleanCloudinary(v: unknown): { cloud: string; preset: string } | null {
  const o = (v ?? {}) as { cloud?: unknown; preset?: unknown }
  const cloud = String(o.cloud ?? '')
  const preset = String(o.preset ?? '')
  return /^[A-Za-z0-9_-]{2,60}$/.test(cloud) && /^[A-Za-z0-9_-]{2,80}$/.test(preset) ? { cloud, preset } : null
}

/** Only files on this studio's Cloudinary account are downloaded by the server. */
export function isCloudinaryAsset(url: unknown, cloud: string, type: 'video' | 'image' | 'any' = 'any'): url is string {
  if (typeof url !== 'string' || url.length > 500) return false
  const t = type === 'any' ? '(video|image)' : type
  return new RegExp(`^https://res\\.cloudinary\\.com/${cloud}/${t}/upload/[A-Za-z0-9_./,:-]+$`).test(url)
}

/** PNG overlays drawn in the browser (captions, end card) arrive as base64. */
export function decodePng(v: unknown, maxBytes = 3_000_000): Buffer | null {
  if (typeof v !== 'string' || !v) return null
  const b = Buffer.from(v.replace(/^data:image\/png;base64,/, ''), 'base64')
  if (b.length < 8 || b.length > maxBytes) return null
  return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? b : null
}

// ---------- ffmpeg ----------

export interface AssemblyPlan {
  /** Video clips, or (where `stills[i]` is set) a 9:16 photo that gets a free camera move. */
  clips: string[]
  stills?: (Move | null)[]
  /** One per clip; null = no caption on that clip. */
  overlays: (string | null)[]
  endCard: string
  voice: string | null
  music: string | null
  out: string
  preset?: string
  /** Captions drawn by ffmpeg itself (libass), used when no browser is there to draw the PNG overlays. */
  subs?: { file: string; fontsDir: string } | null
}

export const totalSeconds = (clips: number) => clips * CLIP_SECONDS + END_CARD_SECONDS

/** The ffmpeg command line: clips scaled to 1080×1920 at 30 fps, captions on top, the end card last, voice over music. */
export function ffmpegArgs(p: AssemblyPlan): string[] {
  const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error']
  const n = p.clips.length
  p.clips.forEach((c, i) => {
    if (p.stills?.[i]) args.push('-loop', '1', '-framerate', '30', '-t', String(CLIP_SECONDS), '-i', c)
    else args.push('-i', c)
  })
  const ovIndex: (number | null)[] = []
  let next = n
  for (const o of p.overlays) {
    if (o) { args.push('-i', o); ovIndex.push(next++) } else ovIndex.push(null)
  }
  const endIdx = next++
  args.push('-loop', '1', '-t', String(END_CARD_SECONDS), '-i', p.endCard)
  const voiceIdx = p.voice ? next++ : null
  if (p.voice) args.push('-i', p.voice)
  const musicIdx = p.music ? next++ : null
  if (p.music) args.push('-stream_loop', '-1', '-i', p.music)
  const total = totalSeconds(n)

  const f: string[] = []
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=30,setsar=1,format=yuv420p`
  for (let i = 0; i < n; i++) {
    const mv = p.stills?.[i]
    if (mv) f.push(`[${i}:v]${stillMove(mv)},trim=duration=${CLIP_SECONDS},setpts=PTS-STARTPTS[c${i}]`)
    else f.push(`[${i}:v]${fit},trim=duration=${CLIP_SECONDS},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=${CLIP_SECONDS},trim=duration=${CLIP_SECONDS}[c${i}]`)
    const ov = ovIndex[i]
    if (ov !== null && ov !== undefined) f.push(`[${ov}:v]scale=${W}:${H}[o${i}];[c${i}][o${i}]overlay=0:0:format=auto,format=yuv420p[v${i}]`)
    else f.push(`[c${i}]null[v${i}]`)
  }
  f.push(`[${endIdx}:v]${fit},trim=duration=${END_CARD_SECONDS},setpts=PTS-STARTPTS[end]`)
  if (p.subs) {
    f.push(`${Array.from({ length: n }, (_, i) => `[v${i}]`).join('')}[end]concat=n=${n + 1}:v=1:a=0[vcat]`)
    f.push(`[vcat]subtitles=${filterPath(p.subs.file)}:fontsdir=${filterPath(p.subs.fontsDir)}[vout]`)
  } else f.push(`${Array.from({ length: n }, (_, i) => `[v${i}]`).join('')}[end]concat=n=${n + 1}:v=1:a=0[vout]`)

  const fade = `afade=t=out:st=${total - 1.5}:d=1.5`
  const norm = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo'
  if (voiceIdx !== null && musicIdx !== null) {
    f.push(`[${voiceIdx}:a]${norm},adelay=300|300,apad[vo]`)
    f.push(`[${musicIdx}:a]${norm},volume=0.14[mu]`)
    f.push(`[vo][mu]amix=inputs=2:duration=longest:normalize=0,atrim=duration=${total},${fade}[aout]`)
  } else if (voiceIdx !== null) {
    f.push(`[${voiceIdx}:a]${norm},adelay=300|300,apad,atrim=duration=${total},${fade}[aout]`)
  } else if (musicIdx !== null) {
    f.push(`[${musicIdx}:a]${norm},volume=0.5,atrim=duration=${total},${fade}[aout]`)
  } else {
    f.push(`anullsrc=r=48000:cl=stereo,atrim=duration=${total}[aout]`)
  }

  args.push('-filter_complex', f.join(';'), '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', p.preset ?? 'medium', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-t', String(total), '-movflags', '+faststart', p.out)
  return args
}

/** A slow camera move over a still photo: drawn at twice the size first so the motion is smooth, then 1080 × 1920. */
export function stillMove(m: Move): string {
  const F = CLIP_SECONDS * 30
  const t = `on/${F}`
  const cx = 'iw/2-(iw/zoom/2)', cy = 'ih/2-(ih/zoom/2)'
  const pick: Record<Move, [string, string, string]> = {
    push: [`1+0.16*${t}`, cx, cy],
    pull: [`1.16-0.16*${t}`, cx, cy],
    left: ['1.18', `(iw-iw/zoom)*(1-${t})`, cy],
    right: ['1.18', `(iw-iw/zoom)*${t}`, cy],
    rise: [`1.12+0.05*${t}`, cx, `(ih-ih/zoom)*(1-${t})`],
    drift: [`1.05+0.12*${t}`, `(iw-iw/zoom)*(0.3+0.4*${t})`, `(ih-ih/zoom)*(0.6-0.25*${t})`],
  }
  const [z, x, y] = pick[m]
  return `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},zoompan=z='${z}':x='${x}':y='${y}':d=1:s=${W}x${H}:fps=30,setsar=1,format=yuv420p`
}

// ---------- Captions drawn by ffmpeg (automatic reels) ----------

/** A path inside an ffmpeg filter: only plain temp-folder paths are allowed, so nothing needs escaping. */
export function filterPath(p: string): string {
  if (!/^[A-Za-z0-9_./-]+$/.test(p)) throw new Error('Unsafe path for ffmpeg filter.')
  return p
}

const assTime = (sec: number) => {
  const cs = Math.max(0, Math.round(sec * 100))
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), s = Math.floor((cs % 6000) / 100), c = cs % 100
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`
}

/** Splits a caption into at most two balanced lines. */
export function captionLines(text: string, max = 24): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.join(' ').length <= max) return [words.join(' ')]
  let best = 1, bestDiff = Infinity
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length)
    if (d < bestDiff) { bestDiff = d; best = i }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')]
}

/** An ASS subtitle file with one caption per scene (white on a dark box, lower third), in the reel's own timing.
 *  Captions that are not plain Latin text are left out, because the bundled font has only Latin letters. */
export function assFor(scenes: Pick<Scene, 'onScreenText'>[], font = 'Liberation Sans'): string {
  const head = [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 2', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Cap,${font},66,&H00FFFFFF,&H00FFFFFF,&H00191B1C,&H00191B1C,-1,0,0,0,100,100,0,0,3,20,0,2,90,90,330,1`,
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ]
  const lines = scenes.map((sc, i) => {
    const t = String(sc.onScreenText ?? '').replace(/[{}\\\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!t || !/^[\x20-\x7E\u2018\u2019\u201C\u201D\u2013\u2014]+$/.test(t)) return null
    return `Dialogue: 0,${assTime(i * CLIP_SECONDS + 0.3)},${assTime((i + 1) * CLIP_SECONDS - 0.2)},Cap,,0,0,0,,${captionLines(t).join('\\N')}`
  }).filter(Boolean)
  return [...head, ...lines, ''].join('\n')
}
