import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchPublishedProjects, fetchServices, fetchTestimonials } from '../lib/data'
import { DEFAULT_HOME } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { HomeSlider, type Slide } from '../components/home/HomeSlider'
import { HomeHeader } from '../components/home/HomeHeader'
import { servicePath, STARTER_IMAGES } from '../lib/defaults'
import { StudioIntro } from '../components/home/StudioIntro'
import { ServicesPreview } from '../components/home/ServicesPreview'
import { SelectedProjects } from '../components/home/SelectedProjects'
import { ProcessSection } from '../components/home/ProcessSection'
import { TestimonialsSection } from '../components/home/TestimonialsSection'
import { EnquiryCta } from '../components/home/EnquiryCta'
import { IntroCurtain } from '../components/home/IntroCurtain'
import { QuoteSection } from '../components/home/QuoteSection'

export default function Home() {
  const { site, pages, social, isSetUp, loading } = useSite()
  const { isAdmin } = useAuth()
  const content = useAsync(() => fetchContent('home', DEFAULT_HOME, isSetUp), [isSetUp, isAdmin])
  const projects = useAsync(() => (pages.projects ? fetchPublishedProjects() : Promise.resolve([])), [pages.projects, isAdmin])
  const services = useAsync(() => (pages.services ? fetchServices(isSetUp) : Promise.resolve([])), [pages.services, isSetUp])
  const testimonials = useAsync(fetchTestimonials, [isAdmin])

  useSeo({ title: site.seo.home?.title ?? site.studioName, description: site.seo.home?.description, path: '/', image: site.defaultShareImage })

  const home = content.data ?? DEFAULT_HOME
  const featured = (projects.data ?? []).filter((p) => p.featured).sort((a, b) => a.featuredOrder - b.featuredOrder)
  // Featured projects lead the slider. Until there are some, the services (with their photos) fill it.
  const slides: Slide[] = featured.length
    ? featured.map((p) => ({ key: p.id, title: p.title, image: p.cover, to: `/projects/${p.id}` }))
    : (services.data ?? [])
        .filter((s) => s.image?.src || STARTER_IMAGES.services[s.id])
        .map((s) => ({ key: s.id, title: s.title, image: s.image?.src ? s.image : STARTER_IMAGES.services[s.id], to: servicePath(s.id) }))
  if (!slides.length) slides.push({ key: 'studio', title: site.studioName, image: home.heroImage ?? STARTER_IMAGES.hero, to: '/about' })
  const quotes = (testimonials.data ?? []).filter((t) => t.featured)

  return (
    <>
      <IntroCurtain />
      <HomeHeader />
      {!loading && !projects.loading && !services.loading ? (
        <HomeSlider slides={slides} tagline={site.tagline} social={social} showAllWorks={pages.projects} />
      ) : (
        <div className="h-[100svh] bg-ink" />
      )}
      <QuoteSection quote={home.quote} author={home.quoteAuthor} belief={home.belief} />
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
