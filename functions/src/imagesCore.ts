// Phase 6: AI image studio — pure helpers (no network, no database), tested in imagesCore.test.ts.
// Images are made with Google's Nano Banana 2.1 through the Gemini API (generateContent).
import { USD_TO_INR } from './assistantCore.js'

export const IMAGE_MODEL = 'gemini-nano-banana-2.1'

/**
 * USD per million tokens. Image output is counted at $60/M, the older Gemini 3.1 Flash Image rate, which is
 * higher than the $30/M reported for 2.1, so the ledger never under-counts. Lower it once a real bill confirms the rate.
 */
export const RATES_USD = { input: 0.5, text: 3, image: 60 }

export const SIZES = ['1K', '2K'] as const
export type Size = (typeof SIZES)[number]

/** Held against the monthly image limit before each call, then replaced by the real cost. */
export const RESERVE_INR: Record<Size, number> = { '1K': 8, '2K': 12 }

/** Images one person can make per hour. */
export const HOURLY_LIMIT = 20

export const RATIOS = ['1:1', '4:5', '9:16', '16:9'] as const
export type Ratio = (typeof RATIOS)[number]

export const KINDS = {
  exterior: 'Architecture exterior',
  interior: 'Interior',
  landscape: 'Landscape',
  furniture: 'Furniture',
  festival: 'Festival or event greeting',
  presenter: 'AI presenter portrait',
  other: 'Something else',
} as const
export type Kind = keyof typeof KINDS

const KIND_GUIDE: Record<Kind, string> = {
  exterior: 'An architectural photograph of a contemporary home or building in Hyderabad, India, shot like a professional architecture magazine: true verticals, natural daylight or golden hour, real materials (stone, concrete, timber, glass), tropical planting.',
  interior: 'An interior design photograph of an Indian home, shot like a premium interiors magazine: wide lens at eye height, soft natural light, realistic materials and textures, styled but lived-in.',
  landscape: 'A landscape design photograph of an Indian garden, courtyard or terrace: native and tropical planting, stone paving, water or lighting details, natural light.',
  furniture: 'A product photograph of a custom-designed piece of furniture in a styled Indian interior, with crisp detail on joinery, grain and upholstery.',
  festival: 'A warm, elegant festive greeting image for an architecture and interior design studio in Hyderabad, India: a beautifully designed home or interior decorated for the occasion with traditional elements, tasteful and not cluttered.',
  presenter: 'A photorealistic head-and-shoulders portrait of an entirely fictional person who presents videos for an architecture and interior design studio in Hyderabad, India. The person must not resemble any real or famous person. Facing the camera, friendly and professional, mouth closed and relaxed, eyes to camera, even soft light, simple softly blurred interior background, plenty of space above the head.',
  other: 'A high-quality photograph for an architecture and interior design studio in Hyderabad, India.',
}

/** How the picture is drawn. Photo is the default; the others are for concept and design-story posts. */
export const LOOKS = {
  photo: '',
  render: 'a polished architectural 3D visualisation (high-end V-Ray / Corona style render), crisp and clean',
  sketch: 'a hand-drawn architectural pencil and ink sketch on white paper, confident linework, light shading',
  watercolour: 'an architectural watercolour illustration with soft washes over fine ink lines',
  concept: 'architectural concept art',
} as const

/**
 * The PRDS festival style ("concept" look): the festival's symbol built from architecture. It replaces the kind's
 * photo guide, so every festival poster shares one recognisable studio style.
 */
export const CONCEPT_GUIDE = [
  'An elegant, award-winning architectural concept-art poster illustration for an architecture and interior design studio in Hyderabad, India.',
  'The subject is built from architecture: thin luminous blueprint construction lines, dashed compass arcs and circles, section cuts and elevations.',
  'It mixes two treatments: some elements drawn only as fine architectural line art (plans, outlines), others shown as real, photo-like slices',
  'with true material texture and light. Follow the subject for which element gets which treatment; where it does not say, use line art for',
  'plan symbols and real texture for materials such as teak, stone, brass, jaali, water and foliage. A soft warm glow lights the real parts.',
  'Refined, minimal, layered and balanced like a gallery print; one clear central composition; the background stays plain and even to every edge.',
].join(' ')
export type Look = keyof typeof LOOKS

export interface ImageRequest {
  /** Photo unless the prompt builder chose another look. */
  look: Look
  kind: Kind
  idea: string
  ratio: Ratio
  size: Size
  /** Exact words to show in the image (for greetings); empty for none. */
  text: string
  /** Optional starting photo (base64, no data: prefix). */
  reference: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string } | null
}

const clean = (v: unknown, max: number) => String(v ?? '').replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** Checks what the browser sent. Returns a friendly error message or the cleaned request. */
export function cleanRequest(d: unknown): ImageRequest | string {
  const x = (d ?? {}) as Record<string, unknown>
  const kind = (Object.keys(KINDS) as Kind[]).find((k) => k === x.kind)
  if (!kind) return 'Choose what kind of image to make.'
  const idea = clean(x.idea, 800)
  if (idea.length < 5) return 'Describe the image in a few words.'
  const ratio = RATIOS.find((r) => r === x.ratio)
  if (!ratio) return 'Choose a shape: 1:1, 4:5, 9:16 or 16:9.'
  const size = SIZES.find((s) => s === x.size) ?? '1K'
  const text = clean(x.text, 80)
  let reference: ImageRequest['reference'] = null
  const r = x.reference as { mimeType?: unknown; data?: unknown } | null | undefined
  if (r) {
    const mimeType = r.mimeType === 'image/jpeg' || r.mimeType === 'image/png' || r.mimeType === 'image/webp' ? r.mimeType : null
    const data = String(r.data ?? '').replace(/^data:[^,]+,/, '')
    if (!mimeType || !/^[A-Za-z0-9+/=]+$/.test(data)) return 'The starting photo must be a JPG, PNG or WebP image.'
    if (data.length > 9_000_000) return 'The starting photo must be under about 6 MB.'
    reference = { mimeType, data }
  }
  const look = (Object.keys(LOOKS) as Look[]).find((l) => l === x.look) ?? 'photo'
  return { look, kind, idea, ratio, size, text, reference }
}

/** The full instruction sent to the model. Our own logo is added later in the browser, never by the model. */
export function buildPrompt(r: ImageRequest): string {
  if (r.look === 'concept') {
    return [
      CONCEPT_GUIDE,
      `Subject: ${r.idea}`,
      'Do not include any text, letters, numbers as words, logos, signatures or watermarks.',
      'Avoid: clutter, cartoon style, plastic CGI look, people, faces, religious figures, busy or patterned backgrounds.',
    ].join('\n')
  }
  const drawn = r.look && r.look !== 'photo' ? LOOKS[r.look] : ''
  const lines = [
    KIND_GUIDE[r.kind],
    drawn ? `Draw it as ${drawn}, not as a photograph.` : '',
    `Subject: ${r.idea}`,
    r.reference ? 'Use the attached photo as the starting point: keep its layout and architecture recognisable while applying the request.' : '',
    r.text
      ? `Include this text exactly once, spelled exactly, in clean elegant lettering that suits the image: "${r.text}". No other words.`
      : 'Do not include any text, letters, logos, signatures or watermarks.',
    drawn ? 'High detail, balanced composition with some calm space near one bottom corner for a small logo.' : 'Photorealistic, high detail, balanced composition with some calm space near one bottom corner for a small logo.',
    'Avoid: distorted geometry, extra limbs, warped faces, gibberish signs, cartoon or plastic CGI look.',
  ]
  return lines.filter(Boolean).join('\n')
}

/** Request body for models/{IMAGE_MODEL}:generateContent. */
export function requestBody(r: ImageRequest) {
  const parts: Record<string, unknown>[] = []
  if (r.reference) parts.push({ inlineData: { mimeType: r.reference.mimeType, data: r.reference.data } })
  parts.push({ text: buildPrompt(r) })
  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: r.ratio, imageSize: r.size },
    },
  }
}

export interface Usage {
  promptTokenCount?: number
  candidatesTokenCount?: number
  thoughtsTokenCount?: number
  candidatesTokensDetails?: { modality?: string; tokenCount?: number }[]
}

/** Real cost of one call in rupees, from the token counts Gemini returns. */
export function costInr(u: Usage | undefined): number {
  if (!u) return 0
  const out = u.candidatesTokenCount ?? 0
  const image = (u.candidatesTokensDetails ?? []).filter((d) => d.modality === 'IMAGE').reduce((s, d) => s + (d.tokenCount ?? 0), 0)
  const textOut = Math.max(0, out - image) + (u.thoughtsTokenCount ?? 0)
  const usd = ((u.promptTokenCount ?? 0) * RATES_USD.input + textOut * RATES_USD.text + image * RATES_USD.image) / 1_000_000
  return Math.round(usd * USD_TO_INR * 100) / 100
}

interface Part { text?: string; thought?: boolean; inlineData?: { mimeType?: string; data?: string } }
export interface GenerateResponse {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
  usageMetadata?: Usage
}

/** Picks the final image out of a response, or explains in plain words why there is none. */
export function pickImage(res: GenerateResponse): { mimeType: string; data: string } | { error: string } {
  if (res.promptFeedback?.blockReason) return { error: 'Google declined this request. Try describing it differently.' }
  const c = res.candidates?.[0]
  const img = (c?.content?.parts ?? []).filter((p) => !p.thought && p.inlineData?.data).at(-1)
  if (img?.inlineData?.data) return { mimeType: img.inlineData.mimeType || 'image/png', data: img.inlineData.data }
  const why = c?.finishReason ?? ''
  if (/SAFETY|PROHIBITED|BLOCK|RECITATION/i.test(why)) return { error: 'Google declined to make this image. Try describing it differently.' }
  if (why === 'MAX_TOKENS') return { error: 'Google stopped before the image was finished. Please try again.' }
  return { error: 'Google did not return an image this time. Please try again.' }
}

/** Saved images must live in the studio's Cloudinary account. */
export function cleanSavedUrl(v: unknown): string | null {
  const s = String(v ?? '')
  return /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[\w\-/.,]+$/.test(s) && s.length < 500 ? s : null
}
