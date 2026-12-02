import { Link } from 'react-router-dom'
import type { HomeContent, Service } from '../../lib/types'
import { servicePath } from '../../lib/defaults'
import { Reveal } from '../ui/Reveal'
import { Arrow, SectionHeading } from '../ui/Bits'

export function ServicesPreview({ content, services }: { content: HomeContent; services: Service[] }) {
  if (!services.length) return null
  return (
    <section className="bg-paper py-24 md:py-36">
      <div className="wrap">
        <SectionHeading eyebrow="Services" title={content.servicesHeading} intro={content.servicesIntro} action={{ to: '/services', label: 'All services' }} />
        <ul className="border-b border-ink/15">
          {services.map((s, i) => (
            <li key={s.id}>
              <Reveal delay={i * 60}>
                <Link
                  to={servicePath(s.id)}
                  className="group grid grid-cols-[3rem_1fr_auto] items-center gap-4 border-t border-ink/15 py-7 transition-colors duration-500 hover:bg-bone sm:grid-cols-[5rem_1fr_1fr_auto] sm:py-9"
                >
                  <span className="font-display text-lg text-stone">{String(i + 1).padStart(2, '0')}</span>
                  <span className="font-display text-3xl transition-transform duration-500 ease-out group-hover:translate-x-2 sm:text-4xl lg:text-5xl">
                    {s.title}
                  </span>
                  <span className="hidden max-w-sm text-sm leading-relaxed text-stone sm:block">{s.summary}</span>
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/20 transition-colors duration-500 group-hover:border-ink group-hover:bg-ink group-hover:text-bone">
                    <Arrow className="h-3 w-5" />
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
