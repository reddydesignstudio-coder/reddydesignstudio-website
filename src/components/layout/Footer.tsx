import { Link } from 'react-router-dom'
import { useSite } from '../../context/SiteContext'
import { NAV_ORDER, PAGE_LABELS, servicePath } from '../../lib/defaults'
import { fetchLocations, fetchServices } from '../../lib/data'
import { useAsync } from '../../hooks/useAsync'
import { SocialIcons } from '../ui/SocialIcons'
import { Wordmark } from './Header'

export function Footer() {
  const { site, pages, social, isSetUp } = useSite()
  const services = useAsync(() => (pages.services ? fetchServices(isSetUp) : Promise.resolve([])), [pages.services, isSetUp])
  const locations = useAsync(() => (pages.contact ? fetchLocations() : Promise.resolve([])), [pages.contact])
  const year = new Date().getFullYear()
  const links = NAV_ORDER.filter((k) => pages[k]).map((k) => PAGE_LABELS[k])

  return (
    <footer className="bg-ink text-bone">
      <div className="wrap grid gap-14 py-20 md:grid-cols-12 md:py-28">
        <div className="md:col-span-5">
          <Wordmark light />
          <p className="mt-8 max-w-sm text-sm font-light uppercase leading-relaxed tracking-[0.2em] text-bone/85">{site.tagline}</p>
          <SocialIcons links={social} className="mt-8 text-bone" />
        </div>

        <nav aria-label="Footer" className="md:col-span-2">
          <p className="eyebrow mb-5 text-bone/50">Studio</p>
          <ul className="space-y-3 text-sm">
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
          <nav aria-label="Services" className="md:col-span-2">
            <p className="eyebrow mb-5 text-bone/50">Services</p>
            <ul className="space-y-3 text-sm">
              {services.data.map((s) => (
                <li key={s.id}>
                  <Link className="text-bone/80 hover:text-bone" to={servicePath(s.id)}>{s.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="md:col-span-3">
          <p className="eyebrow mb-5 text-bone/50">Contact</p>
          {locations.data?.length ? (
            <ul className="space-y-6 text-sm text-bone/80">
              {locations.data.map((l) => (
                <li key={l.id}>
                  <p className="font-semibold text-bone">{l.label}</p>
                  {l.address && <p className="mt-1 whitespace-pre-line">{l.address}</p>}
                  {l.phone && <a className="mt-1 block hover:text-bone" href={`tel:${l.phone.replace(/\s/g, '')}`}>{l.phone}</a>}
                  {l.email && <a className="mt-1 block hover:text-bone" href={`mailto:${l.email}`}>{l.email}</a>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-bone/70">{site.footerNote || 'Hyderabad, India'}</p>
          )}
          {pages.contact && (
            <Link to="/contact#enquiry" className="btn-light mt-8">Start a Project</Link>
          )}
        </div>
      </div>
      <div className="border-t border-bone/10">
        <div className="wrap flex flex-col gap-3 py-7 text-xs text-bone/55 sm:flex-row sm:items-center sm:justify-between">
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
