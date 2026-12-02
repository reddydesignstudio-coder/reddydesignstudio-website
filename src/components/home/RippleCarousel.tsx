import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import type { Project } from '../../lib/types'
import { CATEGORY_LABEL } from '../../lib/format'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { SmartImage } from '../ui/SmartImage'
import { Arrow } from '../ui/Bits'

const INTERVAL = 7000

interface Transition {
  key: number
  from: number
  x: string
  y: string
  done: boolean
}

export function RippleCarousel({ projects, autoplay }: { projects: Project[]; autoplay: boolean }) {
  const reduced = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [t, setT] = useState<Transition | null>(null)
  const [paused, setPaused] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const keyRef = useRef(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const root = useRef<HTMLElement>(null)
  const count = projects.length
  const canAuto = autoplay && !reduced && count > 1
  const running = canAuto && !paused && !hovering && !userPaused

  const go = useCallback(
    (next: number, x = '50%', y = '50%') => {
      if (count < 2) return
      const target = (next + count) % count
      if (target === index) return
      keyRef.current += 1
      setT({ key: keyRef.current, from: index, x, y, done: false })
      setIndex(target)
    },
    [count, index],
  )

  const next = useCallback((x = '78%', y = '55%') => go(index + 1, x, y), [go, index])
  const prev = useCallback((x = '22%', y = '55%') => go(index - 1, x, y), [go, index])

  // Autoplay that pauses on hover, on keyboard focus, when the tab is hidden, or when paused by the visitor.
  useEffect(() => {
    if (!running) return
    const id = window.setTimeout(() => next(), INTERVAL)
    return () => window.clearTimeout(id)
  }, [running, index, next])

  useEffect(() => {
    const onVis = () => setPaused(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const onPointerDown = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY }
  }
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s || !root.current) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return
    const r = root.current.getBoundingClientRect()
    const x = `${((e.clientX - r.left) / r.width) * 100}%`
    const y = `${((e.clientY - r.top) / r.height) * 100}%`
    if (dx < 0) next(x, y)
    else prev(x, y)
  }

  const current = projects[index]
  const animating = Boolean(t && !t.done)
  const previous = t && !t.done ? projects[t.from] : null

  return (
    <section
      ref={root}
      className="relative h-[78svh] min-h-[520px] w-full select-none overflow-hidden bg-charcoal text-bone sm:h-[88vh] sm:max-h-[980px]"
      aria-roledescription="carousel"
      aria-label="Featured projects"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setHovering(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') next()
        if (e.key === 'ArrowLeft') prev()
      }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      style={{ touchAction: 'pan-y' }}
    >
      {/* Image layers: the previous image stays underneath while the new one ripples open on top. */}
      <div className="absolute inset-0" aria-hidden="true">
        {previous && (
          <SmartImage image={previous.cover} className="absolute inset-0" tone="dark" sizes="100vw" />
        )}
        <div
          key={t?.key ?? 0}
          className={`absolute inset-0 ${animating ? (reduced ? 'fade-layer' : 'ripple-layer') : ''}`}
          style={{ '--rx': t?.x ?? '50%', '--ry': t?.y ?? '50%' } as CSSProperties}
          onAnimationEnd={(e) => e.target === e.currentTarget && setT((p) => (p ? { ...p, done: true } : p))}
        >
          <SmartImage image={current.cover} className="absolute inset-0" tone="dark" sizes="100vw" priority={index === 0} />
        </div>
        {t && animating && !reduced && (
          <div className="pointer-events-none absolute inset-0" key={`rings-${t.key}`}>
            {[0, 140, 280].map((d, i) => (
              <span
                key={d}
                className="ripple-ring"
                style={{ left: t.x, top: t.y, '--size': `${110 + i * 40}vmax`, '--delay': `${d}ms` } as CSSProperties}
              />
            ))}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/20" />
      </div>

      {/* Caption and controls */}
      <div className="wrap relative flex h-full flex-col justify-end pb-10 sm:pb-14">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div key={`cap-${index}`} className="caption-in max-w-3xl" aria-live={running ? 'off' : 'polite'} aria-atomic="true">
            <p className="eyebrow text-bone/70">
              Featured · {CATEGORY_LABEL[current.category] ?? current.category}
            </p>
            <h2 className="mt-4 text-4xl leading-[1.02] sm:text-6xl lg:text-7xl">{current.title}</h2>
            <Link
              to={`/projects/${current.id}`}
              className="link-line mt-6 text-bone"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              View project <Arrow />
            </Link>
          </div>

          {count > 1 && (
            <div className="flex items-center gap-5" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
              <p className="font-display text-xl tabular-nums" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
                <span className="mx-2 text-bone/40">/</span>
                <span className="text-bone/60">{String(count).padStart(2, '0')}</span>
              </p>
              <div className="flex gap-2">
                <button type="button" className="carousel-btn" aria-label="Previous project" onClick={() => prev()}>
                  <Arrow className="h-3 w-6 rotate-180" />
                </button>
                <button type="button" className="carousel-btn" aria-label="Next project" onClick={() => next()}>
                  <Arrow />
                </button>
                {canAuto && (
                  <button
                    type="button"
                    className="carousel-btn"
                    aria-label={userPaused ? 'Play slideshow' : 'Pause slideshow'}
                    aria-pressed={userPaused}
                    onClick={() => setUserPaused((p) => !p)}
                  >
                    {userPaused ? (
                      <svg viewBox="0 0 12 12" className="h-3 w-3" fill="currentColor" aria-hidden="true"><path d="M2 1l9 5-9 5z" /></svg>
                    ) : (
                      <svg viewBox="0 0 12 12" className="h-3 w-3" fill="currentColor" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z" /></svg>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {count > 1 && (
          <div className="mt-8 flex gap-2" role="group" aria-label="Choose a project" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            {projects.map((p, i) => (
              <button
                key={p.id}
                type="button"
                className="group relative h-11 flex-1"
                aria-label={`Show ${p.title}`}
                aria-current={i === index}
                onClick={() => go(i)}
              >
                <span className="absolute inset-x-0 top-1/2 h-px bg-bone/25" />
                <span
                  key={`${i}-${index}-${running}`}
                  className="absolute inset-x-0 top-1/2 h-px origin-left bg-bone"
                  style={{
                    transform: i < index ? 'scaleX(1)' : i === index && !running ? 'scaleX(1)' : 'scaleX(0)',
                    animation: i === index && running ? `progress-fill ${INTERVAL}ms linear forwards` : undefined,
                  }}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
