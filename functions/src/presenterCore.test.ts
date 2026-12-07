import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avatarRequest, badgeArgs, chargedUnits, cleanPresenter, cleanTalk, estimateSeconds, talkCostInr, talkUnits, wavSeconds } from './presenterCore.js'

function wav(seconds: number, rate = 24000): Uint8Array {
  const data = Math.round(seconds * rate * 2)
  const b = new Uint8Array(44 + data)
  const dv = new DataView(b.buffer)
  const put = (o: number, s: string) => { for (let i = 0; i < 4; i++) b[o + i] = s.charCodeAt(i) }
  put(0, 'RIFF'); dv.setUint32(4, 36 + data, true); put(8, 'WAVE')
  put(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true)
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true)
  put(36, 'data'); dv.setUint32(40, data, true)
  return b
}

test('reads the length of a Sarvam WAV, and refuses anything else', () => {
  assert.equal(wavSeconds(wav(12.5)), 12.5)
  assert.equal(wavSeconds(new Uint8Array(100)), null)
})

test('a 30 second talk is 12 units at 720p and 24 at 1080p', () => {
  assert.equal(talkUnits(30, 'std'), 12)
  assert.equal(talkUnits(29.2, 'std'), 12)
  assert.equal(talkUnits(30, 'pro'), 24)
  assert.equal(talkCostInr(30, 'std'), 110.4)
  assert.ok(estimateSeconds(450, 'en-IN') >= 30 && estimateSeconds(450, 'te-IN') > estimateSeconds(450, 'en-IN'))
})

test('presenter and talk requests are checked', () => {
  assert.equal(typeof cleanPresenter({ name: 'Priya', imageUrl: 'https://evil.example/p.png', speaker: 'priya' }), 'string')
  const p = cleanPresenter({ name: ' Priya ', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/p.png', speaker: 'priya', language: 'te-IN' })
  assert.deepEqual(p, { name: 'Priya', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/p.png', language: 'te-IN', speaker: 'priya', style: '' })
  assert.match(String(cleanTalk({ presenterId: 'abcdefghij12', script: 'Hi', language: 'en-IN', speaker: 'priya' })), /Write what/)
  assert.match(String(cleanTalk({ presenterId: 'abcdefghij12', script: 'x'.repeat(1001), language: 'en-IN', speaker: 'priya' })), /too long/)
  const t = cleanTalk({ presenterId: 'abcdefghij12', script: 'Namaste! We design homes that feel like you.', language: 'en-IN', speaker: 'priya', mode: 'pro' })
  assert.equal(typeof t === 'object' && t.mode, 'pro')
})

test('Kling avatar request, charged units and the badge step', () => {
  const r = avatarRequest('https://res.cloudinary.com/demo/image/upload/p.png', 'https://res.cloudinary.com/demo/video/upload/v.wav', 'std', '')
  assert.equal(r.path, 'v1/videos/avatar/image2video')
  assert.equal(r.body.sound_file, 'https://res.cloudinary.com/demo/video/upload/v.wav')
  assert.equal(r.body.mode, 'std')
  assert.equal(chargedUnits({ data: { final_unit_deduction: '12' } }), 12)
  assert.equal(chargedUnits({ data: {} }), null)
  assert.ok(badgeArgs('in.mp4', 'b.png', 'out.mp4').includes('0:a?'))
})
