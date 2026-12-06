import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ProcessStage } from '../../lib/types'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { handCircle } from '../../lib/handDrawn'
import { Reveal } from '../ui/Reveal'
import { StageSketch } from './StageSketch'

const STEP_MS = 3600
const R = 46
const RING = handCircle(50, 50, R, 5, { overlap: 0.04, wobble: 0.01, drift: 0.02 })
const CLAY = '#C8705A'

/**
 * The project journey as a circle. The stages sit around it, and the circle moves from one stage
 * to the next on its own: the active stage's number and heading turn clay, and its details show in the middle.
 */
export function CircularProcess({ heading, intro, stages }: { heading: string; intro: string; stages: ProcessStage[] }) {
  const reduced = useReducedMotion()
  const [active, setActive] = useState(0)
  const [inView, setInView] = useState(false)
  const [paused, setPaused] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const n = stages.length

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!inView || paused || reduced || n < 2) return
    const id = window.setTimeout(() => setActive((a) => (a + 1) % n), STEP_MS)
    return () => window.clearTimeout(id)
  }, [active, inView, paused, reduced, n])

  if (!n) return null
  const stage = stages[active]
  const angle = (i: number) => (i / n) * Math.PI * 2 - Math.PI / 2
  // A clay arc from the first stage to the active one, so the circle fills as the journey goes on.
  const full = 2 * Math.PI * R
  const arcLen = (full * active) / n

  return (
    <section className="bg-ink py-20 text-bone md:py-28">
      <div className="wrap">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow mb-5 text-bone/55">Process</p>
          <h2 className="text-4xl leading-[1.05] sm:text-5xl">{heading}</h2>
          <p className="mx-auto mt-5 max-w-xl leading-relaxed text-bone/65">{intro}</p>
        </Reveal>

        <div
          ref={ref}
          className="relative mx-auto mt-14 aspect-square w-[calc(100%-3rem)] max-w-[26rem] md:mt-24 md:max-w-[30rem]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <path d={RING} fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="0.35" strokeLinecap="round" />
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke={CLAY}
              strokeWidth="0.6"
              strokeLinecap="round"
              transform="rotate(-90 50 50)"
              strokeDasharray={`${arcLen} ${full}`}
              style={{ transition: 'stroke-dasharray 0.9s cubic-bezier(0.16,1,0.3,1)' }}
            />
          </svg>

          {/* The active stage, in the middle */}
          <div className="absolute inset-[16%] flex flex-col items-center justify-center text-center" aria-live="polite">
            <div key={active} className="process-in flex flex-col items-center">
              {/* A small sketch of what happens at this stage, drawn line by line */}
              <StageSketch title={stage.title} index={active} className="h-12 w-12 text-bone/90 sm:h-20 sm:w-20" />
              <p className="mt-1 font-display text-4xl font-light tabular-nums sm:text-5xl" style={{ color: CLAY }}>
                {String(active + 1).padStart(2, '0')}
              </p>
              <h3 className="mt-1 text-base leading-snug sm:mt-2 sm:text-2xl">{stage.title}</h3>
              <p className="mx-auto mt-2 line-clamp-3 max-w-[17rem] text-[0.75rem] leading-relaxed text-bone/65 sm:line-clamp-4 sm:text-sm">{stage.description}</p>
            </div>
          </div>

          {/* The stages around the circle */}
          <ol>
            {stages.map((s, i) => {
              const a = angle(i)
              const cos = Math.cos(a)
              const x = 50 + R * cos
              const y = 50 + R * Math.sin(a)
              const on = i === active
              const done = i < active
              const side = cos > 0.2 ? 'right' : cos < -0.2 ? 'left' : Math.sin(a) < 0 ? 'top' : 'bottom'
              const labelPos = {
                right: 'left-[calc(100%+0.9rem)] top-1/2 -translate-y-1/2 text-left',
                left: 'right-[calc(100%+0.9rem)] top-1/2 -translate-y-1/2 text-right',
                top: 'bottom-[calc(100%+0.6rem)] left-1/2 -translate-x-1/2 text-center',
                bottom: 'top-[calc(100%+0.6rem)] left-1/2 -translate-x-1/2 text-center',
              }[side]
              return (
                <li key={i} className="absolute" style={{ left: `${x}%`, top: `${y}%` } as CSSProperties}>
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    className="group relative block -translate-x-1/2 -translate-y-1/2"
                    aria-label={`Stage ${i + 1}: ${s.title}`}
                    aria-current={on ? 'step' : undefined}
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-all duration-500 sm:h-10 sm:w-10 ${
                        on ? 'scale-110 text-ink' : done ? 'bg-ink' : 'border-bone/35 bg-ink text-bone/70 group-hover:border-bone'
                      }`}
                      style={on ? { background: CLAY, borderColor: CLAY } : done ? { borderColor: CLAY, color: CLAY } : undefined}
                    >
                      {i + 1}
                    </span>
                    <span
                      className={`pointer-events-none absolute hidden w-40 text-[0.74rem] uppercase leading-snug tracking-[0.12em] transition-colors duration-500 md:block ${labelPos} ${on ? '' : 'text-bone/55'}`}
                      style={on ? { color: CLAY } : undefined}
                      aria-hidden="true"
                    >
                      {s.title}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}
