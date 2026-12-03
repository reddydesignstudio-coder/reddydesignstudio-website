import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Reveal } from './Reveal'

export function Arrow({ className = 'h-3 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 12" className={className} fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <path d="M0 6h22M17 1l5 5-5 5" />
    </svg>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  intro,
  action,
  light = false,
}: {
  eyebrow?: string
  title: string
  intro?: string
  action?: { to: string; label: string }
  light?: boolean
}) {
  return (
    <div className="mb-12 grid gap-6 md:mb-16 md:grid-cols-12 md:items-end">
      <div className="md:col-span-7">
        {eyebrow && (
          <Reveal>
            <p className={`eyebrow mb-4 ${light ? 'text-bone/60' : ''}`}>{eyebrow}</p>
          </Reveal>
        )}
        <Reveal delay={80}>
          <h2 className="text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{title}</h2>
        </Reveal>
      </div>
      <div className="md:col-span-5 md:pb-2">
        {intro && (
          <Reveal delay={160}>
            <p className={`max-w-md text-[0.97rem] leading-relaxed ${light ? 'text-bone/70' : 'text-stone'}`}>{intro}</p>
          </Reveal>
        )}
        {action && (
          <Reveal delay={220}>
            <Link to={action.to} className="link-line mt-6">
              {action.label} <Arrow />
            </Link>
          </Reveal>
        )}
      </div>
    </div>
  )
}

export function PageHeader({ eyebrow, title, intro, children }: { eyebrow?: string; title: string; intro?: string; children?: ReactNode }) {
  return (
    <header className="wrap pb-12 pt-32 sm:pt-40 md:pb-16">
      {eyebrow && (
        <Reveal>
          <p className="eyebrow mb-5">{eyebrow}</p>
        </Reveal>
      )}
      <Reveal delay={80}>
        <h1 className="max-w-4xl text-[2.6rem] leading-[1.02] sm:text-5xl lg:text-[4rem]">{title}</h1>
      </Reveal>
      {intro && (
        <Reveal delay={160}>
          <p className="mt-6 max-w-2xl text-[1.05rem] leading-relaxed text-stone">{intro}</p>
        </Reveal>
      )}
      {children}
    </header>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <span className="eyebrow animate-pulse">{label}…</span>
    </div>
  )
}

export function AdminNotice({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-clay/40 bg-clay px-5 py-3 text-center text-sm text-bone" role="status">
      {children}
    </div>
  )
}

export function ErrorNote({ message = 'This content could not be loaded. Please refresh the page.' }: { message?: string }) {
  return (
    <div className="wrap py-24 text-center text-stone" role="alert">
      {message}
    </div>
  )
}
