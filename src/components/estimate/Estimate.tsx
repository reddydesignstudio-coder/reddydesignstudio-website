import type { ReactNode } from 'react'
import { useSite } from '../../context/SiteContext'
import { gaEstimateClick } from '../../lib/ga'
import { Reveal } from '../ui/Reveal'
import { Arrow } from '../ui/Bits'

// The studio's online estimators, on the client portal. The wording below is the studio's own.
export const ESTIMATES = {
  interiors: {
    href: 'https://portal.reddydesignstudio.com/estimate',
    title: 'Plan your interiors',
    body: 'Choose your rooms, wardrobes, kitchen, false ceiling, lighting and finishes, and pick from three levels: Essential, Signature or Bespoke. You’ll see an estimated range for your home, room by room.',
    button: 'Get your interiors estimate',
    short: 'What will your interiors cost? Find out in 5 minutes',
  },
  construction: {
    href: 'https://portal.reddydesignstudio.com/build',
    title: 'Plan your building',
    body: 'Tell us what you’re building (a house, villa, farmhouse or commercial building), its floors, area, windows and flooring. You’ll see an estimated range for the whole building, stage by stage.',
    button: 'Get your construction estimate',
    short: 'Planning to build? See your estimate in 5 minutes',
  },
} as const
export type EstimateKind = keyof typeof ESTIMATES

const SMALL_PRINT =
  'Your estimate comes with a reference number. Book a site visit within 7 days and we’ll hold these rates for you. Estimates are indicative; your final quote follows a site visit and detailed drawings.'

/** Which estimator fits a service: interiors for interior design, construction for architecture and turnkey work. */
export function estimateFor(service: { id: string; title: string }): EstimateKind | null {
  const key = `${service.id} ${service.title}`.toLowerCase()
  if (key.includes('interior')) return 'interiors'
  if (key.includes('architect') || key.includes('turnkey') || key.includes('construction')) return 'construction'
  return null
}

function EstimateLink({ kind, className, children }: { kind: EstimateKind; className: string; children: ReactNode }) {
  return (
    <a href={ESTIMATES[kind].href} target="_blank" rel="noopener" className={className} onClick={() => gaEstimateClick(kind)}>
      {children}
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  )
}

/** A button for one estimator, used beside a service. */
export function EstimateButton({ kind, className = '' }: { kind: EstimateKind; className?: string }) {
  return (
    <EstimateLink kind={kind} className={`btn-line ${className}`}>
      {ESTIMATES[kind].button} <Arrow />
    </EstimateLink>
  )
}

/** The full "Know your budget before we meet" section, with both estimators side by side. */
export function EstimateSection() {
  const { site } = useSite()
  return (
    <section id="estimate" aria-labelledby="estimate-heading" className="scroll-mt-20 border-t border-ink/10 bg-paper">
      <div className="wrap py-20 md:py-28">
        <Reveal>
          <p className="eyebrow mb-4">Estimates</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 id="estimate-heading" className="max-w-3xl text-4xl leading-[1.05] sm:text-5xl">Know your budget before we meet</h2>
        </Reveal>
        <Reveal delay={140}>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-stone">
            Plan your home with Prashanth Reddy Design Studio, room by room, and see an estimate in a few minutes. No sign-up, just your mobile number.
          </p>
        </Reveal>
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {(Object.keys(ESTIMATES) as EstimateKind[]).map((kind, i) => (
            <Reveal key={kind} delay={200 + i * 80} className="flex">
              <div className="flex w-full flex-col border border-ink/15 bg-bone p-7 sm:p-9">
                <p className="eyebrow mb-3">{String(i + 1).padStart(2, '0')}</p>
                <h3 className="text-2xl sm:text-3xl">{ESTIMATES[kind].title}</h3>
                <p className="mt-4 flex-1 leading-relaxed text-stone">{ESTIMATES[kind].body}</p>
                <EstimateLink kind={kind} className="btn-dark mt-8 self-start !px-5 py-3 text-left leading-snug !tracking-[0.14em] sm:!px-7 sm:!tracking-[0.18em]">
                  {ESTIMATES[kind].button} <Arrow />
                </EstimateLink>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal delay={360}>
          <p className="mt-8 max-w-3xl text-sm leading-relaxed text-stone">{SMALL_PRINT}</p>
        </Reveal>
        <Reveal delay={400}>
          <div className="mt-10 border-t border-ink/10 pt-6 text-sm text-stone">
            <p className="font-display text-base text-ink">Your Personality! Your Space! &amp; Our Inspiration!</p>
            <p className="mt-1">
              Architect | Interior Design | Landscape | Turnkey
              {site.phone && (
                <>
                  {' · '}
                  <a href={`tel:${site.phone.replace(/[^\d+]/g, '')}`} className="underline-offset-4 hover:text-clay hover:underline">{site.phone}</a>
                </>
              )}
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/** The short one-line versions, for the Contact page. */
export function EstimateLines({ dark = false }: { dark?: boolean }) {
  return (
    <ul className={`grid gap-3 sm:grid-cols-2 ${dark ? 'text-bone' : 'text-ink'}`}>
      {(Object.keys(ESTIMATES) as EstimateKind[]).map((kind) => (
        <li key={kind}>
          <EstimateLink
            kind={kind}
            className={`group flex h-full items-center justify-between gap-4 border p-4 text-[0.95rem] transition sm:p-5 ${dark ? 'border-bone/15 hover:border-[#C8705A] hover:bg-bone/[0.04]' : 'border-ink/15 hover:border-clay hover:bg-paper'}`}
          >
            <span>{ESTIMATES[kind].short}</span>
            <Arrow className="h-3 w-6 shrink-0 transition-transform group-hover:translate-x-1" />
          </EstimateLink>
        </li>
      ))}
    </ul>
  )
}
