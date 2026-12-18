import { Link, useParams } from 'react-router-dom'
import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchService, fetchServices } from '../lib/data'
import { paragraphs } from '../lib/format'
import { servicePath } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { AdminNotice, Arrow, Loading, PageHeader } from '../components/ui/Bits'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'
import { frameAspect } from '../lib/images'
import { EnquiryCta } from '../components/home/EnquiryCta'
import { EstimateButton, estimateFor } from '../components/estimate/Estimate'
import NotFound from './NotFound'

export default function ServiceDetail() {
  const { slug = '' } = useParams()
  const { site, isSetUp } = useSite()
  const { isAdmin } = useAuth()
  const { data: service, loading } = useAsync(() => fetchService(slug, isSetUp), [slug, isSetUp, isAdmin])
  const all = useAsync(() => fetchServices(isSetUp), [isSetUp])
  useSeo({
    title: service ? service.seoTitle || `${service.title} | ${site.studioName}` : site.studioName,
    description: service?.seoDescription || service?.summary,
    path: `/services/${slug}`,
    image: service?.image?.src,
  })
  if (loading) return <Loading />
  if (!service || (!service.visible && !isAdmin)) return <NotFound />
  const estimate = estimateFor(service)
  const others = (all.data ?? []).filter((s) => s.id !== service.id)

  return (
    <>
      <PageHeader eyebrow="Service" title={service.title} intro={service.summary} />
      <div className="wrap">
        {/* The photo keeps its own shape (no more than 30rem tall), so it isn't cropped into a thin strip. */}
        <Reveal
          image
          className="mx-auto w-full"
          style={{ aspectRatio: frameAspect(service.image, 0.8, 2.4, 16 / 9), maxWidth: `calc(30rem * ${frameAspect(service.image, 0.8, 2.4, 16 / 9)})` }}
        >
          <SmartImage image={service.image} className="h-full w-full" priority placeholderLabel={`${service.title} image to be added`} />
        </Reveal>
      </div>
      <section className="wrap grid gap-12 py-14 md:grid-cols-12 md:py-20">
        <div className="prose-studio md:col-span-7">
          {paragraphs(service.body).map((p, i) => (
            <Reveal key={i}>
              <p className={i === 0 ? 'font-display text-xl leading-snug sm:text-2xl' : 'leading-relaxed text-stone'}>{p}</p>
            </Reveal>
          ))}
        </div>
        {(service.highlights?.length > 0 || estimate) && (
          <aside className="md:col-span-4 md:col-start-9">
            {service.highlights?.length > 0 && (
              <>
                <p className="eyebrow mb-5">What it can include</p>
                <ul className="divide-y divide-ink/10 border-y border-ink/10">
                  {service.highlights.map((h) => (
                    <li key={h} className="py-4 text-[0.95rem]">{h}</li>
                  ))}
                </ul>
                <p className="mt-5 text-xs leading-relaxed text-stone">The scope of every project is agreed with the client.</p>
              </>
            )}
            {estimate && (
              <div className="mt-10">
                <p className="eyebrow mb-4">Know your budget</p>
                <EstimateButton kind={estimate} className="w-full !px-5" />
                <p className="mt-3 text-xs leading-relaxed text-stone">An indicative range in a few minutes. Your final quote follows a site visit and detailed drawings.</p>
              </div>
            )}
          </aside>
        )}
      </section>
      {others.length > 0 && (
        <nav aria-label="Other services" className="wrap pb-24">
          <p className="eyebrow mb-6">Other services</p>
          <ul className="flex flex-wrap gap-3">
            {others.map((s) => (
              <li key={s.id}>
                <Link to={servicePath(s.id)} className="btn-line !min-h-[44px] !px-5 !text-[0.7rem]">
                  {s.title} <Arrow className="h-2.5 w-5" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <EnquiryCta heading={`Enquire about ${service.title.toLowerCase()}`} body="Tell us about your project and we will get back to you." />
      {!service.visible && <AdminNotice>Preview: this service is hidden from visitors.</AdminNotice>}
    </>
  )
}
