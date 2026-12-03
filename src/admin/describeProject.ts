import type { Project } from '../lib/types'

/**
 * Writes a project summary and story from the details the studio typed in. Everything runs in the browser,
 * with no paid service. It only states what was entered (name, category, place, areas, rooms, materials,
 * style, services, year and status). Linking words use architectural language, but no new facts are added.
 */

export interface DescribeInput {
  project: Project
  rooms: string
  materials: string
  style: string
  notes: string
}

const list = (items: string[]) => {
  const xs = items.map((x) => x.trim()).filter(Boolean)
  if (xs.length <= 1) return xs[0] ?? ''
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}
const split = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
const fmt = (n: number) => n.toLocaleString('en-IN')
const pick = <T,>(options: T[], seed: number, salt: number) => options[(seed + salt) % options.length]

export function describeProject({ project: p, rooms, materials, style, notes }: DescribeInput, seed = 0): { summary: string; story: string } {
  const kind = p.category === 'commercial' ? 'commercial' : 'residential'
  const place = p.showLocation && p.location.trim() ? p.location.trim() : ''
  const roomList = split(rooms)
  const materialList = split(materials)
  const styleText = style.trim() ? lower(style.trim()) : ''
  const services = p.services.map((x) => x.toLowerCase())
  const status = p.projectStatus.trim()

  // Summary: one or two sentences for project cards.
  const opener = pick(
    [
      `A ${kind} project${place ? ` in ${place}` : ''}`,
      `${p.title.trim() || 'This project'} is a ${kind} space${place ? ` in ${place}` : ''}`,
      `A ${styleText ? `${styleText} ` : ''}${kind} project${place ? ` in ${place}` : ''}`,
    ],
    seed,
    0,
  )
  const summaryBits = [opener]
  if (styleText && !opener.includes(styleText)) summaryBits.push(`shaped by a ${styleText} design language`)
  if (materialList.length) summaryBits.push(`with a palette of ${list(materialList.slice(0, 3))}`)
  let summary = summaryBits.join(', ') + '.'
  if (services.length) summary += ` ${pick(['Delivered by the studio through', 'The studio’s scope covered', 'Our scope included'], seed, 1)} ${list(services)}.`

  // Story: short paragraphs, each built only from entered details.
  const paras: string[] = []

  const intro: string[] = []
  intro.push(
    `${p.title.trim() || 'This project'} is a ${kind} project${place ? ` in ${place}` : ''} by Prashanth Reddy Design Studio${p.year.trim() ? `, ${status && /complet/i.test(status) ? 'completed in' : 'from'} ${p.year.trim()}` : ''}.`,
  )
  if (styleText) {
    intro.push(
      pick(
        [
          `The design follows a ${styleText} language, with each space considered for its proportion, light and use.`,
          `Its architectural language is ${styleText}, carried consistently from the overall massing to the interior detailing.`,
          `A ${styleText} vocabulary guides the design, from the spatial planning through to the finishes.`,
        ],
        seed,
        2,
      ),
    )
  }
  paras.push(intro.join(' '))

  const area: string[] = []
  if (p.builtUpAreaSqft) area.push(`a built-up area of ${fmt(p.builtUpAreaSqft)} sq. ft`)
  if (p.plotAreaSqyd) area.push(`a plot of ${fmt(p.plotAreaSqyd)} sq. yd`)
  if (p.interiorAreaSqft) area.push(`${fmt(p.interiorAreaSqft)} sq. ft of interiors`)
  if (area.length || roomList.length) {
    let t = area.length ? `The project spans ${list(area)}.` : ''
    if (roomList.length) {
      t += `${t ? ' ' : ''}${pick(
        [
          `The spatial programme brings together the ${list(roomList.map(lower))}, planned as a clear sequence of spaces with considered circulation between them.`,
          `The plan organises the ${list(roomList.map(lower))}, with attention to how each space connects to the next.`,
          `Its programme includes the ${list(roomList.map(lower))}, each zoned for its own use within one coherent layout.`,
        ],
        seed,
        3,
      )}`
    }
    paras.push(t)
  }

  if (materialList.length) {
    paras.push(
      pick(
        [
          `The material palette of ${list(materialList)} gives the spaces texture and a tactile, lasting quality.`,
          `Materials were chosen with care: ${list(materialList)}, layered to balance warmth, texture and durability.`,
          `A restrained palette of ${list(materialList)} ties the spaces together and sets the character of the interiors.`,
        ],
        seed,
        4,
      ),
    )
  }

  if (notes.trim()) paras.push(notes.trim())

  const closing: string[] = []
  if (services.length) closing.push(`Prashanth Reddy Design Studio handled ${list(services)} for this project.`)
  if (status && !/complet/i.test(status)) closing.push(`The project is currently ${lower(status)}.`)
  if (closing.length) paras.push(closing.join(' '))

  return { summary, story: paras.filter(Boolean).join('\n\n') }
}
