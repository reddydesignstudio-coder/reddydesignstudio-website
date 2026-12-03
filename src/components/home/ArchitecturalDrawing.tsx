/**
 * A detailed architectural line drawing for the opening screen: construction lines, a structural grid,
 * the front elevation of a modern house, a ground-floor plan, levels, dimensions, a north point and
 * a scale bar. Each line draws itself in, in the order a draughtsman would put it on paper.
 * Everything is plain SVG, drawn in code, so it is sharp at any size and costs nothing to load.
 */

type Stroke = { d: string; delay: number; dur: number; w?: number }

const L = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1}L${x2} ${y2}`
const R = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`
const C = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`
const join = (...parts: string[]) => parts.join('')
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

/** Small seeded random numbers, so the sketches look the same on every visit. */
function rng(seed: number) {
  let v = seed >>> 0
  return () => {
    v = (v * 1664525 + 1013904223) >>> 0
    return v / 4294967296
  }
}

/** A smooth line through points, the way a pencil would join them. */
function smooth(pts: [number, number][]): string {
  const f = (x: number) => x.toFixed(1)
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const a = pts[i]
    const b = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    d += `C${f(a[0] + (b[0] - p0[0]) / 6)} ${f(a[1] + (b[1] - p0[1]) / 6)} ${f(b[0] - (p3[0] - a[0]) / 6)} ${f(b[1] - (p3[1] - a[1]) / 6)} ${f(b[0])} ${f(b[1])}`
  }
  return d
}

/** A loose, bumpy loop, drawn round a little more than once, like a sketched tree crown. */
function scribble(cx: number, cy: number, rx: number, ry: number, seed: number, bumps = 9, turns = 1.15): string {
  const rand = rng(seed)
  const phase = rand() * 6.28
  const n = Math.round(bumps * 5 * turns)
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const a = phase + (i / n) * Math.PI * 2 * turns
    const k = 1 + 0.11 * Math.abs(Math.sin((a * bumps) / 2)) + (rand() - 0.5) * 0.06 - 0.04 * (i / n)
    pts.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)])
  }
  return smooth(pts)
}

/** A hand-sketched tree: a slightly crooked trunk with branches and a loose crown, or a tall slim one. */
function sketchTree(x: number, ground: number, h: number, seed: number, slim = false): string {
  const rand = rng(seed)
  const lean = (rand() - 0.5) * 8
  const top = ground - h * (slim ? 0.25 : 0.45)
  const trunk = smooth([[x - 3, ground], [x - 2 + lean * 0.3, ground - h * 0.15], [x - 1 + lean, top]]) + smooth([[x + 4, ground], [x + 3 + lean * 0.3, ground - h * 0.15], [x + 2 + lean, top]])
  const branches = slim
    ? ''
    : smooth([[x + lean * 0.6, ground - h * 0.32], [x - h * 0.08, ground - h * 0.48], [x - h * 0.16, ground - h * 0.58]]) +
      smooth([[x + lean * 0.8, ground - h * 0.38], [x + h * 0.1, ground - h * 0.52], [x + h * 0.15, ground - h * 0.62]])
  const cy = ground - h * (slim ? 0.6 : 0.68)
  const rx = slim ? h * 0.13 : h * 0.3
  const ry = slim ? h * 0.38 : h * 0.3
  const crown = scribble(x + lean, cy, rx, ry, seed + 1, slim ? 14 : 9) + scribble(x + lean + rx * 0.15, cy + ry * 0.12, rx * 0.62, ry * 0.6, seed + 2, slim ? 10 : 7, 1.05)
  return trunk + branches + crown
}

/** A scale figure, as architects sketch them: a small head, a body and loose limbs. */
function person(x: number, ground: number, h: number, pose: 'stand' | 'walk' | 'point', seed: number): string {
  const rand = rng(seed)
  const j = () => (rand() - 0.5) * h * 0.02
  const head = h * 0.07
  const neck = ground - h + head * 2
  const hip = ground - h * 0.48
  const sh = neck + h * 0.05
  const body = smooth([[x + j(), neck], [x + j() + h * 0.01, sh + h * 0.12], [x + j(), hip]])
  const legs =
    pose === 'walk'
      ? smooth([[x, hip], [x - h * 0.07, ground - h * 0.24], [x - h * 0.13, ground]]) + smooth([[x, hip], [x + h * 0.05, ground - h * 0.22], [x + h * 0.09, ground]])
      : smooth([[x, hip], [x - h * 0.03, ground - h * 0.24], [x - h * 0.05, ground]]) + smooth([[x, hip], [x + h * 0.03, ground - h * 0.24], [x + h * 0.05, ground]])
  const arms =
    pose === 'point'
      ? smooth([[x, sh], [x + h * 0.15, sh - h * 0.04], [x + h * 0.3, sh - h * 0.1]]) + smooth([[x, sh], [x - h * 0.06, sh + h * 0.15], [x - h * 0.06, hip + h * 0.02]])
      : pose === 'walk'
        ? smooth([[x, sh], [x + h * 0.08, sh + h * 0.14], [x + h * 0.12, hip]]) + smooth([[x, sh], [x - h * 0.07, sh + h * 0.14], [x - h * 0.1, hip]])
        : smooth([[x, sh], [x - h * 0.06, sh + h * 0.16], [x - h * 0.07, hip + h * 0.02]]) + smooth([[x, sh], [x + h * 0.06, sh + h * 0.16], [x + h * 0.06, hip + h * 0.02]])
  return C(x, neck - head, head) + body + legs + arms
}

const GROUND = 720
const GRID = [420, 620, 820, 980, 1180]
const GRID_LABELS = ['A', 'B', 'C', 'D', 'E']
const LEVELS: [number, string][] = [
  [GROUND, '±0.00'],
  [560, '+3.20'],
  [400, '+6.40'],
]

// Two layers, so the eye goes to the house first: faint technical lines underneath,
// then the house, its trees and people drawn bold on top.
const technical: Stroke[] = [
  { d: L(60, GROUND, 1540, GROUND), delay: 0, dur: 0.9, w: 0.5 },
  ...GRID.map((x, i) => ({ d: L(x, 310, x, 820), delay: 0.15 + i * 0.07, dur: 0.9, w: 0.5 })),
  ...GRID.map((x, i) => ({ d: C(x, 292, 16), delay: 0.45 + i * 0.07, dur: 0.5, w: 0.7 })),
  ...LEVELS.map(([y], i) => ({ d: join(L(1340, y, 1440, y), `M1348 ${y}l-7 -9h14Z`), delay: 0.6 + i * 0.1, dur: 0.5, w: 0.7 })),
  { d: join(L(420, 800, 1180, 800), ...GRID.map((x) => L(x - 6, 806, x + 6, 794))), delay: 0.7, dur: 0.8, w: 0.7 },
  { d: join(...range(250, 1350, 18).map((x) => L(x, 724, x - 12, 740))), delay: 0.9, dur: 0.8, w: 0.5 },
  // Small plan and north point, tucked into the bottom corners
  { d: join(R(120, 770, 170, 100), L(185, 770, 185, 830), L(120, 830, 240, 830), L(240, 790, 240, 870), 'M185 812a18 18 0 0 1 18 18'), delay: 0.8, dur: 0.9, w: 0.6 },
  { d: join(C(1480, 820, 26), L(1480, 784, 1480, 856), 'M1480 790l-9 26h18Z'), delay: 0.9, dur: 0.8, w: 0.7 },
]

const bold: Stroke[] = [
  { d: L(240, GROUND, 1360, GROUND), delay: 1, dur: 0.8, w: 1.6 }, // ground line
  { d: R(470, 560, 660, 160), delay: 1.1, dur: 1, w: 1.2 }, // ground floor
  { d: R(420, 540, 760, 20), delay: 1.2, dur: 0.9, w: 1.2 }, // first floor slab, cantilevered
  { d: R(520, 400, 580, 140), delay: 1.3, dur: 0.9, w: 1.2 }, // first floor
  { d: R(380, 380, 840, 20), delay: 1.4, dur: 0.9, w: 1.2 }, // roof slab with deep overhang
  { d: join(...range(950, 1150, 25).map((x) => L(x, 380, x, 335)), L(930, 335, 1170, 335)), delay: 1.6, dur: 0.7, w: 0.7 }, // roof pergola
  { d: join(...range(560, 860, 60).map((x) => L(x, 560, x, GROUND)), L(500, 600, 880, 600)), delay: 1.55, dur: 0.8, w: 0.7 }, // glazing
  { d: join(...range(912, 1068, 12).map((x) => L(x, 400, x, 540))), delay: 1.65, dur: 0.8, w: 0.6 }, // timber louvres
  { d: join(R(560, 430, 300, 110), L(660, 430, 660, 540), L(760, 430, 760, 540)), delay: 1.7, dur: 0.7, w: 0.7 }, // first floor windows
  { d: join(L(420, 510, 520, 510), ...range(428, 516, 11).map((x) => L(x, 510, x, 540))), delay: 1.75, dur: 0.6, w: 0.6 }, // balcony railing
  { d: join(R(950, 600, 120, 120), L(1010, 600, 1010, GROUND)), delay: 1.8, dur: 0.6, w: 0.8 }, // entrance door
  { d: 'M380 720v-10h22v-10h22v-10h22v-10h24', delay: 1.85, dur: 0.5, w: 0.9 }, // steps
  { d: join(R(1130, 724, 180, 14), ...range(1146, 1296, 30).map((x) => L(x, 731, x + 14, 731))), delay: 1.9, dur: 0.6, w: 0.6 }, // pool
  { d: sketchTree(290, GROUND, 250, 7), delay: 2.1, dur: 1.2, w: 0.8 }, // sketched trees
  { d: sketchTree(190, GROUND, 230, 21, true), delay: 2.2, dur: 1.1, w: 0.8 },
  { d: sketchTree(1290, GROUND, 190, 13), delay: 2.15, dur: 1.2, w: 0.8 },
  { d: sketchTree(1370, GROUND, 160, 33, true), delay: 2.3, dur: 1, w: 0.8 },
  { d: join(scribble(470, 708, 34, 12, 41, 6, 1.1), scribble(1150, 708, 28, 11, 43, 6, 1.1)), delay: 2.3, dur: 0.7, w: 0.7 }, // shrubs
  { d: person(640, GROUND, 86, 'walk', 51), delay: 2.4, dur: 0.8, w: 1 }, // people, for scale
  { d: person(700, GROUND, 82, 'stand', 52), delay: 2.5, dur: 0.8, w: 1 },
  { d: person(1040, GROUND, 86, 'point', 53), delay: 2.55, dur: 0.8, w: 1 },
  { d: person(1240, GROUND, 66, 'stand', 54), delay: 2.65, dur: 0.7, w: 1 },
  { d: person(820, 540, 80, 'stand', 55), delay: 2.6, dur: 0.7, w: 0.9 }, // on the first floor
]

const labels: { x: number; y: number; t: string; size?: number; anchor?: 'start' | 'middle' | 'end' }[] = [
  ...GRID.map((x, i) => ({ x, y: 297, t: GRID_LABELS[i], size: 13, anchor: 'middle' as const })),
  ...LEVELS.map(([y, t]) => ({ x: 1444, y: y + 4, t, size: 11 })),
  ...GRID.slice(1).map((x, i) => ({ x: (x + GRID[i]) / 2, y: 792, t: String(Math.round((x - GRID[i]) * 21)), size: 11, anchor: 'middle' as const })),
  { x: 800, y: 850, t: 'FRONT ELEVATION', size: 12, anchor: 'middle' },
  { x: 1480, y: 778, t: 'N', size: 12, anchor: 'middle' },
]

export function ArchitecturalDrawing({ className = '' }: { className?: string }) {
  const draw = (list: Stroke[], opacity: number) =>
    list.map((s, i) => (
      <path
        key={i}
        d={s.d}
        pathLength={1}
        strokeWidth={(s.w ?? 1) * 1.35}
        strokeOpacity={opacity}
        vectorEffect="non-scaling-stroke"
        className="hand-draw"
        style={{ ['--draw' as string]: `${s.dur}s`, ['--delay' as string]: `${s.delay}s` }}
      />
    ))
  return (
    <svg viewBox="100 270 1420 610" preserveAspectRatio="xMidYMax meet" className={className} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {draw(technical, 0.35)}
        {draw(bold, 1)}
      </g>
      <g fill="currentColor" fillOpacity="0.5" className="drawing-labels" fontFamily="Montserrat, sans-serif" letterSpacing="2">
        {labels.map((l, i) => (
          <text key={i} x={l.x} y={l.y} fontSize={l.size ?? 12} textAnchor={l.anchor ?? 'start'}>
            {l.t}
          </text>
        ))}
      </g>
    </svg>
  )
}
