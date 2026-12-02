import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchPublishedProjects, fetchServices, fetchTestimonials } from '../lib/data'
import { DEFAULT_HOME } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { Hero } from '../components/home/Hero'
import { RippleCarousel } from '../components/home/RippleCarousel'
import { FeaturedEmpty } from '../components/home/FeaturedEmpty'
import { StudioIntro } from '../components/home/StudioIntro'
import { ServicesPreview } from '../components/home/ServicesPreview'
import { SelectedProjects } from '../components/home/SelectedProjects'
import { ProcessSection } from '../components/home/ProcessSection'
import { TestimonialsSection } from '../components/home/TestimonialsSection'
import { EnquiryCta } from '../components/home/EnquiryCta'
import { IntroCurtain } from '../components/home/IntroCurtain'
import { QuoteSection } from '../components/home/QuoteSection'

export default function Home() {
  const { site, pages, isSetUp, loading } = useSite()
  const { isAdmin } = useAuth()
  const content = useAsync(() => fetchContent('home', DEFAULT_HOME, isSetUp), [isSetUp, isAdmin])
  const projects = useAsync(() => (pages.projects ? fetchPublishedProjects() : Promise.resolve([])), [pages.projects, isAdmin])
  const services = useAsync(() => (pages.services ? fetchServices(isSetUp) : Promise.resolve([])), [pages.services, isSetUp])
  const testimonials = useAsync(fetchTestimonials, [isAdmin])

  useSeo({ title: site.seo.home?.title ?? site.studioName, description: site.seo.home?.description, path: '/', image: site.defaultShareImage })

  const home = content.data ?? DEFAULT_HOME
  const featured = (projects.data ?? []).filter((p) => p.featured).sort((a, b) => a.featuredOrder - b.featuredOrder)
  const firstCover = featured[0]?.cover ?? projects.data?.[0]?.cover ?? null
  const quotes = (testimonials.data ?? []).filter((t) => t.featured)

  return (
    <>
      <IntroCurtain />
      <Hero content={home} fallbackImage={firstCover} />
      <QuoteSection quote={home.quote} author={home.quoteAuthor} belief={home.belief} />
      {!loading && !projects.loading && (featured.length ? <RippleCarousel projects={featured} autoplay={home.carouselAutoplay} /> : <FeaturedEmpty />)}
      <StudioIntro content={home} />
      {pages.services && <ServicesPreview content={home} services={services.data ?? []} />}
      {pages.projects && <SelectedProjects content={home} projects={projects.data ?? []} />}
      <ProcessSection heading={home.processHeading} intro={home.processIntro} stages={home.processStages} />
      <TestimonialsSection heading={home.testimonialsHeading} items={quotes} showLink={pages.testimonials} />
      {isAdmin && !quotes.length && (
        <p className="wrap py-10 text-center text-sm text-stone">
          Admin note: the testimonials section is hidden until you add and feature an approved testimonial.
        </p>
      )}
      <EnquiryCta heading={home.ctaHeading} body={home.ctaBody} />
    </>
  )
}
