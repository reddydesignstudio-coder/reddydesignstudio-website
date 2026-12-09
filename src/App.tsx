import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { recordPageView } from './lib/attribution'
import { gaPageView } from './lib/ga'
import { AuthProvider } from './context/AuthContext'
import { SiteProvider } from './context/SiteContext'
import { Layout } from './components/layout/Layout'
import { Loading } from './components/ui/Bits'
import { PageGate } from './pages/PageGate'
import Home from './pages/Home'
import NotFound from './pages/NotFound'

// Each page downloads only when it is visited, keeping the first load fast.
const Projects = lazy(() => import('./pages/Projects'))
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'))
const Services = lazy(() => import('./pages/Services'))
const ServiceDetail = lazy(() => import('./pages/ServiceDetail'))
const About = lazy(() => import('./pages/About'))
const Team = lazy(() => import('./pages/Team'))
const Furniture = lazy(() => import('./pages/Furniture'))
const TestimonialsPage = lazy(() => import('./pages/TestimonialsPage'))
const Careers = lazy(() => import('./pages/Careers'))
const Contact = lazy(() => import('./pages/Contact'))
const Privacy = lazy(() => import('./pages/Privacy'))
const AdminApp = lazy(() => import('./admin/AdminApp'))

/** Notes the visitor's landing page, campaign tags and recent pages for enquiry attribution. */
function TrackPages() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    if (pathname.startsWith('/admin')) return
    recordPageView(pathname, search)
    // Let the page set its title first.
    const t = setTimeout(() => gaPageView(pathname), 300)
    return () => clearTimeout(t)
  }, [pathname, search])
  return null
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <TrackPages />
      <AuthProvider>
        <SiteProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/admin/*" element={<AdminApp />} />
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="projects" element={<PageGate page="projects"><Projects /></PageGate>} />
                <Route path="projects/:slug" element={<PageGate page="projects"><ProjectDetail /></PageGate>} />
                <Route path="services" element={<PageGate page="services"><Services /></PageGate>} />
                <Route path="services/:slug" element={<PageGate page="services"><ServiceDetail /></PageGate>} />
                <Route path="about" element={<PageGate page="about"><About /></PageGate>} />
                <Route path="team" element={<PageGate page="team"><Team /></PageGate>} />
                <Route path="imported-furniture" element={<PageGate page="furniture"><Furniture /></PageGate>} />
                <Route path="testimonials" element={<PageGate page="testimonials"><TestimonialsPage /></PageGate>} />
                <Route path="careers" element={<PageGate page="careers"><Careers /></PageGate>} />
                <Route path="contact" element={<PageGate page="contact"><Contact /></PageGate>} />
                <Route path="privacy" element={<PageGate page="privacy"><Privacy /></PageGate>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
        </SiteProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
