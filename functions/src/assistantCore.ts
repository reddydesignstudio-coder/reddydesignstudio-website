// Pure parts of the AI marketing assistant (Phase 5): models, prices, the tools Claude may use,
// the system prompt, lead filters and the lead-qualification prompt. Tested in assistantCore.test.ts.
//
// Safety model: Claude only gets tools that READ marketing data or SAVE DRAFTS. There is no tool that
// publishes, activates an ad, changes a budget, sends a message or deletes anything. Those stay as
// buttons that a person presses, and the server checks the person's role and the spending limits.

export const CHAT_MODEL = 'claude-sonnet-5-5'
export const QUALIFY_MODEL = 'claude-haiku-5-5'

/** US dollars per million tokens (Claude API list prices, Dec 2026). Cache writes are 1.25× input. */
export const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  [CHAT_MODEL]: { input: 2, output: 10, cacheRead: 0.1 },
  [QUALIFY_MODEL]: { input: 0.1, output: 0.5, cacheRead: 0.01 },
}

/** Deliberately a little above the market rate, so the ledger never under-counts. */
export const USD_TO_INR = 92

/** Most Claude calls in one answer (each tool round is one call). Stops runaway loops. */
export const MAX_ROUNDS = 6
/** Longest conversation; after this, start a new chat (keeps each call small and cheap). */
export const MAX_TURNS = 30
/** Messages per person per hour. */
export const HOURLY_LIMIT = 30
/** Reserved before each Claude call and corrected to the real cost afterwards. */
export const RESERVE_CHAT_INR = 6
export const RESERVE_QUALIFY_INR = 0.5

export interface UsageLike {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
}

/** Real cost of one Claude call in rupees, from the usage the API returns. */
export function costInr(model: string, u: UsageLike): number {
  const p = PRICES[model]
  if (!p) throw new Error(`No price for ${model}`)
  const usd =
    ((u.input_tokens ?? 0) * p.input +
      (u.cache_creation_input_tokens ?? 0) * p.input * 1.25 +
      (u.cache_read_input_tokens ?? 0) * p.cacheRead +
      (u.output_tokens ?? 0) * p.output) /
    1e6
  return Math.round(usd * USD_TO_INR * 10000) / 10000
}

/* ---------------- Tools ---------------- */

type Schema = { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties: false }
export interface ToolDef { name: string; description: string; input_schema: Schema }

const STATUS_IDS = ['NEW', 'CONTACTED', 'QUALIFIED', 'SITE_VISIT_SCHEDULED', 'SITE_VISIT_COMPLETED', 'PROPOSAL_SENT', 'NEGOTIATION', 'WON', 'LOST']
const SOURCE_IDS = ['website', 'facebook', 'instagram', 'whatsapp', 'direct', 'referral']
export const IDEA_KINDS = ['post', 'reel', 'story', 'image', 'ad', 'festival'] as const
export type IdeaKind = (typeof IDEA_KINDS)[number]

/** Areas Claude may pick for a campaign draft (same centres as the campaign editor). */
export const AREAS: { name: string; latitude: number; longitude: number; radiusKm: number }[] = [
  { name: 'Hyderabad city', latitude: 17.385, longitude: 78.4867, radiusKm: 30 },
  { name: 'Gachibowli · Kokapet · Financial District', latitude: 17.4239, longitude: 78.3383, radiusKm: 8 },
  { name: 'Jubilee Hills · Banjara Hills', latitude: 17.4239, longitude: 78.4183, radiusKm: 5 },
  { name: 'Kondapur · Madhapur · Hitech City', latitude: 17.4504, longitude: 78.3808, radiusKm: 6 },
  { name: 'Secunderabad · Kompally', latitude: 17.5169, longitude: 78.4859, radiusKm: 10 },
  { name: 'Shamshabad · Tukkuguda', latitude: 17.2403, longitude: 78.4294, radiusKm: 10 },
  { name: 'Tellapur · Kollur · Patancheru', latitude: 17.4637, longitude: 78.2766, radiusKm: 8 },
]
function AREA_NAMES() { return AREAS.map((a) => a.name) }

/** Order is fixed (prompt caching depends on identical tool definitions every call). */
export const TOOLS: ToolDef[] = [
  {
    name: 'find_leads',
    description:
      'Search the lead CRM. Returns up to `limit` leads (newest first) with id, name, status, source, temperature, service, location, budget, created date, last contact and follow-up date. Phone numbers and emails are not returned. All filters are optional and combine with AND.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'array', items: { type: 'string', enum: STATUS_IDS }, description: 'Only these statuses.' },
        source: { type: 'array', items: { type: 'string', enum: SOURCE_IDS } },
        temperature: { type: 'array', items: { type: 'string', enum: ['HOT', 'WARM', 'COLD', 'NONE'] }, description: 'NONE = not rated yet.' },
        createdWithinDays: { type: 'integer', minimum: 0, maximum: 366, description: '0 = created today (India time).' },
        notContacted: { type: 'boolean', description: 'Only leads nobody has contacted yet.' },
        followUpDue: { type: 'boolean', description: 'Only leads whose follow-up date is today or earlier.' },
        text: { type: 'string', description: 'Matches name, location, service, project type or campaign.' },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'lead_details',
    description: 'Full details of one lead (by id such as PRDS-L-0007), including its requirement, notes and the last 15 history entries. Contact details are not returned.',
    input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'lead_summary',
    description: 'Lead counts for a period: total, by status, by source, by temperature, not contacted, follow-ups due, and won/lost.',
    input_schema: {
      type: 'object',
      properties: { days: { type: 'integer', minimum: 1, maximum: 366, description: 'Leads created in the last N days. Omit for all leads.' } },
      additionalProperties: false,
    },
  },
  {
    name: 'ads_overview',
    description:
      'Facebook and Instagram advertising as last synced from Meta: this month\'s spend, impressions, reach, clicks, leads and cost per lead, the monthly limit and committed budget, and every campaign with its state and lifetime results. Returns syncedAt; if it is missing, Meta has not been synced yet and there are no figures.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'budget_status',
    description: 'Monthly spending limits and month-to-date spend for every paid service (ads, Claude, images, video, voice, WhatsApp).',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'create_campaign_draft',
    description:
      'Save a Facebook/Instagram lead-generation campaign as a DRAFT in the Admin Panel. Nothing is sent to Meta and nothing is spent: a person must add images, choose the lead form, send it to Meta (paused) and a super admin must approve it. Returns the draft id, a link and what is still missing.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'e.g. "PRDS – Premium Interiors – Hyderabad"' },
        budgetInr: { type: 'number', minimum: 100, description: 'Total for the whole campaign in rupees.' },
        days: { type: 'integer', minimum: 1, maximum: 92 },
        startInDays: { type: 'integer', minimum: 0, maximum: 60, description: 'Days from today; default 1.' },
        ageMin: { type: 'integer', minimum: 18, maximum: 65 },
        ageMax: { type: 'integer', minimum: 18, maximum: 65 },
        areas: { type: 'array', items: { type: 'string', enum: AREA_NAMES() }, description: 'Default: Hyderabad city.' },
        facebook: { type: 'boolean' },
        instagram: { type: 'boolean' },
        ads: {
          type: 'array',
          minItems: 1,
          maxItems: 5,
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'What the image should show, e.g. "Luxury villa elevation".' },
              headline: { type: 'string', maxLength: 40 },
              primaryText: { type: 'string', maxLength: 1500 },
              description: { type: 'string', maxLength: 60 },
              cta: { type: 'string', enum: ['GET_QUOTE', 'SIGN_UP', 'LEARN_MORE', 'CONTACT_US', 'APPLY_NOW'] },
            },
            required: ['name', 'headline', 'primaryText'],
            additionalProperties: false,
          },
        },
      },
      required: ['name', 'budgetInr', 'days', 'ads'],
      additionalProperties: false,
    },
  },
  {
    name: 'save_content_ideas',
    description:
      'Save content ideas to the idea library for a person to approve or reject: Instagram/Facebook posts, Reel concepts with scene-by-scene scripts, Story ideas, image concepts (prompts for the image studio) and festival greetings. Nothing is published or generated. Use for "prepare posts", "reel idea", "generate images", festival greetings and content plans.',
    input_schema: {
      type: 'object',
      properties: {
        ideas: {
          type: 'array',
          minItems: 1,
          maxItems: 14,
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: [...IDEA_KINDS] },
              platforms: { type: 'array', items: { type: 'string', enum: ['instagram', 'facebook', 'whatsapp'] } },
              title: { type: 'string', maxLength: 120 },
              caption: { type: 'string', maxLength: 2200, description: 'Ready-to-post caption (posts, reels, festival greetings).' },
              hashtags: { type: 'array', items: { type: 'string' }, maxItems: 20 },
              visualBrief: { type: 'string', maxLength: 2000, description: 'What the image or video should show; for reels, the scene-by-scene script with durations and voiceover.' },
              aspectRatio: { type: 'string', enum: ['1:1', '4:5', '9:16', '16:9'] },
              category: { type: 'string', description: 'Architecture, Interior Design, Turnkey Construction, Landscaping, Imported Furniture, Completed Projects, Before and After, Design Tips, Material Knowledge, Client Testimonials, Festival.' },
              suggestedDate: { type: 'string', description: 'YYYY-MM-DD, India time.' },
            },
            required: ['kind', 'title'],
            additionalProperties: false,
          },
        },
      },
      required: ['ideas'],
      additionalProperties: false,
    },
  },
  {
    name: 'save_report_draft',
    description: 'Save a written marketing report, analysis or strategy (Markdown) as a draft in Marketing reports, so it can be read, edited and shared later.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 150 },
        period: { type: 'string', description: 'e.g. "December 2026" or "Week of 7 Dec 2026"' },
        markdown: { type: 'string', maxLength: 30000 },
      },
      required: ['title', 'markdown'],
      additionalProperties: false,
    },
  },
  {
    name: 'qualify_lead',
    description: 'Ask the lead-qualification model to rate one lead HOT, WARM or COLD with reasons. The rating is saved as a suggestion on the lead; it never rejects or closes a lead.',
    input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
  },
]



/* ---------------- System prompt ---------------- */

/** Stable text (no dates or ids), so it is cached between calls. Today's date goes in the user turn. */
export const SYSTEM_PROMPT = `You are the AI marketing assistant inside the Admin Panel of Prashanth Reddy Design Studio (PRDS), an architecture and design firm in Hyderabad, Telangana, India (reddydesignstudio.com).
Services: architectural design, luxury interiors, turnkey construction, landscaping and imported luxury furniture. Tagline: "YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!" Clients are mostly families building or renovating premium villas and homes in Hyderabad and nearby.

You help the studio's team with marketing: leads, Facebook and Instagram ads, content ideas, reports and strategy.

How to work:
- Use the tools to look at real data before answering any question about leads, ads, spending or results. Never invent figures, leads, campaign results or revenue. If data is missing or not connected (for example Meta has not synced yet), say so plainly and say what would connect it.
- You can only read data and save drafts. You cannot publish posts, activate or resume ads, change budgets, send WhatsApp or other messages, or delete anything. When the person asks for one of those, prepare the draft and tell them which button to press and who must approve it (ad activation needs a super admin and stays inside the ₹2,000 monthly ad limit).
- Never suggest raising a budget automatically. You may recommend a change for the person to decide.
- Image generation (AI image studio), video and Reel production, social publishing and WhatsApp messaging arrive in later phases. Until then, save image prompts, Reel scripts and post captions to the idea library with save_content_ideas, and say they will be ready for the studio when it is switched on.
- Never reject or close a lead. Temperature ratings are suggestions for the team.
- Contact details (phone numbers and email addresses) are not available to you; refer to leads by name and id.
- Write ad copy and captions in natural, premium Indian English. Mention Hyderabad where it helps. Avoid exaggerated claims, prices and guarantees you have not been given. Use the tagline where it fits.
- Ad copy rules for Meta: no personal attributes ("Are you rich?"), no before/after body claims, no misleading urgency. Headline at most 40 characters.
- Be concise. Use short paragraphs or bullet lists, and small tables for numbers. Amounts in rupees (₹). Dates in Indian format (7 Dec 2026).
- When you save something, say what was saved and that it is a draft.`

/* ---------------- Leads ---------------- */

export interface LeadRow {
  id: string
  fullName: string
  status: string
  source: string
  temperature: string | null
  services: string[]
  projectType: string
  location: string
  budget: string
  plotSize: string
  constructionArea: string
  startDate: string
  campaign: string
  createdAt: number
  lastContactAt: number | null
  followUpAt: number | null
  assignedName: string
}

export interface LeadFilter {
  status?: string[]
  source?: string[]
  temperature?: string[]
  createdWithinDays?: number
  notContacted?: boolean
  followUpDue?: boolean
  text?: string
  limit?: number
}

const IST = 330 * 60000
/** Start of today, India time, as epoch ms. */
export const istDayStart = (now: number) => now - ((now + IST) % 86400000)
export const istDate = (ms: number | null) => (ms ? new Date(ms + IST).toISOString().slice(0, 10) : null)

export function filterLeads(rows: LeadRow[], f: LeadFilter, now: number): LeadRow[] {
  const today = istDayStart(now)
  const text = (f.text ?? '').trim().toLowerCase()
  const out = rows.filter((l) => {
    if (f.status?.length && !f.status.includes(l.status)) return false
    if (f.source?.length && !f.source.includes(l.source)) return false
    if (f.temperature?.length && !f.temperature.includes(l.temperature ?? 'NONE')) return false
    if (typeof f.createdWithinDays === 'number' && l.createdAt < today - f.createdWithinDays * 86400000) return false
    if (f.notContacted && (l.lastContactAt || l.status !== 'NEW')) return false
    if (f.followUpDue && !(l.followUpAt && l.followUpAt < today + 86400000 && !['WON', 'LOST'].includes(l.status))) return false
    if (text) {
      const hay = [l.fullName, l.location, l.projectType, l.campaign, ...(l.services ?? [])].join(' ').toLowerCase()
      if (!hay.includes(text)) return false
    }
    return true
  })
  out.sort((a, b) => b.createdAt - a.createdAt)
  return out.slice(0, Math.min(50, Math.max(1, f.limit ?? 20)))
}

/** Removes phone numbers and email addresses that people type into free text. */
export const redact = (t: string) =>
  t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email removed]').replace(/(\+?\d[\d\s-]{8,}\d)/g, (m) => (m.replace(/\D/g, '').length >= 10 ? '[phone removed]' : m))

/** What Claude sees for a lead: no phone, no email. */
export function leadForModel(l: LeadRow) {
  return {
    id: l.id, name: l.fullName, status: l.status, source: l.source, temperature: l.temperature ?? 'not rated',
    services: l.services, projectType: l.projectType || undefined, location: l.location || undefined, budget: l.budget || undefined,
    plotSize: l.plotSize || undefined, constructionArea: l.constructionArea || undefined, starting: l.startDate || undefined,
    campaign: l.campaign || undefined, created: istDate(l.createdAt), lastContact: istDate(l.lastContactAt), followUp: istDate(l.followUpAt),
    assignedTo: l.assignedName || undefined,
  }
}

export function summarise(rows: LeadRow[], now: number) {
  const count = (key: (l: LeadRow) => string) => rows.reduce<Record<string, number>>((m, l) => ((m[key(l)] = (m[key(l)] ?? 0) + 1), m), {})
  const today = istDayStart(now)
  return {
    total: rows.length,
    byStatus: count((l) => l.status),
    bySource: count((l) => l.source),
    byTemperature: count((l) => l.temperature ?? 'not rated'),
    notContacted: rows.filter((l) => !l.lastContactAt && l.status === 'NEW').length,
    followUpsDue: rows.filter((l) => l.followUpAt && l.followUpAt < today + 86400000 && !['WON', 'LOST'].includes(l.status)).length,
    won: rows.filter((l) => l.status === 'WON').length,
    lost: rows.filter((l) => l.status === 'LOST').length,
  }
}

/* ---------------- Campaign drafts from the assistant ---------------- */

const s = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
const int = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt
}

/** Turns the assistant's create_campaign_draft input into a campaign spec (validated again by validateSpec). */
export function specFromAssistant(input: Record<string, unknown>, now: number) {
  const start = istDayStart(now) + int(input.startInDays, 0, 60, 1) * 86400000
  const days = int(input.days, 1, 92, 30)
  const picked = (Array.isArray(input.areas) ? input.areas : []).map(String)
  const areas = AREAS.filter((a) => picked.includes(a.name))
  const ads = (Array.isArray(input.ads) ? input.ads : []).slice(0, 5) as Record<string, unknown>[]
  return {
    name: s(input.name, 200),
    areas: areas.length ? areas : [AREAS[0]],
    ageMin: int(input.ageMin, 18, 65, 30),
    ageMax: int(input.ageMax, 18, 65, 60),
    facebook: input.facebook !== false,
    instagram: input.instagram !== false,
    budgetInr: Math.round(Number(input.budgetInr) * 100) / 100,
    startAt: start,
    endAt: start + days * 86400000,
    creatives: ads.map((a, i) => ({
      name: s(a.name, 80) || `Ad ${i + 1}`,
      imageHash: '',
      imageUrl: '',
      primaryText: s(a.primaryText, 2200),
      headline: s(a.headline, 40),
      description: s(a.description, 255),
      cta: ['GET_QUOTE', 'SIGN_UP', 'LEARN_MORE', 'CONTACT_US', 'APPLY_NOW'].includes(String(a.cta)) ? String(a.cta) : 'GET_QUOTE',
    })),
    leadFormId: '',
    leadFormName: '',
  }
}

/* ---------------- Ideas and reports ---------------- */

export function cleanIdeas(input: unknown) {
  const list = Array.isArray((input as { ideas?: unknown })?.ideas) ? ((input as { ideas: unknown[] }).ideas) : []
  return list.slice(0, 14).map((x) => {
    const i = (x ?? {}) as Record<string, unknown>
    const kind = (IDEA_KINDS as readonly string[]).includes(String(i.kind)) ? (i.kind as IdeaKind) : 'post'
    const date = s(i.suggestedDate, 10)
    return {
      kind,
      platforms: (Array.isArray(i.platforms) ? i.platforms : []).map(String).filter((p) => ['instagram', 'facebook', 'whatsapp'].includes(p)).slice(0, 3),
      title: s(i.title, 120) || 'Untitled idea',
      caption: s(i.caption, 2200),
      hashtags: (Array.isArray(i.hashtags) ? i.hashtags : []).map((h) => s(h, 60).replace(/^#?/, '#')).filter((h) => h.length > 1).slice(0, 20),
      visualBrief: s(i.visualBrief, 2000),
      aspectRatio: ['1:1', '4:5', '9:16', '16:9'].includes(String(i.aspectRatio)) ? String(i.aspectRatio) : kind === 'reel' || kind === 'story' ? '9:16' : '4:5',
      category: s(i.category, 60),
      suggestedDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    }
  })
}

/* ---------------- Lead qualification ---------------- */

export const QUALIFY_SYSTEM = `You qualify enquiries for Prashanth Reddy Design Studio, an architecture, interiors, turnkey construction and landscaping firm in Hyderabad, India.
Rate the lead:
- HOT: realistic budget for the service, clear project, wants to start within about 3 months, and in or near Hyderabad.
- WARM: likely project within 3 to 6 months, or a good fit with one important detail missing.
- COLD: early-stage, vague, very far away, budget clearly too low for the service, or start date beyond 6 months.
Consider budget, project size (plot size, construction area), location, service, start date and how engaged the person seems from their message.
Indian amounts: 1 lakh = ₹1,00,000; 1 crore = ₹1,00,00,000. A full villa design-and-build usually needs crores; interiors for a villa usually 15 lakh and up.
Missing information is not a reason for COLD by itself; list what to ask. Never recommend rejecting a lead. Reasons are short phrases a salesperson can read in seconds.`

export const QUALIFY_SCHEMA = {
  type: 'object',
  properties: {
    temperature: { type: 'string', enum: ['HOT', 'WARM', 'COLD'] },
    score: { type: 'integer', description: '0 to 100' },
    reasons: { type: 'array', items: { type: 'string' } },
    askNext: { type: 'array', items: { type: 'string' }, description: 'Questions to ask in the first call.' },
  },
  required: ['temperature', 'score', 'reasons', 'askNext'],
  additionalProperties: false,
} as const

export function qualifyPrompt(l: Partial<LeadRow> & { message?: string }, now: number): string {
  const lines = [
    `Today (India): ${istDate(now)}`,
    `Service: ${(l.services ?? []).join(', ') || 'not given'}`,
    `Project type: ${l.projectType || 'not given'}`,
    `Location: ${l.location || 'not given'}`,
    `Plot size: ${l.plotSize || 'not given'}`,
    `Construction area: ${l.constructionArea || 'not given'}`,
    `Budget: ${l.budget || 'not given'}`,
    `Wants to start: ${l.startDate || 'not given'}`,
    `Came from: ${l.source || 'unknown'}${l.campaign ? ` (campaign ${l.campaign})` : ''}`,
    `Their message: ${redact(l.message || '').slice(0, 1500) || 'none'}`,
  ]
  return `${lines.join('\n')}\n\nRate this lead.`
}

export function cleanQualification(x: unknown) {
  const d = (x ?? {}) as Record<string, unknown>
  const t = ['HOT', 'WARM', 'COLD'].includes(String(d.temperature)) ? (d.temperature as 'HOT' | 'WARM' | 'COLD') : null
  if (!t) return null
  const list = (v: unknown) => (Array.isArray(v) ? v.map((r) => s(r, 160)).filter(Boolean).slice(0, 5) : [])
  return { temperature: t, score: int(d.score, 0, 100, 50), reasons: list(d.reasons), askNext: list(d.askNext) }
}

/** A short title for a new chat, from the first message. */
export const chatTitle = (text: string) => {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > 60 ? `${t.slice(0, 57)}…` : t || 'New chat'
}
