import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchTestimonials } from '../lib/data'
import { DEFAULT_ABOUT, DEFAULT_HOME } from '../lib/defaults'
import { paragraphs } from '../lib/format'
import { useSeo } from '../lib/seo'
import { Loading, PageHeader } from '../components/ui/Bits'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'
import { CircularProcess } from '../components/about/CircularProcess'
import { TestimonialsSection } from '../components/home/TestimonialsSection'
import { EnquiryCta } from '../components/home/EnquiryCta'

function TextBlock({ heading, body }: { heading: string; body: string }) {
  if (!body) return null
  return (
    <section className="wrap grid gap-8 border-t border-ink/10 py-16 md:grid-cols-12 md:py-24">
      <Reveal className="md:col-span-4">
        <h2 className="text-3xl sm:text-4xl">{heading}</h2>
      </Reveal>
      <Reveal delay={100} className="prose-studio md:col-span-7 md:col-start-6">
        {paragraphs(body).map((p, i) => (
          <p key={i} className="text-lg leading-relaxed text-stone">{p}</p>
        ))}
      </Reveal>
    </section>
  )
}

function StatsBand({ heading, stats }: { heading: string; stats: { title: string; description: string }[] }) {
  if (!stats?.length) return null
  return (
    <section className="bg-ink text-bone">
      <div className="wrap grid items-center gap-12 py-20 md:grid-cols-12 md:py-28">
        <Reveal className="md:col-span-3">
          <img src="/architect-line.png" alt="" width={187} height={204} loading="lazy" className="mx-auto h-48 w-auto opacity-90 md:mx-0 lg:h-64" />
        </Reveal>
        <div className="md:col-span-9">
          <Reveal>
            <h2 className="mb-12 text-3xl sm:text-4xl">{heading}</h2>
          </Reveal>
          <dl className="grid gap-x-10 gap-y-12 sm:grid-cols-2">
            {stats.map((s, i) => (
              <Reveal key={i} delay={i * 80} className="border-t border-bone/20 pt-6">
                <dt className="font-display text-5xl font-light lg:text-6xl">{s.title}</dt>
                <dd className="mt-3 max-w-xs text-sm uppercase leading-relaxed tracking-[0.14em] text-bone/70">{s.description}</dd>
              </Reveal>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}

function History({ heading, items }: { heading: string; items: { title: string; description: string }[] }) {
  if (!items?.length) return null
  return (
    <section className="wrap border-t border-ink/10 py-16 md:py-24">
      <Reveal>
        <h2 className="mb-12 text-3xl sm:text-4xl">{heading}</h2>
      </Reveal>
      <ol className="relative grid gap-12 md:grid-cols-3 md:gap-10">
        {items.map((h, i) => {
          const [year, ...rest] = h.title.split(' · ')
          return (
            <Reveal as="li" key={i} delay={i * 100} className="relative border-t-2 border-ink pt-6">
              <p className="font-display text-5xl font-light text-clay">{year}</p>
              {rest.length > 0 && <h3 className="mt-3 text-xs font-semibold uppercase tracking-[0.2em]">{rest.join(' · ')}</h3>}
              <p className="mt-3 leading-relaxed text-stone">{h.description}</p>
            </Reveal>
          )
        })}
      </ol>
    </section>
  )
}

export default function About() {
  const { site, pages, isSetUp } = useSite()
  const { isAdmin } = useAuth()
  const about = useAsync(() => fetchContent('about', DEFAULT_ABOUT, isSetUp), [isSetUp, isAdmin])
  const home = useAsync(() => fetchContent('home', DEFAULT_HOME, isSetUp), [isSetUp, isAdmin])
  const testimonials = useAsync(fetchTestimonials, [isAdmin])
  useSeo({ title: site.seo.about?.title ?? 'About', description: site.seo.about?.description, path: '/about' })
  if (about.loading) return <Loading />
  const c = about.data ?? DEFAULT_ABOUT
  const images = c.images.filter((i) => i.src)

  return (
    <>
      <PageHeader eyebrow="About" title={c.heading} intro={c.intro} />
      {images.length > 0 && (
        <div className="wrap grid gap-6 pb-10 sm:grid-cols-12 sm:items-stretch">
          {images.slice(0, 2).map((img, i) => (
            <Reveal key={img.id} image delay={i * 120} className={i === 0 ? 'aspect-[4/3] sm:col-span-8' : 'aspect-[4/3] sm:col-span-4 sm:aspect-auto sm:h-full'}>
              <SmartImage image={img} className="h-full w-full" sizes={i === 0 ? '66vw' : '33vw'} priority={i === 0} />
            </Reveal>
          ))}
        </div>
      )}
      <StatsBand heading={c.statsHeading} stats={c.stats} />
      <History heading={c.historyHeading} items={c.history} />
      <TextBlock heading={c.philosophyHeading} body={c.philosophy} />
      {c.values.length > 0 && (
        <section className="wrap border-t border-ink/10 py-16 md:py-24">
          <Reveal>
            <h2 className="mb-12 text-3xl sm:text-4xl">{c.valuesHeading}</h2>
          </Reveal>
          <div className={`grid gap-10 sm:grid-cols-2 ${c.values.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
            {c.values.map((v, i) => (
              <Reveal key={i} delay={i * 80}>
                <p className="font-display text-5xl text-clay">{String(i + 1).padStart(2, '0')}</p>
                <h3 className="mt-4 text-2xl">{v.title}</h3>
                <p className="mt-2 leading-relaxed text-stone">{v.description}</p>
              </Reveal>
            ))}
          </div>
        </section>
      )}
      <TextBlock heading={c.teamHeading} body={c.teamBody} />
      <TextBlock heading={c.approachHeading} body={c.approach} />
      {c.founderBio ? <TextBlock heading={c.founderHeading} body={c.founderBio} /> : null}
      <CircularProcess heading={c.workflowHeading} intro={c.workflowIntro} stages={(home.data ?? DEFAULT_HOME).processStages} />
      <TestimonialsSection heading={(home.data ?? DEFAULT_HOME).testimonialsHeading} items={(testimonials.data ?? []).filter((t) => t.featured)} showLink={pages.testimonials} />
      <EnquiryCta heading="Let’s talk about your space" body="Share a few details about your project and we will be in touch." />
    </>
  )
}
