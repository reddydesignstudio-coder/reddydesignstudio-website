import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchPublishedProjects, fetchServices } from '../lib/data'
import { DEFAULT_HOME, servicePath, STARTER_IMAGES } from '../lib/defaults'
import { useSeo } from '../lib/seo'
import { HomeSlider, type Slide } from '../components/home/HomeSlider'
import { HomeHeader } from '../components/home/HomeHeader'
import { IntroCurtain } from '../components/home/IntroCurtain'

/** The home page is one full screen: the slider. Everything else is reached from the menu. */
export default function Home() {
  const { site, pages, social, isSetUp, loading } = useSite()
  const { isAdmin } = useAuth()
  // Wait for the site settings first: until they arrive the site looks "not set up yet", and loading
  // then would show the starter photos instead of the ones uploaded in admin.
  const waitForSite = <T,>(load: () => Promise<T>) => (loading ? new Promise<T>(() => {}) : load())
  const content = useAsync(() => waitForSite(() => fetchContent('home', DEFAULT_HOME, isSetUp)), [loading, isSetUp, isAdmin])
  const projects = useAsync(() => (pages.projects ? fetchPublishedProjects() : Promise.resolve([])), [pages.projects, isAdmin])
  const services = useAsync(() => waitForSite(() => (pages.services ? fetchServices(isSetUp) : Promise.resolve([]))), [loading, pages.services, isSetUp])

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

  return (
    <>
      <IntroCurtain />
      <HomeHeader />
      {!loading && !projects.loading && !services.loading && !content.loading ? (
        <HomeSlider slides={slides} tagline={site.tagline} quote={home.quote} quoteAuthor={home.quoteAuthor} social={social} showAllWorks={pages.projects} />
      ) : (
        <div className="h-[100svh] bg-ink" />
      )}
    </>
  )
}
