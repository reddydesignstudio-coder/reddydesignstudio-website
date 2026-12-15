// Phase 7: social content studio — pure helpers (no network, no database), tested in socialCore.test.ts.

export const PLATFORMS = ['facebook', 'instagram'] as const
export type Platform = (typeof PLATFORMS)[number]
export type PostStatus = 'draft' | 'review' | 'scheduled' | 'publishing' | 'published' | 'failed'

export interface Post {
  title: string
  caption: string
  hashtags: string[]
  platforms: Platform[]
  imageUrl: string
  ratio: string
  scheduledFor: number | null
  status: PostStatus
  results?: Partial<Record<Platform, { id: string; at: number }>>
  /** 'reel' posts a vertical video (Instagram Reel, Facebook Reel); anything else is a photo post. */
  mediaType?: 'image' | 'reel'
  videoUrl?: string
  /** Instagram trial reel: shown to non-followers first. */
  trial?: boolean
  /** Made with AI (images or video): Facebook gets the AI label, captions say "design concept". */
  aiMade?: boolean
}

export const isReel = (p: Pick<Post, 'mediaType'>) => p.mediaType === 'reel'
const CLOUDINARY_VIDEO = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/video\/upload\/[A-Za-z0-9_./,:-]+\.mp4$/

/** Caption plus hashtags, as posted. */
export function fullCaption(p: Pick<Post, 'caption' | 'hashtags'>): string {
  const tags = cleanHashtags(p.hashtags).map((h) => `#${h}`).join(' ')
  return [p.caption.trim(), tags].filter(Boolean).join('\n\n')
}

export function cleanHashtags(v: unknown): string[] {
  const list = Array.isArray(v) ? v : String(v ?? '').split(/[\s,]+/)
  const out: string[] = []
  for (const x of list) {
    const t = String(x).replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 60)
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t)
  }
  return out.slice(0, 30)
}

/** Instagram needs a JPEG; Cloudinary converts on the fly when asked. */
export function jpegUrl(url: string): string {
  return url.replace('/image/upload/', '/image/upload/f_jpg,q_90/').replace('/upload/f_jpg,q_90/f_jpg,q_90/', '/upload/f_jpg,q_90/')
}

const ratioValue = (r: string) => { const [w, h] = r.split(':').map(Number); return w > 0 && h > 0 ? w / h : null }

/** Everything that must be right before a post can be approved. Plain-language problems; empty means ready. */
export function checkPost(p: Post, now: number, publishNow = false): string[] {
  const out: string[] = []
  if (!p.platforms.length) out.push('Choose Facebook, Instagram or both.')
  if (isReel(p)) {
    if (!CLOUDINARY_VIDEO.test(p.videoUrl ?? '')) out.push('The reel video is not ready yet.')
  } else if (!/^https:\/\/res\.cloudinary\.com\//.test(p.imageUrl)) out.push('Choose an image from the library.')
  if (!p.caption.trim()) out.push('Write a caption.')
  const text = fullCaption(p)
  if (p.platforms.includes('instagram')) {
    if (text.length > 2200) out.push('Instagram captions must be under 2,200 characters (including hashtags).')
    const r = ratioValue(p.ratio)
    if (!isReel(p) && r !== null && (r < 0.79 || r > 1.92)) out.push('Instagram feed posts must be between 4:5 (tall) and 1.91:1 (wide). Use a 4:5 or 1:1 image.')
  }
  if (text.length > 60000) out.push('The caption is too long.')
  if (!publishNow) {
    if (!p.scheduledFor) out.push('Choose a date and time, or publish now.')
    else if (p.scheduledFor < now - 60_000) out.push('The scheduled time has passed. Choose a new time, or publish now.')
  }
  return out
}

/** Which platforms still need publishing (a retry after a partial failure skips those that worked). */
export function remaining(p: Post): Platform[] {
  return p.platforms.filter((x) => !p.results?.[x]?.id)
}

/* ---------- Caption writing (Claude) ---------- */

export const CAPTION_SYSTEM = `You write social media captions for Prashanth Reddy Design Studio (PRDS), an architecture, interior design, landscape and turnkey construction studio in Hyderabad, India. Tagline: "YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!"
Voice: warm, confident, specific and never pushy. Plain English that Hyderabad homeowners enjoy reading. One or two tasteful emoji at most.
Rules: describe only what you are told about the image; never invent awards, prices, client names, locations or figures. End with a gentle call to action (for example: "Planning your home? DM us or call +91 88860 23222."). For a festival, write a greeting, not a sales pitch, and sign off "from all of us" without naming the studio.
Hashtags: 10 to 15, without the # sign, in this mix: 3 to 5 Hyderabad area tags (use the area named in the details, such as Kokapet, Gachibowli, Jubilee Hills or Financial District, plus city tags like HyderabadHomes and HyderabadInteriors); 5 to 8 tags for the room, style or service shown (for example LivingRoomDesign, VillaInteriors, ElevationDesign); and prashanthreddydesignstudio last. No generic tags like love, instagood or photooftheday.`

export const CAPTION_SCHEMA = {
  type: 'object',
  properties: {
    caption: { type: 'string', description: 'The caption, 40 to 120 words, without hashtags.' },
    hashtags: { type: 'array', items: { type: 'string' } },
  },
  required: ['caption', 'hashtags'],
  additionalProperties: false,
} as const

export function captionPrompt(d: { about: string; kind: string; platforms: string[]; festival?: string }): string {
  return [
    `Image type: ${d.kind}`,
    d.festival ? `Occasion: ${d.festival}` : '',
    `What the image shows: ${d.about}`,
    `Platforms: ${d.platforms.join(' and ') || 'Instagram and Facebook'}`,
  ].filter(Boolean).join('\n')
}

export function cleanCaption(v: unknown): { caption: string; hashtags: string[] } | null {
  const x = (v ?? {}) as { caption?: unknown; hashtags?: unknown }
  const caption = String(x.caption ?? '').trim().slice(0, 2000)
  if (!caption) return null
  return { caption, hashtags: cleanHashtags(x.hashtags).slice(0, 15) }
}

/* ---------- Reels (Instagram Reels and Facebook Reels) ---------- */

/** Instagram REELS container. A trial reel goes to non-followers first and is shared with followers automatically
 *  if it does well (graduation_strategy SS_PERFORMANCE). */
export function igReelParams(p: Pick<Post, 'videoUrl' | 'trial'>, caption: string): Record<string, unknown> {
  return {
    media_type: 'REELS', video_url: p.videoUrl, caption, share_to_feed: 'true',
    ...(p.trial ? { trial_params: { graduation_strategy: 'SS_PERFORMANCE' } } : {}),
  }
}

/** Facebook Reels "finish" step: publish now, with Meta's AI label when the video was made with AI. */
export function fbReelFinishParams(videoId: string, p: Pick<Post, 'aiMade'>, caption: string): Record<string, unknown> {
  return { video_id: videoId, upload_phase: 'finish', video_state: 'PUBLISHED', description: caption, ...(p.aiMade ? { is_ai_generated: 'true' } : {}) }
}

/** Reads Facebook's upload status: 'done', 'failed' or 'waiting'. */
export function fbUploadState(v: unknown): 'done' | 'failed' | 'waiting' {
  const st = (v ?? {}) as { status?: { video_status?: string; uploading_phase?: { status?: string } } }
  const up = st.status?.uploading_phase?.status
  if (st.status?.video_status === 'error' || up === 'error') return 'failed'
  return up === 'complete' ? 'done' : 'waiting'
}
