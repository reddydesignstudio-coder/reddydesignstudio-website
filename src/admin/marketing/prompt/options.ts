// Guided prompt builder: the questions, their answers, and how each answer reads inside the prompt.
// Every answer has a short label for the button and a phrase written the way image and video models
// understand best (concrete nouns, materials, light, lens). An answer with `for` only shows for those
// kinds of space; one with `rooms` only for those rooms. Pure data, no network.

export type Target = 'image' | 'clip'
export type Space = 'interior' | 'exterior' | 'landscape' | 'commercial' | 'furniture'

export interface Opt { id: string; label: string; say: string; hint?: string; swatch?: string[]; grad?: string; for?: Space[]; rooms?: string[] }

/** Answers that apply to this space and room. */
export const fits = (list: Opt[], space: Space, room?: string) =>
  list.filter((o) => (!o.for || o.for.includes(space)) && (!o.rooms || (room !== undefined && o.rooms.includes(room))))


/** Category colours: each question has its own colour, used on its card and in the prompt preview. */
export const TONE = {
  space: { chip: 'bg-sky-600 text-white', soft: 'bg-sky-50 text-sky-900 ring-sky-200', mark: 'bg-sky-100 text-sky-900', dot: 'bg-sky-500', grad: 'from-sky-500 to-cyan-400' },
  style: { chip: 'bg-indigo-600 text-white', soft: 'bg-indigo-50 text-indigo-900 ring-indigo-200', mark: 'bg-indigo-100 text-indigo-900', dot: 'bg-indigo-500', grad: 'from-indigo-500 to-violet-500' },
  colour: { chip: 'bg-amber-500 text-white', soft: 'bg-amber-50 text-amber-900 ring-amber-200', mark: 'bg-amber-100 text-amber-900', dot: 'bg-amber-500', grad: 'from-amber-400 to-orange-500' },
  material: { chip: 'bg-emerald-600 text-white', soft: 'bg-emerald-50 text-emerald-900 ring-emerald-200', mark: 'bg-emerald-100 text-emerald-900', dot: 'bg-emerald-500', grad: 'from-emerald-500 to-teal-500' },
  decor: { chip: 'bg-fuchsia-600 text-white', soft: 'bg-fuchsia-50 text-fuchsia-900 ring-fuchsia-200', mark: 'bg-fuchsia-100 text-fuchsia-900', dot: 'bg-fuchsia-500', grad: 'from-fuchsia-500 to-pink-500' },
  light: { chip: 'bg-orange-500 text-white', soft: 'bg-orange-50 text-orange-900 ring-orange-200', mark: 'bg-orange-100 text-orange-900', dot: 'bg-orange-500', grad: 'from-orange-400 to-rose-500' },
  view: { chip: 'bg-teal-600 text-white', soft: 'bg-teal-50 text-teal-900 ring-teal-200', mark: 'bg-teal-100 text-teal-900', dot: 'bg-teal-500', grad: 'from-teal-500 to-emerald-400' },
  camera: { chip: 'bg-violet-600 text-white', soft: 'bg-violet-50 text-violet-900 ring-violet-200', mark: 'bg-violet-100 text-violet-900', dot: 'bg-violet-500', grad: 'from-violet-500 to-purple-600' },
  motion: { chip: 'bg-rose-600 text-white', soft: 'bg-rose-50 text-rose-900 ring-rose-200', mark: 'bg-rose-100 text-rose-900', dot: 'bg-rose-500', grad: 'from-rose-500 to-red-500' },
  dna: { chip: 'bg-cyan-600 text-white', soft: 'bg-cyan-50 text-cyan-900 ring-cyan-200', mark: 'bg-cyan-100 text-cyan-950', dot: 'bg-cyan-500', grad: 'from-cyan-500 to-sky-600' },
  extra: { chip: 'bg-slate-700 text-white', soft: 'bg-slate-50 text-slate-900 ring-slate-200', mark: 'bg-slate-100 text-slate-900', dot: 'bg-slate-500', grad: 'from-slate-500 to-slate-700' },
} as const
export type ToneId = keyof typeof TONE


const INSIDE: Space[] = ['interior', 'commercial', 'furniture']
const OUTSIDE: Space[] = ['exterior', 'landscape']

export const SPACES: Opt[] = [
  { id: 'interior', label: 'Interior', say: 'interior' },
  { id: 'exterior', label: 'Exterior', say: 'exterior' },
  { id: 'landscape', label: 'Landscape', say: 'landscape' },
  { id: 'commercial', label: 'Commercial', say: 'commercial interior' },
  { id: 'furniture', label: 'Furniture', say: 'furniture' },
]

export const ROOMS: Record<Space, Opt[]> = {
  interior: [
    { id: 'living', label: 'Living room', say: 'living room' },
    { id: 'bedroom', label: 'Master bedroom', say: 'master bedroom' },
    { id: 'kitchen', label: 'Kitchen', say: 'modular kitchen' },
    { id: 'dining', label: 'Dining', say: 'dining area' },
    { id: 'pooja', label: 'Pooja room', say: 'pooja room' },
    { id: 'kids', label: 'Kids room', say: "children's bedroom" },
    { id: 'bath', label: 'Bathroom', say: 'bathroom' },
    { id: 'foyer', label: 'Foyer', say: 'entrance foyer' },
    { id: 'office', label: 'Home office', say: 'home office' },
    { id: 'walkin', label: 'Walk-in wardrobe', say: 'walk-in wardrobe' },
    { id: 'theatre', label: 'Home theatre', say: 'home theatre' },
    { id: 'staircase', label: 'Staircase / double height', say: 'double-height staircase hall' },
  ],
  exterior: [
    { id: 'villa', label: 'Villa', say: 'villa' },
    { id: 'house', label: 'Independent house', say: 'independent house on a city plot' },
    { id: 'farmhouse', label: 'Farmhouse', say: 'farmhouse in open countryside' },
    { id: 'apartment', label: 'Apartment block', say: 'boutique apartment building' },
    { id: 'office', label: 'Office / commercial', say: 'small office building' },
  ],
  landscape: [
    { id: 'courtyard', label: 'Courtyard', say: 'central courtyard' },
    { id: 'terrace', label: 'Terrace garden', say: 'rooftop terrace garden' },
    { id: 'front', label: 'Front yard', say: 'front garden and entrance path' },
    { id: 'pool', label: 'Pool deck', say: 'swimming pool deck' },
    { id: 'balcony', label: 'Balcony garden', say: 'balcony garden' },
  ],
  commercial: [
    { id: 'workspace', label: 'Office workspace', say: 'open-plan office workspace' },
    { id: 'reception', label: 'Reception', say: 'office reception and waiting lobby' },
    { id: 'conference', label: 'Meeting room', say: 'conference room' },
    { id: 'cafe', label: 'Café / restaurant', say: 'café and restaurant' },
    { id: 'retail', label: 'Shop / showroom', say: 'boutique showroom' },
    { id: 'clinic', label: 'Clinic', say: 'calm medical clinic' },
  ],
  furniture: [
    { id: 'sofa', label: 'Sofa', say: 'custom sofa' },
    { id: 'dtable', label: 'Dining table', say: 'custom dining table with chairs' },
    { id: 'bed', label: 'Bed', say: 'custom bed with a panelled headboard' },
    { id: 'wardrobe', label: 'Wardrobe', say: 'custom wardrobe' },
    { id: 'tvunit', label: 'TV unit', say: 'custom TV unit' },
    { id: 'island', label: 'Kitchen island', say: 'custom kitchen island' },
    { id: 'mandir', label: 'Pooja unit', say: 'custom pooja mandir unit' },
    { id: 'crockery', label: 'Crockery unit', say: 'custom crockery unit' },
    { id: 'desk', label: 'Study desk', say: 'custom study desk' },
    { id: 'swing', label: 'Swing', say: 'custom indoor swing' },
  ],
}

/** Home type for interiors: sets the size and feel of the space. */
export const HOMES: Opt[] = [
  { id: 'apartment', label: 'Apartment', say: 'a 3BHK Hyderabad apartment' },
  { id: 'villa', label: 'Villa', say: 'a spacious Hyderabad villa' },
  { id: 'house', label: 'Independent house', say: 'an independent house in Hyderabad' },
  { id: 'penthouse', label: 'Penthouse', say: 'a high-rise Hyderabad penthouse' },
  { id: 'farmhouse', label: 'Farmhouse', say: 'a farmhouse outside Hyderabad' },
]

/** Height of a building for exteriors. */
export const STOREYS: Opt[] = [
  // Hyderabad terms: G = ground floor, +N = floors above it.
  { id: 'g', label: 'Ground only', say: 'ground-floor-only (G)' },
  { id: 'g1', label: 'G+1', say: 'G+1 (ground plus one floor)' },
  { id: 'g2', label: 'G+2', say: 'G+2 (ground plus two floors)' },
  { id: 'g2p', label: 'G+2 + penthouse', say: 'G+2 (ground plus two floors) with a set-back penthouse on the terrace' },
  { id: 'tall', label: 'G+3', say: 'G+3 (ground plus three floors)' },
  { id: 'g4', label: 'G+4 or taller', say: 'G+4 or taller (ground plus four or more floors)' },
]

export const STYLES: Opt[] = [
  { id: 'modern', label: 'Modern', say: 'modern', hint: 'Clean lines, open' },
  { id: 'contemporary', label: 'Contemporary', say: 'contemporary', hint: 'Today’s trends, soft' },
  { id: 'indo', label: 'Indo-contemporary', say: 'Indo-contemporary', hint: 'Indian craft, modern form' },
  { id: 'traditional', label: 'Traditional Indian', say: 'traditional South Indian', hint: 'Carved wood, brass' },
  { id: 'minimal', label: 'Minimal', say: 'minimalist', hint: 'Few things, calm' },
  { id: 'japandi', label: 'Japandi', say: 'Japandi', hint: 'Light wood, quiet' },
  { id: 'luxury', label: 'Luxury', say: 'luxurious', hint: 'Marble, gold, rich' },
  { id: 'tropical', label: 'Tropical', say: 'tropical modern', hint: 'Plants, open air' },
  { id: 'industrial', label: 'Industrial', say: 'industrial', hint: 'Brick, metal, concrete' },
  { id: 'artdeco', label: 'Art deco', say: 'art deco', hint: 'Curves, bold geometry' },
  { id: 'colonial', label: 'Colonial', say: 'Indian colonial', hint: 'Arches, verandahs' },
  { id: 'brutalist', label: 'Brutalist', say: 'soft brutalist', hint: 'Bold concrete forms' },
]

/** Budget level: keeps materials believable for the audience the post is for. */
export const FINISHES: Opt[] = [
  { id: 'smart', label: 'Smart budget', say: 'practical, budget-conscious finishes' },
  { id: 'mid', label: 'Mid-range', say: 'well-crafted mid-range finishes' },
  { id: 'premium', label: 'Premium', say: 'premium finishes' },
  { id: 'ultra', label: 'Ultra luxury', say: 'ultra-luxury bespoke finishes' },
]

export const PALETTES: Opt[] = [
  { id: 'warm', label: 'Warm neutrals', say: 'a warm neutral palette of beige, sand and soft white', swatch: ['#efe6d8', '#d8c3a5', '#b49a7a', '#7a6650'] },
  { id: 'earthy', label: 'Earthy terracotta', say: 'an earthy palette of terracotta, rust and clay', swatch: ['#e9d3bf', '#c97b55', '#a4533a', '#5e3b2b'] },
  { id: 'olive', label: 'Olive & oak', say: 'olive green with natural oak and cream', swatch: ['#f1ead8', '#c8b48a', '#7d8450', '#4c5230'] },
  { id: 'charcoal', label: 'Charcoal & brass', say: 'deep charcoal with brushed brass accents', swatch: ['#e8e2d6', '#b08d57', '#4a4a4a', '#232323'] },
  { id: 'ivory', label: 'Ivory & gold', say: 'ivory and white with gold highlights', swatch: ['#fffaf0', '#f2e6c9', '#d4af37', '#8c6d1f'] },
  { id: 'sage', label: 'Sage & cream', say: 'sage green and cream with light wood', swatch: ['#f6f1e4', '#cfd8c0', '#9caf88', '#5f7451'] },
  { id: 'blue', label: 'Indigo & white', say: 'indigo blue and white', swatch: ['#ffffff', '#c9d6ea', '#3f5d99', '#1f2f57'] },
  { id: 'mono', label: 'Monochrome', say: 'a monochrome palette of black, white and grey', swatch: ['#ffffff', '#bdbdbd', '#6b6b6b', '#111111'] },
  { id: 'jewel', label: 'Jewel tones', say: 'rich jewel tones of emerald, sapphire and mustard', swatch: ['#f3ead7', '#d4a017', '#1f6f5c', '#24386b'] },
  { id: 'pastel', label: 'Soft pastels', say: 'soft pastels of blush pink, mint and powder blue', swatch: ['#fbf4ef', '#f3c9c9', '#c9e6d6', '#c6d7ee'] },
]

export const MATERIALS: Opt[] = [
  { id: 'teak', label: 'Teak wood', say: 'teak wood' },
  { id: 'marble', label: 'Italian marble', say: 'Italian marble', for: INSIDE },
  { id: 'kota', label: 'Kota / granite stone', say: 'Kota stone' },
  { id: 'brick', label: 'Exposed brick', say: 'exposed brick' },
  { id: 'concrete', label: 'Exposed concrete', say: 'board-formed concrete' },
  { id: 'glass', label: 'Large glass', say: 'floor-to-ceiling glass' },
  { id: 'jaali', label: 'Jaali screen', say: 'a carved jaali screen' },
  { id: 'fluted', label: 'Fluted panels', say: 'fluted wood panels', for: INSIDE },
  { id: 'cane', label: 'Cane / rattan', say: 'cane and rattan', for: INSIDE },
  { id: 'brass', label: 'Brass accents', say: 'brass accents', for: INSIDE },
  { id: 'terrazzo', label: 'Terrazzo', say: 'terrazzo flooring', for: INSIDE },
  { id: 'lime', label: 'Lime plaster', say: 'textured lime plaster walls' },
  { id: 'athangudi', label: 'Athangudi tiles', say: 'patterned Athangudi tiles', for: INSIDE },
  { id: 'redoxide', label: 'Red oxide floor', say: 'a polished red oxide floor', for: INSIDE },
  { id: 'woodfloor', label: 'Wooden flooring', say: 'engineered oak flooring', for: INSIDE },
  { id: 'wallpaper', label: 'Wallpaper', say: 'a textured designer wallpaper wall', for: INSIDE },
  { id: 'quartz', label: 'Quartz counters', say: 'quartz countertops', for: INSIDE },
  { id: 'leather', label: 'Leather', say: 'tan leather upholstery', for: INSIDE },
  { id: 'cladding', label: 'Stone cladding', say: 'natural stone cladding', for: OUTSIDE },
  { id: 'louvres', label: 'Wooden louvres', say: 'vertical wooden louvres', for: OUTSIDE },
  { id: 'fins', label: 'Metal fins', say: 'slim metal fins', for: OUTSIDE },
  { id: 'laterite', label: 'Laterite', say: 'laterite stone walls', for: OUTSIDE },
  { id: 'pebble', label: 'Pebble wash', say: 'pebble-wash paving', for: OUTSIDE },
]

/** Main furniture pieces; each shows only for the rooms it suits. */
export const FURNITURE: Opt[] = [
  { id: 'lsofa', label: 'L-shaped sofa', say: 'an L-shaped sofa', rooms: ['living', 'theatre'] },
  { id: 'accent', label: 'Accent armchairs', say: 'a pair of accent armchairs', rooms: ['living', 'bedroom', 'office', 'reception', 'foyer'] },
  { id: 'coffee', label: 'Stone coffee table', say: 'a stone coffee table', rooms: ['living'] },
  { id: 'tvunit', label: 'TV unit', say: 'a low TV unit with fluted panelling', rooms: ['living', 'bedroom'] },
  { id: 'bed', label: 'Upholstered bed', say: 'an upholstered bed with a tall headboard', rooms: ['bedroom', 'kids'] },
  { id: 'wardrobe', label: 'Built-in wardrobe', say: 'built-in wardrobes with profile handles', rooms: ['bedroom', 'kids', 'walkin'] },
  { id: 'island', label: 'Kitchen island', say: 'a kitchen island with bar stools', rooms: ['kitchen'] },
  { id: 'breakfast', label: 'Breakfast counter', say: 'a breakfast counter', rooms: ['kitchen', 'dining'] },
  { id: 'dtable', label: 'Dining table for six', say: 'a solid wood dining table for six', rooms: ['dining'] },
  { id: 'crockery', label: 'Crockery unit', say: 'a crockery unit with glass shutters', rooms: ['dining'] },
  { id: 'mandir', label: 'Carved mandir', say: 'a carved wooden mandir with bells', rooms: ['pooja'] },
  { id: 'vanity', label: 'Floating vanity', say: 'a floating vanity with a round mirror', rooms: ['bath'] },
  { id: 'tub', label: 'Freestanding tub', say: 'a freestanding bathtub', rooms: ['bath'] },
  { id: 'console', label: 'Console & shoe unit', say: 'a console table over a shoe cabinet', rooms: ['foyer'] },
  { id: 'desk', label: 'Study desk', say: 'a study desk with open shelves', rooms: ['office', 'kids'] },
  { id: 'bunk', label: 'Bunk bed', say: 'a playful bunk bed', rooms: ['kids'] },
  { id: 'island2', label: 'Dressing island', say: 'a glass-topped dressing island', rooms: ['walkin'] },
  { id: 'recliners', label: 'Recliners', say: 'plush recliner seats', rooms: ['theatre'] },
  { id: 'windowseat', label: 'Window seat', say: 'a cushioned window seat', rooms: ['living', 'bedroom', 'kids'] },
  { id: 'bar', label: 'Bar counter', say: 'a bar counter', rooms: ['living', 'dining', 'cafe'] },
  { id: 'bookwall', label: 'Bookshelf wall', say: 'a floor-to-ceiling bookshelf wall', rooms: ['living', 'office', 'staircase', 'workspace'] },
  { id: 'chandelier', label: 'Statement chandelier', say: 'a statement chandelier', rooms: ['staircase', 'dining', 'living', 'foyer', 'reception'] },
  { id: 'workstations', label: 'Workstations', say: 'rows of timber workstations', rooms: ['workspace'] },
  { id: 'recdesk', label: 'Reception desk', say: 'a sculpted reception desk', rooms: ['reception', 'clinic'] },
  { id: 'conftable', label: 'Meeting table', say: 'a long meeting table with ergonomic chairs', rooms: ['conference'] },
  { id: 'banquette', label: 'Banquette seating', say: 'upholstered banquette seating', rooms: ['cafe', 'reception'] },
  { id: 'display', label: 'Display shelves', say: 'lit display shelves', rooms: ['retail'] },
  { id: 'waiting', label: 'Waiting lounge', say: 'a soft waiting lounge', rooms: ['clinic', 'reception'] },
]

/** Decor inside; facade features outside; garden elements in landscapes. */
export const DECOR: Opt[] = [
  { id: 'urli', label: 'Brass urli with flowers', say: 'a brass urli with floating flowers', for: INSIDE },
  { id: 'tanjore', label: 'Tanjore painting', say: 'a Tanjore painting', for: INSIDE },
  { id: 'nataraja', label: 'Bronze sculpture', say: 'a bronze Nataraja sculpture', for: INSIDE },
  { id: 'bidri', label: 'Bidriware', say: 'Bidriware vases from Hyderabad', for: INSIDE },
  { id: 'cheriyal', label: 'Cheriyal scroll art', say: 'a Cheriyal scroll painting', for: INSIDE },
  { id: 'ikat', label: 'Pochampally ikat', say: 'Pochampally ikat cushions and throws', for: INSIDE },
  { id: 'kalamkari', label: 'Kalamkari textile', say: 'Kalamkari textiles', for: INSIDE },
  { id: 'jhoola', label: 'Swing (jhoola)', say: 'a wooden jhoola swing', for: INSIDE },
  { id: 'rug', label: 'Hand-knotted rug', say: 'a hand-knotted rug', for: INSIDE },
  { id: 'plants', label: 'Indoor plants', say: 'large indoor plants', for: INSIDE },
  { id: 'pendants', label: 'Pendant lights', say: 'sculptural pendant lights', for: INSIDE },
  { id: 'lamp', label: 'Floor lamp', say: 'an arched floor lamp', for: INSIDE },
  { id: 'art', label: 'Modern art', say: 'a large abstract artwork', for: INSIDE },
  { id: 'books', label: 'Books & pottery', say: 'open shelves with books and pottery', for: INSIDE },
  { id: 'curtains', label: 'Sheer curtains', say: 'sheer linen curtains', for: INSIDE },
  { id: 'mirror', label: 'Arched mirror', say: 'an arched mirror', for: INSIDE },
  { id: 'diyas', label: 'Diyas & rangoli', say: 'diyas and a rangoli', for: INSIDE },
  { id: 'water', label: 'Water feature', say: 'a small indoor water feature', for: INSIDE },
  { id: 'cantilever', label: 'Cantilevered balcony', say: 'a dramatic cantilevered balcony', for: ['exterior'] },
  { id: 'chajja', label: 'Deep overhangs', say: 'deep sunshade overhangs (chajjas)', for: ['exterior'] },
  { id: 'vgarden', label: 'Vertical garden', say: 'a lush vertical garden wall', for: ['exterior'] },
  { id: 'jaalifacade', label: 'Jaali facade', say: 'a perforated jaali facade screen', for: ['exterior'] },
  { id: 'porch', label: 'Car porch', say: 'a sheltered car porch', for: ['exterior'] },
  { id: 'gate', label: 'Designer gate', say: 'a designer entrance gate and compound wall', for: ['exterior'] },
  { id: 'roofdeck', label: 'Roof terrace', say: 'a landscaped roof terrace', for: ['exterior'] },
  { id: 'infinity', label: 'Infinity pool', say: 'an infinity pool', for: ['exterior', 'landscape'] },
  { id: 'facadelights', label: 'Facade lighting', say: 'warm facade uplighting', for: ['exterior'] },
  { id: 'lawn', label: 'Lawn', say: 'a soft green lawn', for: ['landscape', 'exterior'] },
  { id: 'frangipani', label: 'Frangipani tree', say: 'a frangipani tree', for: ['landscape', 'exterior'] },
  { id: 'bamboo', label: 'Bamboo', say: 'a bamboo screen', for: ['landscape'] },
  { id: 'palms', label: 'Palms', say: 'tall palms', for: ['landscape', 'exterior'] },
  { id: 'steppers', label: 'Stepping stones', say: 'stepping stones through pebbles', for: ['landscape'] },
  { id: 'deck', label: 'Wooden deck', say: 'a timber deck', for: ['landscape'] },
  { id: 'pergola', label: 'Pergola', say: 'a timber pergola with creepers', for: ['landscape', 'exterior'] },
  { id: 'firepit', label: 'Fire pit', say: 'a sunken fire pit with seating', for: ['landscape'] },
  { id: 'fountain', label: 'Water feature', say: 'a stone water feature', for: ['landscape'] },
  { id: 'tulsi', label: 'Tulsi kota', say: 'a tulsi kota at the centre', for: ['landscape'] },
  { id: 'gardenlights', label: 'Garden lights', say: 'warm garden lights', for: ['landscape'] },
  { id: 'hammock', label: 'Swing / hammock', say: 'a garden swing', for: ['landscape'] },
]

export const decorTitle = (s: Space) =>
  s === 'exterior' ? 'Facade features' : s === 'landscape' ? 'Garden elements' : s === 'furniture' ? 'Styling around it' : 'Decor & artefacts'

export const CEILINGS: Opt[] = [
  { id: 'plain', label: 'Plain', say: '' },
  { id: 'cove', label: 'Cove-lit false ceiling', say: 'a false ceiling with hidden cove lighting' },
  { id: 'rafters', label: 'Wooden rafters', say: 'a sloping ceiling with wooden rafters' },
  { id: 'exposed', label: 'Exposed concrete', say: 'an exposed concrete ceiling with track lights' },
  { id: 'double', label: 'Double height', say: 'a double-height ceiling' },
  { id: 'coffered', label: 'Coffered', say: 'a coffered ceiling' },
  { id: 'panelled', label: 'Wood panelled', say: 'a slatted wood ceiling' },
]

export const LIGHTS: Opt[] = [
  { id: 'morning', label: 'Morning sun', say: 'soft morning sunlight streaming in', grad: 'from-sky-200 via-amber-100 to-yellow-200' },
  { id: 'day', label: 'Bright day', say: 'bright, even daylight', grad: 'from-sky-300 to-sky-100' },
  { id: 'golden', label: 'Golden hour', say: 'warm golden-hour light with long shadows', grad: 'from-amber-300 via-orange-300 to-rose-300' },
  { id: 'dusk', label: 'Dusk', say: 'blue-hour dusk with the lights just on', grad: 'from-indigo-400 via-purple-400 to-orange-300' },
  { id: 'night', label: 'Night', say: 'night, lit by warm interior lights', grad: 'from-slate-800 via-indigo-900 to-amber-700' },
  { id: 'monsoon', label: 'Monsoon', say: 'soft overcast monsoon light, wet surfaces', grad: 'from-slate-400 via-teal-300 to-slate-300' },
  { id: 'beams', label: 'Sunbeams', say: 'dramatic sunbeams cutting through the space with soft haze', grad: 'from-yellow-200 via-amber-200 to-stone-300' },
]

export const OPENINGS: Opt[] = [
  { id: 'none', label: 'No window in shot', say: '' },
  { id: 'window', label: 'Large window', say: 'a large window' },
  { id: 'balcony', label: 'Balcony', say: 'an open balcony' },
  { id: 'french', label: 'French doors', say: 'tall French doors' },
  { id: 'skylight', label: 'Skylight', say: 'a skylight above' },
  { id: 'courtyard', label: 'Courtyard opening', say: 'a glass wall onto an inner courtyard' },
]

export const VIEWS: Opt[] = [
  { id: 'city', label: 'City skyline', say: 'the Hyderabad city skyline' },
  { id: 'garden', label: 'Green garden', say: 'a lush green garden' },
  { id: 'pool', label: 'Pool', say: 'a swimming pool' },
  { id: 'hills', label: 'Rocky hills', say: 'Deccan rocky hills and trees' },
  { id: 'lake', label: 'Lake', say: 'a calm lake' },
  { id: 'trees', label: 'Tree tops', say: 'leafy tree tops' },
  { id: 'cityNight', label: 'City lights', say: 'glittering city lights at night' },
]

export const ANGLES: Opt[] = [
  { id: 'eye', label: 'Eye level', say: 'shot at eye level', hint: 'Natural, like walking in' },
  { id: 'corner', label: 'From the corner', say: 'shot from one corner to show the whole space', hint: 'Shows the most' },
  { id: 'sym', label: 'Straight-on', say: 'straight-on, symmetrical one-point perspective', hint: 'Neat, balanced' },
  { id: 'low', label: 'Low angle', say: 'low-angle shot looking up', hint: 'Grand, tall' },
  { id: 'top', label: 'Top-down', say: 'top-down overhead shot', hint: 'Plans, tables' },
  { id: 'door', label: 'Through a doorway', say: 'framed through a doorway', hint: 'Depth, layers' },
  { id: 'street', label: 'From the street', say: 'seen from across the street at human eye height', hint: 'Exteriors' },
  { id: 'drone', label: 'Drone / aerial', say: 'aerial drone view', hint: 'Exteriors, plots' },
]

export const ZOOMS: Opt[] = [
  { id: 'wide', label: 'Wide', say: 'wide-angle 16mm lens' },
  { id: 'medium', label: 'Medium', say: '35mm lens' },
  { id: 'close', label: 'Close-up', say: '85mm lens, close-up on details and textures' },
]

export const FOCUS: Opt[] = [
  { id: 'sharp', label: 'Everything sharp', say: 'everything in sharp focus' },
  { id: 'soft', label: 'Soft background', say: 'shallow depth of field with a softly blurred background' },
]

/** Calm empty area where the post's headline will go. */
export const ROOM_FOR_WORDS: Opt[] = [
  { id: 'none', label: 'Not needed', say: '' },
  { id: 'top', label: 'At the top', say: 'leave clean, calm empty space in the top third for a headline' },
  { id: 'bottom', label: 'At the bottom', say: 'leave clean, calm empty space in the bottom third for text' },
  { id: 'side', label: 'On one side', say: 'keep the subject to the right, leaving calm empty space on the left for text' },
]

export const MOODS: Opt[] = [
  { id: 'calm', label: 'Calm', say: 'calm and serene' },
  { id: 'cosy', label: 'Cosy', say: 'warm and cosy' },
  { id: 'grand', label: 'Grand', say: 'grand and luxurious' },
  { id: 'fresh', label: 'Fresh & airy', say: 'fresh and airy' },
  { id: 'festive', label: 'Festive', say: 'joyful and festive' },
  { id: 'moody', label: 'Moody & dramatic', say: 'moody and dramatic' },
  { id: 'playful', label: 'Playful', say: 'playful and cheerful' },
]

export const PEOPLE: Opt[] = [
  { id: 'none', label: 'Nobody', say: 'no people' },
  { id: 'family', label: 'A family', say: 'an Indian family relaxing, faces turned away' },
  { id: 'couple', label: 'A couple', say: 'a young Indian couple, seen from behind' },
  { id: 'elders', label: 'Grandparents', say: 'an elderly Indian couple relaxing, seen from the side' },
  { id: 'kids', label: 'Children playing', say: 'children playing, faces not visible' },
  { id: 'blur', label: 'Motion blur person', say: 'one person walking, softly motion-blurred' },
]

export const OCCASIONS: Opt[] = [
  { id: 'none', label: 'Everyday', say: '' },
  { id: 'gruha', label: 'Gruhapravesam', say: 'ready for a Gruhapravesam housewarming, with mango-leaf torans, marigolds and a kalash at the entrance' },
  { id: 'diwali', label: 'Diwali', say: 'decorated for Diwali with diyas and marigolds' },
  { id: 'sankranti', label: 'Sankranti', say: 'decorated for Sankranti with rangoli and kites' },
  { id: 'ugadi', label: 'Ugadi', say: 'decorated for Ugadi with mango-leaf torans' },
  { id: 'bathukamma', label: 'Bathukamma', say: 'with a colourful Bathukamma flower stack' },
  { id: 'dussehra', label: 'Dussehra', say: 'decorated for Dussehra with marigold garlands' },
  { id: 'ganesh', label: 'Ganesh Chaturthi', say: 'with an eco-friendly clay Ganesha and flowers' },
  { id: 'bonalu', label: 'Bonalu', say: 'decorated for Bonalu with neem leaves and turmeric' },
  { id: 'eid', label: 'Eid', say: 'decorated for Eid with lanterns and crescent motifs' },
  { id: 'holi', label: 'Holi', say: 'with bright Holi colours and flowers' },
  { id: 'christmas', label: 'Christmas', say: 'decorated for Christmas with a tree and warm lights' },
  { id: 'newyear', label: 'New Year', say: 'with soft New Year fairy lights' },
  { id: 'independence', label: 'Independence Day', say: 'with tasteful saffron, white and green flowers' },
]

/** How the picture is drawn (images only). Sent to the server, which swaps out "photorealistic". */
export const LOOKS: Opt[] = [
  { id: 'photo', label: 'Real photo', say: '', hint: 'Like a magazine shoot' },
  { id: 'render', label: '3D render', say: '', hint: 'Clean visualisation' },
  { id: 'sketch', label: 'Pencil sketch', say: '', hint: 'Hand-drawn concept' },
  { id: 'watercolour', label: 'Watercolour', say: '', hint: 'Soft, artistic' },
]

/** Things to keep out of the picture. */
export const AVOIDS: Opt[] = [
  { id: 'clutter', label: 'Clutter', say: 'clutter' },
  { id: 'tv', label: 'TV screens', say: 'TV screens' },
  { id: 'fans', label: 'Ceiling fans', say: 'ceiling fans' },
  { id: 'ac', label: 'AC units', say: 'air-conditioner units' },
  { id: 'wires', label: 'Wires & switches', say: 'visible wires and switchboards' },
  { id: 'cars', label: 'Cars', say: 'cars' },
  { id: 'shadows', label: 'Harsh shadows', say: 'harsh shadows' },
  { id: 'saturated', label: 'Over-bright colours', say: 'oversaturated colours' },
]

/** Camera moves for reel clips (Kling). */
export const MOVES: Opt[] = [
  { id: 'push', label: 'Slow push-in', say: 'slow dolly push-in', hint: 'Draws you in' },
  { id: 'pull', label: 'Pull back reveal', say: 'slow pull-back that reveals the whole space', hint: 'Big reveal' },
  { id: 'pan', label: 'Pan left to right', say: 'slow pan from left to right', hint: 'Shows width' },
  { id: 'orbit', label: 'Orbit around', say: 'smooth half-orbit around the centre of the space', hint: 'Shows depth' },
  { id: 'tilt', label: 'Tilt up', say: 'slow tilt up from the floor to the ceiling', hint: 'Height, ceilings' },
  { id: 'crane', label: 'Crane down', say: 'slow crane down from above to eye level', hint: 'Elegant arrival' },
  { id: 'walk', label: 'Walk through door', say: 'steady walk-through from the doorway into the room', hint: 'Like a visit' },
  { id: 'reveal', label: 'Reveal past a plant', say: 'slow sideways move past a foreground plant to reveal the space', hint: 'Cinematic' },
  { id: 'rise', label: 'Drone rise', say: 'drone rising slowly to reveal the building', hint: 'Exteriors' },
  { id: 'static', label: 'Camera still', say: 'locked-off still camera, only the scene moves', hint: 'Calm, for details' },
  { id: 'timelapse', label: 'Day to night', say: 'still camera time-lapse from late afternoon to night as the lights come on', hint: 'Shows both moods' },
]

export const PACES: Opt[] = [
  { id: 'slow', label: 'Slow & dreamy', say: 'very slow, steady and smooth' },
  { id: 'medium', label: 'Medium', say: 'smooth, medium pace' },
]

export const ALIVE: Opt[] = [
  { id: 'curtains', label: 'Curtains moving', say: 'sheer curtains moving gently in the breeze' },
  { id: 'lights', label: 'Lights turning on', say: 'lights fading on one by one' },
  { id: 'water', label: 'Water rippling', say: 'water rippling softly' },
  { id: 'leaves', label: 'Leaves swaying', say: 'leaves swaying in the wind' },
  { id: 'sun', label: 'Sunlight moving', say: 'sunlight patches slowly moving across the floor' },
  { id: 'rain', label: 'Rain outside', say: 'rain falling softly outside' },
  { id: 'diya', label: 'Diya flames', say: 'diya flames flickering' },
  { id: 'steam', label: 'Steam from chai', say: 'steam rising from a cup of chai' },
]

/** Where the picture will be used. `ratio` is the shape the image studio makes; `say` tells the model how to frame it. */
export type FormatRatio = '1:1' | '4:5' | '9:16' | '16:9'
export const FORMATS: (Opt & { ratio: FormatRatio })[] = [
  { id: 'igfeed', label: 'Instagram feed', hint: 'Portrait 4:5', ratio: '4:5', say: 'framed as a 4:5 portrait Instagram post, subject filling the frame' },
  { id: 'square', label: 'Square post', hint: 'Instagram or Facebook 1:1', ratio: '1:1', say: 'framed as a square 1:1 post, subject centred' },
  { id: 'fbfeed', label: 'Facebook feed', hint: 'Portrait 4:5', ratio: '4:5', say: 'framed as a 4:5 portrait Facebook post, bold and clear' },
  { id: 'story', label: 'Story / Reel cover', hint: 'Tall 9:16', ratio: '9:16', say: 'framed as a tall 9:16 story, subject in the middle, calm space top and bottom for text' },
  { id: 'whatsapp', label: 'WhatsApp status', hint: 'Tall 9:16', ratio: '9:16', say: 'framed as a tall 9:16 WhatsApp status, subject large in the middle' },
  { id: 'wide', label: 'Wide banner', hint: 'FB cover, website 16:9', ratio: '16:9', say: 'framed as a wide 16:9 banner, subject to one side, open space on the other' },
  { id: 'print', label: 'Print / brochure', hint: 'Portrait 4:5', ratio: '4:5', say: 'framed as a 4:5 portrait for an A4 print, crisp and richly detailed' },
]

export interface Recipe {
  target: Target
  /** Where the image will be used (sets the shape and how it is framed). Images only. */
  format: string
  space: Space
  room: string
  home: string
  storeys: string
  style: string
  finish: string
  palette: string
  paletteText: string
  materials: string[]
  furniture: string[]
  decor: string[]
  ceiling: string
  light: string
  opening: string
  view: string
  angle: string
  zoom: string
  focus: string
  words: string
  mood: string
  people: string
  occasion: string
  look: string
  avoid: string[]
  move: string
  pace: string
  alive: string[]
  extra: string
}

export const START: Recipe = {
  target: 'image', format: 'igfeed', space: 'interior', room: 'living', home: 'apartment', storeys: 'g1', style: 'indo', finish: 'premium',
  palette: 'warm', paletteText: '', materials: ['teak', 'kota', 'brass'], furniture: ['lsofa'], decor: ['urli', 'plants'],
  ceiling: 'cove', light: 'golden', opening: 'balcony', view: 'city', angle: 'corner', zoom: 'wide', focus: 'sharp', words: 'none',
  mood: 'calm', people: 'none', occasion: 'none', look: 'photo', avoid: ['clutter'], move: 'push', pace: 'slow', alive: ['curtains'], extra: '',
}

/** All recipe keys, in order (also used by the database rules for favourites). */
export const RECIPE_KEYS = Object.keys(START) as (keyof Recipe)[]

/** Ready-made starting points the person can tap and then change. */
export const PRESETS: { id: string; label: string; sub: string; grad: string; r: Partial<Recipe> }[] = [
  { id: 'villa', label: 'Villa at dusk', sub: 'Exterior · lights on', grad: 'from-indigo-500 via-purple-500 to-orange-400',
    r: { space: 'exterior', room: 'villa', storeys: 'g1', style: 'contemporary', palette: 'charcoal', materials: ['concrete', 'teak', 'glass', 'louvres'], furniture: [], decor: ['cantilever', 'infinity', 'facadelights'], light: 'dusk', opening: 'none', angle: 'low', zoom: 'wide', mood: 'grand', move: 'rise', alive: ['lights'] } },
  { id: 'kitchen', label: 'Morning kitchen', sub: 'Olive & oak', grad: 'from-lime-400 via-emerald-400 to-teal-500',
    r: { space: 'interior', room: 'kitchen', style: 'modern', palette: 'olive', materials: ['fluted', 'quartz', 'brass'], furniture: ['island'], decor: ['plants', 'pendants'], light: 'morning', opening: 'window', view: 'garden', angle: 'eye', zoom: 'medium', mood: 'fresh', alive: ['steam'], move: 'pan' } },
  { id: 'pooja', label: 'Pooja room', sub: 'Brass & teak', grad: 'from-amber-400 via-orange-500 to-rose-500',
    r: { space: 'interior', room: 'pooja', style: 'traditional', palette: 'ivory', materials: ['teak', 'jaali', 'brass', 'marble'], furniture: ['mandir'], decor: ['urli', 'diyas'], ceiling: 'panelled', light: 'night', opening: 'none', angle: 'sym', zoom: 'medium', mood: 'calm', alive: ['diya'], move: 'push' } },
  { id: 'gruha', label: 'Gruhapravesam', sub: 'Housewarming greeting', grad: 'from-rose-500 via-fuchsia-500 to-amber-400',
    r: { space: 'exterior', room: 'house', storeys: 'g1', style: 'indo', palette: 'earthy', materials: ['cladding', 'teak', 'glass'], furniture: [], decor: ['gate', 'frangipani', 'facadelights'], light: 'morning', occasion: 'gruha', mood: 'festive', opening: 'none', angle: 'street', zoom: 'wide', words: 'top' } },
  { id: 'courtyard', label: 'Courtyard garden', sub: 'Landscape · monsoon', grad: 'from-teal-400 via-emerald-500 to-green-600',
    r: { space: 'landscape', room: 'courtyard', style: 'tropical', palette: 'sage', materials: ['kota', 'lime', 'pebble'], furniture: [], decor: ['tulsi', 'fountain', 'steppers'], light: 'monsoon', opening: 'none', angle: 'top', zoom: 'wide', mood: 'calm', alive: ['rain', 'leaves'], move: 'crane' } },
  { id: 'cafe', label: 'Café interior', sub: 'Commercial · warm', grad: 'from-orange-400 via-amber-500 to-yellow-400',
    r: { space: 'commercial', room: 'cafe', style: 'industrial', palette: 'earthy', materials: ['brick', 'terrazzo', 'cane'], furniture: ['banquette', 'bar'], decor: ['pendants', 'plants'], ceiling: 'exposed', light: 'golden', opening: 'window', view: 'trees', angle: 'corner', zoom: 'wide', mood: 'cosy', people: 'blur', move: 'reveal' } },
]
