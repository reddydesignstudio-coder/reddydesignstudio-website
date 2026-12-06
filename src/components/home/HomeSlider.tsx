import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import type { ImageAsset, SocialLink } from '../../lib/types'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { SmartImage } from '../ui/SmartImage'
import { WaterRipple } from './WaterRipple'
import { MovingWords, SERVICE_WORDS, taglinePhrases } from './MovingWords'
import { SocialIconRow } from '../ui/SocialIcons'
import { handCircle } from '../../lib/handDrawn'

export interface Slide {
  key: string
  title: string
  image: ImageAsset | null
  to: string
}

const INTERVAL = 5000
const HERO_RING = handCircle(50, 50, 48.5, 7, { overlap: 0.05, wobble: 0.012, drift: 0.03 })
const WORKS_RING_1 = handCircle(50, 50, 44, 3, { overlap: 0.09, wobble: 0.025, drift: 0.06 })
const WORKS_RING_2 = handCircle(51, 49, 40, 11, { overlap: 0.12, wobble: 0.03, drift: -0.07 })

interface Transition {
  key: number
  from: number
  /** 'ripple' draws a water ripple; 'fade' is the simple fallback. */
  mode: 'ripple' | 'fade'
}

/**
 * Full-screen home slider: one photo at a time behind a large outlined circle, the project
 * name in the middle, an "All Projects" button on the circle and a ring that fills as the slide plays.
 * Slides change with a water ripple that spreads from the centre (a quick fade when motion is reduced).
 */
export function HomeSlider({ slides, tagline, quote, quoteAuthor, social, showAllWorks }: { slides: Slide[]; tagline: string; quote: string; quoteAuthor: string; social: SocialLink[]; showAllWorks: boolean }) {
  const reduced = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [t, setT] = useState<(Transition & { done: boolean }) | null>(null)
  const [hidden, setHidden] = useState(false)
  const [hovering, setHovering] = useState(false)
  const keyRef = useRef(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const count = slides.length
  const running = !reduced && count > 1 && !hidden && !hovering

  const go = useCallback(
    (next: number) => {
      if (count < 2) return
      const target = (next + count) % count
      if (target === index) return
      keyRef.current += 1
      setT({ key: keyRef.current, from: index, mode: reduced ? 'fade' : 'ripple', done: false })
      setIndex(target)
    },
    [count, index, reduced],
  )

  useEffect(() => {
    if (!running) return
    const id = window.setTimeout(() => go(index + 1), INTERVAL)
    return () => window.clearTimeout(id)
  }, [running, index, go])

  useEffect(() => {
    const onVis = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  if (!count) return null
  const current = slides[index]
  const animating = Boolean(t && !t.done)
  const previous = t && !t.done ? slides[t.from] : null

  const onPointerDown = (e: PointerEvent) => (start.current = { x: e.clientX, y: e.clientY })
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return
    go(dx < 0 ? index + 1 : index - 1)
  }
  const stop = { onPointerDown: (e: PointerEvent) => e.stopPropagation(), onPointerUp: (e: PointerEvent) => e.stopPropagation() }

  return (
    <section
      className="relative h-[100svh] min-h-[560px] w-full select-none overflow-hidden bg-ink text-bone"
      aria-roledescription="carousel"
      aria-label="Featured work"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1)
        if (e.key === 'ArrowLeft') go(index - 1)
      }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      style={{ touchAction: 'pan-y' }}
    >
      <div className="absolute inset-0" aria-hidden="true">
        {previous && <SmartImage image={previous.image} className="absolute inset-0" tone="dark" sizes="100vw" watermark={false} />}
        <div
          key={t?.key ?? 0}
          className={`absolute inset-0 ${animating ? (t?.mode === 'fade' ? 'fade-layer' : 'opacity-0') : ''}`}
          onAnimationEnd={(e) => e.target === e.currentTarget && setT((p) => (p ? { ...p, done: true } : p))}
        >
          <SmartImage image={current.image} className="absolute inset-0" tone="dark" sizes="100vw" priority={index === 0} watermark={false} />
        </div>
        {animating && t?.mode === 'ripple' && previous && (
          <WaterRipple
            key={`ripple-${t.key}`}
            from={previous.image}
            to={current.image}
            onDone={() => setT((p) => (p && p.key === t.key ? { ...p, done: true } : p))}
            onFail={() => setT((p) => (p && p.key === t.key ? { ...p, mode: 'fade' } : p))}
          />
        )}
        <div className="absolute inset-0 bg-black/45" />
      </div>

      {/* What the studio does and the tagline, just below the logo */}
      {/* On wide screens these sit on the logo's line instead (see HomeHeader). */}
      <div className="pointer-events-none absolute inset-x-0 top-[70px] px-4 text-center lg:top-[84px] min-[1440px]:hidden">
        <p className="text-[0.6rem] uppercase tracking-[0.3em] text-bone/75 sm:text-[0.65rem]">Hyderabad</p>
        <p className="mt-2 text-[0.6rem] uppercase tracking-[0.16em] text-bone/90 sm:text-[0.7rem] sm:tracking-[0.3em]">
          <MovingWords words={SERVICE_WORDS} />
        </p>
        <p className="mt-1.5 text-[0.55rem] uppercase tracking-[0.12em] text-bone/80 sm:text-[0.62rem] sm:tracking-[0.32em]">
          <MovingWords words={taglinePhrases(tagline)} first={SERVICE_WORDS.length} />
        </p>
      </div>

      {/* The circle, the title and the All Projects button */}
      <div className="absolute inset-0 flex items-center justify-center pt-[7svh]">
        <div className="relative aspect-square w-[min(84vw,68svh)]">
          {/* One line, drawn by hand each time a new slide comes in */}
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <path key={`ring-${index}`} d={HERO_RING} pathLength={1} fill="none" stroke="currentColor" strokeOpacity="0.85" strokeWidth="0.28" strokeLinecap="round" className="hand-draw" style={{ ['--draw' as string]: '1.9s' }} />
          </svg>
          <div className="absolute inset-[14%] flex items-center justify-center text-center">
            <h2 key={`t-${index}`} className="caption-in font-sans text-[2rem] font-light uppercase leading-[1.08] tracking-[0.02em] sm:text-5xl lg:text-[4.2rem]" aria-live="polite">
              <Link to={current.to} className="block hover:opacity-90" {...stop}>
                <span className="block">{current.title}</span>
              </Link>
            </h2>
          </div>
          {showAllWorks && (
            <Link
              to="/projects"
              className="all-works absolute left-[15%] top-[70%] flex h-[96px] w-[96px] -translate-x-1/2 items-center justify-center whitespace-nowrap rounded-full text-[0.7rem] sm:left-[6%] sm:h-[118px] sm:w-[118px] sm:text-[0.8rem]"
              {...stop}
            >
              <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                <path d={WORKS_RING_1} pathLength={1} fill="none" stroke="#C8705A" strokeWidth="1.7" strokeLinecap="round" className="hand-draw" style={{ ['--draw' as string]: '1.1s', ['--delay' as string]: '0.6s' }} />
                <path d={WORKS_RING_2} pathLength={1} fill="none" stroke="#C8705A" strokeWidth="1.1" strokeLinecap="round" className="hand-draw" style={{ ['--draw' as string]: '1s', ['--delay' as string]: '1.4s' }} />
              </svg>
              <span className="relative">All Projects</span>
            </Link>
          )}
        </div>
      </div>

      {count > 1 && (
        <>
          <button type="button" onClick={() => go(index - 1)} className="absolute left-3 top-1/2 -translate-y-1/2 p-3 opacity-80 hover:opacity-100 sm:left-6" aria-label="Previous" {...stop}>
            <svg viewBox="0 0 12 20" className="h-5 w-3" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M10 2L2 10l8 8" /></svg>
          </button>
          <button type="button" onClick={() => go(index + 1)} className="absolute right-3 top-1/2 -translate-y-1/2 p-3 opacity-80 hover:opacity-100 sm:right-6" aria-label="Next" {...stop}>
            <svg viewBox="0 0 12 20" className="h-5 w-3" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 2l8 8-8 8" /></svg>
          </button>
          <div className="absolute bottom-[10.5rem] left-1/2 flex -translate-x-1/2 flex-row gap-3 md:bottom-28 md:left-10 md:translate-x-0 md:flex-col" role="group" aria-label="Choose a slide" {...stop}>
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show ${s.title}`}
                aria-current={i === index}
                className={`h-2.5 w-2.5 rounded-full border border-bone transition ${i === index ? 'bg-transparent scale-125' : 'bg-bone/60 border-transparent'}`}
              />
            ))}
          </div>
        </>
      )}

      {quote && (
        <figure className="pointer-events-none absolute inset-x-0 bottom-[4.5rem] mx-auto max-w-[34rem] px-8 text-center md:bottom-6 md:max-w-[36rem] lg:max-w-[40rem]">
          <blockquote className="text-[0.78rem] font-light italic leading-relaxed text-bone/85 sm:text-[0.85rem]">“{quote}”</blockquote>
          {quoteAuthor && <figcaption className="mt-1.5 text-[0.62rem] uppercase tracking-[0.3em] text-bone/60">{quoteAuthor}</figcaption>}
        </figure>
      )}
      <div className="absolute bottom-5 right-5 sm:right-8" {...stop}>
        <SocialIconRow links={social} />
      </div>
    </section>
  )
}
