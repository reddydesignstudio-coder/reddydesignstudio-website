// Turns the person's answers into a prompt. The result is a list of coloured pieces (so the preview can
// show which answer wrote which words) that join into one plain prompt for Nano Banana or Kling. Free: runs in the browser.
import {
  ALIVE, ANGLES, DECOR, LIGHTS, MATERIALS, MOODS, MOVES, OCCASIONS, OPENINGS, PACES, PALETTES, PEOPLE, ROOMS, STYLES, VIEWS, ZOOMS,
  type Opt, type Recipe, type ToneId,
} from './options'

export interface Piece { text: string; tone?: ToneId }

const say = (list: Opt[], id: string) => list.find((o) => o.id === id)?.say ?? ''
const many = (list: Opt[], ids: string[]) => {
  const words = ids.map((id) => say(list, id)).filter(Boolean)
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

export function compose(r: Recipe): Piece[] {
  const out: Piece[] = []
  const add = (text: string, tone?: ToneId) => { if (text) out.push({ text, tone }) }
  const room = say(ROOMS[r.space], r.room)
  const style = say(STYLES, r.style)

  add(/^[AEIOU]/i.test(style) ? 'An ' : 'A ')
  add(style, 'style')
  add(' ')
  add(room, 'space')
  add(r.space === 'interior' ? ' in a Hyderabad home' : ' in Hyderabad, India')
  const occasion = say(OCCASIONS, r.occasion)
  if (occasion) { add(', '); add(occasion, 'extra') }
  add('. ')

  add('Colour palette: ')
  add(say(PALETTES, r.palette), 'colour')
  add('. ')
  if (r.materials.length) { add('Materials: '); add(many(MATERIALS, r.materials), 'material'); add('. ') }
  if (r.decor.length) { add('Styled with '); add(many(DECOR, r.decor), 'decor'); add('. ') }

  add(cap(say(LIGHTS, r.light)), 'light')
  add('. ')
  const opening = say(OPENINGS, r.opening)
  if (opening && r.space === 'interior') {
    add(`${cap(opening)} opens to `, 'view')
    add(say(VIEWS, r.view), 'view')
    add('. ')
  }

  add(cap(say(ANGLES, r.angle)), 'camera')
  add(', ')
  add(say(ZOOMS, r.zoom), 'camera')
  add('. ')
  add('Mood: ')
  add(say(MOODS, r.mood), 'extra')
  add(', ')
  add(say(PEOPLE, r.people), 'extra')
  add('. ')

  if (r.target === 'clip') {
    add('Camera: ')
    add(say(MOVES, r.move), 'motion')
    add(', ')
    add(say(PACES, r.pace), 'motion')
    if (r.alive.length) { add('; '); add(many(ALIVE, r.alive), 'motion') }
    add('. ')
  }
  if (r.extra.trim()) add(r.extra.trim().replace(/([^.!?])$/, '$1.'), 'extra')
  return out.map((p, i) => (i === out.length - 1 ? { ...p, text: p.text.trimEnd() } : p))
}

/** What the studios add on the server anyway, shown so the person knows it is covered. */
export const ADDED: Record<'image' | 'clip', string> = {
  image: 'photorealistic magazine quality, no text, logos or watermarks, no distorted lines or faces',
  clip: 'slow cinematic camera, photorealistic, vertical 9:16 for reels, 5 seconds, no text on screen',
}

/** Longest text each studio accepts (image idea 800, reel shot 600). */
export const LIMIT: Record<'image' | 'clip', number> = { image: 800, clip: 600 }

export const promptText = (r: Recipe) => compose(r).map((p) => p.text).join('')

/** How complete the answers are, for the little strength bar (out of 10). */
export function strength(r: Recipe): number {
  let s = 4 // space, room, style and palette always have an answer
  if (r.materials.length) s += 1
  if (r.materials.length >= 2) s += 1
  if (r.decor.length) s += 1
  if (r.opening !== 'none' || r.space !== 'interior') s += 1
  if (r.angle && r.zoom) s += 1
  if (r.target === 'image' || r.alive.length) s += 1
  return Math.min(10, s)
}

function cap(s: string) { return s ? s[0].toUpperCase() + s.slice(1) : s }
