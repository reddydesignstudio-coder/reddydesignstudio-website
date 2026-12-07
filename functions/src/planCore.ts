// Content plan: pure helpers (no network, no database), tested in planCore.test.ts.
// The plan is a list of dated items (reels, photo posts, festival posts, ad reminders) at the best times for reaching
// new people in Hyderabad. Each item is made automatically 2 days before its time (when switched on, inside a monthly
// limit), then waits for a person to approve it. Every week the next week's items are added.

export const FORMATS = ['reel', 'trial', 'photo', 'festival', 'ad'] as const
export type PlanFormat = (typeof FORMATS)[number]
export const MAKES = ['ai-reel', 'presenter', 'image', 'manual'] as const
export type PlanMake = (typeof MAKES)[number]
export type PlanStatus = 'planned' | 'making' | 'waiting' | 'assemble' | 'ready' | 'needs_you' | 'failed' | 'skipped' | 'done'
export const IMAGE_KINDS = ['interior', 'exterior', 'landscape', 'furniture', 'festival', 'other'] as const
export type ImageKind = (typeof IMAGE_KINDS)[number]

export const AREAS = [
  'Gachibowli · Kokapet', 'Kondapur · Madhapur', 'Jubilee · Banjara Hills', 'Tellapur · Kollur', 'Secunderabad · Kompally',
  'Shamshabad · Tukkuguda', 'NRIs · All Hyderabad', 'All Hyderabad',
] as const

export interface PlanItem {
  slot: number
  format: PlanFormat
  make: PlanMake
  area: string
  title: string
  hook: string
  brief: string
  /** What the AI presenter says (presenter reels only). */
  script: string
  language: 'en-IN' | 'te-IN' | 'hi-IN'
  imageKind: ImageKind
  festival: string
  /** Your own photos (Cloudinary) to use instead of AI images, in order. */
  photoUrls: string[]
}

/** Hyderabad time (IST, UTC+5:30) to epoch milliseconds. */
export const ist = (y: number, m: number, d: number, h: number, min = 0) => Date.UTC(y, m - 1, d, h, min) - 330 * 60_000
/** Day of the week and date parts in IST. */
export function istParts(ms: number) {
  const d = new Date(ms + 330 * 60_000)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay(), h: d.getUTCHours(), min: d.getUTCMinutes() }
}
export const istDate = (ms: number) => { const p = istParts(ms); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}` }
export const monthKey = (ms: number) => istDate(ms).slice(0, 7)

const base = { script: '', language: 'en-IN' as const, imageKind: 'interior' as ImageKind, festival: '', photoUrls: [] as string[] }

/** The first four weeks (15 Dec 2026 to 10 Jan 2027), as agreed on the content plan page. */
export const PLAN_V1: (PlanItem & { id: string })[] = [
  { ...base, id: 'v1-00', slot: ist(2026, 12, 14, 11), format: 'ad', make: 'manual', area: 'All Hyderabad', title: 'Set up December lead ad (paused) for approval', hook: '', brief: 'Use the Dream space quiz lead form, the 6 area presets and the ₹2,000 monthly budget. Leave it paused until you approve it.' },
  { ...base, id: 'v1-01', slot: ist(2026, 12, 15, 20, 30), format: 'reel', make: 'ai-reel', area: 'Gachibowli · Kokapet', title: 'A Kokapet villa at dusk, in 15 seconds', hook: 'Your villa in Kokapet could look like this.', brief: 'Design walk-through of a contemporary villa in Kokapet at dusk: stone facade with warm lights, double-height living room with teak, courtyard garden. End on "Plan your home with us".', imageKind: 'exterior' },
  { ...base, id: 'v1-02', slot: ist(2026, 12, 16, 13), format: 'photo', make: 'image', area: 'Kondapur · Madhapur', title: '3 ways to make a 3BHK feel bigger', hook: 'Same flat. Feels 30% bigger.', brief: 'A bright 3BHK apartment living room in Kondapur with light colours, full-height built-in storage and one long mirror wall that makes the room feel larger.' },
  { ...base, id: 'v1-03', slot: ist(2026, 12, 17, 21), format: 'trial', make: 'presenter', area: 'Tellapur · Kollur', title: 'Just got your villa keys? Do interiors in this order', hook: 'Don’t buy furniture first.', brief: 'Presenter explains the right order for villa interiors after possession.', script: 'Just got the keys to your villa in Tellapur? Don’t buy furniture first. Plan the layout, then electrical and plumbing, then the kitchen and wardrobes, and furniture last. That order saves money and rework. Want a plan for your villa? Message Prashanth Reddy Design Studio.' },
  { ...base, id: 'v1-04', slot: ist(2026, 12, 20, 11), format: 'reel', make: 'ai-reel', area: 'Jubilee · Banjara Hills', title: 'Living room before and after', hook: 'Before. After. Same walls.', brief: 'Before and after of a Jubilee Hills living room: from a dated, cluttered room to a calm luxury space with a teak ceiling, soft beige upholstery and layered lighting. Add your own before/after photos to this item to use real project photos.' },
  { ...base, id: 'v1-05', slot: ist(2026, 12, 22, 20, 30), format: 'reel', make: 'ai-reel', area: 'Kondapur · Madhapur', title: '2BHK makeover in 15 seconds', hook: 'A 2BHK that doesn’t feel like a 2BHK.', brief: 'Fast walk-through of a smartly designed 2BHK apartment in Madhapur: open living and dining, compact modular kitchen, calm bedroom. Invite people to visit the Madhapur studio.' },
  { ...base, id: 'v1-06', slot: ist(2026, 12, 23, 13), format: 'photo', make: 'image', area: 'Secunderabad · Kompally', title: 'Pooja room ideas for independent houses', hook: '5 pooja rooms, from a corner to a full room.', brief: 'A beautiful pooja room in an independent house in Secunderabad: carved wood doors, brass lamps, backlit jaali panel, marble floor.' },
  { ...base, id: 'v1-07', slot: ist(2026, 12, 24, 21), format: 'trial', make: 'ai-reel', area: 'Gachibowli · Kokapet', title: 'Smart-home features that are worth it', hook: 'Skip these. Get these.', brief: 'Smart-home features worth paying for in a new Gachibowli home: automated lights, video doorbell, motorised shades and sensors. Short and opinionated.' },
  { ...base, id: 'v1-08', slot: ist(2026, 12, 25, 9), format: 'festival', make: 'image', area: 'All Hyderabad', title: 'Christmas greeting', hook: 'Merry Christmas from all of us at PRDS.', brief: 'A warm living room with a decorated Christmas tree and soft lights.', imageKind: 'festival', festival: 'Christmas' },
  { ...base, id: 'v1-09', slot: ist(2026, 12, 27, 11), format: 'reel', make: 'ai-reel', area: 'Shamshabad · Tukkuguda', title: 'A weekend farmhouse on a 1-acre plot', hook: 'Your weekend home, 30 minutes from the airport.', brief: 'A weekend farmhouse near Shamshabad on a one-acre plot: deep verandah, swimming pool, mango trees and a lawn. Speak to NRI families too.', imageKind: 'exterior' },
  { ...base, id: 'v1-10', slot: ist(2026, 12, 29, 20, 30), format: 'reel', make: 'presenter', area: 'All Hyderabad', title: 'Meet the studio', hook: 'Who designs your home matters.', brief: 'Presenter introduces Prashanth Reddy Design Studio.', script: 'Who designs your home matters. At Prashanth Reddy Design Studio in Madhapur, one team designs your home, its interiors, garden and furniture, and builds it too. So what you see in the design is what you live in. Come and meet us.' },
  { ...base, id: 'v1-11', slot: ist(2026, 12, 30, 13), format: 'photo', make: 'image', area: 'Jubilee · Banjara Hills', title: 'Italian marble, granite or quartz?', hook: 'Which one would you choose?', brief: 'A luxury Jubilee Hills living and dining space showing Italian marble flooring, a granite kitchen counter and a quartz island side by side.' },
  { ...base, id: 'v1-12', slot: ist(2027, 1, 1, 9), format: 'festival', make: 'image', area: 'All Hyderabad', title: 'Happy New Year greeting', hook: 'New year. New home?', brief: 'A terrace at midnight with Hyderabad city lights and a calm, celebratory mood.', imageKind: 'festival', festival: 'New Year' },
  { ...base, id: 'v1-13', slot: ist(2027, 1, 3, 11), format: 'reel', make: 'ai-reel', area: 'Tellapur · Kollur', title: 'Plan your 2027 home: plot to keys in 5 steps', hook: 'Building in 2027? Start here.', brief: 'Plot to keys in five steps for a new home in Tellapur: design, approvals, structure, interiors, handover. New-year planning mood.', imageKind: 'exterior' },
  { ...base, id: 'v1-14', slot: ist(2027, 1, 4, 11), format: 'ad', make: 'manual', area: 'All Hyderabad', title: 'Review the lead ad and set up January', hook: '', brief: 'Check last month’s leads and cost per lead, then prepare January’s ad (paused) for approval.' },
  { ...base, id: 'v1-15', slot: ist(2027, 1, 5, 20, 30), format: 'reel', make: 'ai-reel', area: 'Gachibowli · Kokapet', title: 'A facade made for Hyderabad’s sun', hook: 'Cooler home, no extra AC.', brief: 'A Kokapet villa facade designed for Hyderabad’s sun: deep balconies, vertical fins, jaali screens and cross ventilation. Expert tone.', imageKind: 'exterior' },
  { ...base, id: 'v1-16', slot: ist(2027, 1, 6, 13), format: 'photo', make: 'image', area: 'Kondapur · Madhapur', title: 'Kitchen layouts for small flats', hook: 'L, U or parallel: which fits yours?', brief: 'A compact modular kitchen in a Kondapur apartment, warm wood and white, with a smart L-shaped layout.' },
  { ...base, id: 'v1-17', slot: ist(2027, 1, 7, 21), format: 'trial', make: 'ai-reel', area: 'Secunderabad · Kompally', title: 'Renovating a 30-year-old house', hook: 'Don’t demolish. Redesign.', brief: 'Renovation of a 30-year-old independent house in Secunderabad: new facade, opened-up living room, modern kitchen, same structure. Add your own before photos to this item to use them.' },
  { ...base, id: 'v1-18', slot: ist(2027, 1, 10, 11), format: 'reel', make: 'presenter', area: 'NRIs · All Hyderabad', title: 'Building in Hyderabad from abroad', hook: 'Living in Dubai or the US? Here’s how we keep you updated.', brief: 'Presenter explains how NRIs build with PRDS from abroad.', script: 'Living in Dubai or the US and building a home in Hyderabad? With Prashanth Reddy Design Studio you get video site updates, WhatsApp progress reports and online approvals, so you always know how your home is coming along. Message us to plan yours.' },
]

/* ---------- Costs and limits ---------- */

/** What one item is expected to cost, used to keep inside the monthly plan limit before anything is started. */
export function estimateInr(i: Pick<PlanItem, 'make' | 'photoUrls'>, inrPerClip = 40): number {
  if (i.make === 'manual') return 0
  if (i.make === 'image') return i.photoUrls.length ? 0.5 : 13
  if (i.make === 'presenter') return 80
  return 3 * inrPerClip + 5
}

export const PLAN_DEFAULTS = { autoMake: false, autoPlan: true, monthlyLimitInr: 1500, leadHours: 48, perRun: 2 }
export interface PlanSettings {
  autoMake: boolean
  autoPlan: boolean
  monthlyLimitInr: number
  leadHours: number
  perRun: number
  presenterId: string
  cloudinary: { cloud: string; preset: string } | null
  endCardUrl: string
  badgeUrl: string
}

export function planSettings(v: unknown): PlanSettings {
  const s = (v ?? {}) as Record<string, unknown>
  const n = (x: unknown, lo: number, hi: number, d: number) => { const k = Number(x); return Number.isFinite(k) && k >= lo && k <= hi ? k : d }
  const c = s.cloudinary as { cloud?: unknown; preset?: unknown } | undefined
  const cloud = String(c?.cloud ?? ''), preset = String(c?.preset ?? '')
  return {
    autoMake: s.autoMake === true,
    autoPlan: s.autoPlan !== false,
    monthlyLimitInr: n(s.monthlyLimitInr, 0, 20000, PLAN_DEFAULTS.monthlyLimitInr),
    leadHours: n(s.leadHours, 6, 168, PLAN_DEFAULTS.leadHours),
    perRun: n(s.perRun, 1, 5, PLAN_DEFAULTS.perRun),
    presenterId: /^[A-Za-z0-9]{10,40}$/.test(String(s.presenterId ?? '')) ? String(s.presenterId) : '',
    cloudinary: /^[A-Za-z0-9_-]{2,60}$/.test(cloud) && /^[A-Za-z0-9_-]{2,80}$/.test(preset) ? { cloud, preset } : null,
    endCardUrl: /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/\S+$/.test(String(s.endCardUrl ?? '')) ? String(s.endCardUrl) : '',
    badgeUrl: /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/\S+$/.test(String(s.badgeUrl ?? '')) ? String(s.badgeUrl) : '',
  }
}

/** Items whose making time has come: planned, due within the lead time, and not too close to (or past) their slot. */
export function dueToMake<T extends { status: PlanStatus; slot: number; make: PlanMake }>(items: T[], now: number, leadHours: number): T[] {
  return items
    .filter((i) => i.status === 'planned' && i.make !== 'manual' && i.slot - now <= leadHours * 3_600_000 && i.slot - now > 45 * 60_000)
    .sort((a, b) => a.slot - b.slot)
}

/** Whether one more item fits in this month's plan limit. */
export const fitsLimit = (spentInr: number, estimate: number, limitInr: number) => spentInr + estimate <= limitInr + 0.001

/* ---------- Turning an item into requests ---------- */

/** Instagram and Facebook take 4:5 photos best in the feed. */
export function imageRequestFor(i: PlanItem) {
  const kind = i.imageKind === 'festival' ? 'festival' : IMAGE_KINDS.includes(i.imageKind) ? i.imageKind : 'interior'
  return { kind, idea: `${i.brief}`.slice(0, 800), ratio: '4:5', size: '1K', text: '' }
}

export function reelBriefFor(i: PlanItem): string {
  return [i.brief, i.hook ? `Open with the line: "${i.hook}"` : '', `Audience: homeowners in ${i.area}, Hyderabad.`,
    'This is a design concept made with AI, not a finished PRDS project; never claim it is one.'].filter(Boolean).join('\n').slice(0, 1200)
}

export function captionAboutFor(i: PlanItem): string {
  return [i.title, i.hook ? `Opening line: ${i.hook}` : '', i.brief, `For homeowners in ${i.area}, Hyderabad.`].filter(Boolean).join('. ').slice(0, 800)
}

/** AI-made posts say so in the caption, so nobody mistakes a design concept for a finished project. */
export const AI_NOTE = 'Design concept, created with AI.'
export function withAiNote(caption: string): string {
  return caption.includes(AI_NOTE) ? caption : `${caption.trim()}\n\n${AI_NOTE}`.slice(0, 2100)
}

/* ---------- Editing ---------- */

const text = (v: unknown, n: number) => String(v ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, n)
const CLOUDINARY_PHOTO = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/\S+$/

/** Checks an item the team adds or edits. Returns a friendly message, or the cleaned item. */
export function cleanItem(v: unknown, now: number): PlanItem | string {
  const x = (v ?? {}) as Record<string, unknown>
  const slot = Number(x.slot)
  if (!Number.isFinite(slot) || slot < now - 86_400_000 || slot > now + 400 * 86_400_000) return 'Choose a date and time.'
  const format = FORMATS.find((f) => f === x.format)
  if (!format) return 'Choose reel, trial reel, photo, festival or ad.'
  let make = MAKES.find((m) => m === x.make) ?? (format === 'ad' ? 'manual' : format === 'photo' || format === 'festival' ? 'image' : 'ai-reel')
  if (format === 'ad') make = 'manual'
  if ((format === 'photo' || format === 'festival') && make !== 'image') make = 'image'
  if ((format === 'reel' || format === 'trial') && (make === 'image' || make === 'manual')) make = 'ai-reel'
  const title = text(x.title, 120)
  if (title.length < 3) return 'Give it a title.'
  const brief = text(x.brief, 1200)
  if (make !== 'manual' && brief.length < 10) return 'Describe what it should show in a sentence or two.'
  const script = text(x.script, 600)
  if (make === 'presenter' && script.length < 20) return 'Write what the presenter should say.'
  const language = x.language === 'te-IN' || x.language === 'hi-IN' ? x.language : 'en-IN'
  const photoUrls = (Array.isArray(x.photoUrls) ? x.photoUrls : []).map(String).filter((u) => CLOUDINARY_PHOTO.test(u) && u.length < 500).slice(0, 6)
  return {
    slot, format, make, area: text(x.area, 60) || 'All Hyderabad', title, hook: text(x.hook, 160), brief, script, language,
    imageKind: IMAGE_KINDS.find((k) => k === x.imageKind) ?? (format === 'festival' ? 'festival' : 'interior'), festival: text(x.festival, 80), photoUrls,
  }
}

/* ---------- Next week's items ---------- */

/** The weekly rhythm from the posting-times study (IST): reel Tue 8:30 PM, photo Wed 1 PM, trial reel Thu 9 PM, reel Sun 11 AM. */
export const WEEK_PATTERN: { dow: number; h: number; min: number; format: PlanFormat }[] = [
  { dow: 2, h: 20, min: 30, format: 'reel' }, { dow: 3, h: 13, min: 0, format: 'photo' },
  { dow: 4, h: 21, min: 0, format: 'trial' }, { dow: 0, h: 11, min: 0, format: 'reel' },
]

/** Festivals worth a greeting post (IST dates), kept in step with the Admin Panel's festival list. */
export const FESTIVALS: { date: string; name: string; idea: string }[] = [
  { date: '2027-01-14', name: 'Bhogi', idea: 'Early morning in a courtyard home, bonfire glow and rangoli' },
  { date: '2027-01-15', name: 'Makar Sankranti', idea: 'Kites over a courtyard home, rangoli at the entrance, morning light' },
  { date: '2027-01-26', name: 'Republic Day', idea: 'A contemporary facade with a subtle tricolour accent' },
  { date: '2027-03-06', name: 'Maha Shivaratri', idea: 'A serene prayer room with brass lamps' },
  { date: '2027-03-10', name: 'Eid ul-Fitr', idea: 'A softly lit home with lanterns and a festive table' },
  { date: '2027-03-23', name: 'Holi', idea: 'A bright courtyard with colour powders and white walls' },
  { date: '2027-04-07', name: 'Ugadi', idea: 'A home entrance with mango-leaf toran and a fresh rangoli' },
  { date: '2027-04-15', name: 'Sri Rama Navami', idea: 'A calm prayer corner with flowers and diyas' },
  { date: '2027-05-17', name: 'Bakrid (Eid ul-Adha)', idea: 'A gracious dining room set for family' },
  { date: '2027-06-02', name: 'Telangana Formation Day', idea: 'Hyderabad skyline and a home that celebrates Telangana craft' },
  { date: '2027-08-15', name: 'Independence Day', idea: 'A contemporary home with a tasteful tricolour detail' },
  { date: '2027-09-04', name: 'Vinayaka Chavithi', idea: 'An eco-friendly Ganesha in a beautifully lit pooja room' },
  { date: '2027-09-29', name: 'Bathukamma', idea: 'Bathukamma flowers arranged in a courtyard home' },
  { date: '2027-10-09', name: 'Dussehra', idea: 'An entrance decorated with marigolds and mango leaves' },
  { date: '2027-10-29', name: 'Deepavali', idea: 'Diyas along the steps of a contemporary villa at dusk' },
  { date: '2027-12-25', name: 'Christmas', idea: 'A warm living room with a decorated tree and soft lights' },
]

/** Monday 00:00 IST of the week after the given time. */
export function nextMonday(ms: number): number {
  const p = istParts(ms)
  const daysToMon = ((8 - p.dow) % 7) || 7
  return ist(p.y, p.m, p.d, 0) + daysToMon * 86_400_000
}

export interface WeekSlot { slot: number; format: PlanFormat; festival?: { name: string; idea: string } }

/** The slots of one week (Monday 00:00 IST given): the four regular posts, festival greetings that fall in that week
 *  (9 AM on the day), and an ad check on the week's Monday when it is the first Monday of the month. */
export function weekSlots(monday: number): WeekSlot[] {
  const out: WeekSlot[] = []
  for (const w of WEEK_PATTERN) {
    const offset = (w.dow + 6) % 7
    const p = istParts(monday + offset * 86_400_000)
    out.push({ slot: ist(p.y, p.m, p.d, w.h, w.min), format: w.format })
  }
  for (let i = 0; i < 7; i++) {
    const day = istDate(monday + i * 86_400_000)
    for (const f of FESTIVALS.filter((x) => x.date === day)) {
      const p = istParts(monday + i * 86_400_000)
      out.push({ slot: ist(p.y, p.m, p.d, 9), format: 'festival', festival: { name: f.name, idea: f.idea } })
    }
  }
  if (istParts(monday).d <= 7) { const p = istParts(monday); out.push({ slot: ist(p.y, p.m, p.d, 11), format: 'ad' }) }
  return out.sort((a, b) => a.slot - b.slot)
}

/** The next week to add: the week after the last planned item, once the plan has less than 10 days left. */
export function weekToAdd(lastSlot: number | null, now: number): number | null {
  if (lastSlot !== null && lastSlot > now + 10 * 86_400_000) return null
  return nextMonday(Math.max(lastSlot ?? now, now))
}

/** Areas take turns, so each week reaches different parts of Hyderabad. */
export function areaFor(weekIndex: number, n: number): string {
  const a = AREAS.slice(0, 7)
  return a[(weekIndex * 4 + n) % a.length]
}

/** Topics to fall back on when Claude cannot be reached. Rotates by week. */
export const TOPIC_BANK: Record<'reel' | 'photo', { title: string; hook: string; brief: string; imageKind?: ImageKind }[]> = {
  reel: [
    { title: 'Villa walk-through at golden hour', hook: 'Walk into a home designed around light.', brief: 'Walk-through of a contemporary Hyderabad villa at golden hour: stone and timber facade, double-height living room, courtyard garden.', imageKind: 'exterior' },
    { title: 'Small balcony, big garden', hook: 'Your balcony can be a garden.', brief: 'A small apartment balcony turned into a lush garden with planters, a swing seat and warm lights.', imageKind: 'landscape' },
    { title: 'Master bedroom makeover', hook: 'Sleep in a room that feels like a resort.', brief: 'A calm master bedroom with a padded headboard wall, warm cove lighting and a reading corner.' },
    { title: 'Kitchen that cooks Hyderabadi food well', hook: 'Built for biryani day.', brief: 'A modular kitchen designed for Indian cooking: strong chimney, separate wet and dry areas, easy-clean counters.' },
    { title: 'Courtyard homes are back', hook: 'Light and air in the middle of your home.', brief: 'A modern courtyard home in Hyderabad with an open-to-sky courtyard, plants and a water feature.', imageKind: 'exterior' },
    { title: 'Home office that works', hook: 'Work from home without working from the bed.', brief: 'A compact home office with built-in desk, storage, good daylight and acoustic panels.' },
  ],
  photo: [
    { title: 'Wardrobe ideas for every bedroom', hook: 'Which wardrobe fits your room?', brief: 'A bedroom with a sleek floor-to-ceiling sliding wardrobe in wood and fluted glass.' },
    { title: 'Living room lighting in 3 layers', hook: 'One ceiling light is not enough.', brief: 'A living room lit in three layers: cove light, pendant over the coffee table, floor lamp by the sofa.' },
    { title: 'Entrance foyers that welcome you', hook: 'First impressions start at the door.', brief: 'A welcoming home foyer with a console, mirror, shoe storage and a brass pendant light.' },
    { title: 'Dining room for a joint family', hook: 'A table for twelve, without the clutter.', brief: 'A spacious dining room for a large family with a long wooden table, crockery unit and pendant lights.' },
    { title: 'Terrace garden for Hyderabad summers', hook: 'Cool terrace, even in May.', brief: 'A shaded terrace garden with a pergola, native plants and seating for summer evenings.', imageKind: 'landscape' },
    { title: 'Bathroom that feels like a spa', hook: 'Your daily five-minute holiday.', brief: 'A spa-like bathroom with stone walls, a rain shower, wooden vanity and warm lighting.' },
  ],
}

export const WEEK_SYSTEM = `You plan one week of Instagram and Facebook content for Prashanth Reddy Design Studio (PRDS), an architecture, interiors, landscape and turnkey construction studio in Madhapur, Hyderabad. The goal is reaching NEW people and leads in specific Hyderabad areas.
For each slot you are given its format and target area. Write a specific, useful topic that homeowners in that area would save or send to family. Reels are 15-second AI design concepts (3 shots). Photos are one AI design image.
Rules: never invent prices, awards, client names or finished projects; keep each topic different from the recent ones listed. "hook" is the on-screen opening line (under 60 characters). "brief" describes what the visuals show (one or two sentences, concrete materials, rooms, light).`

export const WEEK_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { title: { type: 'string' }, hook: { type: 'string' }, brief: { type: 'string' } },
        required: ['title', 'hook', 'brief'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
} as const

export function weekPrompt(slots: { format: PlanFormat; area: string }[], recent: string[]): string {
  return [
    `Plan exactly ${slots.length} items, in this order:`,
    ...slots.map((s, i) => `${i + 1}. ${s.format === 'photo' ? 'Photo post' : s.format === 'trial' ? 'Trial reel (shown to non-followers)' : 'Reel'} for ${s.area}`),
    recent.length ? `Recent topics (do not repeat): ${recent.slice(0, 20).join('; ')}` : '',
  ].filter(Boolean).join('\n')
}

export function cleanWeekIdeas(v: unknown, n: number): { title: string; hook: string; brief: string }[] | null {
  const items = (v as { items?: unknown } | null)?.items
  if (!Array.isArray(items) || items.length < n) return null
  const out = items.slice(0, n).map((x: { title?: unknown; hook?: unknown; brief?: unknown }) => ({ title: text(x?.title, 120), hook: text(x?.hook, 160), brief: text(x?.brief, 1200) }))
  return out.every((x) => x.title.length >= 3 && x.brief.length >= 10) ? out : null
}

/** Builds next week's items from the slots and topics (from Claude, or the topic bank when Claude is not available). */
export function buildWeek(monday: number, ideas: { title: string; hook: string; brief: string }[] | null, weekIndex: number): PlanItem[] {
  const slots = weekSlots(monday)
  const regular = slots.filter((s) => s.format !== 'festival' && s.format !== 'ad')
  let r = 0, p = 0
  return slots.map((s) => {
    if (s.format === 'festival') {
      return { ...base, slot: s.slot, format: 'festival', make: 'image', area: 'All Hyderabad', title: `${s.festival!.name} greeting`, hook: `Happy ${s.festival!.name} from all of us at PRDS.`, brief: s.festival!.idea, imageKind: 'festival', festival: s.festival!.name }
    }
    if (s.format === 'ad') {
      return { ...base, slot: s.slot, format: 'ad', make: 'manual', area: 'All Hyderabad', title: 'Review the lead ad and set up this month', hook: '', brief: 'Check last month’s leads and cost per lead, then prepare this month’s ad (paused) for approval.' }
    }
    const n = regular.indexOf(s)
    const idea = ideas?.[n]
    const bank = s.format === 'photo' ? TOPIC_BANK.photo[(weekIndex + p++) % TOPIC_BANK.photo.length] : TOPIC_BANK.reel[(weekIndex * 3 + r++) % TOPIC_BANK.reel.length]
    const t = idea ?? bank
    return {
      ...base, slot: s.slot, format: s.format, make: s.format === 'photo' ? 'image' : 'ai-reel', area: areaFor(weekIndex, n),
      title: t.title, hook: t.hook, brief: t.brief, imageKind: (!idea && bank.imageKind) || 'interior',
    }
  })
}

/** A stable id per slot, so the weekly job can never add the same slot twice. */
export const slotId = (slot: number, format: PlanFormat) => `w-${istDate(slot)}-${String(istParts(slot).h).padStart(2, '0')}${String(istParts(slot).min).padStart(2, '0')}-${format}`
