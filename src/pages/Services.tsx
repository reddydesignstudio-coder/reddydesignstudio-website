import { Link } from 'react-router-dom'
import { useSite } from '../context/SiteContext'
import { useAsync } from '../hooks/useAsync'
import { fetchServices } from '../lib/data'
import { servicePath } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { ErrorNote, Arrow, Loading, PageHeader } from '../components/ui/Bits'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'
import { EnquiryCta } from '../components/home/EnquiryCta'

export default function Services() {
  const { site, isSetUp } = useSite()
  const { data, loading, error } = useAsync(() => fetchServices(isSetUp), [isSetUp])
  useSeo({ title: site.seo.services?.title ?? 'Services', description: site.seo.services?.description, path: '/services' })

  return (
    <>
      <PageHeader eyebrow="Services" title="Design, delivered with care" intro="From the first plan to the final piece of furniture, for residential and commercial clients." />
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorNote />
      ) : (
        <section className="wrap space-y-24 pb-28 md:space-y-36">
          {(data ?? []).map((s, i) => (
            <article key={s.id} className="grid items-center gap-10 md:grid-cols-12">
              <div className={`md:col-span-7 ${i % 2 ? 'md:order-2 md:col-start-6' : ''}`}>
                <Reveal image className="aspect-[16/11] w-full">
                  <SmartImage image={s.image} className="h-full w-full" sizes="(min-width: 768px) 58vw, 100vw" placeholderLabel={`${s.title} image to be added`} />
                </Reveal>
              </div>
              <div className={`md:col-span-4 ${i % 2 ? 'md:order-1 md:col-start-1' : 'md:col-start-9'}`}>
                <Reveal>
                  <p className="eyebrow mb-4">{String(i + 1).padStart(2, '0')}</p>
                </Reveal>
                <Reveal delay={80}>
                  <h2 className="text-4xl leading-tight sm:text-5xl">{s.title}</h2>
                </Reveal>
                <Reveal delay={140}>
                  <p className="mt-5 leading-relaxed text-stone">{s.summary}</p>
                </Reveal>
                <Reveal delay={200}>
                  <Link to={servicePath(s.id)} className="link-line mt-8">
                    Learn more <span className="sr-only">about {s.title}</span> <Arrow />
                  </Link>
                </Reveal>
              </div>
            </article>
          ))}
        </section>
      )}
      <EnquiryCta heading="Not sure which service you need?" body="Describe your project and we will suggest the right scope." />
    </>
  )
}
