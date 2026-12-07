import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import {
  STARTER_TEMPLATES, STOP_WORDS, START_WORDS, displayPhone, fillBody, normalisePhone, parseWebhook, statusWins, templateMessage, templateNeeds,
  templatePrice, textMessage, validSignature, waSettings, windowOpen,
} from './whatsappCore.js'

test('Indian numbers are normalised to WhatsApp ids', () => {
  assert.equal(normalisePhone('98480 12345'), '919848012345')
  assert.equal(normalisePhone('+91 98480-12345'), '919848012345')
  assert.equal(normalisePhone('09848012345'), '919848012345')
  assert.equal(normalisePhone('0091 9848012345'), '919848012345')
  assert.equal(normalisePhone('919848012345'), '919848012345')
  assert.equal(normalisePhone('+1 415 555 0100'), '14155550100')
  assert.equal(normalisePhone('040 2345 6789'), null, 'Hyderabad landline is not a mobile')
  assert.equal(normalisePhone('12345'), null)
  assert.equal(displayPhone('919848012345'), '+91 98480 12345')
})

test('settings default to safe values: thank-you and auto reply off', () => {
  const s = waSettings(null)
  assert.equal(s.enquiryThanks.enabled, false)
  assert.equal(s.autoAck.enabled, false)
  assert.deepEqual(s.prices, { marketing: 1.1, utility: 0.25 })
  assert.equal(waSettings({ prices: { marketing: 500 } }).prices.marketing, 1.1)
  assert.equal(waSettings({ phoneNumberId: 'abc' }).phoneNumberId, '')
})

test('prices: utility is free inside the 24-hour window, marketing never is', () => {
  const s = waSettings(null)
  assert.equal(templatePrice('UTILITY', s, true), 0)
  assert.equal(templatePrice('UTILITY', s, false), 0.25)
  assert.equal(templatePrice('MARKETING', s, true), 1.1)
  assert.ok(Number.isNaN(templatePrice('AUTHENTICATION', s)))
  const now = Date.now()
  assert.equal(windowOpen(now - 3600_000, now), true)
  assert.equal(windowOpen(now - 25 * 3600_000, now), false)
  assert.equal(windowOpen(null, now), false)
})

test('template needs and the message request', () => {
  const g = STARTER_TEMPLATES.find((t) => t.name === 'prds_festival_greeting')!
  assert.deepEqual(templateNeeds({ components: g.components as never }), { bodyParams: 2, headerImage: true, headerParams: 0 })
  const m = templateMessage('919848012345', { name: g.name, language: 'en' }, { params: ['{name}', 'Sankranti'], headerImageUrl: 'https://res.cloudinary.com/x/image/upload/a.jpg', name: 'Ravi Kumar' })
  assert.equal(m.to, '919848012345')
  assert.equal(m.type, 'template')
  assert.deepEqual(m.template.components, [
    { type: 'header', parameters: [{ type: 'image', image: { link: 'https://res.cloudinary.com/x/image/upload/a.jpg' } }] },
    { type: 'body', parameters: [{ type: 'text', text: 'Ravi' }, { type: 'text', text: 'Sankranti' }] },
  ])
  assert.equal(fillBody('Dear {{1}}, happy {{2}}', ['Ravi', 'Ugadi']), 'Dear Ravi, happy Ugadi')
  assert.equal(textMessage('91', 'hi').text.body, 'hi')
  assert.ok(STARTER_TEMPLATES.every((t) => /^[a-z_]+$/.test(t.name)))
})

test('webhook signature is checked with the app secret', () => {
  const body = Buffer.from('{"a":1}')
  const sig = `sha256=${createHmac('sha256', 's3cret').update(body).digest('hex')}`
  assert.equal(validSignature(body, sig, 's3cret'), true)
  assert.equal(validSignature(body, sig, 'other'), false)
  assert.equal(validSignature(body, 'sha256=abc', 's3cret'), false)
  assert.equal(validSignature(body, undefined, 's3cret'), false)
})

test('webhook bodies are parsed for our number only', () => {
  const body = {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ field: 'messages', value: {
      metadata: { phone_number_id: '111' }, contacts: [{ wa_id: '919848012345', profile: { name: 'Ravi' } }],
      messages: [{ from: '919848012345', id: 'wamid.A', timestamp: '1765000000', type: 'text', text: { body: 'Hi, I want a villa design' } },
        { from: '919848012345', id: 'wamid.B', timestamp: '1765000001', type: 'image', image: { id: 'm1', caption: 'My plot' } }],
      statuses: [{ id: 'wamid.X', status: 'failed', timestamp: '1765000002', recipient_id: '91', errors: [{ title: 'Re-engagement message', code: 131047 }] }],
    } }, { field: 'messages', value: { metadata: { phone_number_id: '999' }, messages: [{ from: '1', id: 'other', type: 'text', text: { body: 'x' } }] } }] }],
  }
  const r = parseWebhook(body, '111')
  assert.equal(r.messages.length, 2)
  assert.deepEqual({ ...r.messages[0], at: 0 }, { waId: '919848012345', name: 'Ravi', id: 'wamid.A', at: 0, type: 'text', text: 'Hi, I want a villa design', mediaId: null })
  assert.equal(r.messages[1].text, 'My plot')
  assert.equal(r.messages[1].mediaId, 'm1')
  assert.equal(r.statuses[0].error, 'Re-engagement message (131047)')
  assert.deepEqual(parseWebhook({ object: 'page' }, '111'), { messages: [], statuses: [] })
})

test('STOP and START words, and delivery status order', () => {
  for (const w of ['STOP', 'stop.', ' Unsubscribe ', 'opt out']) assert.ok(STOP_WORDS.test(w), w)
  assert.ok(!STOP_WORDS.test('please stop by the site tomorrow'))
  assert.ok(START_WORDS.test('Start'))
  assert.equal(statusWins('read', 'delivered'), false)
  assert.equal(statusWins('sent', 'read'), true)
  assert.equal(statusWins('delivered', 'failed'), true)
})
