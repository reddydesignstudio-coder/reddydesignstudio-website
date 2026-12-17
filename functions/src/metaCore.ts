// Pure helpers for Meta (Facebook and Instagram) ads: validation, the exact API payloads, budget maths
// and turning a Meta lead into a CRM lead. No network or database here, so all of it is unit tested.
import { emailKey, phoneKey, type LeadSource } from './leadsCore.js'

/** Marketing API version. v27.0 was released 4 Nov 2026; check docs/MARKETING-SETUP.md before changing. */
export const GRAPH_VERSION = 'v27.0'

export const CTAS = ['GET_QUOTE', 'SIGN_UP', 'LEARN_MORE', 'CONTACT_US', 'APPLY_NOW'] as const
export type Cta = (typeof CTAS)[number]

/** Where a tap on the ad takes people: Meta's Instant Form, or a WhatsApp chat with the studio's number linked to the Page. */
export const DESTINATIONS = ['form', 'whatsapp'] as const
export type Destination = (typeof DESTINATIONS)[number]

export const WA_DEFAULT_GREETING = 'Hi! Thanks for contacting Prashanth Reddy Design Studio. Tell us your plot size and area, and our architect will reply soon.'
export const WA_DEFAULT_PREFILL = "Hi, I'd like to discuss my house plan"

export interface AreaSpec {
  name: string
  latitude: number
  longitude: number
  radiusKm: number
}

/** Countries the studio may target as a whole (for NRIs: Indians living abroad). ISO codes Meta uses. */
export const COUNTRIES = ['US', 'CA', 'GB', 'AE', 'SA', 'QA', 'KW', 'OM', 'BH', 'AU', 'NZ', 'SG', 'MY', 'DE', 'IE', 'NL'] as const
export type Country = (typeof COUNTRIES)[number]
export const TARGET_KINDS = ['behaviors', 'interests', 'locales'] as const
export type TargetKind = (typeof TARGET_KINDS)[number]

/** A Meta targeting option picked from Meta's own search (a behaviour such as "Lived in India", an interest, or a language). */
export interface TargetSpec {
  kind: TargetKind
  id: string
  name: string
}

export interface CreativeSpec {
  name: string
  imageHash: string
  imageUrl: string
  /** A video already uploaded to the ad account (from a Cloudinary reel link). The image is then its cover. */
  videoId: string
  videoUrl: string
  primaryText: string
  headline: string
  description: string
  cta: Cta
}

export interface CampaignSpec {
  name: string
  /** 'areas' = circles around places in Hyderabad (default); 'countries' = whole countries (NRI campaigns). */
  geo: 'areas' | 'countries'
  areas: AreaSpec[]
  countries: Country[]
  /** Extra filters. Within a kind any one matches; across behaviours and interests people must match both. */
  targets: TargetSpec[]
  ageMin: number
  ageMax: number
  facebook: boolean
  instagram: boolean
  /** Total for the whole campaign, in rupees. Meta never spends more than this. */
  budgetInr: number
  startAt: number
  endAt: number
  creatives: CreativeSpec[]
  destination: Destination
  leadFormId: string
  leadFormName: string
  /** WhatsApp only: the studio's greeting, and the message typed into the person's chat box for them. */
  waGreeting: string
  waPrefill: string
}

export interface MetaIds {
  adAccountId: string
  pageId: string
  instagramUserId: string
}

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.NaN)

/** Cleans a campaign from the browser and lists every problem in plain words. Nothing reaches Meta unless this passes. */
export function validateSpec(input: unknown, now = Date.now()): { spec: CampaignSpec; problems: string[] } {
  const d = (input ?? {}) as Record<string, unknown>
  const problems: string[] = []
  const areas = (Array.isArray(d.areas) ? d.areas : []).slice(0, 10).map((a) => {
    const x = (a ?? {}) as Record<string, unknown>
    return { name: str(x.name, 80), latitude: num(x.latitude), longitude: num(x.longitude), radiusKm: Math.round(num(x.radiusKm)) }
  })
  const creatives = (Array.isArray(d.creatives) ? d.creatives : []).slice(0, 5).map((c, i) => {
    const x = (c ?? {}) as Record<string, unknown>
    return {
      name: str(x.name, 80) || `Creative ${i + 1}`,
      imageHash: str(x.imageHash, 100),
      imageUrl: str(x.imageUrl, 1000),
      videoId: /^\d{5,25}$/.test(str(x.videoId, 30)) ? str(x.videoId, 30) : '',
      videoUrl: str(x.videoUrl, 1000),
      primaryText: str(x.primaryText, 2200),
      headline: str(x.headline, 255),
      description: str(x.description, 255),
      cta: (CTAS as readonly string[]).includes(String(x.cta)) ? (x.cta as Cta) : 'GET_QUOTE',
    }
  })
  const geo = d.geo === 'countries' ? 'countries' : 'areas'
  const countries = [...new Set((Array.isArray(d.countries) ? d.countries : []).map((c) => String(c).toUpperCase()))]
    .filter((c): c is Country => (COUNTRIES as readonly string[]).includes(c))
  const targets: TargetSpec[] = []
  for (const t of (Array.isArray(d.targets) ? d.targets : []).slice(0, 30)) {
    const x = (t ?? {}) as Record<string, unknown>
    const kind = String(x.kind) as TargetKind
    const id = str(x.id, 30)
    if (!(TARGET_KINDS as readonly string[]).includes(kind) || !/^\d{1,25}$/.test(id) || targets.some((y) => y.kind === kind && y.id === id)) continue
    targets.push({ kind, id, name: str(x.name, 120) || id })
  }
  const spec: CampaignSpec = {
    name: str(d.name, 200),
    geo,
    areas: geo === 'areas' ? areas : [],
    countries: geo === 'countries' ? countries : [],
    targets,
    ageMin: Math.round(num(d.ageMin)),
    ageMax: Math.round(num(d.ageMax)),
    facebook: d.facebook !== false,
    instagram: d.instagram !== false,
    budgetInr: Math.round(num(d.budgetInr) * 100) / 100,
    startAt: Math.round(num(d.startAt)),
    endAt: Math.round(num(d.endAt)),
    creatives,
    destination: d.destination === 'whatsapp' ? 'whatsapp' : 'form',
    leadFormId: str(d.leadFormId, 40),
    leadFormName: str(d.leadFormName, 200),
    waGreeting: str(d.waGreeting, 300) || WA_DEFAULT_GREETING,
    waPrefill: str(d.waPrefill, 200) || WA_DEFAULT_PREFILL,
  }
  if (!spec.name) problems.push('Give the campaign a name.')
  if (geo === 'countries') { if (!spec.countries.length) problems.push('Choose at least one country to show the ads in.') }
  else if (!areas.length) problems.push('Choose at least one area to show the ads in.')
  for (const a of spec.areas) {
    if (!(a.latitude >= -90 && a.latitude <= 90 && a.longitude >= -180 && a.longitude <= 180)) problems.push(`"${a.name || 'An area'}" has no valid map position.`)
    if (!(a.radiusKm >= 1 && a.radiusKm <= 80)) problems.push(`"${a.name || 'An area'}" needs a radius between 1 and 80 km.`)
  }
  if (!(spec.ageMin >= 18 && spec.ageMin <= 65)) problems.push('The youngest age must be between 18 and 65.')
  if (!(spec.ageMax >= spec.ageMin && spec.ageMax <= 65)) problems.push('The oldest age must be between the youngest age and 65.')
  if (!spec.facebook && !spec.instagram) problems.push('Show the ads on Facebook, Instagram or both.')
  if (!(spec.budgetInr >= 100)) problems.push('The campaign budget must be at least ₹100.')
  if (!(spec.startAt > 0 && spec.endAt > spec.startAt)) problems.push('Choose a start date and an end date after it.')
  else {
    if (spec.endAt < now + 3600000) problems.push('The end date has already passed.')
    if (spec.endAt - spec.startAt < 86400000) problems.push('Run the campaign for at least one day.')
    if (spec.endAt - spec.startAt > 92 * 86400000) problems.push('Run the campaign for at most three months at a time.')
  }
  if (!creatives.length) problems.push('Add at least one ad (image and text).')
  creatives.forEach((c, i) => {
    const n = `Ad ${i + 1}`
    if (c.videoId ? !c.imageHash && !/^https:\/\//.test(c.imageUrl) : !c.imageHash) problems.push(c.videoId ? `${n} needs a cover picture for its video.` : `${n} needs an image or video uploaded to Meta.`)
    if (!c.primaryText) problems.push(`${n} needs its main text.`)
    if (!c.headline) problems.push(`${n} needs a headline.`)
  })
  if (spec.destination === 'form' && !/^\d{5,25}$/.test(spec.leadFormId)) problems.push('Choose the lead form people fill in.')
  return { spec, problems }
}

/** Rupees to Meta's budget units (the smallest unit of the account currency: paise for INR). */
export const toMinor = (inr: number) => String(Math.round(inr * 100))
export const fromMinor = (v: unknown) => (Number(v) || 0) / 100

/** Campaign: Leads objective for forms, Engagement (conversations) for WhatsApp chats. Always created paused. */
export function campaignPayload(spec: CampaignSpec) {
  return {
    name: spec.name,
    objective: spec.destination === 'whatsapp' ? 'OUTCOME_ENGAGEMENT' : 'OUTCOME_LEADS',
    buying_type: 'AUCTION',
    special_ad_categories: [],
    is_adset_budget_sharing_enabled: false,
    status: 'PAUSED',
  }
}

/** Ad set: who sees the ads, where, for how long and the total budget. Always paused. */
export function adSetPayload(spec: CampaignSpec, campaignId: string, ids: MetaIds) {
  const platforms = [spec.facebook && 'facebook', spec.instagram && 'instagram'].filter(Boolean) as string[]
  return {
    name: `${spec.name} · ad set`,
    campaign_id: campaignId,
    lifetime_budget: toMinor(spec.budgetInr),
    start_time: new Date(spec.startAt).toISOString(),
    end_time: new Date(spec.endAt).toISOString(),
    billing_event: 'IMPRESSIONS',
    optimization_goal: spec.destination === 'whatsapp' ? 'CONVERSATIONS' : 'LEAD_GENERATION',
    bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
    // WhatsApp ads open a chat with the number linked to the Facebook Page.
    destination_type: spec.destination === 'whatsapp' ? 'WHATSAPP' : 'ON_AD',
    promoted_object: { page_id: ids.pageId },
    targeting: {
      age_min: spec.ageMin,
      age_max: spec.ageMax,
      ...targetingPart(spec),
      publisher_platforms: platforms,
      // Keep the chosen ages and areas exactly as set (Advantage+ audience would widen them).
      targeting_automation: { advantage_audience: 0 },
    },
    status: 'PAUSED',
  }
}

/** Where and whom: places, plus any behaviours, interests and languages picked from Meta's search. */
export function targetingPart(spec: Pick<CampaignSpec, 'geo' | 'areas' | 'countries' | 'targets'>) {
  const geo_locations = spec.geo === 'countries'
    // People who live there (not travellers passing through).
    ? { countries: spec.countries, location_types: ['home'] }
    : {
        custom_locations: spec.areas.map((a) => ({ latitude: a.latitude, longitude: a.longitude, radius: a.radiusKm, distance_unit: 'kilometer' })),
        location_types: ['home', 'recent'],
      }
  const pick = (k: TargetKind) => spec.targets.filter((t) => t.kind === k)
  const flexible_spec = (['behaviors', 'interests'] as const)
    .map((k) => pick(k))
    .filter((list) => list.length)
    .map((list) => ({ [list[0].kind]: list.map((t) => ({ id: t.id, name: t.name })) }))
  const locales = pick('locales').map((t) => Number(t.id))
  return {
    geo_locations,
    ...(flexible_spec.length ? { flexible_spec } : {}),
    ...(locales.length ? { locales } : {}),
  }
}

/** The WhatsApp greeting and the pre-filled first message (Meta's "welcome message" format, sent as a JSON string). */
export function welcomeMessage(spec: CampaignSpec): string {
  return JSON.stringify({
    type: 'VISUAL_EDITOR',
    version: 2,
    landing_screen_type: 'welcome_message',
    media_type: 'text',
    text_format: {
      customer_action_type: 'autofill_message',
      message: { text: spec.waGreeting, autofill_message: { content: spec.waPrefill } },
    },
  })
}

interface CallToAction { type: string; value: Record<string, string> }
export type CreativePayload = {
  name: string
  object_story_spec: {
    page_id: string
    instagram_user_id?: string
    link_data?: { message: string; name: string; description?: string; image_hash: string; link: string; call_to_action: CallToAction; page_welcome_message?: string }
    video_data?: { video_id: string; message: string; title: string; link_description?: string; image_hash?: string; image_url?: string; call_to_action: CallToAction; page_welcome_message?: string }
  }
}

/** Ad creative: image or video, text, and what the button opens (the lead form or a WhatsApp chat). */
export function creativePayload(c: CreativeSpec, spec: CampaignSpec, ids: MetaIds): CreativePayload {
  const wa = spec.destination === 'whatsapp'
  const cta: CallToAction = wa
    ? { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP' } }
    : { type: c.cta, value: { lead_gen_form_id: spec.leadFormId } }
  const welcome = wa ? welcomeMessage(spec) : undefined
  const base = { page_id: ids.pageId, ...(spec.instagram && ids.instagramUserId ? { instagram_user_id: ids.instagramUserId } : {}) }
  if (c.videoId) {
    return {
      name: `${spec.name} · ${c.name}`,
      object_story_spec: {
        ...base,
        video_data: {
          video_id: c.videoId,
          message: c.primaryText,
          title: c.headline,
          link_description: c.description || undefined,
          ...(c.imageHash ? { image_hash: c.imageHash } : { image_url: c.imageUrl }),
          call_to_action: cta,
          page_welcome_message: welcome,
        },
      },
    }
  }
  return {
    name: `${spec.name} · ${c.name}`,
    object_story_spec: {
      ...base,
      link_data: {
        message: c.primaryText,
        name: c.headline,
        description: c.description || undefined,
        image_hash: c.imageHash,
        link: wa ? 'https://api.whatsapp.com/send' : 'https://fb.me/',
        call_to_action: cta,
        page_welcome_message: welcome,
      },
    },
  }
}

/** Only Cloudinary video links are sent to Meta to fetch (the site's own media library). */
export function isCloudinaryVideo(url: string): boolean {
  return /^https:\/\/res\.cloudinary\.com\/[\w-]+\/video\/upload\/[^\s?#]+\.(mp4|mov)$/i.test(url)
}

export const adPayload = (name: string, adSetId: string, creativeId: string) => ({ name, adset_id: adSetId, creative: { creative_id: creativeId }, status: 'PAUSED' })

/** The standard PRDS lead form (Instant Form). Created on the Page; it costs nothing. */
/**
 * The "Dream space quiz" Instant Form: six quick taps, then name and phone.
 * Higher-intent type (Meta shows a review screen before submit) to cut accidental leads.
 * Keys service / project_type / budget / timeline / city map onto CRM fields in leadFromMeta;
 * style, stage and call_time land in the lead's message.
 */
export function leadFormPayload(siteUrl = 'https://reddydesignstudio.com') {
  const opts = (xs: string[]) => xs.map((v, i) => ({ key: `o${i + 1}`, value: v }))
  return {
    name: `PRDS dream space quiz ${new Date().toISOString().slice(0, 10)}`,
    locale: 'EN_US',
    is_optimized_for_quality: true,
    questions: [
      { type: 'CUSTOM', key: 'project_type', label: 'What are we designing for you?', options: opts(['Independent house or villa', 'Apartment interiors', 'Farmhouse or weekend home', 'Office or commercial space', 'Not sure yet']) },
      { type: 'CUSTOM', key: 'style', label: 'Which style feels most like you?', options: opts(['Warm contemporary', 'Calm and minimal', 'Traditional with a modern touch', 'Bold and luxurious', 'Help me decide']) },
      { type: 'CUSTOM', key: 'stage', label: 'Where are you right now?', options: opts(['I have land, ready to design', 'Construction has started', 'Got the keys, need interiors', 'Just dreaming for now']) },
      { type: 'CUSTOM', key: 'service', label: 'What help do you need?', options: opts(['Architecture', 'Interior design', 'Architecture + interiors', 'Turnkey (design and build)', 'Landscaping']) },
      { type: 'CUSTOM', key: 'budget', label: 'Rough budget for the project?', options: opts(['Under ₹50 lakh', '₹50 lakh – ₹1 crore', '₹1 – 2 crore', 'Above ₹2 crore', 'Not decided yet']) },
      { type: 'CUSTOM', key: 'timeline', label: 'When would you like to begin?', options: opts(['Within 3 months', '3–6 months', '6–12 months', 'Just exploring']) },
      { type: 'CITY', key: 'city' },
      { type: 'FULL_NAME', key: 'full_name' },
      { type: 'PHONE', key: 'phone_number' },
      { type: 'CUSTOM', key: 'call_time', label: 'Best time for our architect to call?', options: opts(['Morning (10 am – 1 pm)', 'Afternoon (1 – 5 pm)', 'Evening (5 – 8 pm)']) },
    ],
    privacy_policy: { url: `${siteUrl}/privacy`, link_text: 'Privacy policy' },
    follow_up_action_url: `${siteUrl}/projects`,
    context_card: {
      title: 'What does your dream space look like?',
      style: 'LIST_STYLE',
      content: [
        'Six quick taps, under a minute',
        'An architect calls you with ideas and a rough cost range',
        'Free, with no obligation',
      ],
    },
    thank_you_page: {
      title: 'Your dream space is on our drawing board!',
      body: 'One of our architects will call you at the time you picked, usually within one working day. Meanwhile, take a look at homes we have designed.',
      button_type: 'VIEW_WEBSITE', button_text: 'See our projects', website_url: `${siteUrl}/projects`,
    },
  }
}

/** Ad statuses Meta may be spending on. */
export const LIVE_STATUSES = ['ACTIVE', 'IN_PROCESS', 'WITH_ISSUES', 'PENDING_REVIEW', 'PREAPPROVED', 'PENDING_BILLING_INFO']

export interface Commitment {
  /** Spend already recorded for this month (from Meta Insights). */
  monthSpendInr: number
  /** For each live campaign: its budget and what it has already spent. */
  live: { budgetInr: number; spentInr: number }[]
}

/**
 * The most Meta could still charge this month, counting every live campaign's unspent budget in full.
 * Deliberately pessimistic: a campaign that runs into next month is counted against this month.
 */
export function committedInr(c: Commitment): number {
  const unspent = c.live.reduce((s, x) => s + Math.max(0, x.budgetInr - x.spentInr), 0)
  return Math.round((c.monthSpendInr + unspent) * 100) / 100
}

export function canActivate(c: Commitment, budgetInr: number, capInr: number): { ok: boolean; committedInr: number; remainingInr: number; reason?: string } {
  const committed = committedInr(c)
  const remaining = Math.max(0, Math.round((capInr - committed) * 100) / 100)
  if (capInr <= 0) return { ok: false, committedInr: committed, remainingInr: 0, reason: 'The monthly ad budget is ₹0. A super admin must set it first.' }
  if (budgetInr > remaining) {
    return { ok: false, committedInr: committed, remainingInr: remaining, reason: `This campaign's budget of ₹${budgetInr} is more than the ₹${remaining} left in this month's ad budget of ₹${capInr}. Lower its budget, or wait for next month.` }
  }
  return { ok: true, committedInr: committed, remainingInr: Math.round((remaining - budgetInr) * 100) / 100 }
}

/** What the hourly guard should do with this month's spend. */
export function guardAction(spendInr: number, capInr: number, alertAtPercent: number): 'pause_all' | 'warn' | 'ok' {
  if (capInr > 0 && spendInr >= capInr * 0.98) return 'pause_all'
  if (capInr > 0 && spendInr >= (capInr * alertAtPercent) / 100) return 'warn'
  return 'ok'
}

/** Insights row → numbers we show. Leads are Meta's "lead" actions. */
export function parseInsights(row: Record<string, unknown> | undefined) {
  const r = row ?? {}
  const actions = Array.isArray(r.actions) ? (r.actions as { action_type: string; value: string }[]) : []
  const leadAction = actions.find((a) => a.action_type === 'lead') ?? actions.find((a) => a.action_type === 'onsite_conversion.lead_grouped')
  // WhatsApp ads: a started chat is the lead.
  const chatAction = actions.find((a) => a.action_type === 'onsite_conversion.messaging_conversation_started_7d')
  const spendInr = Number(r.spend) || 0
  const chats = Number(chatAction?.value) || 0
  const leads = (Number(leadAction?.value) || 0) + chats
  return {
    spendInr,
    impressions: Number(r.impressions) || 0,
    reach: Number(r.reach) || 0,
    clicks: Number(r.clicks) || 0,
    leads,
    chats,
    costPerLeadInr: leads ? Math.round((spendInr / leads) * 100) / 100 : null,
  }
}

export interface MetaLead {
  id: string
  created_time?: string
  field_data?: { name: string; values: string[] }[]
  ad_id?: string
  ad_name?: string
  campaign_id?: string
  campaign_name?: string
  form_id?: string
  platform?: string
  is_organic?: boolean
}

/** A Meta form lead → CRM lead fields (same shape the website enquiries use). */
export function leadFromMeta(l: MetaLead) {
  const f = new Map((l.field_data ?? []).map((x) => [x.name.toLowerCase(), (x.values ?? []).join(', ')]))
  const get = (...keys: string[]) => keys.map((k) => f.get(k)).find((v) => v) ?? ''
  const fullName = get('full_name', 'name') || [get('first_name'), get('last_name')].filter(Boolean).join(' ') || 'Unknown'
  const phone = get('phone_number', 'phone')
  const email = get('email')
  const known = new Set(['full_name', 'name', 'first_name', 'last_name', 'phone_number', 'phone', 'email', 'city', 'service', 'project_type', 'plot_size', 'budget', 'timeline'])
  const extra = [...f.entries()].filter(([k]) => !known.has(k)).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
  const source: LeadSource = l.platform === 'ig' ? 'instagram' : 'facebook'
  return {
    fullName: fullName.slice(0, 120),
    phone: phone.slice(0, 40),
    phoneKey: phoneKey(phone),
    email: email.slice(0, 200),
    emailKey: emailKey(email),
    location: get('city').slice(0, 200),
    services: get('service') ? [get('service').slice(0, 100)] : [],
    projectType: get('project_type').slice(0, 100),
    plotSize: get('plot_size').slice(0, 60),
    constructionArea: '',
    budget: get('budget').slice(0, 120),
    startDate: get('timeline').slice(0, 60),
    message: [`From a ${source === 'instagram' ? 'Instagram' : 'Facebook'} lead form${l.is_organic ? ' (organic, not from an ad)' : ''}.`, ...extra].join('\n').slice(0, 4000),
    source,
    campaign: (l.campaign_name ?? '').slice(0, 150),
    attribution: { metaLeadId: l.id, metaFormId: l.form_id ?? null, metaAdId: l.ad_id ?? null, metaAdName: l.ad_name ?? null, metaCampaignId: l.campaign_id ?? null },
    enquiryId: null,
  }
}
