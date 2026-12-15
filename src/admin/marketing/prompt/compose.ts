// Turns the person's answers into a prompt. The result is a list of coloured pieces (so the preview can
// show which answer wrote which words) that join into one plain prompt for Nano Banana or Kling. Free: runs in the browser.
// Order follows what the models respond to best: subject and setting first; for Kling the camera move comes
// straight after the subject, then the look of the scene; light and lens; then mood and what to keep out.
import {
  ALIVE, ANGLES, AVOIDS, CEILINGS, DECOR, FINISHES, FOCUS, FORMATS, FURNITURE, HOMES, LIGHTS, MATERIALS, MOODS, MOVES, OCCASIONS, OPENINGS,
  PACES, PALETTES, PEOPLE, ROOMS, ROOM_FOR_WORDS, STOREYS, STYLES, VIEWS, ZOOMS, fits,
  type Opt, type Recipe, type ToneId,
} from './options'

export interface Piece { text: string; tone?: ToneId }

const say = (list: Opt[], id: string) => list.find((o) => o.id === id)?.say ?? ''
const many = (list: Opt[], ids: string[]) => {
  const words = ids.map((id) => say(list, id)).filter(Boolean)
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}
/** Only the picks that still apply to this space and room (a switch from interior to exterior drops sofa etc.). */
export const valid = (list: Opt[], ids: string[], r: Recipe) => {
  const ok = new Set(fits(list, r.space, r.room).map((o) => o.id))
  return ids.filter((id) => ok.has(id))
}
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
export const inside = (r: Pick<Recipe, 'space'>) => r.space === 'interior' || r.space === 'commercial'

/** Builds the prompt. `photo` = animating the person's own start photo: describe only the movement. */
export function compose(r: Recipe, photo = false): Piece[] {
  const out: Piece[] = []
  const add = (text: string, tone?: ToneId) => { if (text) out.push({ text, tone }) }
  const clip = r.target === 'clip'

  const camera = () => {
    add('Camera: ')
    add(say(MOVES, r.move), 'motion')
    add(', ')
    add(say(PACES, r.pace), 'motion')
    add('. ')
    if (r.alive.length) { add(cap(many(ALIVE, r.alive)), 'motion'); add('. ') }
  }

  if (photo) {
    add('Animate this photo. ')
    camera()
    add('Keep the architecture, furniture, materials and colours exactly as in the photo; do not add or remove objects. ')
    const light = r.move === 'timelapse' ? '' : say(LIGHTS, r.light)
    if (light) { add('Keep the light consistent: '); add(light, 'light'); add('. ') }
    if (r.extra.trim()) add(r.extra.trim().replace(/([^.!?])$/, '$1.'), 'extra')
    return tidy(out)
  }

  // 1. Subject and setting.
  const style = say(STYLES, r.style)
  const room = say(ROOMS[r.space], r.room)
  add(/^[AEIOU]/i.test(style) ? 'An ' : 'A ')
  add(style, 'style')
  add(' ')
  if (r.space === 'exterior') { add(say(STOREYS, r.storeys), 'space'); add(' ') }
  add(room, 'space')
  if (r.space === 'interior') { add(' in '); add(say(HOMES, r.home), 'space') }
  else if (r.space === 'furniture') add(', photographed in a styled Hyderabad home')
  else add(' in Hyderabad, India')
  const occasion = say(OCCASIONS, r.occasion)
  if (occasion) { add(', '); add(occasion, 'extra') }
  add(', with ')
  add(say(FINISHES, r.finish), 'style')
  add('. ')

  // 2. Kling reads the movement best right after the subject.
  if (clip) camera()

  // 3. What it looks like.
  add('Colour palette: ')
  add(r.paletteText.trim() || say(PALETTES, r.palette), 'colour')
  add('. ')
  const mats = valid(MATERIALS, r.materials, r)
  if (mats.length) { add('Materials: '); add(many(MATERIALS, mats), 'material'); add('. ') }
  const furn = valid(FURNITURE, r.furniture, r)
  if (furn.length) { add('Featuring '); add(many(FURNITURE, furn), 'decor'); add('. ') }
  const decor = valid(DECOR, r.decor, r)
  if (decor.length) {
    add(r.space === 'exterior' ? 'Design features: ' : r.space === 'landscape' ? 'Garden elements: ' : 'Styled with ')
    add(many(DECOR, decor), 'decor')
    add('. ')
  }
  const ceiling = inside(r) ? say(CEILINGS, r.ceiling) : ''
  if (ceiling) { add(cap(ceiling), 'material'); add('. ') }

  // 4. Light, view, lens.
  add(cap(say(LIGHTS, r.light)), 'light')
  add('. ')
  const opening = inside(r) ? say(OPENINGS, r.opening) : ''
  if (opening) {
    add(`${cap(opening)} opens to `, 'view')
    add(say(VIEWS, r.view), 'view')
    add('. ')
  }
  add(cap(say(ANGLES, r.angle)), 'camera')
  add(', ')
  add(say(ZOOMS, r.zoom), 'camera')
  if (!clip) { add(', '); add(say(FOCUS, r.focus), 'camera') }
  add('. ')
  const frame = clip ? '' : say(FORMATS, r.format)
  if (frame) { add(cap(frame), 'camera'); add('. ') }
  const words = clip ? '' : say(ROOM_FOR_WORDS, r.words)
  if (words) { add(cap(words), 'camera'); add('. ') }

  // 5. Feeling, people, what to keep out, anything else.
  add('Mood: ')
  add(say(MOODS, r.mood), 'extra')
  add(', ')
  add(say(PEOPLE, r.people), 'extra')
  add('. ')
  if (r.avoid.length && !clip) { add('Keep out: '); add(many(AVOIDS, r.avoid), 'extra'); add('. ') }
  if (r.extra.trim()) add(r.extra.trim().replace(/([^.!?])$/, '$1.'), 'extra')
  return tidy(out)
}

const tidy = (out: Piece[]) => out.map((p, i) => (i === out.length - 1 ? { ...p, text: p.text.trimEnd() } : p))

/** What the studios add on the server anyway, shown so the person knows it is covered. */
export const ADDED: Record<'image' | 'clip', string> = {
  image: 'magazine quality, true vertical lines, no text, logos or watermarks, no distorted lines or faces, calm space in a corner for your logo',
  clip: 'slow cinematic camera, photorealistic, vertical 9:16 for reels, 5 seconds, no text on screen; Kling is also told to avoid warped lines, blur and close-up faces',
}

/** Longest text each studio accepts (image idea 800, reel shot 900). */
export const LIMIT: Record<'image' | 'clip', number> = { image: 800, clip: 900 }

export const promptText = (r: Recipe, photo = false) => compose(r, photo).map((p) => p.text).join('')

/** How much detail the answers give, for the little strength bar (out of 10). */
export function strength(r: Recipe, photo = false): number {
  if (photo) return Math.min(10, 6 + (r.alive.length ? 2 : 0) + (r.extra.trim() ? 2 : 0))
  let s = 3 // space, room and style always have an answer
  if (r.materials.length) s += 1
  if (r.materials.length >= 2) s += 1
  if (r.decor.length || r.furniture.length) s += 1
  s += 1 // colours always chosen
  if (r.light) s += 1
  if (r.angle && r.zoom) s += 1
  if (r.target === 'image' ? r.avoid.length > 0 || r.words !== 'none' : r.alive.length > 0) s += 1
  return Math.min(10, s)
}
