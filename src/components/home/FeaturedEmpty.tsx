import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useSite } from '../../context/SiteContext'

/** Shown in place of the carousel until featured projects are chosen. */
export function FeaturedEmpty() {
  const { isAdmin } = useAuth()
  const { pages } = useSite()
  return (
    <section className="relative flex h-[60svh] min-h-[420px] items-center overflow-hidden bg-charcoal text-bone" aria-label="Featured projects">
      <svg className="absolute left-1/2 top-1/2 h-[140vmax] w-[140vmax] -translate-x-1/2 -translate-y-1/2 text-bone/[0.08]" viewBox="0 0 200 200" aria-hidden="true">
        {[12, 24, 36, 48, 60, 72, 84, 96].map((r) => (
          <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="currentColor" strokeWidth="0.25" />
        ))}
      </svg>
      <div className="wrap relative text-center">
        <p className="eyebrow text-bone/55">Featured work</p>
        <h2 className="mx-auto mt-5 max-w-3xl text-4xl leading-tight sm:text-6xl">A curated selection of projects is on its way.</h2>
        {pages.contact && (
          <Link to="/contact#enquiry" className="btn-light mt-10">Discuss your project</Link>
        )}
        {isAdmin && (
          <p className="mx-auto mt-8 max-w-md border border-dashed border-bone/40 p-4 text-sm text-bone/80">
            Admin note: choose projects for this carousel in Admin → Featured projects. Visitors see the message above until then.
          </p>
        )}
      </div>
    </section>
  )
}
