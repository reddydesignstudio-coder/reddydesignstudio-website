// The best times to post for reaching new people in Hyderabad (from the posting-times study; all IST).
// Reels: Tue 8:30 PM, Thu 9 PM (trial reel), Sun 11 AM. Photo posts: Wed 1 PM.
// Festival greetings: 9:00 AM on the day. The Hyderabad study says to avoid festival evenings (people are out
// celebrating), and Facebook is strongest on weekday mornings. Any other picked day uses that day's best block
// from the study's heat map (Hyderabad, IST).
const IST = 330 * 60_000
const SLOTS: Record<'reel' | 'photo', { dow: number; h: number; min: number; label: string }[]> = {
  reel: [{ dow: 2, h: 20, min: 30, label: 'Reel evening slot' }, { dow: 4, h: 21, min: 0, label: 'Trial reel slot' }, { dow: 0, h: 11, min: 0, label: 'Sunday morning slot' }],
  photo: [{ dow: 3, h: 13, min: 0, label: 'Midweek lunch slot' }],
}

/** The next recommended times after `after` (at least 30 minutes ahead), soonest first. */
export function nextBestTimes(kind: 'reel' | 'photo', after: number, count = 3): { at: number; label: string }[] {
  const out: { at: number; label: string }[] = []
  const start = new Date(after + IST)
  for (let i = 0; i < 21 && out.length < count; i++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + i))
    for (const s of SLOTS[kind]) {
      if (s.dow !== d.getUTCDay()) continue
      const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), s.h, s.min) - IST
      if (at > after + 30 * 60_000) out.push({ at, label: s.label })
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, count)
}

export const whenText = (ms: number) =>
  new Date(ms).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

/** The study's heat map: Mon..Sun rows; blocks Morning, Lunch, Afternoon, Evening, Night (3 best, 1 avoid). */
const SCORE = [[1, 1, 2, 2, 3], [2, 2, 2, 2, 3], [2, 3, 2, 3, 3], [3, 2, 1, 2, 3], [2, 1, 1, 1, 2], [1, 2, 1, 1, 2], [2, 2, 1, 1, 2]]
/** One time inside each block: 8:30 AM, 1 PM, 4 PM, 7 PM, 8:30 PM. */
const BLOCK = [{ h: 8, min: 30 }, { h: 13, min: 0 }, { h: 16, min: 0 }, { h: 19, min: 0 }, { h: 20, min: 30 }]

const istOn = (day: string, h: number, min: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d, h, min) - IST
}

/** The best time on a YYYY-MM-DD day from the Hyderabad heat map (the later block wins a tie). */
export function bestOn(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  const row = SCORE[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7]
  const top = Math.max(...row)
  const b = BLOCK[row.lastIndexOf(top)]
  return istOn(day, b.h, b.min)
}

/** Festival greetings: 9:00 AM IST on the festival day. */
export const festivalTime = (day: string) => istOn(day, 9, 0)
