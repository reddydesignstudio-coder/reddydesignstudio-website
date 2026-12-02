/** Small seeded random numbers, so each hand-drawn shape looks the same on every visit. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/**
 * An SVG path that looks like a circle drawn by hand in one stroke: the radius wanders a little,
 * and the line runs slightly past its start, so the two ends overlap without meeting exactly.
 */
export function handCircle(cx: number, cy: number, r: number, seed: number, { overlap = 0.07, wobble = 0.018, drift = 0.035 } = {}): string {
  const rand = rng(seed)
  const p1 = rand() * Math.PI * 2
  const p2 = rand() * Math.PI * 2
  const start = -Math.PI / 2 + (rand() - 0.5) * 1.2
  const sweep = Math.PI * 2 * (1 + overlap)
  const n = 56
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = start + sweep * t
    const rr = r * (1 + wobble * Math.sin(2 * a + p1) + wobble * 0.5 * Math.sin(5 * a + p2) + drift * (t - 0.5))
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)])
  }
  // Catmull-Rom through the points, written as cubic curves.
  const f = (x: number) => x.toFixed(2)
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const a = pts[i]
    const b = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const c1 = [a[0] + (b[0] - p0[0]) / 6, a[1] + (b[1] - p0[1]) / 6]
    const c2 = [b[0] - (p3[0] - a[0]) / 6, b[1] - (p3[1] - a[1]) / 6]
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(b[0])} ${f(b[1])}`
  }
  return d
}
