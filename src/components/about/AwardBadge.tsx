/** Shows a laurel badge beside a stat that is an award or ranking, so readers see it as a recognition at a glance. */
export function isAward(title: string, description: string): boolean {
  return /\btop\s*\d+|award|winner|recogni[sz]ed|most promising/i.test(`${title} ${description}`)
}

/** A plain laurel wreath, drawn in code. It names no award and adds no facts. */
export function AwardBadge({ className = '' }: { className?: string }) {
  // Leaves along two arcs that rise from the bottom and open towards the top, like a laurel wreath.
  const leaves = (side: 1 | -1) =>
    Array.from({ length: 7 }, (_, i) => {
      const deg = 100 + i * 21 // 100° is near the bottom, 226° is the upper left
      const a = (deg * Math.PI) / 180
      const cx = 32 + side * -1 * -22 * Math.cos(a) * -1
      const cy = 32 + 22 * Math.sin(a)
      const rot = side * (deg - 180)
      const size = 1 - i * 0.05
      return <ellipse key={`${side}${i}`} cx={cx} cy={cy} rx={2.6 * size} ry={6.4 * size} transform={`rotate(${rot} ${cx} ${cy})`} />
    })
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g fill="currentColor" opacity="0.95">
        {leaves(1)}
        {leaves(-1)}
      </g>
      <path d="M28 56c-6-3-11-9-13-17M36 56c6-3 11-9 13-17" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M32 22l3 6.2 6.8.9-5 4.7 1.3 6.7-6.1-3.3-6.1 3.3 1.3-6.7-5-4.7 6.8-.9z" fill="currentColor" />
    </svg>
  )
}
