import { useEffect, useState } from 'react'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { ArchitecturalDrawing } from './ArchitecturalDrawing'

const LINES = ['Your Personality!', 'Your Space!', 'Our Inspiration!']

// Plays each time the site is opened on the home page, but not when someone returns to it from another page.
let playedThisLoad = false

/**
 * The opening on the home page: an architectural drawing draws itself across the screen while the logo,
 * the services line and the tagline appear one by one on black,
 * then the black panel slides away from left to right to reveal the page underneath.
 */
export function IntroCurtain() {
  const reduced = useReducedMotion()
  const [phase, setPhase] = useState<'hidden' | 'show' | 'leave'>(() => (playedThisLoad ? 'hidden' : 'show'))

  useEffect(() => {
    if (phase === 'hidden') return
    playedThisLoad = true
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t1 = window.setTimeout(() => setPhase('leave'), reduced ? 1800 : 4200)
    const t2 = window.setTimeout(() => setPhase('hidden'), reduced ? 2200 : 5200)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      document.body.style.overflow = prev
    }
  }, [phase === 'hidden', reduced]) // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'hidden') return null
  return (
    <div
      className={`intro-curtain fixed inset-0 z-[80] flex items-center bg-ink text-bone ${phase === 'leave' ? (reduced ? 'intro-fade' : 'intro-leave') : ''}`}
      role="presentation"
    >
      <ArchitecturalDrawing className="absolute inset-0 hidden h-full w-full text-bone/60 sm:block" />
      <ArchitecturalDrawing fit="bottom" className="absolute inset-x-0 bottom-14 h-[45%] w-full text-bone/60 sm:hidden" />
      {/* A soft dark pool behind the words, so they read clearly over the drawing */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(29,27,25,0.8)_0%,rgba(29,27,25,0.45)_28%,rgba(29,27,25,0)_55%)]" />
      <div className="wrap relative flex w-full flex-col items-center gap-6 text-center sm:gap-8">
        <div className="flex flex-col items-center">
          <div className="intro-word flex items-center gap-3 sm:gap-4" style={{ animationDelay: '150ms' }}>
            <img src="/logo-light.png" alt="" width={64} height={64} className="h-12 w-12 sm:h-16 sm:w-16" />
            <span className="flex flex-col text-left font-brand uppercase leading-[1.05] tracking-[0.04em]">
              <span className="text-[1.3rem] sm:text-[1.9rem]">Prashanth Reddy</span>
              <span className="mt-[3px] text-[calc(1.3rem-2px)] sm:text-[calc(1.9rem-2px)]">Design Studio</span>
            </span>
          </div>
          <p className="intro-word mt-5 text-[0.62rem] uppercase tracking-[0.22em] text-bone/70 sm:mt-6 sm:text-[0.78rem] sm:tracking-[0.3em]" style={{ animationDelay: '650ms' }}>
            Architect | Interior Designing | Turnkey
            <br />
            Hyderabad
          </p>
          <p className="mt-6 flex flex-col gap-1 font-display text-[2rem] font-light uppercase leading-[1.05] tracking-[0.02em] sm:mt-8 sm:text-5xl lg:text-[3.4rem]">
            {LINES.map((l, i) => (
              <span key={l} className="intro-word block" style={{ animationDelay: `${1100 + i * 450}ms` }}>
                {l}
              </span>
            ))}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setPhase('hidden')}
        className="absolute bottom-6 right-6 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-bone/60 hover:text-bone"
      >
        Skip
      </button>
    </div>
  )
}
