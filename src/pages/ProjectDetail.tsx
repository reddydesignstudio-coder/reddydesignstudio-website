import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useSite } from '../context/SiteContext'
import { useAsync } from '../hooks/useAsync'
import { fetchProject, fetchPublishedProjects } from '../lib/data'
import { CATEGORY_LABEL, formatArea, paragraphs } from '../lib/format'
import { useSeo } from '../lib/seo'
import { SmartImage } from '../components/ui/SmartImage'
import { Reveal } from '../components/ui/Reveal'
import { AdminNotice, Arrow, Loading } from '../components/ui/Bits'
import { Gallery } from '../components/projects/Gallery'
import { ProjectCard } from '../components/projects/ProjectCard'
import { EnquiryCta } from '../components/home/EnquiryCta'
import NotFound from './NotFound'

export default function ProjectDetail() {
  const { slug = '' } = useParams()
  const { isAdmin, ready } = useAuth()
  const { site } = useSite()
  const { data: project, loading } = useAsync(() => fetchProject(slug), [slug, isAdmin])
  const others = useAsync(fetchPublishedProjects, [isAdmin])

  useSeo({
    title: project ? project.seoTitle || `${project.title} | ${site.studioName}` : site.studioName,
    description: project ? project.seoDescription || project.summary : undefined,
    path: `/projects/${slug}`,
    image: project?.cover?.src,
    noindex: project?.status !== 'published',
  })

  if (loading || !ready) return <Loading />
  if (!project) return <NotFound />
  const isDraft = project.status !== 'published'
  if (isDraft && !isAdmin) return <NotFound />

  const facts: [string, string][] = []
  facts.push(['Type', CATEGORY_LABEL[project.category] ?? project.category])
  if (project.showLocation && project.location) facts.push(['Location', project.location])
  const built = formatArea(project.builtUpAreaSqft, 'sq. ft.')
  const plot = formatArea(project.plotAreaSqyd, 'sq. yd.')
  const interior = formatArea(project.interiorAreaSqft, 'sq. ft.')
  if (built) facts.push(['Built-up area', built])
  if (plot) facts.push(['Plot area', plot])
  if (interior) facts.push(['Interior area', interior])
  if (project.year) facts.push(['Year', project.year])
  if (project.projectStatus) facts.push(['Status', project.projectStatus])
  if (project.showCost && project.cost) facts.push(['Project cost', project.cost])

  const related = (others.data ?? [])
    .filter((p) => p.id !== project.id && p.showInPortfolio)
    .sort((a, b) => Number(b.category === project.category) - Number(a.category === project.category))
    .slice(0, 3)

  return (
    <article>
      <header className="relative flex min-h-[88svh] items-end overflow-hidden bg-charcoal text-bone">
        <SmartImage image={project.cover} className="absolute inset-0" tone="dark" priority cornerLabel placeholderLabel="Cover photograph to be added" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/30" aria-hidden="true" />
        <div className="wrap relative pb-14 pt-40 sm:pb-20">
          <nav aria-label="Breadcrumb" className="eyebrow mb-6 text-bone/70">
            <Link to="/projects" className="hover:text-bone">Projects</Link> <span aria-hidden="true">/</span>{' '}
            <Link to={`/projects?category=${project.category}`} className="hover:text-bone">{CATEGORY_LABEL[project.category]}</Link>
          </nav>
          <h1 className="max-w-5xl animate-[rise_1.1s_cubic-bezier(0.16,1,0.3,1)_both] text-5xl leading-[0.98] sm:text-7xl lg:text-8xl">{project.title}</h1>
          {project.summary && <p className="mt-6 max-w-2xl animate-[rise_1.1s_0.15s_cubic-bezier(0.16,1,0.3,1)_both] text-lg text-bone/80">{project.summary}</p>}
        </div>
      </header>

      <section className="wrap grid gap-14 py-20 md:grid-cols-12 md:py-28">
        <aside className="md:col-span-4">
          <dl className="divide-y divide-ink/10 border-y border-ink/10">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 py-4 text-sm">
                <dt className="text-stone">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
            {project.services.length > 0 && (
              <div className="py-4 text-sm">
                <dt className="text-stone">Services</dt>
                <dd className="mt-2 font-medium">{project.services.join(', ')}</dd>
              </div>
            )}
          </dl>
        </aside>
        <div className="prose-studio md:col-span-7 md:col-start-6">
          {paragraphs(project.story).map((p, i) => (
            <Reveal key={i} delay={i * 40}>
              <p className={i === 0 ? 'font-display text-2xl leading-snug sm:text-3xl' : 'text-[1.02rem] leading-relaxed text-stone'}>{p}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="wrap pb-24" aria-label="Project gallery">
        <Gallery images={project.gallery ?? []} title={project.title} />
      </section>

      {related.length > 0 && (
        <section className="bg-paper py-24">
          <div className="wrap">
            <div className="mb-12 flex items-end justify-between gap-6">
              <h2 className="text-4xl sm:text-5xl">Related projects</h2>
              <Link to="/projects" className="link-line hidden sm:inline-flex">All projects <Arrow /></Link>
            </div>
            <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <ProjectCard key={p.id} project={p} showSummary={false} />
              ))}
            </div>
          </div>
        </section>
      )}

      <EnquiryCta heading="Planning something similar?" body="Tell us about your project and we will get in touch." />
      {isDraft && <AdminNotice>Preview: this project is a draft and is not visible to the public.</AdminNotice>}
      {!isDraft && isAdmin && !project.showInPortfolio && (
        <AdminNotice>This project is published but hidden from the Projects list. Its link still works.</AdminNotice>
      )}
    </article>
  )
}
