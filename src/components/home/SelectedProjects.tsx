import type { HomeContent, Project } from '../../lib/types'
import { ProjectCard } from '../projects/ProjectCard'
import { SectionHeading } from '../ui/Bits'

// An editorial rhythm of tall and wide frames instead of a uniform grid.
const LAYOUT = [
  { col: 'md:col-span-7', aspect: 'aspect-[4/3]', sizes: '(min-width: 768px) 58vw, 100vw' },
  { col: 'md:col-span-5 md:mt-40', aspect: 'aspect-[4/5]', sizes: '(min-width: 768px) 42vw, 100vw' },
  { col: 'md:col-span-5', aspect: 'aspect-[4/5]', sizes: '(min-width: 768px) 42vw, 100vw' },
  { col: 'md:col-span-7 md:mt-24', aspect: 'aspect-[4/3]', sizes: '(min-width: 768px) 58vw, 100vw' },
]

export function SelectedProjects({ content, projects }: { content: HomeContent; projects: Project[] }) {
  const list = projects.filter((p) => p.showInPortfolio).slice(0, 4)
  if (!list.length) return null
  return (
    <section className="wrap py-24 md:py-36">
      <SectionHeading eyebrow="Portfolio" title={content.projectsHeading} intro={content.projectsIntro} action={{ to: '/projects', label: 'All projects' }} />
      <div className="grid gap-16 md:grid-cols-12 md:gap-x-10 md:gap-y-24">
        {list.map((p, i) => (
          <div key={p.id} className={LAYOUT[i % LAYOUT.length].col}>
            <ProjectCard project={p} aspect={LAYOUT[i % LAYOUT.length].aspect} sizes={LAYOUT[i % LAYOUT.length].sizes} />
          </div>
        ))}
      </div>
    </section>
  )
}
