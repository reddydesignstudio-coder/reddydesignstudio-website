// The best times to post for reaching new people in Hyderabad (from the posting-times study; all IST).
// Reels: Tue 8:30 PM, Thu 9 PM (trial reel), Sun 11 AM. Photo posts: Wed 1 PM.
// Festival greetings: 6:30 PM on the day. India-wide hourly data puts the Instagram peak at 6:30 PM (then 7:30 and
// 9:30 PM) and Facebook's late-afternoon peak just before it, so 6:30 PM reaches both while people are home.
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

/** Evening peak hour (IST) used for festival greetings and when a day is picked without a time. */
export const PEAK = { h: 18, min: 30 }

/** 6:30 PM IST on a YYYY-MM-DD day. */
export function peakOn(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d, PEAK.h, PEAK.min) - IST
}
