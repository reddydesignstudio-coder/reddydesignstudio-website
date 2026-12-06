import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanAttribution, endOfIstDay, istDay, leadCode, leadFromEnquiry, phoneKey, remindersFor, sourceFromAttribution } from './leadsCore.js'

test('lead codes and phone keys', () => {
  assert.equal(leadCode(7), 'PRDS-L-0007')
  assert.equal(leadCode(12345), 'PRDS-L-12345')
  assert.equal(phoneKey('+91 98765 43210'), '9876543210')
  assert.equal(phoneKey('098765-43210'), '9876543210')
  assert.equal(phoneKey('12345'), '12345')
})

test('source comes from campaign tags or a Meta click, otherwise website', () => {
  assert.equal(sourceFromAttribution({ utmSource: 'instagram' }), 'instagram')
  assert.equal(sourceFromAttribution({ utmSource: 'ig', utmMedium: 'paid' }), 'instagram')
  assert.equal(sourceFromAttribution({ utmSource: 'facebook' }), 'facebook')
  assert.equal(sourceFromAttribution({ fromMetaClick: true }), 'facebook')
  assert.equal(sourceFromAttribution({ utmSource: 'google' }), 'website')
  assert.equal(sourceFromAttribution(null), 'website')
})

test('an enquiry maps to lead fields, with unknown attribution fields dropped', () => {
  const a = cleanAttribution({ utmSource: 'facebook', utmCampaign: 'villa', createdAt: 5, evil: 'x' })
  assert.deepEqual(a, { utmSource: 'facebook', utmCampaign: 'villa' })
  const f = leadFromEnquiry('e1', { fullName: 'Asha', phone: '+91 98765 43210', email: ' A@B.com ', services: ['Interiors', 3], area: '2400', areaUnit: 'sq. ft.', timeline: 'Soon', propertyStage: 'Plot' }, a)
  assert.equal(f.source, 'facebook')
  assert.equal(f.campaign, 'villa')
  assert.equal(f.phoneKey, '9876543210')
  assert.equal(f.emailKey, 'a@b.com')
  assert.deepEqual(f.services, ['Interiors'])
  assert.equal(f.constructionArea, '2400 sq. ft.')
  assert.match(f.message, /Property stage: Plot/)
  assert.equal(leadFromEnquiry('e2', {}, null).fullName, 'Unknown')
})

test('India-time day boundaries', () => {
  const t = Date.UTC(2026, 11, 6, 20, 0) // 01:30 on 7 Dec in India
  assert.equal(istDay(t), '2026-12-07')
  assert.equal(endOfIstDay(t), Date.UTC(2026, 11, 7, 18, 29, 59, 999))
})

test('reminders: follow-ups due, overdue, uncontacted after 24 hours, none for closed leads', () => {
  const now = Date.UTC(2026, 11, 6, 4, 0) // 09:30 India time
  const base = { fullName: 'Asha', status: 'CONTACTED', lastContactAt: 1, createdAtMs: now - 3 * 86400000 }
  assert.deepEqual(remindersFor('L1', { ...base, followUpAt: now + 3600000 }, now).map((r) => r.text), ['Follow-up due today: Asha (L1).'])
  assert.match(remindersFor('L1', { ...base, followUpAt: now - 3 * 86400000 }, now)[0].text, /overdue/)
  assert.deepEqual(remindersFor('L1', { ...base, followUpAt: now + 2 * 86400000 }, now), [])
  assert.equal(remindersFor('L2', { status: 'NEW', createdAtMs: now - 25 * 3600000 }, now)[0].kind, 'uncontacted')
  assert.deepEqual(remindersFor('L2', { status: 'NEW', createdAtMs: now - 2 * 3600000 }, now), [])
  assert.deepEqual(remindersFor('L3', { ...base, status: 'WON', followUpAt: now }, now), [])
})
