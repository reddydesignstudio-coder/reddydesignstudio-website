import { useState } from 'react'
import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent } from '../lib/data'
import { DEFAULT_CAREERS_PAGE } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { handCircle } from '../lib/handDrawn'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'
import { ApplicationForm, GENERAL_ROLE } from '../components/careers/ApplicationForm'

const RING = handCircle(50, 50, 49, 9, { overlap: 0.07, wobble: 0.012, drift: 0.03 })

const STEPS = [
  ['Send your application', 'Share a link to your CV or portfolio with a few words about yourself.'],
  ['We review your work', "We look through every application and get in touch if there's a fit."],
  ['We meet', 'A conversation about your work, and what you would like to learn and do next.'],
]

export default function Careers() {
  const { site, isSetUp } = useSite()
  const { isAdmin } = useAuth()
  const page = useAsync(() => fetchContent('careers', DEFAULT_CAREERS_PAGE, isSetUp), [isSetUp, isAdmin])
  useSeo({
    title: site.seo.careers?.title ?? 'Careers',
    description: site.seo.careers?.description ?? 'Jobs and internships at Prashanth Reddy Design Studio, Hyderabad.',
    path: '/careers',
  })
  const c = { ...DEFAULT_CAREERS_PAGE, ...(page.data ?? {}) }
  const openings = (c.openings ?? []).filter((o) => o.title?.trim())
  const [role, setRole] = useState(GENERAL_ROLE)

  const apply = (title: string) => {
    setRole(title)
    document.getElementById('apply')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <header className="wrap grid items-center gap-12 pb-16 pt-32 sm:pt-40 md:pb-24 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Reveal><p className="eyebrow mb-5">Careers</p></Reveal>
          <Reveal delay={80}><h1 className="max-w-3xl text-[2.6rem] leading-[1.02] sm:text-5xl lg:text-[4rem]">{c.heading}</h1></Reveal>
          {c.intro && <Reveal delay={160}><p className="mt-6 max-w-xl leading-relaxed text-stone">{c.intro}</p></Reveal>}
          <Reveal delay={240}>
            <div className="mt-8 flex flex-wrap gap-2">
              {['Jobs', 'Internships', 'Hyderabad'].map((t) => (
                <span key={t} className="border border-ink/15 px-3 py-1.5 text-xs tracking-[0.08em]">{t}</span>
              ))}
            </div>
            <a href="#apply" className="btn-dark mt-10 inline-flex">Apply now</a>
          </Reveal>
        </div>
        {c.image?.src && (
          <Reveal delay={200} className="mx-auto w-full max-w-[17rem] sm:max-w-[22rem] lg:col-span-5">
            <div className="relative aspect-square p-4">
              <SmartImage image={c.image} className="h-full w-full rounded-full" sizes="22rem" />
              <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                <path d={RING} pathLength={1} fill="none" stroke="#C8705A" strokeWidth="0.6" strokeLinecap="round" className="hand-draw" style={{ ['--draw' as string]: '1.8s', ['--delay' as string]: '0.4s' }} />
              </svg>
            </div>
          </Reveal>
        )}
      </header>

      <section className="border-t border-ink/10">
        <div className="wrap py-16 md:py-24">
          <Reveal>
            <p className="eyebrow mb-4">Open positions</p>
            <h2 className="text-3xl sm:text-4xl">{c.openingsHeading}</h2>
          </Reveal>
          {openings.length ? (
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {openings.map((o, i) => (
                <Reveal as="li" key={`${o.title}-${i}`} delay={(i % 3) * 80}>
                  <article className="flex h-full flex-col border border-ink/15 bg-paper p-6">
                    <h3 className="text-2xl">{o.title}</h3>
                    {o.description && <p className="mt-3 flex-1 whitespace-pre-line text-sm leading-relaxed text-stone">{o.description}</p>}
                    <button type="button" className="link-line mt-6 self-start" onClick={() => apply(o.title.trim())}>
                      Apply for this role
                    </button>
                  </article>
                </Reveal>
              ))}
            </ul>
          ) : (
            <Reveal>
              <p className="mt-8 max-w-3xl border border-dashed border-ink/20 p-6 leading-relaxed text-stone">
                {c.noOpenings}
                {isAdmin && <span className="mt-3 block text-sm text-clay">Admin note: add openings in Admin → Careers page.</span>}
              </p>
            </Reveal>
          )}
        </div>
      </section>

      <section id="apply" className="scroll-mt-28 border-t border-ink/10 bg-bone">
        <div className="wrap grid gap-14 py-20 md:py-28 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow mb-5">Apply</p>
            <h2 className="text-4xl leading-tight sm:text-5xl">{c.formHeading}</h2>
            {c.formIntro && <p className="mt-6 max-w-sm leading-relaxed text-stone">{c.formIntro}</p>}
            <ol className="mt-10 space-y-6">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C8705A] text-xs font-semibold text-[#C8705A]">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-stone">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="lg:col-span-7 lg:col-start-6">
            <ApplicationForm roles={openings.map((o) => o.title.trim())} role={role} onRoleChange={setRole} />
          </div>
        </div>
      </section>
    </>
  )
}
