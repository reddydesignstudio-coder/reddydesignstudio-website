/**
 * A detailed architectural line drawing for the opening screen: construction lines, a structural grid,
 * the front elevation of a modern house, a ground-floor plan, levels, dimensions, a north point and
 * a scale bar. Each line draws itself in, in the order a draughtsman would put it on paper.
 * Everything is plain SVG, drawn in code, so it is sharp at any size and costs nothing to load.
 */

type Stroke = { d: string; delay: number; dur: number; w?: number; o?: number }

const L = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1}L${x2} ${y2}`
const R = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`
const C = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`
const join = (...parts: string[]) => parts.join('')
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

const GROUND = 720
const GRID = [420, 620, 820, 980, 1180]
const GRID_LABELS = ['A', 'B', 'C', 'D', 'E']
const LEVELS: [number, string][] = [
  [GROUND, '±0.00'],
  [560, '+3.20'],
  [400, '+6.40'],
  [380, '+7.00'],
]

const strokes: Stroke[] = [
  // 1. Construction lines across the sheet
  ...[380, 400, 540, 560, GROUND].map((y, i) => ({ d: L(30, y, 1570, y), delay: i * 0.08, dur: 0.9, w: 0.5, o: 0.45 })),
  // A large guiding circle, the studio's own motif
  { d: C(800, 470, 340), delay: 0.1, dur: 2.2, w: 0.5, o: 0.35 },

  // 2. Structural grid with axis bubbles
  ...GRID.map((x, i) => ({ d: join(L(x, 138, x, 820)), delay: 0.25 + i * 0.07, dur: 1, w: 0.5, o: 0.45 })),
  ...GRID.map((x, i) => ({ d: C(x, 120, 18), delay: 0.6 + i * 0.07, dur: 0.6, w: 0.8 })),

  // 3. The house, front elevation
  { d: L(260, GROUND, 1340, GROUND), delay: 0.5, dur: 0.9, w: 1.6 }, // ground line
  { d: R(470, 560, 660, 160), delay: 0.7, dur: 1.1, w: 1.2 }, // ground floor
  { d: R(420, 540, 760, 20), delay: 0.85, dur: 1, w: 1.2 }, // first floor slab, cantilevered
  { d: R(520, 400, 580, 140), delay: 1, dur: 1, w: 1.2 }, // first floor
  { d: R(380, 380, 840, 20), delay: 1.15, dur: 1, w: 1.2 }, // roof slab with deep overhang
  { d: join(...range(560, 860, 60).map((x) => L(x, 560, x, GROUND)), L(500, 600, 880, 600)), delay: 1.2, dur: 0.9, w: 0.7 }, // glazing
  { d: join(...range(912, 1068, 12).map((x) => L(x, 400, x, 540))), delay: 1.35, dur: 0.9, w: 0.6 }, // timber louvres
  { d: join(R(560, 430, 300, 110), L(660, 430, 660, 540), L(760, 430, 760, 540)), delay: 1.45, dur: 0.8, w: 0.7 }, // first floor windows
  { d: join(R(950, 600, 120, 120), L(1010, 600, 1010, GROUND)), delay: 1.5, dur: 0.7, w: 0.8 }, // entrance door
  { d: 'M380 720v-10h22v-10h22v-10h22v-10h24', delay: 1.55, dur: 0.6, w: 0.9 }, // steps
  { d: join(L(1100, 720, 1100, 736), R(1130, 724, 180, 14), ...range(1146, 1296, 30).map((x) => L(x, 731, x + 14, 731))), delay: 1.6, dur: 0.8, w: 0.6 }, // pool
  { d: join(C(320, 600, 62), L(320, 662, 320, GROUND), C(1290, 620, 46), L(1290, 666, 1290, GROUND)), delay: 1.7, dur: 1, w: 0.6, o: 0.8 }, // trees
  { d: join(...range(440, 1160, 24).map((x) => L(x, 380, x - 10, 370))), delay: 1.9, dur: 0.6, w: 0.4, o: 0.7 }, // roof hatch

  // 4. Levels on the right
  ...LEVELS.map(([y], i) => ({ d: join(L(1230, y, 1400, y), `M1238 ${y}l-8 -10h16Z`), delay: 1.6 + i * 0.1, dur: 0.6, w: 0.7 })),

  // 5. Dimensions under the drawing
  { d: join(L(420, 800, 1180, 800), ...GRID.map((x) => L(x - 6, 806, x + 6, 794))), delay: 1.7, dur: 0.9, w: 0.7 },

  // 6. Ground floor plan, top left
  { d: join(R(150, 160, 270, 180), R(160, 170, 250, 160)), delay: 1.2, dur: 1, w: 0.9 },
  { d: join(L(250, 170, 250, 270), L(160, 270, 330, 270), L(330, 200, 330, 330), L(250, 220, 330, 220)), delay: 1.5, dur: 0.8, w: 0.7 },
  { d: join('M250 240a30 30 0 0 1 30 30', 'M330 290a26 26 0 0 0 -26 -26', 'M200 270a26 26 0 0 1 26 -26'), delay: 1.8, dur: 0.6, w: 0.6 },
  { d: join(L(190, 160, 230, 160), L(190, 166, 230, 166), L(350, 330, 400, 330), L(350, 336, 400, 336)), delay: 1.9, dur: 0.5, w: 0.6 },

  // 7. North point and scale bar, right
  { d: join(C(1400, 190, 36), L(1400, 140, 1400, 240), 'M1400 150l-12 34h24Z'), delay: 1.4, dur: 1, w: 0.8 },
  { d: join(R(1230, 840, 200, 8), ...range(1270, 1390, 40).map((x) => L(x, 840, x, 848))), delay: 2, dur: 0.7, w: 0.7 },
]

const labels: { x: number; y: number; t: string; size?: number; anchor?: 'start' | 'middle' | 'end' }[] = [
  ...GRID.map((x, i) => ({ x, y: 125, t: GRID_LABELS[i], size: 15, anchor: 'middle' as const })),
  ...LEVELS.map(([y, t]) => ({ x: 1404, y: y + 4, t, size: 12 })),
  ...GRID.slice(1).map((x, i) => ({ x: (x + GRID[i]) / 2, y: 792, t: String(Math.round((x - GRID[i]) * 21)), size: 12, anchor: 'middle' as const })),
  { x: 150, y: 364, t: 'GROUND FLOOR PLAN', size: 11 },
  { x: 800, y: 868, t: 'FRONT ELEVATION', size: 12, anchor: 'middle' },
  { x: 1400, y: 128, t: 'N', size: 14, anchor: 'middle' },
  { x: 1230, y: 868, t: '0   1   2   3   4   5 M', size: 11 },
]

export function ArchitecturalDrawing({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {strokes.map((s, i) => (
          <path
            key={i}
            d={s.d}
            pathLength={1}
            strokeWidth={s.w ?? 1}
            strokeOpacity={s.o ?? 1}
            vectorEffect="non-scaling-stroke"
            className="hand-draw"
            style={{ ['--draw' as string]: `${s.dur}s`, ['--delay' as string]: `${s.delay}s` }}
          />
        ))}
      </g>
      <g fill="currentColor" className="drawing-labels" fontFamily="Montserrat, sans-serif" letterSpacing="2">
        {labels.map((l, i) => (
          <text key={i} x={l.x} y={l.y} fontSize={l.size ?? 12} textAnchor={l.anchor ?? 'start'}>
            {l.t}
          </text>
        ))}
      </g>
    </svg>
  )
}
