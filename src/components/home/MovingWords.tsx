import type { CSSProperties } from 'react'

/** Time each word gets for its move to the bar and back. */
export const MOVING_WORD_SLOT = 1.8
/** All moving words on the page share one loop of this many slots, so they take turns. */
export const MOVING_WORD_SLOTS = 6

/** What the studio does, shown beside or under the logo on the home page. */
export const SERVICE_WORDS = ['Architect', 'Interior Designing', 'Turnkey']

/** Splits a tagline such as "Your Personality! Your Space! Our Inspiration!" into its phrases. */
export function taglinePhrases(tagline: string): string[] {
  return (tagline.match(/[^!.|]+[!.]?/g) ?? []).map((s) => s.trim()).filter(Boolean)
}

/**
 * Words set in a row between thin bars, like "| Architect | Interior Designing | Turnkey |".
 * One after another, each word drifts slowly to the right, taps the bar beside it, and springs back.
 * `first` is this row's first turn in the shared loop, so two rows can follow each other.
 */
export function MovingWords({ words, first = 0, className = '' }: { words: string[]; first?: number; className?: string }) {
  const cycle = `${MOVING_WORD_SLOT * MOVING_WORD_SLOTS}s`
  const timing = (i: number) => ({ '--cycle': cycle, '--delay': `${(first + i) * MOVING_WORD_SLOT}s` }) as CSSProperties
  return (
    <span className={`moving-words inline-flex items-center justify-center whitespace-nowrap ${className}`}>
      <span className="mw-bar" aria-hidden="true" />
      {words.map((w, i) => (
        <span key={i} className="inline-flex items-center">
          <span className="mw-word" style={timing(i)}>{w}</span>
          <span className="mw-bar" style={timing(i)} aria-hidden="true" />
        </span>
      ))}
    </span>
  )
}
