import { Link } from 'react-router-dom'
import type { Testimonial } from '../../lib/types'
import { Reveal } from '../ui/Reveal'
import { SmartImage } from '../ui/SmartImage'

export function TestimonialQuote({ t, large = false }: { t: Testimonial; large?: boolean }) {
  return (
    <figure className="flex h-full flex-col">
      <span className="font-display text-6xl leading-none text-clay" aria-hidden="true">“</span>
      <blockquote className={`mt-2 font-display ${large ? 'text-3xl sm:text-4xl' : 'text-2xl'} leading-snug`}>
        {t.text}
      </blockquote>
      <figcaption className="mt-8 flex items-center gap-4">
        {t.image?.src && <SmartImage image={t.image} className="h-12 w-12 shrink-0 rounded-full" sizes="48px" />}
        <div>
          <p className="text-sm font-semibold">{t.name}</p>
          <p className="text-xs text-stone">
            {t.projectId && t.projectTitle ? <Link to={`/projects/${t.projectId}`} className="underline underline-offset-4">{t.projectTitle}</Link> : t.projectTitle}
            {t.projectTitle && t.date ? ' · ' : ''}
            {t.date}
          </p>
        </div>
      </figcaption>
    </figure>
  )
}

export function TestimonialsSection({ heading, items, showLink }: { heading: string; items: Testimonial[]; showLink: boolean }) {
  if (!items.length) return null
  return (
    <section className="wrap py-24 md:py-36">
      <Reveal>
        <p className="eyebrow mb-5">Testimonials</p>
      </Reveal>
      <Reveal delay={80}>
        <h2 className="mb-16 text-4xl sm:text-5xl lg:text-6xl">{heading}</h2>
      </Reveal>
      <div className={`grid gap-16 ${items.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {items.slice(0, 4).map((t, i) => (
          <Reveal key={t.id} delay={i * 100}>
            <TestimonialQuote t={t} large={items.length === 1} />
          </Reveal>
        ))}
      </div>
      {showLink && (
        <Link to="/testimonials" className="link-line mt-14">
          More client words
        </Link>
      )}
    </section>
  )
}
