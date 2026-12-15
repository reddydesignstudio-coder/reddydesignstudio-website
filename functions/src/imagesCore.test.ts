import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IMAGE_MODEL, RESERVE_INR, buildPrompt, cleanRequest, cleanSavedUrl, costInr, pickImage, requestBody, type ImageRequest } from './imagesCore.js'

const ok = (o: Record<string, unknown> = {}) => cleanRequest({ kind: 'interior', idea: 'Living room with teak ceiling', ratio: '4:5', ...o }) as ImageRequest

test('a valid request is cleaned; 1K is the default size', () => {
  const r = ok({ idea: '  Living room\n with   teak ceiling ' })
  assert.equal(r.idea, 'Living room with teak ceiling')
  assert.equal(r.size, '1K')
  assert.equal(r.reference, null)
  assert.equal(IMAGE_MODEL, 'gemini-nano-banana-2.1')
})

test('bad requests get a plain-language reason', () => {
  assert.match(cleanRequest({ kind: 'robot', idea: 'x', ratio: '1:1' }) as string, /kind of image/)
  assert.match(cleanRequest({ kind: 'interior', idea: 'hi', ratio: '1:1' }) as string, /few words/)
  assert.match(cleanRequest({ kind: 'interior', idea: 'Kitchen idea', ratio: '3:2' }) as string, /shape/)
  assert.match(cleanRequest({ kind: 'interior', idea: 'Kitchen idea', ratio: '1:1', reference: { mimeType: 'image/gif', data: 'AAAA' } }) as string, /JPG, PNG or WebP/)
  assert.match(cleanRequest({ kind: 'interior', idea: 'Kitchen idea', ratio: '1:1', reference: { mimeType: 'image/png', data: 'A'.repeat(9_000_001) } }) as string, /under/)
})

test('the prompt forbids text and logos unless greeting words are given', () => {
  assert.match(buildPrompt(ok()), /Do not include any text, letters, logos/)
  const g = buildPrompt(ok({ kind: 'festival', idea: 'Sankranti morning in a courtyard home', text: 'Happy Sankranti' }))
  assert.match(g, /"Happy Sankranti"/)
  assert.doesNotMatch(g, /Do not include any text/)
  assert.match(g, /festive greeting/)
})

test('the picture look defaults to a photo; a sketch or render replaces the photorealistic line', () => {
  assert.equal(ok().look, 'photo')
  assert.equal(ok({ look: 'oil-painting' }).look, 'photo')
  assert.match(buildPrompt(ok()), /^Photorealistic/m)
  const s = buildPrompt(ok({ look: 'sketch' }))
  assert.match(s, /pencil and ink sketch/)
  assert.match(s, /not as a photograph/)
  assert.doesNotMatch(s, /Photorealistic/)
})

test('the request body asks for one image in the chosen shape and size, with the starting photo first', () => {
  const b = requestBody(ok({ size: '2K', reference: { mimeType: 'image/jpeg', data: 'data:image/jpeg;base64,QUJD' } }))
  assert.deepEqual(b.generationConfig.responseModalities, ['IMAGE'])
  assert.deepEqual(b.generationConfig.imageConfig, { aspectRatio: '4:5', imageSize: '2K' })
  assert.deepEqual(b.contents[0].parts[0], { inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } })
  assert.match(String(b.contents[0].parts[1].text), /attached photo/)
})

test('cost comes from Gemini\'s token counts, image tokens at the image rate', () => {
  // 300 prompt tokens, 1120 image tokens, 200 thinking tokens.
  const inr = costInr({ promptTokenCount: 300, candidatesTokenCount: 1120, thoughtsTokenCount: 200, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }] })
  const usd = (300 * 0.5 + 200 * 3 + 1120 * 60) / 1e6
  assert.equal(inr, Math.round(usd * 92 * 100) / 100)
  assert.ok(inr < RESERVE_INR['1K'], 'the reservation covers a normal 1K image')
  assert.equal(costInr(undefined), 0)
})

test('the final image is picked, skipping thought images; refusals are explained', () => {
  const r = pickImage({ candidates: [{ content: { parts: [{ thought: true, inlineData: { mimeType: 'image/png', data: 'T' } }, { inlineData: { mimeType: 'image/png', data: 'FINAL' } }] } }] })
  assert.deepEqual(r, { mimeType: 'image/png', data: 'FINAL' })
  assert.match((pickImage({ promptFeedback: { blockReason: 'SAFETY' } }) as { error: string }).error, /declined/)
  assert.match((pickImage({ candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [] } }] }) as { error: string }).error, /declined/)
  assert.match((pickImage({ candidates: [{ finishReason: 'MAX_TOKENS' }] }) as { error: string }).error, /stopped/)
})

test('only Cloudinary image addresses can be saved', () => {
  assert.ok(cleanSavedUrl('https://res.cloudinary.com/prds/image/upload/v1/marketing/abc.jpg'))
  assert.equal(cleanSavedUrl('https://evil.example.com/x.jpg'), null)
  assert.equal(cleanSavedUrl('javascript:alert(1)'), null)
})

test('the festival concept look uses the studio style recipe instead of a photo guide', () => {
  const r = ok({ kind: 'festival', look: 'concept', idea: 'a diya drawn as an architectural section', text: 'Happy Diwali' })
  assert.equal(r.look, 'concept')
  const p = buildPrompt(r)
  assert.match(p, /architectural concept-art poster/)
  assert.match(p, /Subject: a diya drawn as an architectural section/)
  assert.match(p, /Do not include any text/)
  assert.doesNotMatch(p, /Photorealistic/)
  assert.doesNotMatch(p, /Happy Diwali/)
})
