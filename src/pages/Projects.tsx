import { useSearchParams } from 'react-router-dom'
import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchPublishedProjects } from '../lib/data'
import { useSeo } from '../lib/seo'
import { ProjectCard } from '../components/projects/ProjectCard'
import { ErrorNote, Loading, PageHeader } from '../components/ui/Bits'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'residential', label: 'Residential' },
  { id: 'commercial', label: 'Commercial' },
] as const

export default function Projects() {
  const { site } = useSite()
  const { isAdmin } = useAuth()
  const [params, setParams] = useSearchParams()
  const active = (params.get('category') ?? 'all') as (typeof FILTERS)[number]['id']
  const { data, loading, error } = useAsync(fetchPublishedProjects, [isAdmin])
  useSeo({ title: site.seo.projects?.title ?? 'Projects', description: site.seo.projects?.description, path: '/projects' })

  const all = (data ?? []).filter((p) => p.showInPortfolio)
  const list = active === 'all' ? all : all.filter((p) => p.category === active)

  return (
    <>
      <PageHeader eyebrow="Portfolio" title="Projects" intro="Residential and commercial architecture and interiors." />
      <section className="wrap pb-28">
        <div className="sticky top-[76px] z-20 -mx-5 mb-14 border-b border-ink/10 bg-bone/95 px-5 backdrop-blur sm:-mx-8 sm:px-8 lg:top-[88px] lg:-mx-12 lg:px-12">
          <div role="group" aria-label="Filter projects by category" className="flex gap-1 overflow-x-auto py-3">
            {FILTERS.map((f) => {
              const count = f.id === 'all' ? all.length : all.filter((p) => p.category === f.id).length
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active === f.id}
                  onClick={() => setParams(f.id === 'all' ? {} : { category: f.id }, { replace: true })}
                  className={`min-h-[44px] shrink-0 px-5 text-[0.75rem] font-semibold uppercase tracking-[0.16em] transition-colors ${
                    active === f.id ? 'bg-ink text-bone' : 'text-stone hover:text-ink'
                  }`}
                >
                  {f.label} <span className="ml-1 opacity-60">{count}</span>
                </button>
              )
            })}
          </div>
        </div>

        {loading ? (
          <Loading label="Loading projects" />
        ) : error ? (
          <ErrorNote />
        ) : list.length ? (
          <div className="grid gap-x-10 gap-y-20 sm:grid-cols-2">
            {list.map((p, i) => (
              <div key={p.id} className={i % 2 === 1 ? 'sm:mt-24' : ''}>
                <ProjectCard project={p} aspect={i % 4 === 0 || i % 4 === 3 ? 'aspect-[4/5]' : 'aspect-[5/4]'} sizes="(min-width: 640px) 50vw, 100vw" />
              </div>
            ))}
          </div>
        ) : (
          <div className="border border-dashed border-ink/20 px-6 py-24 text-center">
            <p className="font-display text-3xl">Projects will be published here soon.</p>
            <p className="mt-3 text-stone">
              {active === 'all' ? 'The studio is preparing its portfolio.' : 'There are no projects in this category yet.'}
            </p>
            {isAdmin && <p className="mt-6 text-sm text-clay">Admin note: add and publish projects in Admin → Projects.</p>}
          </div>
        )}
      </section>
    </>
  )
}
