import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JOBS, automation, cleanNarrative, compute, ga4Request, isPeriod, parseGa4, period, reportCsv, reportMarkdown, reportsDue, type Input } from './analyticsCore.js'

const IST = 330 * 60000
const at = (iso: string) => Date.parse(iso) - IST // a wall-clock time in India
const NOW = at('2026-12-07T15:00:00Z')

test('periods are counted in India time, with the matching previous period', () => {
  const m = period('this-month', NOW)
  assert.equal(m.from, at('2026-12-01T00:00:00Z'))
  assert.equal(m.to, NOW)
  assert.deepEqual(m.months, ['2026-12'])
  assert.equal(m.prevFrom, at('2026-11-01T00:00:00Z'))
  assert.equal(m.prevTo - m.prevFrom, m.to - m.from)
  const l = period('last-month', NOW)
  assert.equal(l.from, at('2026-11-01T00:00:00Z'))
  assert.equal(l.to, at('2026-12-01T00:00:00Z'))
  assert.deepEqual(l.months, ['2026-11'])
  assert.deepEqual(period('last-3-months', NOW).months, ['2026-10', '2026-11', '2026-12'])
  const y = period('this-year', NOW)
  assert.equal(y.months.length, 12)
  assert.equal(y.from, at('2026-01-01T00:00:00Z'))
  const w = period('last-7-days', NOW)
  assert.equal(w.to, at('2026-12-07T00:00:00Z'))
  assert.equal(w.to - w.from, 7 * 86400000)
  // January rolls back into the previous year
  assert.equal(period('last-month', at('2027-01-10T10:00:00Z')).from, at('2026-12-01T00:00:00Z'))
  assert.ok(isPeriod('last-month'))
  assert.ok(!isPeriod('forever'))
})

const empty: Input = { leads: [], campaigns: [], ledger: [], posts: [], reels: [], images: [], threads: [], broadcasts: [] }

test('an empty system reports zeros and "not available", never invented figures', () => {
  const a = compute(empty, period('this-month', NOW))
  assert.equal(a.leads.total, 0)
  assert.equal(a.leads.changePct, null)
  assert.equal(a.leads.winRatePct, null)
  assert.equal(a.spend.totalInr, 0)
  assert.equal(a.spend.costPerAdLeadInr, null)
  assert.equal(a.spend.costPerWonLeadInr, null)
  assert.deepEqual(a.campaigns, [])
  assert.equal(a.leads.daily.length, 7)
})

test('leads, funnel, spend and content are counted from real records', () => {
  const d = (iso: string) => at(iso)
  const input: Input = {
    ...empty,
    leads: [
      { source: 'facebook', status: 'WON', createdAt: d('2026-12-02T10:00:00Z'), temperature: 'HOT' },
      { source: 'instagram', status: 'SITE_VISIT_SCHEDULED', createdAt: d('2026-12-03T10:00:00Z'), temperature: null },
      { source: 'website', status: 'LOST', createdAt: d('2026-12-04T10:00:00Z'), temperature: 'COLD' },
      { source: 'website', status: 'NEW', createdAt: d('2026-12-06T23:30:00Z'), temperature: null },
      { source: 'website', status: 'NEW', createdAt: d('2026-11-03T10:00:00Z'), temperature: null }, // previous period
      { source: 'website', status: 'NEW', createdAt: d('2026-11-20T10:00:00Z'), temperature: null }, // last month, after the matching window
    ],
    ledger: [
      { provider: 'metaAds', amountInr: 1000, month: '2026-12', status: 'settled' },
      { provider: 'claude', amountInr: 12.5, month: '2026-12', status: 'settled' },
      { provider: 'claude', amountInr: 99, month: '2026-12', status: 'cancelled' },
      { provider: 'images', amountInr: 50, month: '2026-11', status: 'settled' },
    ],
    campaigns: [
      { name: 'Villa leads', state: 'ACTIVE', insights: { spendInr: 900, impressions: 10000, clicks: 200, leads: 3 } },
      { name: 'Draft', state: 'DRAFT', insights: null },
      { name: 'Old', state: 'PAUSED', insights: { spendInr: 1200, impressions: 9000, clicks: 100, leads: 0 } },
    ],
    posts: [
      { status: 'published', publishedAt: d('2026-12-05T10:00:00Z'), platforms: ['facebook', 'instagram'] },
      { status: 'published', publishedAt: d('2026-11-05T10:00:00Z'), platforms: ['facebook'] },
    ],
    reels: [{ status: 'ready', assembledAt: d('2026-12-05T10:00:00Z') }],
    images: [{ createdAt: d('2026-12-05T10:00:00Z'), source: 'ai', status: 'saved' }, { createdAt: d('2026-12-05T10:00:00Z'), source: 'ai', status: 'rejected' }],
    threads: [{ lastInboundAt: d('2026-12-05T10:00:00Z') }, { lastInboundAt: null }],
    broadcasts: [{ status: 'sent', sentAt: d('2026-12-05T10:00:00Z'), sentCount: 40, costInr: 44 }],
  }
  const a = compute(input, period('this-month', NOW))
  assert.equal(a.leads.total, 4)
  assert.equal(a.leads.previous, 1)
  assert.equal(a.leads.changePct, 300)
  assert.deepEqual([a.leads.bySource.facebook, a.leads.bySource.instagram, a.leads.bySource.website], [1, 1, 2])
  assert.equal(a.leads.won, 1)
  assert.equal(a.leads.lost, 1)
  assert.equal(a.leads.winRatePct, 25)
  assert.equal(a.leads.hot, 1)
  // Funnel: lost leads are left out; each stage counts leads at or past it.
  assert.deepEqual(a.leads.funnel.map((f) => f.count), [3, 2, 2, 2, 1, 1, 1, 1])
  // A lead at 11:30 pm India time on the 6th falls on the 6th.
  assert.equal(a.leads.daily.find((x) => x.day === '2026-12-06')?.count, 1)
  assert.deepEqual(a.spend.byProvider, { metaAds: 1000, claude: 12.5 })
  assert.equal(a.spend.totalInr, 1012.5)
  assert.equal(a.spend.costPerAdLeadInr, 500)
  assert.equal(a.spend.costPerWonLeadInr, 1012.5)
  assert.deepEqual(a.campaigns.map((c) => c.name), ['Old', 'Villa leads'])
  assert.equal(a.campaigns[0].costPerLeadInr, null)
  assert.equal(a.campaigns[1].costPerLeadInr, 300)
  assert.deepEqual(
    [a.content.postsPublished, a.content.facebookPosts, a.content.instagramPosts, a.content.reelsMade, a.content.imagesAdded, a.content.whatsappConversations, a.content.greetingsSent, a.content.greetingPeople],
    [1, 1, 1, 1, 1, 1, 1, 40],
  )
  const md = reportMarkdown('Test', a, { headline: 'Good month.', highlights: ['Four leads.'], problems: [], recommendations: ['Call the hot lead.'] }, null)
  assert.match(md, /\| New leads \| 4 \(\+300% on the period before\) \|/)
  assert.match(md, /Google Analytics is not connected yet/)
  assert.doesNotMatch(md, /Problems found/)
  assert.match(md, /\| \*\*Total\*\* \| \*\*₹1,012.5\*\* \|/)
  const csv = reportCsv(a)
  assert.match(csv, /^"Period","This month"$/m)
  assert.match(csv, /^"New leads",4$/m)
})

test('GA4 requests use India dates and parse safely', () => {
  const r = ga4Request(period('last-month', NOW))
  assert.deepEqual(r[0].dateRanges, [{ startDate: '2026-11-01', endDate: '2026-11-30' }])
  assert.equal(r.length, 3)
  const g = parseGa4([
    { rows: [{ metricValues: [{ value: '120' }, { value: '90' }, { value: '400' }, { value: '5' }] }] },
    { rows: [{ dimensionValues: [{ value: 'Organic Search' }], metricValues: [{ value: '70' }] }] },
    {},
  ])
  assert.deepEqual(g, { sessions: 120, users: 90, pageViews: 400, keyEvents: 5, channels: [{ name: 'Organic Search', value: 70 }], pages: [] })
  assert.deepEqual(parseGa4([]), { sessions: 0, users: 0, pageViews: 0, keyEvents: 0, channels: [], pages: [] })
})

test('report narratives are cleaned and bad answers rejected', () => {
  assert.equal(cleanNarrative(null), null)
  assert.equal(cleanNarrative({ highlights: [] }), null)
  const n = cleanNarrative({ headline: 'Hi\u0007 there', highlights: ['a', '', 'b'], problems: 'x', recommendations: Array(10).fill('r') })!
  assert.equal(n.headline, 'Hi  there')
  assert.deepEqual(n.highlights, ['a', 'b'])
  assert.deepEqual(n.problems, [])
  assert.equal(n.recommendations.length, 6)
})

test('automation switches: safety jobs stay on, paid extras need switching on', () => {
  const d = automation(undefined)
  assert.equal(d.metaGuard, true)
  assert.equal(d.enquiryToLead, true)
  assert.equal(d.weeklyReport, false)
  assert.equal(d.waThanks, false)
  assert.equal(d.autoQualify, true)
  const s = automation({ metaGuard: false, enquiryToLead: false, weeklyReport: true, leadsPoll: false, other: true })
  assert.equal(s.metaGuard, true)
  assert.equal(s.enquiryToLead, true)
  assert.equal(s.weeklyReport, true)
  assert.equal(s.leadsPoll, false)
  assert.equal(Object.keys(s).length, JOBS.length)
})

test('reports are due on Mondays and on the 1st, India time', () => {
  assert.deepEqual(reportsDue(at('2026-12-07T09:00:00Z')), ['weekly']) // Monday
  assert.deepEqual(reportsDue(at('2026-12-08T09:00:00Z')), [])
  assert.deepEqual(reportsDue(at('2027-02-01T09:00:00Z')), ['weekly', 'monthly']) // Monday the 1st
  assert.deepEqual(reportsDue(at('2026-12-01T09:00:00Z')), ['monthly'])
})
