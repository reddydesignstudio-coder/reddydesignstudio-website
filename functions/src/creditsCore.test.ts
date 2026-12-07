import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EXPIRY_WARN_DAYS, costInBalanceUnit, describe, fromInr, klingPacks, levelFor, outOfCredit, shouldAlert, spendCheck } from './creditsCore.js'
import { USD_TO_INR } from './assistantCore.js'

test('levels: low at 20% or less, out at zero, unknown without a figure', () => {
  assert.equal(levelFor(null, 100), 'unknown')
  assert.equal(levelFor(50, 100), 'ok')
  assert.equal(levelFor(20, 100), 'low')
  assert.equal(levelFor(0.01, 100), 'low')
  assert.equal(levelFor(0, 100), 'out')
  assert.equal(levelFor(-3, 100), 'out')
  assert.equal(levelFor(5, null), 'ok')
})

test('Claude balances are in dollars; ledger rupees are converted', () => {
  assert.equal(fromInr('claude', USD_TO_INR * 2), 2)
  assert.equal(fromInr('sarvam', 30), 30)
})

test('Kling packs: only active ones count, and units about to expire are flagged', () => {
  const now = Date.UTC(2026, 11, 7)
  const day = 86400000
  const r = klingPacks({ data: { resource_pack_subscribe_infos: [
    { status: 'online', remaining_quantity: 60, total_quantity: 100, invalid_time: now + 3 * day },
    { status: 'online', remaining_quantity: 10, total_quantity: 100, invalid_time: now + 100 * day },
    { status: 'expired', remaining_quantity: 99, total_quantity: 100, invalid_time: now - day },
    { status: 'runOut', remaining_quantity: 0, total_quantity: 100, invalid_time: now + 9 * day },
  ] } }, now)
  assert.deepEqual(r, { remaining: 70, total: 200, expiring: { units: 60, at: now + 3 * day }, packs: 2, newestPurchase: 0 })
  assert.equal(klingPacks({ data: { resource_pack_subscribe_infos: [{ status: 'online', remaining_quantity: 5, total_quantity: 100, invalid_time: now + (EXPIRY_WARN_DAYS + 1) * day }] } }, now)?.expiring, null)
  assert.equal(klingPacks({ code: 1002 }), null)
})

test('out-of-credit errors are recognised per provider, busy errors are not', () => {
  assert.equal(outOfCredit('claude', 400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }), true)
  assert.equal(outOfCredit('claude', 400, { error: { message: 'max_tokens too large' } }), false)
  assert.equal(outOfCredit('claude', 429, { error: { message: 'rate limited' } }), false)
  assert.equal(outOfCredit('sarvam', 402, { error: { message: 'No credits available.', code: 'insufficient_quota_error' } }), true)
  assert.equal(outOfCredit('sarvam', 429, { error: { message: 'Too many requests' } }), false)
  assert.equal(outOfCredit('kling', 200, { code: 1102, message: 'Resource pack exhausted' }), true)
  assert.equal(outOfCredit('kling', 429, { code: 1302 }), false)
  assert.equal(outOfCredit('gemini', 429, { error: { message: 'Your project has exceeded its monthly spend cap.' } }), true)
  assert.equal(outOfCredit('gemini', 429, { error: { message: 'Resource has been exhausted (e.g. check quota).' } }), false)
})

test('alerts only when it gets worse, once per step', () => {
  assert.equal(shouldAlert(undefined, 'ok'), false)
  assert.equal(shouldAlert('ok', 'low'), true)
  assert.equal(shouldAlert('low', 'low'), false)
  assert.equal(shouldAlert('low', 'out'), true)
  assert.equal(shouldAlert('out', 'out'), false)
  assert.equal(shouldAlert('out', 'low'), false)
})

test('messages are plain and use the right units', () => {
  assert.equal(describe('claude', { level: 'low', remaining: 1.2, total: 40 }), 'Claude API: about $1.20 left (of $40.00)')
  assert.equal(describe('metaAds', { level: 'ok', remaining: 2820, total: 2820 }), 'Meta ads (prepaid funds): about ₹2,820 left (of ₹2,820)')
  assert.equal(describe('kling', { level: 'out', remaining: 0, total: 100 }), 'Kling video: used up. Top up to keep it working.')
  assert.equal(describe('sarvam', { level: 'unknown', remaining: null, total: null }), 'Sarvam voiceover: balance not known yet')
})

test('spendCheck: Claude balance in US$, monthly limit in ₹', () => {
  const r = spendCheck('claude', 9.2, 1, 500, 100, { remaining: 36.4, checkedAt: 1, note: '' })
  assert.equal(r.limit.leftInr, 400)
  assert.equal(r.limit.afterInr, 390.8)
  assert.equal(r.balance?.unit, 'USD')
  assert.equal(r.balance?.cost, 0.1)
  assert.equal(r.balance?.after, 36.3)
  assert.equal(r.balance?.enough, true)
})

test('spendCheck: Kling counts units per clip and flags too little', () => {
  const r = spendCheck('video', 120, 3, 2000, 0, { remaining: 10, checkedAt: 1, note: '' })
  assert.equal(r.balance?.cost, 9)
  assert.equal(r.balance?.after, 1)
  assert.equal(spendCheck('video', 110, 1, 2000, 0, { remaining: 10, checkedAt: 1, note: '' }, 3, 12).balance?.enough, false)
  assert.equal(r.balance?.enough, true)
  assert.equal(r.limit.enough, true)
})

test('spendCheck: WhatsApp has only the monthly limit; unknown balance stays null', () => {
  assert.equal(spendCheck('whatsapp', 1.1, 1, 200, 199.5, null).balance, null)
  assert.equal(spendCheck('whatsapp', 1.1, 1, 200, 199.5, null).limit.enough, false)
  assert.equal(spendCheck('voice', 3, 1, 100, 0, { remaining: null, checkedAt: 0, note: '' }).balance, null)
  assert.equal(costInBalanceUnit('voice', 3, 1), 3)
})
