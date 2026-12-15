import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import {
  CLIP_SECONDS, MOVES, cleanCloudinary, isStill, stillMove, toScenes, cleanStoryboard, clipRequest, decodePng, ffmpegArgs, isCloudinaryAsset, missingForAssembly,
  parseTask, sceneKey, startFrameUrl, storyboardPrompt, totalSeconds, videoSettings, voiceCostInr, voiceKey, voiceRequest, voiceText, type Scene,
} from './reelsCore.js'

const scene = (o: Partial<Scene> = {}): Scene => ({ visual: 'Slow dolly into a teak-panelled living room', onScreenText: 'Warm teak', voiceover: 'Warm teak, soft light.', imageUrl: '', ...o })

test('settings fall back to safe defaults', () => {
  assert.equal(videoSettings(null).inrPerClip, 40)
  assert.equal(videoSettings({ klingBase: 'https://evil.example.com' }).klingBase, 'https://api-singapore.klingai.com')
  assert.equal(videoSettings({ klingBase: 'https://api.klingai.com', klingMode: 'pro', inrPerClip: 70 }).klingMode, 'pro')
  assert.equal(videoSettings({ inrPerClip: -1 }).inrPerClip, 40)
  assert.equal(videoSettings({ dailyClipLimit: 1000 }).dailyClipLimit, 8)
})

test('a scene with a library photo becomes image-to-video with a 9:16 start frame', () => {
  const url = 'https://res.cloudinary.com/demo/image/upload/v1/site/a.jpg'
  const r = clipRequest(scene({ imageUrl: url }), { klingModel: 'kling-v3', klingMode: 'std' })
  assert.equal(r.path, 'v1/videos/image2video')
  assert.equal(r.body.image, startFrameUrl(url))
  assert.match(String(r.body.image), /c_fill,g_auto,ar_9:16/)
  assert.equal(r.body.duration, String(CLIP_SECONDS))
  const t = clipRequest(scene(), { klingModel: 'kling-v3', klingMode: 'std' })
  assert.equal(t.path, 'v1/videos/text2video')
  assert.equal(t.body.aspect_ratio, '9:16')
  assert.match(String(t.body.prompt), /no text on screen/)
})

test('Kling task states are read correctly', () => {
  assert.deepEqual(parseTask({ data: { task_status: 'processing' } }), { state: 'running' })
  assert.deepEqual(parseTask({ data: { task_status: 'succeed', task_result: { videos: [{ url: 'https://cdn.kling/x.mp4' }] } } }), { state: 'done', url: 'https://cdn.kling/x.mp4' })
  assert.equal(parseTask({ data: { task_status: 'succeed', task_result: { videos: [] } } }).state, 'failed')
  assert.deepEqual(parseTask({ data: { task_status: 'failed', task_status_msg: 'Content risk' } }), { state: 'failed', error: 'Content risk' })
})

test('voiceover text, cost and request', () => {
  const t = voiceText([scene({ voiceover: ' One. ' }), scene({ voiceover: '' }), scene({ voiceover: 'Two\n three.' })])
  assert.equal(t, 'One. Two three.')
  assert.equal(voiceCostInr(1000), 3)
  assert.deepEqual(voiceRequest('Hi', 'te-IN', 'priya'), { text: 'Hi', language_code: 'te-IN', speaker: 'priya', model: 'bulbul:v3', pace: 1, speech_sample_rate: 24000, output_audio_codec: 'wav' })
  assert.notEqual(voiceKey('a', 'en-IN', 'shubh'), voiceKey('a', 'en-IN', 'priya'))
})

test('storyboard prompt and cleaning', () => {
  const p = storyboardPrompt({ brief: 'Villa in Kokapet', scenes: 3, language: 'te-IN', photos: ['facade at dusk'] })
  assert.match(p, /exactly 3 scenes/)
  assert.match(p, /Telugu/)
  assert.match(p, /Scene 1: facade at dusk/)
  const c = cleanStoryboard({ title: 'T', scenes: [{ visual: 'a\u0000b', onScreenText: 'x', voiceover: 'y' }, { visual: '' }], caption: 'c', hashtags: ['#Hyd', 'in teriors'] })
  assert.ok(c)
  assert.equal(c.scenes.length, 1)
  assert.equal(c.scenes[0].visual, 'a b')
  assert.deepEqual(c.hashtags, ['Hyd', 'interiors'])
  assert.equal(cleanStoryboard({ scenes: [] }), null)
})

test('assembly needs a current clip for every scene', () => {
  const s = [scene(), scene({ visual: 'Garden at dusk' })]
  assert.deepEqual(missingForAssembly({ scenes: s, clips: {} }), ['the clip for scene 1', 'the clip for scene 2'])
  const clips = { 0: { status: 'done' as const, url: 'u', key: sceneKey(s[0]) }, 1: { status: 'done' as const, url: 'u', key: 'old' } }
  assert.deepEqual(missingForAssembly({ scenes: s, clips }), ['a new clip for scene 2 (its shot was changed)'])
  assert.deepEqual(missingForAssembly({ scenes: [s[0]], clips }), ['at least 2 scenes'])
})

test('Cloudinary settings and addresses are checked', () => {
  assert.deepEqual(cleanCloudinary({ cloud: 'prds', preset: 'site_uploads' }), { cloud: 'prds', preset: 'site_uploads' })
  assert.equal(cleanCloudinary({ cloud: 'a/b', preset: 'x' }), null)
  assert.ok(isCloudinaryAsset('https://res.cloudinary.com/prds/video/upload/v1/reels/a.mp4', 'prds', 'video'))
  assert.ok(!isCloudinaryAsset('https://res.cloudinary.com/other/video/upload/v1/a.mp4', 'prds'))
  assert.ok(!isCloudinaryAsset('https://res.cloudinary.com/prds/video/upload/a.mp4?x=1', 'prds'))
  assert.ok(!isCloudinaryAsset('https://res.cloudinary.com/prds/image/upload/a.png', 'prds', 'video'))
})

test('PNG overlays are checked', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2])
  assert.ok(decodePng(`data:image/png;base64,${png.toString('base64')}`))
  assert.equal(decodePng(Buffer.from('GIF89a....').toString('base64')), null)
  assert.equal(decodePng(png.toString('base64'), 5), null)
})

// Real ffmpeg (the same static build the server uses) on tiny generated clips.
test('ffmpeg assembles a 1080x1920 reel with captions, end card, voice and music', () => {
  const ffmpeg = createRequire(import.meta.url)('ffmpeg-static') as string
  const dir = mkdtempSync(join(tmpdir(), 'reel-'))
  const run = (a: string[]) => execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...a])
  run(['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=24:duration=5', '-pix_fmt', 'yuv420p', join(dir, 'c0.mp4')])
  run(['-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=4', '-pix_fmt', 'yuv420p', join(dir, 'c1.mp4')]) // short clip is padded
  run(['-f', 'lavfi', '-i', 'color=c=black@0.0:s=1080x1920,format=rgba,drawbox=x=60:y=1500:w=960:h=200:color=white@0.8:t=fill', '-frames:v', '1', join(dir, 'o0.png')])
  run(['-f', 'lavfi', '-i', 'color=c=0x1C1B19:s=1080x1920', '-frames:v', '1', join(dir, 'end.png')])
  run(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=8', join(dir, 'voice.wav')])
  run(['-f', 'lavfi', '-i', 'sine=frequency=220:duration=3', join(dir, 'music.mp3')]) // looped
  const out = join(dir, 'reel.mp4')
  run(ffmpegArgs({ clips: [join(dir, 'c0.mp4'), join(dir, 'c1.mp4')], overlays: [join(dir, 'o0.png'), null], endCard: join(dir, 'end.png'),
    voice: join(dir, 'voice.wav'), music: join(dir, 'music.mp3'), out, preset: 'ultrafast' }).slice(4))
  let info = ''
  try { execFileSync(ffmpeg, ['-hide_banner', '-i', out], { stdio: 'pipe' }) } catch (e) { info = String((e as { stderr: Buffer }).stderr) }
  assert.match(info, /1080x1920/)
  assert.match(info, /Audio: aac/)
  const [, hh, mm, ss] = info.match(/Duration: (\d+):(\d+):([\d.]+)/) ?? []
  const secs = Number(hh) * 3600 + Number(mm) * 60 + Number(ss)
  assert.ok(Math.abs(secs - totalSeconds(2)) < 0.25, `duration ${secs}`)
})

test('ffmpeg works with no voice and no music (silent track)', () => {
  const a = ffmpegArgs({ clips: ['a', 'b'], overlays: [null, null], endCard: 'e', voice: null, music: null, out: 'o' })
  assert.ok(a.join(' ').includes('anullsrc'))
  assert.equal(a.filter((x) => x === '-i').length, 3)
})

test('automatic reels: captions as ASS subtitles, drawn by ffmpeg after the concat', async () => {
  const { assFor, captionLines, ffmpegArgs, filterPath } = await import('./reelsCore.js')
  const ass = assFor([{ onScreenText: 'Your dream kitchen in teak and stone' }, { onScreenText: '' }])
  assert.match(ass, /Style: Cap,Liberation Sans,66/)
  assert.equal((ass.match(/^Dialogue:/gm) ?? []).length, 1)
  assert.match(ass, /Dialogue: 0,0:00:00\.30,0:00:04\.80,/)
  assert.ok(captionLines('Your dream kitchen in teak and stone').length <= 2)
  assert.throws(() => filterPath('/tmp/a b;rm.ass'))
  const args = ffmpegArgs({ clips: ['a.mp4', 'b.mp4'], overlays: [null, null], endCard: 'e.png', voice: null, music: null, out: 'o.mp4', subs: { file: '/tmp/x/subs.ass', fontsDir: '/srv/assets/fonts' } })
  const graph = args[args.indexOf('-filter_complex') + 1]
  assert.match(graph, /concat=n=3:v=1:a=0\[vcat\];\[vcat\]subtitles=\/tmp\/x\/subs\.ass:fontsdir=\/srv\/assets\/fonts\[vout\]/)
})

test('shot descriptions from the prompt builder fit (up to 900 characters)', () => {
  const long = 'A'.repeat(850)
  assert.equal(cleanStoryboard({ title: 'T', scenes: [{ visual: long, onScreenText: '', voiceover: '' }], caption: '', hashtags: [] })!.scenes[0].visual.length, 850)
})

test('free still scenes need only a photo, keep their move, and are animated by ffmpeg', () => {
  const photo = 'https://res.cloudinary.com/demo/image/upload/v1/site/a.jpg'
  const scenes = toScenes([{ ...scene({ imageUrl: photo }), motion: 'still', move: 'rise' }, { ...scene(), motion: 'still', move: 'bogus' }, scene()])
  assert.equal(scenes[0].move, 'rise')
  assert.equal(scenes[1].move, 'push')
  assert.equal(scenes[2].motion, undefined)
  assert.ok(isStill(scenes[0]))
  assert.ok(!isStill(scenes[1]))
  const missing = missingForAssembly({ scenes, clips: {} })
  assert.deepEqual(missing, ['a photo for scene 2', 'the clip for scene 3'])
  assert.equal(missingForAssembly({ scenes: [scenes[0], scenes[0]], clips: {} }).length, 0)
  for (const m of MOVES) assert.match(stillMove(m), /zoompan=z='[^']+':x='[^']+':y='[^']+':d=1:s=1080x1920:fps=30/)
  const args = ffmpegArgs({ clips: ['p.jpg', 'c.mp4'], stills: ['left', null], overlays: [null, null], endCard: 'e.png', voice: null, music: null, out: 'o.mp4' })
  assert.deepEqual(args.slice(args.indexOf('p.jpg') - 7, args.indexOf('p.jpg') + 1), ['-loop', '1', '-framerate', '30', '-t', String(CLIP_SECONDS), '-i', 'p.jpg'])
  assert.match(args[args.indexOf('-filter_complex') + 1], /\[0:v\]scale=2160:3840.*zoompan.*\[c0\]/)
})
