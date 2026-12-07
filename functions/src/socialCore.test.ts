import { test } from 'node:test'
import assert from 'node:assert/strict'
import { captionPrompt, checkPost, cleanCaption, cleanHashtags, fullCaption, jpegUrl, remaining, type Post } from './socialCore.js'

const now = Date.UTC(2026, 11, 7, 6, 30)
const post = (o: Partial<Post> = {}): Post => ({
  title: 'Villa', caption: 'Light and stone.', hashtags: ['hyderabad'], platforms: ['facebook', 'instagram'],
  imageUrl: 'https://res.cloudinary.com/prds/image/upload/v1/a.png', ratio: '4:5', scheduledFor: now + 86400000, status: 'review', ...o,
})

test('hashtags are cleaned, de-duplicated and capped at 30', () => {
  assert.deepEqual(cleanHashtags(['#Hyderabad', 'hyderabad', 'villa design', '##interiors!']), ['Hyderabad', 'villadesign', 'interiors'])
  assert.deepEqual(cleanHashtags('#a, #b c'), ['a', 'b', 'c'])
  assert.equal(cleanHashtags(Array.from({ length: 40 }, (_, i) => `t${i}`)).length, 30)
})

test('the posted text is the caption followed by hashtags', () => {
  assert.equal(fullCaption({ caption: ' Hello ', hashtags: ['a', 'b'] }), 'Hello\n\n#a #b')
  assert.equal(fullCaption({ caption: 'Hello', hashtags: [] }), 'Hello')
})

test('Instagram gets a JPEG version of the Cloudinary image', () => {
  assert.equal(jpegUrl('https://res.cloudinary.com/prds/image/upload/v1/a.png'), 'https://res.cloudinary.com/prds/image/upload/f_jpg,q_90/v1/a.png')
  assert.equal(jpegUrl(jpegUrl('https://res.cloudinary.com/prds/image/upload/v1/a.png')), 'https://res.cloudinary.com/prds/image/upload/f_jpg,q_90/v1/a.png')
})

test('a post is checked before approval, in plain language', () => {
  assert.deepEqual(checkPost(post(), now), [])
  assert.match(checkPost(post({ platforms: [] }), now).join(), /Facebook, Instagram or both/)
  assert.match(checkPost(post({ imageUrl: 'https://example.com/a.jpg' }), now).join(), /image from the library/)
  assert.match(checkPost(post({ caption: ' ' }), now).join(), /caption/)
  assert.match(checkPost(post({ ratio: '9:16' }), now).join(), /4:5/)
  assert.deepEqual(checkPost(post({ ratio: '9:16', platforms: ['facebook'] }), now), [])
  assert.match(checkPost(post({ scheduledFor: null }), now).join(), /date and time/)
  assert.match(checkPost(post({ scheduledFor: now - 3600000 }), now).join(), /passed/)
  assert.deepEqual(checkPost(post({ scheduledFor: null }), now, true), [], 'publishing now needs no time')
})

test('a retry only publishes to the platforms that failed', () => {
  assert.deepEqual(remaining(post({ results: { facebook: { id: 'fb1', at: 1 } } })), ['instagram'])
  assert.deepEqual(remaining(post()), ['facebook', 'instagram'])
})

test('caption prompt and answer are checked', () => {
  assert.match(captionPrompt({ about: 'Villa at dusk', kind: 'Architecture', platforms: ['instagram'], festival: 'Diwali' }), /Occasion: Diwali/)
  assert.deepEqual(cleanCaption({ caption: 'Hi', hashtags: ['#a', 'b'] }), { caption: 'Hi', hashtags: ['a', 'b'] })
  assert.equal(cleanCaption({ caption: '' }), null)
})

test('reels: Cloudinary mp4 needed, no image ratio check; trial reels and the AI label', async () => {
  const { checkPost, igReelParams, fbReelFinishParams, fbUploadState } = await import('./socialCore.js')
  const base = { title: 'R', caption: 'Hi', hashtags: [], platforms: ['instagram', 'facebook'] as ('instagram' | 'facebook')[], imageUrl: '', ratio: '9:16', scheduledFor: 2e12, status: 'draft' as const, mediaType: 'reel' as const }
  assert.deepEqual(checkPost({ ...base, videoUrl: 'https://res.cloudinary.com/d/video/upload/v1/r.mp4' } as never, 1e12), [])
  assert.deepEqual(checkPost({ ...base, videoUrl: 'https://evil.example/r.mp4' } as never, 1e12), ['The reel video is not ready yet.'])
  assert.deepEqual(igReelParams({ videoUrl: 'u', trial: true }, 'c'), { media_type: 'REELS', video_url: 'u', caption: 'c', share_to_feed: 'true', trial_params: { graduation_strategy: 'SS_PERFORMANCE' } })
  assert.equal(igReelParams({ videoUrl: 'u' }, 'c').trial_params, undefined)
  assert.equal(fbReelFinishParams('9', { aiMade: true }, 'c').is_ai_generated, 'true')
  assert.equal(fbUploadState({ status: { uploading_phase: { status: 'complete' } } }), 'done')
  assert.equal(fbUploadState({ status: { video_status: 'error' } }), 'failed')
  assert.equal(fbUploadState({}), 'waiting')
})
