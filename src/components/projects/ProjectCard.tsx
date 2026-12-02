import { Link } from 'react-router-dom'
import type { Project } from '../../lib/types'
import { CATEGORY_LABEL } from '../../lib/format'
import { SmartImage } from '../ui/SmartImage'
import { Reveal } from '../ui/Reveal'

export function ProjectCard({
  project,
  aspect = 'aspect-[4/5]',
  sizes = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw',
  delay = 0,
  showSummary = true,
}: {
  project: Project
  aspect?: string
  sizes?: string
  delay?: number
  showSummary?: boolean
}) {
  return (
    <article className="group">
      <Link to={`/projects/${project.id}`} className="block" aria-label={`${project.title}, ${CATEGORY_LABEL[project.category] ?? ''} project`}>
        <Reveal image delay={delay} className={`${aspect} w-full`}>
          <SmartImage
            image={project.cover}
            className="h-full w-full"
            imgClassName="transition-transform duration-[1.4s] ease-out group-hover:scale-[1.04]"
            sizes={sizes}
            placeholderLabel="Cover photograph to be added"
          />
        </Reveal>
        <Reveal delay={delay + 100} className="mt-5 flex items-start justify-between gap-6">
          <div>
            <h3 className="text-2xl leading-tight sm:text-[1.7rem]">{project.title}</h3>
            {showSummary && project.summary && <p className="mt-2 line-clamp-2 max-w-md text-sm leading-relaxed text-stone">{project.summary}</p>}
          </div>
          <p className="eyebrow shrink-0 pt-2 text-right">
            {CATEGORY_LABEL[project.category]}
            {project.showLocation && project.location && <span className="mt-1 block normal-case tracking-normal">{project.location}</span>}
          </p>
        </Reveal>
      </Link>
    </article>
  )
}
