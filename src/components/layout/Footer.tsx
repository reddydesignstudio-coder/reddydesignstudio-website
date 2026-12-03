import { Link } from 'react-router-dom'
import { useSite } from '../../context/SiteContext'
import { NAV_ORDER, PAGE_LABELS, servicePath } from '../../lib/defaults'
import { fetchLocations, fetchServices } from '../../lib/data'
import { useAsync } from '../../hooks/useAsync'
import type { ContactLocation } from '../../lib/types'
import { SocialIconRow } from '../ui/SocialIcons'
import { RoundMap, mapsLink, telHref } from '../contact/LocationCard'
import { Wordmark } from './Header'

/** One studio location in a single row: a small round map, the address, phone and email, and directions. */
function FooterLocation({ location, fallbackPhone }: { location: ContactLocation; fallbackPhone: string }) {
  const link = mapsLink(location)
  const phone = location.phone || fallbackPhone
  return (
    <div className="flex min-w-0 items-center gap-4 sm:gap-6">
      <RoundMap location={location} compact ringColor="#B98A6B" className="w-20 shrink-0 sm:w-28" />
      <div className="min-w-0 text-sm leading-relaxed text-bone/80">
        <p className="font-semibold text-bone">{location.label}</p>
        {location.address && <p className="line-clamp-2">{location.address.replace(/\n+/g, ', ')}</p>}
        <p className="mt-0.5 flex flex-wrap gap-x-4">
          {phone && <a className="hover:text-bone" href={telHref(phone)}>{phone}</a>}
          {location.email && <a className="break-all hover:text-bone" href={`mailto:${location.email}`}>{location.email}</a>}
        </p>
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-clay-light hover:text-bone">
            Directions <span className="sr-only">(opens in a new tab)</span> →
          </a>
        )}
      </div>
    </div>
  )
}

export function Footer() {
  const { site, pages, social, isSetUp } = useSite()
  const services = useAsync(() => (pages.services ? fetchServices(isSetUp) : Promise.resolve([])), [pages.services, isSetUp])
  const locations = useAsync(() => (pages.contact ? fetchLocations() : Promise.resolve([])), [pages.contact])
  const year = new Date().getFullYear()
  const links = NAV_ORDER.filter((k) => pages[k]).map((k) => PAGE_LABELS[k])
  const locs = (locations.data ?? []).slice(0, 2)

  return (
    <footer className="bg-ink px-3 pb-3 pt-3 text-bone sm:px-5 sm:pb-5">
      <div className="mx-auto max-w-[1400px] border border-bone/15">
        {/* Contact, side by side on a computer */}
        <div className={`grid gap-6 border-b border-bone/15 p-5 sm:p-8 ${locs.length > 1 ? 'lg:grid-cols-2 lg:gap-10' : ''}`}>
          {locs.length ? (
            locs.map((l) => <FooterLocation key={l.id} location={l} fallbackPhone={site.phone} />)
          ) : (
            <p className="text-sm text-bone/75">
              {site.footerNote || 'Hyderabad, India'}
              {site.phone && (
                <>
                  {' · '}
                  <a className="hover:text-bone" href={telHref(site.phone)}>{site.phone}</a>
                </>
              )}
            </p>
          )}
        </div>

        <div className="grid gap-8 p-5 sm:p-8 md:grid-cols-12 md:gap-6">
          <div className="md:col-span-4">
            <Wordmark light />
            <p className="mt-4 text-[0.7rem] uppercase leading-relaxed tracking-[0.22em] text-bone/70">{site.tagline}</p>
            <SocialIconRow links={social} className="mt-5" />
          </div>

          <nav aria-label="Footer" className="md:col-span-2">
            <p className="eyebrow mb-3 text-bone/45">Studio</p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm md:grid-cols-1">
              <li><Link className="text-bone/80 hover:text-bone" to="/">Home</Link></li>
              {links.map((l) => (
                <li key={l.path}>
                  <Link className="text-bone/80 hover:text-bone" to={l.path}>{l.label}</Link>
                </li>
              ))}
              {pages.testimonials && (
                <li><Link className="text-bone/80 hover:text-bone" to="/testimonials">Testimonials</Link></li>
              )}
            </ul>
          </nav>

          {pages.services && !!services.data?.length && (
            <nav aria-label="Services" className="md:col-span-3">
              <p className="eyebrow mb-3 text-bone/45">Services</p>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm md:grid-cols-1">
                {services.data.map((s) => (
                  <li key={s.id}>
                    <Link className="text-bone/80 hover:text-bone" to={servicePath(s.id)}>{s.title}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {pages.contact && (
            <div className="md:col-span-3 md:text-right">
              <Link to="/contact#enquiry" className="btn-light w-full whitespace-nowrap md:w-auto">Start a Project</Link>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-bone/15 px-5 py-4 text-xs text-bone/55 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {year} {site.studioName}. All rights reserved.</p>
          <div className="flex gap-6">
            {pages.privacy && <Link to="/privacy" className="hover:text-bone">Privacy Policy</Link>}
            <Link to="/admin" className="hover:text-bone" rel="nofollow">Studio login</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
