// Guided prompt builder: the questions, their answers, and how each answer reads inside the prompt.
// Every answer has a short label for the button and a phrase written the way image and video models
// understand best (concrete nouns, materials, light, lens). Pure data, no network.

export type Target = 'image' | 'clip'
export type Space = 'interior' | 'exterior' | 'landscape'

export interface Opt { id: string; label: string; say: string; hint?: string; swatch?: string[]; grad?: string }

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
  extra: { chip: 'bg-slate-700 text-white', soft: 'bg-slate-50 text-slate-900 ring-slate-200', mark: 'bg-slate-100 text-slate-900', dot: 'bg-slate-500', grad: 'from-slate-500 to-slate-700' },
} as const
export type ToneId = keyof typeof TONE

export const SPACES: Opt[] = [
  { id: 'interior', label: 'Interior', say: 'interior' },
  { id: 'exterior', label: 'Exterior', say: 'exterior' },
  { id: 'landscape', label: 'Landscape', say: 'landscape' },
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
    { id: 'staircase', label: 'Staircase / double height', say: 'double-height staircase hall' },
  ],
  exterior: [
    { id: 'villa', label: 'Villa', say: 'contemporary villa' },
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
}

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
]

export const MATERIALS: Opt[] = [
  { id: 'teak', label: 'Teak wood', say: 'teak wood' },
  { id: 'marble', label: 'Italian marble', say: 'Italian marble' },
  { id: 'kota', label: 'Kota / granite stone', say: 'Kota stone' },
  { id: 'brick', label: 'Exposed brick', say: 'exposed brick' },
  { id: 'concrete', label: 'Exposed concrete', say: 'board-formed concrete' },
  { id: 'fluted', label: 'Fluted panels', say: 'fluted wood panels' },
  { id: 'cane', label: 'Cane / rattan', say: 'cane and rattan' },
  { id: 'jaali', label: 'Jaali screen', say: 'a carved jaali screen' },
  { id: 'brass', label: 'Brass accents', say: 'brass accents' },
  { id: 'glass', label: 'Large glass', say: 'floor-to-ceiling glass' },
  { id: 'terrazzo', label: 'Terrazzo', say: 'terrazzo flooring' },
  { id: 'lime', label: 'Lime plaster', say: 'textured lime plaster walls' },
]

export const DECOR: Opt[] = [
  { id: 'urli', label: 'Brass urli with flowers', say: 'a brass urli with floating flowers' },
  { id: 'tanjore', label: 'Tanjore painting', say: 'a Tanjore painting' },
  { id: 'nataraja', label: 'Bronze sculpture', say: 'a bronze Nataraja sculpture' },
  { id: 'jhoola', label: 'Swing (jhoola)', say: 'a wooden jhoola swing' },
  { id: 'rug', label: 'Hand-knotted rug', say: 'a hand-knotted rug' },
  { id: 'plants', label: 'Indoor plants', say: 'large indoor plants' },
  { id: 'pendants', label: 'Pendant lights', say: 'sculptural pendant lights' },
  { id: 'art', label: 'Modern art', say: 'a large abstract artwork' },
  { id: 'books', label: 'Books & shelves', say: 'open shelves with books and pottery' },
  { id: 'diyas', label: 'Diyas & rangoli', say: 'diyas and a rangoli' },
  { id: 'water', label: 'Water feature', say: 'a small water feature' },
  { id: 'kalamkari', label: 'Kalamkari textile', say: 'Kalamkari textiles' },
]

export const LIGHTS: Opt[] = [
  { id: 'morning', label: 'Morning sun', say: 'soft morning sunlight streaming in', grad: 'from-sky-200 via-amber-100 to-yellow-200' },
  { id: 'day', label: 'Bright day', say: 'bright, even daylight', grad: 'from-sky-300 to-sky-100' },
  { id: 'golden', label: 'Golden hour', say: 'warm golden-hour light with long shadows', grad: 'from-amber-300 via-orange-300 to-rose-300' },
  { id: 'dusk', label: 'Dusk', say: 'blue-hour dusk with the lights just on', grad: 'from-indigo-400 via-purple-400 to-orange-300' },
  { id: 'night', label: 'Night', say: 'night, lit by warm interior lights', grad: 'from-slate-800 via-indigo-900 to-amber-700' },
  { id: 'monsoon', label: 'Monsoon', say: 'soft overcast monsoon light, wet surfaces', grad: 'from-slate-400 via-teal-300 to-slate-300' },
]

export const OPENINGS: Opt[] = [
  { id: 'none', label: 'No window in shot', say: '' },
  { id: 'window', label: 'Large window', say: 'a large window' },
  { id: 'balcony', label: 'Balcony', say: 'an open balcony' },
  { id: 'french', label: 'French doors', say: 'tall French doors' },
  { id: 'skylight', label: 'Skylight', say: 'a skylight above' },
]

export const VIEWS: Opt[] = [
  { id: 'city', label: 'City skyline', say: 'the Hyderabad city skyline' },
  { id: 'garden', label: 'Green garden', say: 'a lush green garden' },
  { id: 'pool', label: 'Pool', say: 'a swimming pool' },
  { id: 'hills', label: 'Rocky hills', say: 'Deccan rocky hills and trees' },
  { id: 'lake', label: 'Lake', say: 'a calm lake' },
  { id: 'courtyard', label: 'Courtyard', say: 'an inner courtyard' },
]

export const ANGLES: Opt[] = [
  { id: 'eye', label: 'Eye level', say: 'shot at eye level', hint: 'Natural, like walking in' },
  { id: 'corner', label: 'From the corner', say: 'shot from one corner to show the whole space', hint: 'Shows the most' },
  { id: 'low', label: 'Low angle', say: 'low-angle shot looking up', hint: 'Grand, tall' },
  { id: 'top', label: 'Top-down', say: 'top-down overhead shot', hint: 'Plans, tables' },
  { id: 'door', label: 'Through a doorway', say: 'framed through a doorway', hint: 'Depth, layers' },
  { id: 'drone', label: 'Drone / aerial', say: 'aerial drone view', hint: 'Exteriors, plots' },
]

export const ZOOMS: Opt[] = [
  { id: 'wide', label: 'Wide', say: 'wide-angle 16mm lens' },
  { id: 'medium', label: 'Medium', say: '35mm lens' },
  { id: 'close', label: 'Close-up', say: '85mm lens, close-up on details and textures' },
]

export const MOODS: Opt[] = [
  { id: 'calm', label: 'Calm', say: 'calm and serene' },
  { id: 'cosy', label: 'Cosy', say: 'warm and cosy' },
  { id: 'grand', label: 'Grand', say: 'grand and luxurious' },
  { id: 'fresh', label: 'Fresh & airy', say: 'fresh and airy' },
  { id: 'festive', label: 'Festive', say: 'joyful and festive' },
]

export const PEOPLE: Opt[] = [
  { id: 'none', label: 'Nobody', say: 'no people' },
  { id: 'family', label: 'A family', say: 'an Indian family relaxing, faces turned away' },
  { id: 'couple', label: 'A couple', say: 'a young Indian couple, seen from behind' },
  { id: 'blur', label: 'Motion blur person', say: 'one person walking, softly motion-blurred' },
]

export const OCCASIONS: Opt[] = [
  { id: 'none', label: 'Everyday', say: '' },
  { id: 'diwali', label: 'Diwali', say: 'decorated for Diwali with diyas and marigolds' },
  { id: 'sankranti', label: 'Sankranti', say: 'decorated for Sankranti with rangoli and kites' },
  { id: 'ugadi', label: 'Ugadi', say: 'decorated for Ugadi with mango-leaf torans' },
  { id: 'christmas', label: 'Christmas', say: 'decorated for Christmas with a tree and warm lights' },
]

/** Camera moves for reel clips (Kling). */
export const MOVES: Opt[] = [
  { id: 'push', label: 'Slow push-in', say: 'slow dolly push-in', hint: 'Draws you in' },
  { id: 'pan', label: 'Pan left to right', say: 'slow pan from left to right', hint: 'Shows width' },
  { id: 'orbit', label: 'Orbit around', say: 'smooth half-orbit around the centre of the room', hint: 'Shows depth' },
  { id: 'tilt', label: 'Tilt up', say: 'slow tilt up from the floor to the ceiling', hint: 'Height, ceilings' },
  { id: 'walk', label: 'Walk through door', say: 'steady walk-through from the doorway into the room', hint: 'Like a visit' },
  { id: 'rise', label: 'Drone rise', say: 'drone rising slowly to reveal the building', hint: 'Exteriors' },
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
  { id: 'steam', label: 'Steam from chai', say: 'steam rising from a cup of chai' },
]

export interface Recipe {
  target: Target
  space: Space
  room: string
  style: string
  palette: string
  materials: string[]
  decor: string[]
  light: string
  opening: string
  view: string
  angle: string
  zoom: string
  mood: string
  people: string
  occasion: string
  move: string
  pace: string
  alive: string[]
  extra: string
}

export const START: Recipe = {
  target: 'image', space: 'interior', room: 'living', style: 'indo', palette: 'warm', materials: ['teak', 'kota', 'brass'], decor: ['urli', 'jhoola', 'plants'],
  light: 'golden', opening: 'balcony', view: 'city', angle: 'corner', zoom: 'wide', mood: 'calm', people: 'none', occasion: 'none',
  move: 'push', pace: 'slow', alive: ['curtains'], extra: '',
}

/** Ready-made starting points the person can tap and then change. */
export const PRESETS: { id: string; label: string; sub: string; grad: string; r: Partial<Recipe> }[] = [
  { id: 'villa', label: 'Villa at dusk', sub: 'Exterior · lights on', grad: 'from-indigo-500 via-purple-500 to-orange-400',
    r: { space: 'exterior', room: 'villa', style: 'contemporary', palette: 'charcoal', materials: ['concrete', 'teak', 'glass'], decor: ['water', 'plants'], light: 'dusk', opening: 'none', angle: 'low', zoom: 'wide', mood: 'grand', move: 'rise' } },
  { id: 'kitchen', label: 'Morning kitchen', sub: 'Olive & oak', grad: 'from-lime-400 via-emerald-400 to-teal-500',
    r: { space: 'interior', room: 'kitchen', style: 'modern', palette: 'olive', materials: ['fluted', 'terrazzo', 'brass'], decor: ['plants', 'pendants'], light: 'morning', opening: 'window', view: 'garden', angle: 'eye', zoom: 'medium', mood: 'fresh', alive: ['steam'], move: 'pan' } },
  { id: 'pooja', label: 'Pooja room', sub: 'Brass & teak', grad: 'from-amber-400 via-orange-500 to-rose-500',
    r: { space: 'interior', room: 'pooja', style: 'traditional', palette: 'ivory', materials: ['teak', 'jaali', 'brass', 'marble'], decor: ['urli', 'diyas'], light: 'night', opening: 'none', angle: 'eye', zoom: 'medium', mood: 'calm', alive: ['lights'], move: 'push' } },
  { id: 'diwali', label: 'Diwali living room', sub: 'Festive greeting', grad: 'from-rose-500 via-fuchsia-500 to-amber-400',
    r: { space: 'interior', room: 'living', style: 'indo', palette: 'earthy', materials: ['teak', 'brass'], decor: ['diyas', 'urli', 'kalamkari'], light: 'night', occasion: 'diwali', mood: 'festive', opening: 'balcony', view: 'city', angle: 'corner', zoom: 'wide' } },
  { id: 'courtyard', label: 'Courtyard garden', sub: 'Landscape · monsoon', grad: 'from-teal-400 via-emerald-500 to-green-600',
    r: { space: 'landscape', room: 'courtyard', style: 'tropical', palette: 'sage', materials: ['kota', 'lime'], decor: ['water', 'plants'], light: 'monsoon', opening: 'none', angle: 'top', zoom: 'wide', mood: 'calm', alive: ['water', 'leaves'], move: 'tilt' } },
]
