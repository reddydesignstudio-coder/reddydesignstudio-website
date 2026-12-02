import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Route, Routes, Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { firebaseConfigured } from '../lib/firebase'
import { ConfirmProvider, Spinner, ToastProvider } from './components/ui'

const Overview = lazy(() => import('./modules/Overview'))
const ProjectsList = lazy(() => import('./modules/Projects').then((m) => ({ default: m.ProjectsList })))
const ProjectEditor = lazy(() => import('./modules/Projects').then((m) => ({ default: m.ProjectEditor })))
const Featured = lazy(() => import('./modules/Featured'))
const ServicesAdmin = lazy(() => import('./modules/Services').then((m) => ({ default: m.ServicesList })))
const ServiceEditor = lazy(() => import('./modules/Services').then((m) => ({ default: m.ServiceEditor })))
const ContentEditor = lazy(() => import('./modules/Content'))
const CollectionAdmin = lazy(() => import('./modules/Collections').then((m) => ({ default: m.CollectionList })))
const CollectionEditor = lazy(() => import('./modules/Collections').then((m) => ({ default: m.CollectionEditor })))
const Locations = lazy(() => import('./modules/Locations'))
const Enquiries = lazy(() => import('./modules/Enquiries'))
const Social = lazy(() => import('./modules/Social'))
const PagesVisibility = lazy(() => import('./modules/PagesVisibility'))
const SiteSeo = lazy(() => import('./modules/SiteSeo'))
const Settings = lazy(() => import('./modules/Settings'))

const NAV: { group: string; items: { to: string; label: string }[] }[] = [
  { group: '', items: [{ to: '/admin', label: 'Overview' }] },
  {
    group: 'Portfolio',
    items: [
      { to: '/admin/projects', label: 'Projects & galleries' },
      { to: '/admin/featured', label: 'Homepage featured' },
    ],
  },
  {
    group: 'Pages',
    items: [
      { to: '/admin/content/home', label: 'Home page' },
      { to: '/admin/services', label: 'Services' },
      { to: '/admin/content/about', label: 'About page' },
      { to: '/admin/team', label: 'Team' },
      { to: '/admin/testimonials', label: 'Testimonials' },
      { to: '/admin/content/furniture', label: 'Imported Furniture' },
      { to: '/admin/locations', label: 'Contact locations' },
      { to: '/admin/content/more', label: 'Other page text' },
    ],
  },
  { group: 'Enquiries', items: [{ to: '/admin/enquiries', label: 'Contact enquiries' }] },
  {
    group: 'Settings',
    items: [
      { to: '/admin/pages', label: 'Page visibility' },
      { to: '/admin/social', label: 'Social media' },
      { to: '/admin/site', label: 'Site-wide content & SEO' },
      { to: '/admin/settings', label: 'Admin settings & backup' },
    ],
  },
]

export default function AdminApp() {
  const { ensureLoaded, ready, user, isAdmin, signIn, signOut } = useAuth()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState(false)
  const location = useLocation()

  useEffect(() => {
    ensureLoaded()
    document.title = 'Admin | Prashanth Reddy Design Studio'
    let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    robots.content = 'noindex, nofollow'
  }, [ensureLoaded])

  useEffect(() => setMenu(false), [location.pathname])

  if (!firebaseConfigured) {
    return (
      <Shell>
        <h1 className="font-sans text-xl font-semibold">The admin dashboard is not connected yet</h1>
        <p className="mt-3 text-sm text-stone">
          Firebase settings have not been added to this website. Follow Steps 3 and 5 of the setup guide (docs/SETUP.md), then publish again.
        </p>
      </Shell>
    )
  }

  if (!ready) return <Shell><Spinner /></Shell>

  if (!user) {
    return (
      <Shell>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-stone">Prashanth Reddy Design Studio</p>
        <h1 className="mt-3 font-sans text-2xl font-semibold">Studio admin</h1>
        <p className="mt-2 text-sm text-stone">Sign in with the studio’s authorised Google account. There is no public sign-up.</p>
        <button
          type="button"
          className="a-btn-primary mt-6 w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setError('')
            try {
              await signIn()
            } catch (e) {
              const code = (e as { code?: string }).code
              if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
                setError(code === 'auth/unauthorized-domain' ? 'This web address is not yet allowed in Firebase. See the setup guide, Step 3.' : 'Sign-in did not complete. Please try again.')
              }
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? 'Opening Google sign-in…' : 'Sign in with Google'}
        </button>
        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
        <Link to="/" className="mt-8 block text-center text-sm text-stone underline">Back to website</Link>
      </Shell>
    )
  }

  if (!isAdmin) {
    return (
      <Shell>
        <h1 className="font-sans text-xl font-semibold">This account is not an admin</h1>
        <p className="mt-3 text-sm text-stone">
          You are signed in as <strong>{user.email}</strong>, but this account has not been authorised. If this is the studio’s account, add the code below
          as an admin in Firebase (setup guide, Step 7). Nobody can become an admin from this screen.
        </p>
        <label className="mt-5 block text-xs font-medium" htmlFor="uid">Your account code (User UID)</label>
        <div className="mt-1 flex gap-2">
          <input id="uid" readOnly className="a-input font-mono text-xs" value={user.uid} onFocus={(e) => e.target.select()} />
          <button type="button" className="a-btn" onClick={() => navigator.clipboard?.writeText(user.uid)}>Copy</button>
        </div>
        <button type="button" className="a-btn mt-6 w-full" onClick={() => signOut()}>Sign out</button>
      </Shell>
    )
  }

  return (
    <ToastProvider>
      <ConfirmProvider>
        <div className="min-h-screen bg-neutral-50 font-sans text-ink">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/10 bg-white px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button type="button" className="a-icon lg:hidden" aria-label="Open admin menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>☰</button>
              <Link to="/admin" className="text-sm font-semibold">Prashanth Reddy Design Studio · Admin</Link>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <a href="/" target="_blank" rel="noopener" className="hidden underline sm:inline">View website</a>
              <span className="hidden text-stone md:inline">{user.email}</span>
              <button type="button" className="a-btn !min-h-[34px]" onClick={() => signOut()}>Sign out</button>
            </div>
          </header>
          <div className="flex">
            <nav
              aria-label="Admin"
              className={`${menu ? 'block' : 'hidden'} fixed inset-y-14 left-0 z-20 w-64 overflow-y-auto border-r border-black/10 bg-white p-4 lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-3.5rem)]`}
            >
              {NAV.map((g) => (
                <div key={g.group} className="mb-5">
                  {g.group && <p className="mb-1 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-stone">{g.group}</p>}
                  <ul>
                    {g.items.map((i) => (
                      <li key={i.to}>
                        <NavLink
                          to={i.to}
                          end={i.to === '/admin'}
                          className={({ isActive }) => `block rounded-md px-3 py-2 text-sm ${isActive ? 'bg-ink text-white' : 'hover:bg-neutral-100'}`}
                        >
                          {i.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
            <main className="min-w-0 flex-1 px-4 py-8 sm:px-8">
              <div className="mx-auto max-w-4xl">
                <Suspense fallback={<Spinner />}>
                  <Routes>
                    <Route index element={<Overview />} />
                    <Route path="projects" element={<ProjectsList />} />
                    <Route path="projects/:id" element={<ProjectEditor />} />
                    <Route path="featured" element={<Featured />} />
                    <Route path="services" element={<ServicesAdmin />} />
                    <Route path="services/:id" element={<ServiceEditor />} />
                    <Route path="content/:page" element={<ContentEditor />} />
                    <Route path="team" element={<CollectionAdmin kind="team" />} />
                    <Route path="team/:id" element={<CollectionEditor kind="team" />} />
                    <Route path="testimonials" element={<CollectionAdmin kind="testimonials" />} />
                    <Route path="testimonials/:id" element={<CollectionEditor kind="testimonials" />} />
                    <Route path="locations" element={<Locations />} />
                    <Route path="enquiries" element={<Enquiries />} />
                    <Route path="social" element={<Social />} />
                    <Route path="pages" element={<PagesVisibility />} />
                    <Route path="site" element={<SiteSeo />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="*" element={<p>Page not found. <Link className="underline" to="/admin">Back to overview</Link></p>} />
                  </Routes>
                </Suspense>
              </div>
            </main>
          </div>
        </div>
      </ConfirmProvider>
    </ToastProvider>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 font-sans">
      <div className="w-full max-w-md rounded-lg border border-black/10 bg-white p-8 shadow-sm">{children}</div>
    </div>
  )
}
