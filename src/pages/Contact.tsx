import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchLocations } from '../lib/data'
import { DEFAULT_CONTACT_PAGE, STARTER_IMAGES } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'
import { PHONE_PATH, WHATSAPP_PATH } from '../components/ui/SocialIcons'
import { handCircle } from '../lib/handDrawn'
import { SocialIcons, activeSocial } from '../components/ui/SocialIcons'
import { LocationCard, telHref, waHref } from '../components/contact/LocationCard'
import { EnquiryForm } from '../components/contact/EnquiryForm'

const RING = handCircle(50, 50, 49, 9, { overlap: 0.07, wobble: 0.012, drift: 0.03 })
const MAIL_PATH = 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2.2V17h16V7.2l-8 5.6-8-5.6zM5.4 7l6.6 4.6L18.6 7H5.4z'

/** What happens after someone gets in touch, taken from the studio's own process. */
const NEXT_STEPS = [
  ['You tell us about your project', 'A call, a message or the form below is all it takes.'],
  ['We talk it through', 'We understand your needs, taste, budget and timeline, and visit the site.'],
  ['You get a clear proposal', 'Scope, deliverables, fees and schedule, agreed before design begins.'],
]

function QuickAction({ href, label, detail, icon, external }: { href: string; label: string; detail: string; icon: string; external?: boolean }) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="group flex items-center gap-4 border border-bone/15 p-4 transition hover:border-[#C8705A] hover:bg-bone/[0.04] sm:p-5"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-bone/25 transition group-hover:border-[#C8705A] group-hover:bg-[#C8705A]">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true"><path d={icon} /></svg>
      </span>
      <span className="min-w-0">
        <span className="block text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-bone/55">{label}</span>
        <span className="block truncate text-[0.95rem]">{detail}</span>
      </span>
      {external && <span className="sr-only">(opens in a new tab)</span>}
    </a>
  )
}

export default function Contact() {
  const { site, social, isSetUp } = useSite()
  const { isAdmin } = useAuth()
  const page = useAsync(() => fetchContent('contact', DEFAULT_CONTACT_PAGE, isSetUp), [isSetUp, isAdmin])
  const locations = useAsync(fetchLocations, [isAdmin])
  useSeo({ title: site.seo.contact?.title ?? 'Contact', description: site.seo.contact?.description, path: '/contact' })
  const c = page.data ?? DEFAULT_CONTACT_PAGE
  const locs = (locations.data ?? []).slice(0, 2)

  return (
    <>
      {/* A dark welcome with the quickest ways to reach the studio, beside a photo in the studio's circle */}
      <header className="bg-ink pb-16 pt-32 text-bone sm:pt-40 md:pb-24">
        <div className="wrap grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Reveal><p className="eyebrow mb-5 text-bone/55">Contact</p></Reveal>
            <Reveal delay={80}><h1 className="max-w-3xl text-[2.6rem] leading-[1.02] sm:text-5xl lg:text-[4rem]">{c.heading}</h1></Reveal>
            {c.intro && <Reveal delay={160}><p className="mt-6 max-w-xl leading-relaxed text-bone/70">{c.intro}</p></Reveal>}
            <Reveal delay={240}>
              <div className="mt-10 grid gap-3 sm:grid-cols-2">
                {site.phone && <QuickAction href={telHref(site.phone)} label="Call the studio" detail={site.phone} icon={PHONE_PATH} />}
                {site.whatsapp && <QuickAction href={waHref(site.whatsapp)} label="WhatsApp" detail="Chat with us" icon={WHATSAPP_PATH} external />}
                {locs[0]?.email && <QuickAction href={`mailto:${locs[0].email}`} label="Email" detail={locs[0].email} icon={MAIL_PATH} />}
                <QuickAction href="#enquiry" label="Project enquiry" detail="Tell us about your space" icon={MAIL_PATH} />
              </div>
            </Reveal>
          </div>
          <Reveal delay={200} className="mx-auto hidden w-full max-w-[24rem] lg:col-span-5 lg:block">
            <div className="relative aspect-square p-4">
              <SmartImage image={STARTER_IMAGES.about[0]} className="h-full w-full rounded-full" sizes="24rem" />
              <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                <path d={RING} pathLength={1} fill="none" stroke="#C8705A" strokeWidth="0.6" strokeLinecap="round" className="hand-draw" style={{ ['--draw' as string]: '1.8s', ['--delay' as string]: '0.4s' }} />
              </svg>
            </div>
          </Reveal>
        </div>
      </header>

      {locs.length > 0 && (
        <div className="wrap pb-8 pt-16 md:pt-24">
          <Reveal>
            <p className="eyebrow mb-4">Visit us</p>
            <h2 className="text-3xl sm:text-4xl">{locs.length > 1 ? "Our studios" : "Our studio"}</h2>
          </Reveal>
        </div>
      )}

      {locs.length > 0 ? (
        <section aria-label="Studio locations" className="wrap pb-20">
          <div className={`grid gap-6 ${locs.length > 1 ? 'lg:grid-cols-2' : ''}`}>
            {locs.map((l, i) => (
              <LocationCard key={l.id} location={l} index={i} wide={locs.length === 1} />
            ))}
          </div>
          <p className="mt-6 text-center text-sm text-stone">
            Prefer to meet in person? <a href="#enquiry" className="font-semibold text-ink underline underline-offset-4 hover:text-clay">Tell us when suits you</a> and we will arrange a visit.
          </p>
        </section>
      ) : (
        isAdmin && (
          <p className="wrap pb-16 text-sm text-clay">
            Admin note: studio locations are hidden until you add them in Admin → Contact locations and switch them On.
          </p>
        )
      )}

      <section id="enquiry" className="scroll-mt-28 border-t border-ink/10 bg-bone">
        <div className="wrap grid gap-14 py-20 md:py-28 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow mb-5">Project enquiry</p>
            <h2 className="text-4xl leading-tight sm:text-5xl">Tell us about your project</h2>
            <p className="mt-6 max-w-sm leading-relaxed text-stone">
              The more you share, the better we can prepare for our first conversation. Your details are only used to respond to your enquiry.
            </p>
            <ol className="mt-10 space-y-6">
              {NEXT_STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C8705A] text-xs font-semibold text-[#C8705A]">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-stone">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
            {activeSocial(social).length > 0 && (
              <div className="mt-10">
                <p className="eyebrow mb-4">Follow the studio</p>
                <SocialIcons links={social} className="text-ink" />
              </div>
            )}
          </div>
          <div className="lg:col-span-7 lg:col-start-6">
            <EnquiryForm />
          </div>
        </div>
      </section>
    </>
  )
}
