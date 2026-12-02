import { Link } from 'react-router-dom'
import type { HomeContent } from '../../lib/types'
import { paragraphs } from '../../lib/format'
import { useSite } from '../../context/SiteContext'
import { Reveal } from '../ui/Reveal'
import { SmartImage } from '../ui/SmartImage'
import { Arrow } from '../ui/Bits'

export function StudioIntro({ content }: { content: HomeContent }) {
  const { pages } = useSite()
  return (
    <section className="wrap grid gap-14 py-24 md:grid-cols-12 md:gap-10 md:py-36">
      <div className="md:col-span-6 lg:col-span-5">
        <Reveal>
          <p className="eyebrow mb-5">The studio</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{content.introHeading}</h2>
        </Reveal>
        <Reveal delay={160} className="prose-studio mt-8 max-w-xl text-[1.02rem] leading-relaxed text-stone">
          {paragraphs(content.introBody).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </Reveal>
        {pages.about && (
          <Reveal delay={220}>
            <Link to="/about" className="link-line mt-10">
              About the studio <Arrow />
            </Link>
          </Reveal>
        )}
      </div>
      <div className="md:col-span-6 md:col-start-7 lg:col-span-6 lg:col-start-7">
        <Reveal image className="aspect-[4/5] w-full">
          <SmartImage image={content.introImage} className="h-full w-full" sizes="(min-width: 768px) 50vw, 100vw" placeholderLabel="Studio photograph to be added" />
        </Reveal>
      </div>
    </section>
  )
}
