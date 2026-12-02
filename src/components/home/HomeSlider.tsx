import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import type { ImageAsset, SocialLink } from '../../lib/types'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { SmartImage } from '../ui/SmartImage'
import { SocialIconRow } from '../ui/SocialIcons'

export interface Slide {
  key: string
  title: string
  image: ImageAsset | null
  to: string
}

const INTERVAL = 6500
const R = 49

interface Transition {
  key: number
  from: number
}

/**
 * Full-screen home slider: one photo at a time behind a large outlined circle, the project
 * name in the middle, an "All Works" button on the circle and a ring that fills as the slide plays.
 * Slides change with a ripple that opens from the centre.
 */
export function HomeSlider({ slides, tagline, social, showAllWorks }: { slides: Slide[]; tagline: string; social: SocialLink[]; showAllWorks: boolean }) {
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
      setT({ key: keyRef.current, from: index, done: false })
      setIndex(target)
    },
    [count, index],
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
  const circ = 2 * Math.PI * R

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
        {previous && <SmartImage image={previous.image} className="absolute inset-0" tone="dark" sizes="100vw" />}
        <div
          key={t?.key ?? 0}
          className={`absolute inset-0 ${animating ? (reduced ? 'fade-layer' : 'ripple-layer') : ''}`}
          style={{ '--rx': '50%', '--ry': '50%' } as CSSProperties}
          onAnimationEnd={(e) => e.target === e.currentTarget && setT((p) => (p ? { ...p, done: true } : p))}
        >
          <SmartImage image={current.image} className="absolute inset-0" tone="dark" sizes="100vw" priority={index === 0} />
        </div>
        <div className="absolute inset-0 bg-black/45" />
      </div>

      {/* The circle, the title and the All Works button */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative aspect-square w-[min(84vw,80svh)]">
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r={R} fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.15" strokeDasharray="0.6 0.5" />
            {count > 1 && (
              <circle
                key={`ring-${index}-${running}`}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke="#C8705A"
                strokeWidth="0.25"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={running ? circ : 0}
                style={running ? { animation: `ring-fill ${INTERVAL}ms linear forwards`, ['--circ' as string]: circ } : { opacity: 0.8 }}
              />
            )}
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
              className="all-works absolute left-[15%] top-[70%] flex h-[96px] w-[96px] -translate-x-1/2 items-center justify-center rounded-full text-[0.8rem] sm:left-[6%] sm:h-[118px] sm:w-[118px] sm:text-sm"
              {...stop}
            >
              <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <circle cx="50" cy="50" r="46" fill="none" stroke="#C8705A" strokeWidth="1.6" />
                <circle cx="50" cy="50" r="40" fill="none" stroke="#C8705A" strokeWidth="1" strokeDasharray="190 80" className="all-works-spin" />
              </svg>
              <span className="relative">All Works</span>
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
          <div className="absolute bottom-28 left-6 flex flex-col gap-3 sm:left-10" role="group" aria-label="Choose a slide" {...stop}>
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

      <p className="pointer-events-none absolute inset-x-0 bottom-7 hidden text-center text-[0.68rem] font-light uppercase tracking-[0.32em] text-bone/80 md:block">{tagline}</p>
      <div className="absolute bottom-5 right-5 sm:right-8" {...stop}>
        <SocialIconRow links={social} />
      </div>
    </section>
  )
}
