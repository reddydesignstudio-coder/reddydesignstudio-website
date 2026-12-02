import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent } from '../lib/data'
import { DEFAULT_FURNITURE } from '../lib/defaults'
import { paragraphs } from '../lib/format'
import { useSeo } from '../lib/seo'
import { Loading, PageHeader } from '../components/ui/Bits'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'
import { EnquiryCta } from '../components/home/EnquiryCta'

export default function Furniture() {
  const { site, isSetUp } = useSite()
  const { isAdmin } = useAuth()
  const { data, loading } = useAsync(() => fetchContent('furniture', DEFAULT_FURNITURE, isSetUp), [isSetUp, isAdmin])
  useSeo({ title: site.seo.furniture?.title ?? 'Imported Furniture', description: site.seo.furniture?.description, path: '/imported-furniture' })
  if (loading) return <Loading />
  const c = data ?? DEFAULT_FURNITURE
  const images = c.images.filter((i) => i.src)
  return (
    <>
      <PageHeader eyebrow="Sourcing & procurement" title={c.heading} intro={c.intro} />
      <div className="wrap grid gap-6 sm:grid-cols-3">
        {(images.length ? images.slice(0, 3) : [null, null, null]).map((img, i) => (
          <Reveal key={img?.id ?? i} image delay={i * 100} className={`aspect-[3/4] ${i === 1 ? 'sm:mt-16' : ''}`}>
            <SmartImage image={img} className="h-full w-full" sizes="33vw" placeholderLabel="Furniture photograph to be added" />
          </Reveal>
        ))}
      </div>
      <section className="wrap grid gap-10 py-20 md:grid-cols-12 md:py-28">
        <div className="prose-studio md:col-span-7">
          {paragraphs(c.body).map((p, i) => (
            <Reveal key={i}>
              <p className={i === 0 ? 'font-display text-2xl leading-snug sm:text-3xl' : 'leading-relaxed text-stone'}>{p}</p>
            </Reveal>
          ))}
        </div>
      </section>
      {c.origins.length > 0 && (
        <section className="bg-ink py-20 text-bone md:py-28">
          <div className="wrap">
            <h2 className="mb-12 text-4xl sm:text-5xl">{c.originsHeading}</h2>
            <div className="grid gap-px bg-bone/15 sm:grid-cols-3">
              {c.origins.map((o, i) => (
                <Reveal key={i} delay={i * 100} className="bg-ink p-8 sm:p-10">
                  <h3 className="font-display text-5xl">{o.title}</h3>
                  <p className="mt-4 text-bone/65">{o.description}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}
      {c.steps.length > 0 && (
        <section className="wrap py-20 md:py-28">
          <h2 className="mb-12 text-4xl sm:text-5xl">{c.stepsHeading}</h2>
          <ol className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {c.steps.map((s, i) => (
              <Reveal as="li" key={i} delay={i * 80} className="border-t border-ink/20 pt-6">
                <p className="eyebrow">Step {i + 1}</p>
                <h3 className="mt-3 text-2xl">{s.title}</h3>
                <p className="mt-2 leading-relaxed text-stone">{s.description}</p>
              </Reveal>
            ))}
          </ol>
          {c.note && <p className="mt-14 max-w-2xl text-sm text-stone">{c.note}</p>}
        </section>
      )}
      <EnquiryCta heading="Looking for a particular piece?" body="Tell us about the space and the furniture you have in mind." />
    </>
  )
}
