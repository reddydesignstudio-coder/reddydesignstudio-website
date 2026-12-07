import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AI_NOTE, PLAN_V1, buildWeek, cleanItem, cleanWeekIdeas, dueToMake, estimateInr, fitsLimit, ist, istDate, istParts,
  nextMonday, planSettings, slotId, weekSlots, weekToAdd, withAiNote,
} from './planCore.js'

const H = 3_600_000, DAY = 24 * H

test('ist() makes India time: 8:30 PM IST is 15:00 UTC', () => {
  assert.equal(new Date(ist(2026, 12, 15, 20, 30)).toISOString(), '2026-12-15T15:00:00.000Z')
  assert.equal(istDate(ist(2026, 12, 15, 23, 59)), '2026-12-15')
})

test('the first plan has unique ids, slots in order, and ads are reminders only', () => {
  assert.equal(new Set(PLAN_V1.map((i) => i.id)).size, PLAN_V1.length)
  for (let k = 1; k < PLAN_V1.length; k++) assert.ok(PLAN_V1[k].slot >= PLAN_V1[k - 1].slot)
  for (const i of PLAN_V1.filter((x) => x.format === 'ad')) assert.equal(i.make, 'manual')
  for (const i of PLAN_V1) assert.equal(typeof cleanItem(i, ist(2026, 12, 7, 12)), 'object', i.id)
})

test('settings: safe defaults, auto-make off unless switched on, bad values ignored', () => {
  const d = planSettings(undefined)
  assert.equal(d.autoMake, false)
  assert.equal(d.autoPlan, true)
  assert.equal(d.monthlyLimitInr, 1500)
  const s = planSettings({ autoMake: true, monthlyLimitInr: 999999, presenterId: 'x/../y', endCardUrl: 'https://evil.example/a.png', cloudinary: { cloud: 'demo', preset: 'p1' } })
  assert.equal(s.autoMake, true)
  assert.equal(s.monthlyLimitInr, 1500)
  assert.equal(s.presenterId, '')
  assert.equal(s.endCardUrl, '')
  assert.deepEqual(s.cloudinary, { cloud: 'demo', preset: 'p1' })
})

test('cost estimates: own photos are almost free, AI reels cost 3 clips plus voice', () => {
  assert.equal(estimateInr({ make: 'manual', photoUrls: [] }), 0)
  assert.equal(estimateInr({ make: 'image', photoUrls: [] }), 13)
  assert.equal(estimateInr({ make: 'image', photoUrls: ['https://res.cloudinary.com/x/image/upload/a.jpg'] }), 0.5)
  assert.equal(estimateInr({ make: 'ai-reel', photoUrls: [] }), 125)
  assert.ok(fitsLimit(1375, 125, 1500))
  assert.ok(!fitsLimit(1376, 125, 1500))
})

test('due to make: planned items inside 48 hours, not manual, not too close to their slot', () => {
  const now = ist(2026, 12, 13, 10)
  const items = [
    { id: 'a', status: 'planned' as const, make: 'ai-reel' as const, slot: now + 47 * H },
    { id: 'b', status: 'planned' as const, make: 'ai-reel' as const, slot: now + 49 * H },
    { id: 'c', status: 'planned' as const, make: 'manual' as const, slot: now + 5 * H },
    { id: 'd', status: 'ready' as const, make: 'image' as const, slot: now + 5 * H },
    { id: 'e', status: 'planned' as const, make: 'image' as const, slot: now + 30 * 60_000 },
    { id: 'f', status: 'planned' as const, make: 'image' as const, slot: now + 2 * H },
  ]
  assert.deepEqual(dueToMake(items, now, 48).map((i) => i.id), ['f', 'a'])
})

test('cleanItem: friendly errors, and formats force a sensible way of making', () => {
  const now = ist(2026, 12, 7, 12)
  const ok = { slot: now + DAY, format: 'ad', make: 'ai-reel', title: 'Lead ad', brief: '' }
  const ad = cleanItem(ok, now)
  assert.equal(typeof ad, 'object')
  assert.equal((ad as { make: string }).make, 'manual')
  assert.equal(cleanItem({ ...ok, slot: now - 3 * DAY }, now), 'Choose a date and time.')
  assert.equal(cleanItem({ ...ok, format: 'story' }, now), 'Choose reel, trial reel, photo, festival or ad.')
  assert.equal(cleanItem({ ...ok, title: 'x' }, now), 'Give it a title.')
  assert.equal(cleanItem({ ...ok, format: 'reel', make: 'presenter', brief: 'A short tour of a kitchen' }, now), 'Write what the presenter should say.')
  const photo = cleanItem({ ...ok, format: 'photo', make: 'manual', brief: 'A calm bedroom in teak', photoUrls: ['https://res.cloudinary.com/d/image/upload/a.jpg', 'https://evil.example/b.jpg'] }, now) as { make: string; photoUrls: string[] }
  assert.equal(photo.make, 'image')
  assert.deepEqual(photo.photoUrls, ['https://res.cloudinary.com/d/image/upload/a.jpg'])
})

test('a week has the 4 slots from the study, in India time', () => {
  const mon = ist(2026, 12, 14, 0)
  const s = weekSlots(mon).filter((x) => x.format !== 'festival' && x.format !== 'ad')
  assert.deepEqual(s.map((x) => { const p = istParts(x.slot); return `${istDate(x.slot)} ${p.h}:${String(p.min).padStart(2, '0')} ${x.format}` }), [
    '2026-12-15 20:30 reel', '2026-12-16 13:00 photo', '2026-12-17 21:00 trial', '2026-12-20 11:00 reel',
  ])
})

test('first Monday of the month gets an ad reminder; festivals in the week get a 9 AM greeting', () => {
  const jan4 = weekSlots(ist(2027, 1, 4, 0))
  assert.ok(jan4.some((x) => x.format === 'ad' && istDate(x.slot) === '2027-01-04'))
  assert.ok(!weekSlots(ist(2026, 12, 14, 0)).some((x) => x.format === 'ad'))
  const fest = weekSlots(ist(2027, 1, 11, 0)).filter((x) => x.format === 'festival')
  assert.deepEqual(fest.map((x) => x.festival?.name), ['Bhogi', 'Makar Sankranti'])
  assert.equal(istParts(fest[0].slot).h, 9)
})

test('next week is added only when less than 10 days are left', () => {
  const now = ist(2026, 12, 7, 12)
  assert.equal(weekToAdd(now + 11 * DAY, now), null)
  const m = weekToAdd(now + 5 * DAY, now)!
  assert.equal(istParts(m).dow, 1)
  assert.equal(m, nextMonday(now + 5 * DAY))
  assert.equal(istDate(nextMonday(ist(2026, 12, 14, 0))), '2026-12-21')
})

test('buildWeek uses Claude ideas when given, the topic bank otherwise, and ids are stable per slot', () => {
  const mon = ist(2027, 1, 11, 0)
  const ideas = cleanWeekIdeas({ items: Array.from({ length: 4 }, (_, i) => ({ title: `Idea ${i}`, hook: 'Hook', brief: 'A brief long enough' })) }, 4)
  const w = buildWeek(mon, ideas, 4)
  assert.deepEqual(w.filter((i) => i.format !== 'festival').map((i) => i.title), ['Idea 0', 'Idea 1', 'Idea 2', 'Idea 3'])
  const bank = buildWeek(mon, null, 4)
  assert.ok(bank.every((i) => i.title.length >= 3 && cleanItem(i, mon) !== null))
  assert.equal(cleanWeekIdeas({ items: [{ title: 'x' }] }, 4), null)
  assert.equal(slotId(ist(2027, 1, 12, 20, 30), 'reel'), 'w-2027-01-12-2030-reel')
})

test('AI-made captions say so, once', () => {
  const c = withAiNote('A calm kitchen.')
  assert.ok(c.endsWith(AI_NOTE))
  assert.equal(withAiNote(c), c)
})
