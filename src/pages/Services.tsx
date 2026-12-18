import { Link } from 'react-router-dom'
import { useSite } from '../context/SiteContext'
import { useAsync } from '../hooks/useAsync'
import { fetchServices } from '../lib/data'
import { servicePath } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { ErrorNote, Arrow, Loading, PageHeader } from '../components/ui/Bits'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'
import { frameAspect } from '../lib/images'
import { EnquiryCta } from '../components/home/EnquiryCta'
import { EstimateButton, EstimateSection, estimateFor } from '../components/estimate/Estimate'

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
        <section className="wrap space-y-16 pb-24 md:space-y-24">
          {(data ?? []).map((s, i) => (
            <article key={s.id} className="grid items-center gap-10 md:grid-cols-12">
              <div className={`md:col-span-6 ${i % 2 ? 'md:order-2 md:col-start-7' : ''}`}>
                {/* The frame takes the photo's own shape, so nothing important is cut off. */}
                <Reveal image className="w-full" style={{ aspectRatio: frameAspect(s.image, 0.8, 1.8, 3 / 2) }}>
                  <SmartImage image={s.image} className="h-full w-full" sizes="(min-width: 768px) 50vw, 100vw" placeholderLabel={`${s.title} image to be added`} />
                </Reveal>
              </div>
              <div className={`md:col-span-5 ${i % 2 ? 'md:order-1 md:col-start-1' : 'md:col-start-8'}`}>
                <Reveal>
                  <p className="eyebrow mb-4">{String(i + 1).padStart(2, '0')}</p>
                </Reveal>
                <Reveal delay={80}>
                  <h2 className="text-3xl leading-tight sm:text-[2.4rem]">{s.title}</h2>
                </Reveal>
                <Reveal delay={140}>
                  <p className="mt-5 leading-relaxed text-stone">{s.summary}</p>
                </Reveal>
                <Reveal delay={200}>
                  <Link to={servicePath(s.id)} className="link-line mt-8">
                    Learn more <span className="sr-only">about {s.title}</span> <Arrow />
                  </Link>
                </Reveal>
                {estimateFor(s) && (
                  <Reveal delay={240}>
                    <EstimateButton kind={estimateFor(s)!} className="mt-8 flex w-full sm:inline-flex sm:w-auto" />
                  </Reveal>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
      <EstimateSection />
      <EnquiryCta heading="Not sure which service you need?" body="Describe your project and we will suggest the right scope." />
    </>
  )
}
