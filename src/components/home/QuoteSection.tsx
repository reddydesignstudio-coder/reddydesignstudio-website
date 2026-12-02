import { Reveal } from '../ui/Reveal'

/** The quote the studio lives by, with its own belief beneath it. */
export function QuoteSection({ quote, author, belief }: { quote: string; author: string; belief: string }) {
  if (!quote && !belief) return null
  return (
    <section className="wrap py-24 md:py-36">
      <div className="grid gap-10 md:grid-cols-12">
        <Reveal className="md:col-span-1">
          <span className="block font-display text-7xl leading-none text-clay md:text-8xl" aria-hidden="true">“</span>
        </Reveal>
        <div className="md:col-span-10">
          {quote && (
            <Reveal delay={80}>
              <figure>
                <blockquote className="font-display text-3xl font-light leading-[1.2] sm:text-4xl lg:text-5xl">{quote}</blockquote>
                {author && <figcaption className="mt-6 text-xs font-semibold uppercase tracking-[0.24em] text-stone">{author}</figcaption>}
              </figure>
            </Reveal>
          )}
          {belief && (
            <Reveal delay={160}>
              <p className="mt-12 max-w-2xl border-l-2 border-clay pl-6 text-lg leading-relaxed text-stone">{belief}</p>
            </Reveal>
          )}
        </div>
      </div>
    </section>
  )
}
