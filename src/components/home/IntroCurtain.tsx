import { useEffect, useState } from 'react'
import { useReducedMotion } from '../../hooks/useReducedMotion'

const KEY = 'prds-intro-seen'
const LINES = ['Your Personality!', 'Your Space!', '& Our Inspiration!']

function alreadySeen() {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/**
 * The opening on the home page, once per visit: the tagline line by line on black,
 * then the black panel slides away from left to right to reveal the page underneath.
 */
export function IntroCurtain() {
  const reduced = useReducedMotion()
  const [phase, setPhase] = useState<'hidden' | 'show' | 'leave'>(() => (alreadySeen() ? 'hidden' : 'show'))

  useEffect(() => {
    if (phase === 'hidden') return
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* private browsing: the intro may show again, which is harmless */
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t1 = window.setTimeout(() => setPhase('leave'), reduced ? 1600 : 2700)
    const t2 = window.setTimeout(() => setPhase('hidden'), reduced ? 2000 : 3700)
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
      <div className="wrap flex w-full flex-col items-start gap-8 sm:flex-row sm:items-center sm:gap-14">
        <img
          src="/architect-line.png"
          alt=""
          width={187}
          height={204}
          className="intro-line h-28 w-auto shrink-0 sm:h-40 lg:h-56"
        />
        <p className="flex flex-col gap-1 font-display text-[2.4rem] font-light uppercase leading-[1.05] tracking-[0.02em] sm:text-6xl lg:text-7xl">
          {LINES.map((l, i) => (
            <span key={l} className="intro-word block" style={{ animationDelay: `${200 + i * 520}ms` }}>
              {l}
            </span>
          ))}
        </p>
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
