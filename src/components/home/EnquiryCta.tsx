import { Link } from 'react-router-dom'
import { useSite } from '../../context/SiteContext'
import { Reveal } from '../ui/Reveal'
import { Arrow } from '../ui/Bits'

export function EnquiryCta({ heading, body }: { heading: string; body: string }) {
  const { pages } = useSite()
  if (!pages.contact) return null
  return (
    <section className="relative overflow-hidden bg-sand">
      <svg className="pointer-events-none absolute -right-40 top-1/2 h-[720px] w-[720px] -translate-y-1/2 text-ink/[0.07]" viewBox="0 0 200 200" aria-hidden="true">
        {[20, 40, 60, 80, 99].map((r) => (
          <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="currentColor" strokeWidth="0.4" />
        ))}
      </svg>
      <div className="wrap relative py-24 md:py-36">
        <Reveal>
          <p className="eyebrow mb-5">Enquiries</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="max-w-4xl text-5xl leading-[1] sm:text-6xl lg:text-8xl">{heading}</h2>
        </Reveal>
        <Reveal delay={160}>
          <p className="mt-8 max-w-xl text-lg leading-relaxed text-stone">{body}</p>
        </Reveal>
        <Reveal delay={220}>
          <Link to="/contact#enquiry" className="btn-dark mt-10">
            Start a Project <Arrow />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
