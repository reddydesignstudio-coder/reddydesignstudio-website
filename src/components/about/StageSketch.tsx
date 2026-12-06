/**
 * Small line sketches for the stages of the project journey, drawn in code. Each stage is matched by the
 * words in its title (so renamed stages still find a fitting sketch), otherwise by its place in the list.
 * Every line draws itself in when the stage becomes active.
 */

const SKETCHES: Record<string, string[]> = {
  // A phone and a speech bubble
  approach: [
    'M30 22h22a3 3 0 0 1 3 3v50a3 3 0 0 1-3 3H30a3 3 0 0 1-3-3V25a3 3 0 0 1 3-3z',
    'M37 27h8M38 72h6',
    'M58 30h26a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H70l-8 7v-7h-4a4 4 0 0 1-4-4V34a4 4 0 0 1 4-4z',
    'M62 38h20M62 44h14',
  ],
  // Two people talking across a table
  discussion: [
    'M24 34a6 6 0 1 0 0.1 0M18 62c0-9 3-15 6-15s6 6 6 15',
    'M76 34a6 6 0 1 0 0.1 0M70 62c0-9 3-15 6-15s6 6 6 15',
    'M14 64h72M22 64v16M78 64v16',
    'M38 22c4-6 20-6 24 0M44 16h12',
    'M42 56h16',
  ],
  // A written proposal and a pen signing it
  proposal: [
    'M26 16h36l12 12v56H26z',
    'M62 16v12h12',
    'M34 34h30M34 42h30M34 50h22',
    'M34 70c4-6 6 4 10-2s6 2 10-1',
    'M60 82l22-30 5 4-22 30-7 3z',
  ],
  // An idea: a light bulb and a pencil
  concept: [
    'M50 18c-12 0-20 9-20 20 0 8 5 13 9 17 2 2 3 5 3 8h16c0-3 1-6 3-8 4-4 9-9 9-17 0-11-8-20-20-20z',
    'M42 70h16M44 76h12M46 82h8',
    'M50 30v-4M34 26l-3-3M66 26l3-3',
    'M44 48l6-8 6 8',
  ],
  // A mood board with swatches and a pinned photo
  mood: [
    'M16 22h68v56H16z',
    'M24 30h20v16H24zM24 30l8 10 5-5 7 11',
    'M52 32a6 6 0 1 0 0.1 0M68 32a6 6 0 1 0 0.1 0',
    'M24 54h12v16H24zM42 54h12v16H42zM60 54h18v6H60zM60 64h18v6H60z',
    'M34 22v-4M66 22v-4',
  ],
  // A floor plan with doors and dimensions
  plan: [
    'M18 24h64v52H18z',
    'M18 50h30M48 24v20M48 56v20M48 50h34',
    'M48 44a6 6 0 0 1 6 6M54 56a6 6 0 0 1-6 6',
    'M18 16h64M18 13v6M82 13v6M88 24v52M85 24h6M85 76h6',
    'M28 34h12v8H28zM60 62a5 5 0 1 0 0.1 0',
  ],
  // A house in three dimensions
  render: [
    'M20 44l30-16 30 16-30 16z',
    'M20 44v26l30 16V60',
    'M80 44v26L50 86',
    'M30 61v-9l8 4v9zM58 70l12-6v10l-12 6z',
    'M50 28V16M44 19l6-3 6 3',
  ],
  // A crane over a building going up
  build: [
    'M24 84V18h4v66M18 84h20',
    'M24 22h58M28 18l6 4M24 30l8-8',
    'M70 22v14M66 36h8v6h-8z',
    'M48 84V56h30v28M48 66h30M48 76h30M58 56v28M68 56v28',
    'M14 84h74',
  ],
}

const ORDER = ['approach', 'discussion', 'proposal', 'concept', 'mood', 'plan', 'render', 'build']
const MATCH: [RegExp, string][] = [
  [/approach|contact|enquir|call/i, 'approach'],
  [/discuss|meet|needs|brief|assess/i, 'discussion'],
  [/proposal|agree|contract|fee/i, 'proposal'],
  [/concept|idea/i, 'concept'],
  [/mood|board|material/i, 'mood'],
  [/2d|plan|drawing/i, 'plan'],
  [/3d|render|visual/i, 'render'],
  [/execut|implement|construct|build|site/i, 'build'],
]

function pick(title: string, index: number): string[] {
  const hit = MATCH.find(([re]) => re.test(title))
  return SKETCHES[hit ? hit[1] : ORDER[index % ORDER.length]]
}

export function StageSketch({ title, index, className = '' }: { title: string; index: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {pick(title, index).map((d, i) => (
          <path
            key={i}
            d={d}
            pathLength={1}
            className="hand-draw"
            style={{ ['--draw' as string]: '0.9s', ['--delay' as string]: `${i * 0.18}s` }}
          />
        ))}
      </g>
    </svg>
  )
}
