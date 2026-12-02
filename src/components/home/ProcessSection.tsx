import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ProcessStage } from '../../lib/types'
import { Reveal } from '../ui/Reveal'

/** The project journey. A line draws down the stages as you scroll and each stage lights up when reached. */
export function ProcessSection({
  heading,
  intro,
  stages,
  dark = true,
}: {
  heading: string
  intro: string
  stages: ProcessStage[]
  dark?: boolean
}) {
  const listRef = useRef<HTMLOListElement>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const el = listRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const anchor = window.innerHeight * 0.6
      const p = (anchor - r.top) / r.height
      setProgress(Math.max(0, Math.min(1, p)))
    }
    const on = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
      cancelAnimationFrame(frame)
    }
  }, [])

  if (!stages.length) return null
  const reached = Math.floor(progress * stages.length + 0.15)

  return (
    <section className={`${dark ? 'bg-ink text-bone' : 'bg-paper text-ink'} py-24 md:py-36`}>
      <div className="wrap grid gap-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <div className="md:sticky md:top-36">
            <Reveal>
              <p className={`eyebrow mb-5 ${dark ? 'text-bone/55' : ''}`}>Process</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{heading}</h2>
            </Reveal>
            <Reveal delay={160}>
              <p className={`mt-6 max-w-md leading-relaxed ${dark ? 'text-bone/65' : 'text-stone'}`}>{intro}</p>
            </Reveal>
            <p className={`mt-10 font-display text-7xl tabular-nums ${dark ? 'text-bone/20' : 'text-ink/15'}`} aria-hidden="true">
              {String(Math.max(1, Math.min(stages.length, reached))).padStart(2, '0')}
            </p>
          </div>
        </div>
        <ol ref={listRef} className="relative md:col-span-7 md:col-start-6">
          <span className={`absolute bottom-0 left-[1.15rem] top-0 w-px ${dark ? 'bg-bone/15' : 'bg-ink/15'}`} aria-hidden="true" />
          <span
            className={`process-line absolute bottom-0 left-[1.15rem] top-0 w-px ${dark ? 'bg-clay-light' : 'bg-clay'}`}
            style={{ '--p': progress } as CSSProperties}
            aria-hidden="true"
          />
          {stages.map((s, i) => {
            const on = i < reached
            return (
              <li key={i} className="relative grid grid-cols-[2.3rem_1fr] gap-6 pb-14 last:pb-0 sm:gap-8">
                <span
                  className={`relative z-10 flex h-[2.3rem] w-[2.3rem] items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors duration-500 ${
                    on
                      ? dark
                        ? 'border-clay-light bg-clay-light text-ink'
                        : 'border-clay bg-clay text-bone'
                      : dark
                        ? 'border-bone/30 bg-ink text-bone/60'
                        : 'border-ink/25 bg-paper text-stone'
                  }`}
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <Reveal delay={60}>
                  <h3 className="pt-0.5 text-2xl sm:text-3xl">
                    <span className="sr-only">Stage {i + 1}: </span>
                    {s.title}
                  </h3>
                  <p className={`mt-3 max-w-lg leading-relaxed ${dark ? 'text-bone/65' : 'text-stone'}`}>{s.description}</p>
                </Reveal>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
