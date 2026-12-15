// Festival studio: every festival's symbol reimagined as architecture, in one PRDS style. The style recipe itself
// lives on the server (look "concept" in functions/src/imagesCore.ts); here each festival only says WHAT to draw,
// the colours to glow with, and the words that go on the poster (drawn by the post designer, never by the AI).
// Sacred figures are never drawn; motifs use lamps, flowers, patterns and buildings instead.
import { FESTIVALS, type Festival } from './festivals'

export type Backdrop = 'dark' | 'light'

/** How one element appears: left out, drawn as fine line art, or shown as a real, photo-like slice. */
export type Treatment = 'off' | 'lines' | 'real'

/** Elements the person can put in the picture, each as line art or real. Grouped for the chip list. */
export const ELEMENTS: { id: string; label: string; group: 'Outdoor' | 'Indoor' | 'Materials' | 'Light'; lines: string; real: string }[] = [
  { id: 'facade', label: 'Facade', group: 'Outdoor', lines: 'a building facade elevation', real: 'a slice of a real contemporary facade' },
  { id: 'cars', label: 'Cars', group: 'Outdoor', lines: 'cars in top-view plan', real: 'a real car in a car porch' },
  { id: 'tree', label: 'Tree', group: 'Outdoor', lines: 'a tree drawn as a plan circle', real: 'a real lush tree' },
  { id: 'pool', label: 'Pool / water', group: 'Outdoor', lines: 'a pool outline in plan', real: 'real rippling pool water' },
  { id: 'garden', label: 'Garden', group: 'Outdoor', lines: 'landscape plan with planting circles', real: 'real tropical planting' },
  { id: 'stairs', label: 'Staircase', group: 'Indoor', lines: 'a staircase in section', real: 'a real floating timber staircase' },
  { id: 'dining', label: 'Dining set', group: 'Indoor', lines: 'a dining table with chairs in plan', real: 'a real dining table set for a festive meal' },
  { id: 'sofa', label: 'Sofa / chair', group: 'Indoor', lines: 'a sofa and lounge chair in plan', real: 'a real designer lounge chair' },
  { id: 'kitchen', label: 'Kitchen', group: 'Indoor', lines: 'a kitchen layout in plan', real: 'a real kitchen counter' },
  { id: 'bed', label: 'Bedroom', group: 'Indoor', lines: 'a bed in plan', real: 'a real bed with soft linen' },
  { id: 'teak', label: 'Teak slats', group: 'Materials', lines: 'slatted screen outline', real: 'real warm teak slats' },
  { id: 'stone', label: 'Stone', group: 'Materials', lines: 'stone coursing pattern', real: 'real natural stone cladding' },
  { id: 'jaali', label: 'Jaali', group: 'Materials', lines: 'a jaali pattern in line', real: 'a real carved jaali screen with light through it' },
  { id: 'brass', label: 'Brass', group: 'Materials', lines: 'circular brass detail outlines', real: 'real polished brass details' },
  { id: 'lamp', label: 'Lamps', group: 'Light', lines: 'pendant lamps in outline', real: 'real glowing lamps' },
  { id: 'diyas', label: 'Diyas', group: 'Light', lines: 'diyas in section', real: 'real glowing clay diyas' },
]

/** A sensible starting mix: plan symbols as lines, materials and light as real. */
export const DEFAULT_TREATMENTS: Record<string, Treatment> = { cars: 'lines', tree: 'real', dining: 'lines', stairs: 'off', teak: 'real', stone: 'real', jaali: 'real', lamp: 'real' }

export interface FestivalArt {
  /** Big greeting on the poster, e.g. "Merry Christmas". */
  greeting: string
  /** The festival symbol, built from architecture. Goes to the image model. */
  motif: string
  /** Festival colours used for glows and material slices. */
  colours: string
  /** A short, witty architect's line (poster body, first line). */
  line: string
  /** The wish (poster body, second line). */
  wish: string
  /** Which backdrop suits it best; the person can switch. */
  backdrop: Backdrop
}

const ART: Record<string, FestivalArt> = {
  Christmas: {
    greeting: 'Merry Christmas',
    motif: 'a Christmas tree whose outline is formed by sloping roof planes, section lines and compass arcs; inside it, small vignettes of a living room, a dining table in plan, a courtyard tree and a timber screen; a glowing eight-point star at the apex drawn with construction circles',
    colours: 'warm gold light, deep red and forest green accents',
    line: 'Some see a tree. We see a roof pitch, a few cantilevers and a very good lighting plan.',
    wish: 'Wishing you a warm, light-filled Christmas from all of us at PRDS.',
    backdrop: 'dark',
  },
  'New Year': {
    greeting: 'Happy New Year',
    motif: 'the numerals of the new year built as a slender building elevation and floor plans, with a staircase rising across them, a terrace at the top under a starburst of drafting lines like fireworks',
    colours: 'champagne gold, midnight blue and silver',
    line: 'New year, new floor plan. Same commitment to getting the details right.',
    wish: 'May the year ahead build beautifully for you and your family.',
    backdrop: 'dark',
  },
  Bhogi: {
    greeting: 'Happy Bhogi',
    motif: 'a courtyard home in section around a gentle bonfire drawn as rising flame-shaped arcs, with a rangoli in plan on the courtyard floor and morning light lines',
    colours: 'ember orange, warm gold and soft rangoli colours',
    line: 'Out with the old, in with good design.',
    wish: 'Warm Bhogi wishes to you and your family.',
    backdrop: 'dark',
  },
  'Makar Sankranti': {
    greeting: 'Happy Sankranti',
    motif: 'kites drawn as diamond roof trusses and structural frames flying above a courtyard home in section, their strings becoming dimension lines down to a rangoli drawn in plan at the entrance',
    colours: 'saffron, turquoise, magenta and sunrise gold',
    line: 'Every good design is a kite: light, balanced and well anchored.',
    wish: 'May your Sankranti be bright, sweet and full of new heights.',
    backdrop: 'light',
  },
  'Republic Day': {
    greeting: 'Happy Republic Day',
    motif: 'a contemporary facade elevation in three horizontal bands of material, saffron sandstone, white plaster and green planting, with the Ashoka chakra drawn as a fine 24-spoke compass rosette in the centre',
    colours: 'saffron, white, India green and navy blue',
    line: 'Built on a strong constitution, like every good structure.',
    wish: 'Proud to design and build in India. Happy Republic Day.',
    backdrop: 'light',
  },
  'Maha Shivaratri': {
    greeting: 'Maha Shivaratri',
    motif: 'a temple-inspired prayer room in section with a stepped shikhara outline in fine lines, brass lamps glowing along the steps and a crescent moon drawn with construction arcs above',
    colours: 'deep indigo night, brass gold and soft white',
    line: 'Stillness is also a design element.',
    wish: 'Wishing you a peaceful and blessed Maha Shivaratri.',
    backdrop: 'dark',
  },
  "International Women's Day": {
    greeting: "Happy Women's Day",
    motif: 'a drafting table in plan with a T-square, scale rule and pencil, the drawings on it growing into a graceful building elevation with arches and planting',
    colours: 'soft rose, gold and sage green',
    line: 'Designed, drawn, detailed and delivered, by remarkable women.',
    wish: 'Celebrating the women who design and build with us.',
    backdrop: 'light',
  },
  'Eid ul-Fitr': {
    greeting: 'Eid Mubarak',
    motif: 'a crescent moon and hanging lanterns formed from pointed arches, jaali screen patterns and dome sections in fine linework, with a softly lit courtyard and a festive table in plan below',
    colours: 'emerald green, warm gold and ivory',
    line: 'Light through a jaali is architecture at its most generous.',
    wish: 'Eid Mubarak. May your home be filled with peace and togetherness.',
    backdrop: 'dark',
  },
  Holi: {
    greeting: 'Happy Holi',
    motif: 'a white courtyard home in section with bursts of colour drawn as overlapping colour swatches, material samples and paint chips flying across geometric construction lines',
    colours: 'vivid pink, yellow, green, blue and orange on white',
    line: 'Every colour palette starts somewhere. Ours starts today.',
    wish: 'Wishing you a joyful, colourful Holi.',
    backdrop: 'light',
  },
  Ugadi: {
    greeting: 'Happy Ugadi',
    motif: 'a traditional home entrance in elevation with a mango-leaf toran drawn as a repeating architectural frieze, a fresh rangoli in plan at the threshold and a sunrise of drafting arcs behind',
    colours: 'mango-leaf green, turmeric yellow and marigold orange',
    line: 'A new year begins at the threshold. We design those too.',
    wish: 'Wishing you a sweet and prosperous Ugadi.',
    backdrop: 'light',
  },
  'Sri Rama Navami': {
    greeting: 'Sri Rama Navami',
    motif: 'a calm prayer corner in section with a carved wooden mandapa outline, flowers and diyas, and a bow-shaped arch formed by a single elegant structural curve',
    colours: 'saffron, marigold and soft gold',
    line: 'Some spaces are designed for stillness and devotion.',
    wish: 'Wishing you peace and blessings this Sri Rama Navami.',
    backdrop: 'light',
  },
  'Bakrid (Eid ul-Adha)': {
    greeting: 'Eid Mubarak',
    motif: 'a gracious dining room in section beneath arched openings and a jaali screen, a long family table in plan, lanterns glowing, and a crescent drawn with construction arcs',
    colours: 'emerald, gold and warm ivory',
    line: 'The best rooms are designed around the people at the table.',
    wish: 'Eid Mubarak to you and your family.',
    backdrop: 'dark',
  },
  'Telangana Formation Day': {
    greeting: 'Happy Telangana Formation Day',
    motif: 'the Kakatiya arch (Thoranam) drawn in precise architectural linework, framing a Hyderabad skyline in elevation and a modern home with Pochampally ikat patterns on a screen',
    colours: 'pink, gold and deep green',
    line: 'Proud of where we build, and of what this land has built before us.',
    wish: 'Happy Telangana Formation Day.',
    backdrop: 'light',
  },
  'World Environment Day': {
    greeting: 'World Environment Day',
    motif: 'a leaf whose veins are drawn as a site plan with courtyards, water channels and trees, beside a green terrace house section with solar shading and rain-water lines',
    colours: 'leaf green, earth brown and water blue',
    line: 'The greenest building is the one designed with nature, not against it.',
    wish: 'Let us build for the planet as much as for ourselves.',
    backdrop: 'light',
  },
  'Independence Day': {
    greeting: 'Happy Independence Day',
    motif: 'a contemporary facade in three bands of saffron stone, white plaster and green planting, with a 24-spoke chakra as a fine compass rosette and soaring structural lines like a rising flag pole',
    colours: 'saffron, white, India green and navy blue',
    line: 'Freedom to dream, and the skill to build it.',
    wish: 'Happy Independence Day from all of us at PRDS.',
    backdrop: 'light',
  },
  'Raksha Bandhan': {
    greeting: 'Happy Raksha Bandhan',
    motif: 'a rakhi drawn as a circular floor plan with a decorative rosette centre, its threads becoming dimension lines that tie two homes together in elevation',
    colours: 'rose, gold and saffron',
    line: 'Strong bonds, like strong joints, are made with care.',
    wish: 'Happy Raksha Bandhan to you and your family.',
    backdrop: 'light',
  },
  'Vinayaka Chavithi': {
    greeting: 'Happy Vinayaka Chavithi',
    motif: 'an eco-friendly pooja room in section with a lotus drawn as layered plan geometry, a plate of modaks, marigold garlands and brass lamps; no figure of the deity',
    colours: 'marigold orange, vermilion and gold',
    line: 'Every good beginning deserves a well-designed start.',
    wish: 'Wishing you a blessed and eco-friendly Vinayaka Chavithi.',
    backdrop: 'light',
  },
  "Engineers' Day": {
    greeting: "Happy Engineers' Day",
    motif: 'a structural frame in axonometric with beams, columns and a cantilever, load arrows and bending diagrams drawn in fine lines, a finished home emerging from the frame',
    colours: 'steel blue, concrete grey and safety yellow',
    line: 'We draw it. They make it stand.',
    wish: 'Thank you to every engineer and site team who builds our designs.',
    backdrop: 'dark',
  },
  'Bathukamma begins': {
    greeting: 'Happy Bathukamma',
    motif: 'a Bathukamma flower stack drawn as stacked circular floor plates of a tower, each floor a ring of flowers in plan, rising in a cone with a soft glow at the top',
    colours: 'pink celosia, yellow tangedu, purple and green',
    line: 'Layer by layer, beautifully stacked. A Bathukamma is great architecture.',
    wish: 'Wishing you a colourful and joyful Bathukamma.',
    backdrop: 'light',
  },
  'World Architecture Day': {
    greeting: 'World Architecture Day',
    motif: 'a pencil sketch of a home turning into its finished building from left to right: plan, section, elevation and a real photograph-like slice of stone, timber and glass',
    colours: 'graphite grey, warm timber and gold',
    line: 'Every building starts as a line on paper.',
    wish: 'Happy World Architecture Day to everyone who designs and builds.',
    backdrop: 'light',
  },
  Dussehra: {
    greeting: 'Happy Dussehra',
    motif: 'a grand entrance gateway in elevation decorated with marigold garlands and mango leaves, an arrow drawn as a long dimension line arcing across, and a toran frieze above',
    colours: 'marigold orange, vermilion red and gold',
    line: 'Good design always wins. So does good.',
    wish: 'Wishing you a victorious and joyful Dussehra.',
    backdrop: 'light',
  },
  Deepavali: {
    greeting: 'Happy Diwali',
    motif: 'a diya drawn as a precise architectural section, its flame becoming a warm light cone; around it a contemporary villa elevation at dusk with diyas lining the steps and lamp light washing a stone wall',
    colours: 'warm gold, deep maroon and amber',
    line: 'Good lighting design was invented a few thousand years ago. It was called a diya.',
    wish: 'Wishing you a bright, safe and joyful Diwali.',
    backdrop: 'dark',
  },
}

/** A plain fallback so every festival works even before it has its own recipe. */
function fallback(f: Festival): FestivalArt {
  return {
    greeting: f.name,
    motif: `${f.idea}, reimagined as architecture: its symbol drawn with blueprint lines, plans and sections, with small vignettes of a beautiful Indian home`,
    colours: 'warm gold with festive accents',
    line: 'Great spaces are made for moments like this.',
    wish: `Warm wishes on ${f.name} from all of us at PRDS.`,
    backdrop: 'dark',
  }
}

export function artFor(f: Festival): FestivalArt {
  return ART[f.name] ?? fallback(f)
}

/** What goes to the image model as the subject (the style recipe is added by the server). */
export function artIdea(a: FestivalArt, backdrop: Backdrop, picks: Record<string, Treatment> = {}): string {
  const bg = backdrop === 'dark' ? 'a plain deep charcoal-black paper background' : 'a plain warm ivory paper background'
  const lines = ELEMENTS.filter((e) => picks[e.id] === 'lines').map((e) => e.lines)
  const real = ELEMENTS.filter((e) => picks[e.id] === 'real').map((e) => e.real)
  const parts = [
    `${a.motif}.`,
    lines.length ? `As fine line art only: ${lines.join(', ')}.` : '',
    real.length ? `As real, photo-like textured slices: ${real.join(', ')}.` : '',
    `Colours: ${a.colours}.`,
    `Centred on ${bg}, with wide empty margins so every edge is plain background.`,
  ]
  return parts.filter(Boolean).join(' ').slice(0, 800)
}

/** Festivals from today on, nearest first. */
export function upcomingFestivals(now = Date.now(), count = 8): Festival[] {
  const today = new Date(now + 330 * 60000).toISOString().slice(0, 10)
  return FESTIVALS.filter((f) => f.date >= today).slice(0, count)
}

/** Days from today (IST) to a YYYY-MM-DD date. */
export function daysUntil(date: string, now = Date.now()): number {
  const today = new Date(now + 330 * 60000).toISOString().slice(0, 10)
  return Math.round((Date.parse(date) - Date.parse(today)) / 86400000)
}
