import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkCap, monthKeyIst } from './budget.js'

test('a call inside the cap is allowed', () => {
  const c = checkCap(100, 50, 500)
  assert.equal(c.allowed, true)
  assert.equal(c.remainingInr, 350)
  assert.equal(c.warn, false)
})

test('a call that would cross the cap is refused, never partly allowed', () => {
  const c = checkCap(480, 30, 500)
  assert.equal(c.allowed, false)
  assert.match(c.reason ?? '', /exceed the monthly limit of ₹500/)
})

test('reaching exactly the cap is allowed and warns', () => {
  const c = checkCap(450, 50, 500)
  assert.equal(c.allowed, true)
  assert.equal(c.warn, true)
})

test('warning starts at the alert percentage', () => {
  assert.equal(checkCap(0, 399, 500, 80).warn, false)
  assert.equal(checkCap(0, 400, 500, 80).warn, true)
})

test('no budget means no spending', () => {
  assert.equal(checkCap(0, 1, 0).allowed, false)
})

test('bad estimates are refused', () => {
  assert.equal(checkCap(0, Number.NaN, 500).allowed, false)
  assert.equal(checkCap(0, -10, 500).allowed, false)
})

test('months follow India time', () => {
  assert.equal(monthKeyIst(new Date('2026-11-30T18:29:00Z')), '2026-11')
  assert.equal(monthKeyIst(new Date('2026-11-30T18:31:00Z')), '2026-12')
})
