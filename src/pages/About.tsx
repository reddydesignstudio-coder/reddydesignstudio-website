import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchTestimonials } from '../lib/data'
import { DEFAULT_ABOUT, DEFAULT_HOME } from '../lib/defaults'
import { paragraphs } from '../lib/format'
import { useSeo } from '../lib/seo'
import { Loading } from '../components/ui/Bits'
import { AwardBadge, isAward } from '../components/about/AwardBadge'
import { Reveal } from '../components/ui/Reveal'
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

  return (
    <>
      <header className="wrap grid gap-12 pb-14 pt-32 sm:pt-40 md:pb-20 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-6">
          <Reveal>
            <p className="eyebrow mb-5">About</p>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="text-[2.6rem] leading-[1.02] sm:text-5xl lg:text-[4rem]">{c.heading}</h1>
          </Reveal>
          {c.intro && (
            <Reveal delay={160}>
              <p className="mt-6 max-w-xl text-[1.05rem] leading-relaxed text-stone">{c.intro}</p>
            </Reveal>
          )}
        </div>
        {c.stats?.length > 0 && (
          <Reveal delay={200} className="lg:col-span-6 lg:pt-10">
            <section aria-labelledby="company-overview" className="bg-ink p-7 text-bone sm:p-9">
              <h2 id="company-overview" className="eyebrow text-bone/60">{c.statsHeading}</h2>
              <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-7">
                {c.stats.map((st, i) => (
                  <div key={i} className="border-t border-bone/20 pt-4">
                    <dt className="flex items-center gap-3 font-display text-3xl font-light sm:text-4xl">
                      {isAward(st.title, st.description) && <AwardBadge className="h-11 w-11 shrink-0 text-[#C8A26B] sm:h-12 sm:w-12" />}
                      <span>{st.title}</span>
                    </dt>
                    <dd className="mt-2 text-[0.7rem] uppercase leading-relaxed tracking-[0.14em] text-bone/70">{st.description}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </Reveal>
        )}
      </header>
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
