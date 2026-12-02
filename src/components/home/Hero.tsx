import { Link } from 'react-router-dom'
import type { HomeContent, ImageAsset } from '../../lib/types'
import { useSite } from '../../context/SiteContext'
import { SmartImage } from '../ui/SmartImage'

export function Hero({ content, fallbackImage }: { content: HomeContent; fallbackImage: ImageAsset | null }) {
  const { site, pages } = useSite()
  const image = content.heroImage?.src ? content.heroImage : fallbackImage
  return (
    <section className="relative flex min-h-[100svh] items-end overflow-hidden bg-charcoal text-bone">
      <div className="absolute inset-0 animate-[heroimg_2.4s_cubic-bezier(0.16,1,0.3,1)_both]">
        <SmartImage image={image} className="h-full w-full" tone="dark" priority cornerLabel placeholderLabel="Hero photograph to be added" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/70" aria-hidden="true" />

      <div className="wrap relative pb-16 pt-40 sm:pb-24">
        <p className="eyebrow mb-6 animate-[rise_1s_0.2s_cubic-bezier(0.16,1,0.3,1)_both] text-bone/75">
          Architecture · Interiors · Hyderabad
        </p>
        <h1 className="max-w-5xl animate-[rise_1.1s_0.3s_cubic-bezier(0.16,1,0.3,1)_both] text-[3.1rem] leading-[0.95] sm:text-7xl lg:text-[6.6rem]">
          {site.studioName}
        </h1>
        <p className="mt-6 animate-[rise_1.1s_0.45s_cubic-bezier(0.16,1,0.3,1)_both] font-display text-xl italic tracking-wide text-bone/90 sm:text-2xl">
          {site.tagline}
        </p>
        <div className="mt-10 grid animate-[rise_1.1s_0.6s_cubic-bezier(0.16,1,0.3,1)_both] gap-10 md:grid-cols-12 md:items-end">
          <p className="max-w-lg text-base leading-relaxed text-bone/80 md:col-span-6 md:text-lg">{content.heroIntro}</p>
          <div className="flex flex-wrap gap-3 md:col-span-6 md:justify-end">
            {pages.projects && (
              <Link to="/projects" className="btn-light">
                {content.primaryCta}
              </Link>
            )}
            {pages.contact && (
              <Link to="/contact#enquiry" className="btn-line text-bone hover:!bg-bone hover:!text-ink">
                {content.secondaryCta}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
