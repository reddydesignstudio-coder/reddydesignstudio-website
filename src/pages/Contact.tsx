import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchLocations } from '../lib/data'
import { DEFAULT_CONTACT_PAGE } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { PageHeader } from '../components/ui/Bits'
import { SocialIcons, activeSocial } from '../components/ui/SocialIcons'
import { LocationCard } from '../components/contact/LocationCard'
import { EnquiryForm } from '../components/contact/EnquiryForm'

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
      <PageHeader eyebrow="Contact" title={c.heading} intro={c.intro} />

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
