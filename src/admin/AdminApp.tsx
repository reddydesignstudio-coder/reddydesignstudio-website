import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, Link, useLocation } from 'react-router-dom'
import { useAuth, type AdminRole } from '../context/AuthContext'
import { MARKETING_MODULES } from './marketing/modules'
import { firebaseConfigured } from '../lib/firebase'
import { ConfirmProvider, Spinner, ToastProvider } from './components/ui'
import { AdminIcon } from './components/AdminIcon'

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
const MarketingRoutes = lazy(() => import('./marketing/MarketingRoutes'))

const SITE: AdminRole[] = ['super_admin', 'admin']
type NavItem = { to: string; label: string; icon: string; roles?: AdminRole[]; planned?: boolean }

const NAV: { group: string; roles?: AdminRole[]; items: NavItem[] }[] = [
  { group: '', roles: SITE, items: [{ to: '/admin', label: 'Overview', icon: 'home' }] },
  {
    group: 'PRDS AI Marketing Manager',
    items: MARKETING_MODULES.map((m) => ({ to: `/admin/marketing/${m.slug}`, label: m.label, icon: m.icon, roles: m.roles, planned: m.status === 'planned' })),
  },
  {
    group: 'Portfolio',
    roles: SITE,
    items: [
      { to: '/admin/projects', label: 'Projects & galleries', icon: 'grid' },
      { to: '/admin/featured', label: 'Home page slider', icon: 'star' },
    ],
  },
  {
    group: 'Pages',
    roles: SITE,
    items: [
      { to: '/admin/content/home', label: 'Home page', icon: 'page' },
      { to: '/admin/services', label: 'Services', icon: 'tools' },
      { to: '/admin/content/about', label: 'About page', icon: 'page' },
      { to: '/admin/team', label: 'Team', icon: 'users' },
      { to: '/admin/testimonials', label: 'Testimonials', icon: 'quote' },
      { to: '/admin/content/furniture', label: 'Imported Furniture', icon: 'sofa' },
      { to: '/admin/locations', label: 'Contact locations', icon: 'pin' },
      { to: '/admin/content/more', label: 'Other page text', icon: 'text' },
    ],
  },
  { group: 'Enquiries', roles: ['super_admin', 'admin', 'marketing', 'sales'], items: [{ to: '/admin/enquiries', label: 'Contact enquiries', icon: 'mail' }] },
  {
    group: 'Settings',
    roles: SITE,
    items: [
      { to: '/admin/pages', label: 'Page visibility', icon: 'eye' },
      { to: '/admin/social', label: 'Social media', icon: 'share' },
      { to: '/admin/site', label: 'Site details & SEO', icon: 'globe' },
      { to: '/admin/settings', label: 'Admin settings & backup', icon: 'cog' },
    ],
  },
]

export default function AdminApp() {
  const { ensureLoaded, ready, user, isAdmin, role, signIn, signOut } = useAuth()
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

  const site = (el: React.ReactNode) =>
    role && SITE.includes(role) ? el : <p>Your role does not include website editing. <Link className="underline" to="/admin/marketing/dashboard">Go to the marketing dashboard</Link></p>

  return (
    <ToastProvider>
      <ConfirmProvider>
        <div className="min-h-screen bg-[#f6f3ee] font-sans text-ink [accent-color:#8A5A3F]">
          {menu && <button type="button" className="fixed inset-0 z-30 bg-black/40 lg:hidden" aria-label="Close admin menu" onClick={() => setMenu(false)} />}
          <div className="flex">
            <nav
              aria-label="Admin"
              className={`${menu ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-ink text-bone transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0`}
            >
              <Link to="/admin" className="flex items-center gap-3 px-6 pb-6 pt-7">
                <img src="/logo-light.png" alt="" width={40} height={40} className="h-10 w-10" />
                <span className="flex flex-col font-brand uppercase leading-[1.1] tracking-[0.04em]">
                  <span className="text-[0.95rem]">Prashanth Reddy</span>
                  <span className="text-[0.8rem] text-bone/70">Studio admin</span>
                </span>
              </Link>
              <div className="flex-1 overflow-y-auto px-3 pb-6">
                {NAV.filter((g) => !g.roles || (role && g.roles.includes(role)))
                  .map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || (role && i.roles.includes(role))) }))
                  .filter((g) => g.items.length > 0)
                  .map((g) => (
                  <div key={g.group} className="mb-4">
                    {g.group && <p className="mb-1.5 px-3 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-bone/40">{g.group}</p>}
                    <ul className="space-y-0.5">
                      {g.items.map((i) => (
                        <li key={i.to}>
                          <NavLink
                            to={i.to}
                            end={i.to === '/admin'}
                            className={({ isActive }) =>
                              `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? 'bg-bone/10 text-bone' : 'text-bone/70 hover:bg-bone/5 hover:text-bone'}`
                            }
                          >
                            {({ isActive }) => (
                              <>
                                {isActive && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-clay-light" aria-hidden="true" />}
                                <AdminIcon name={i.icon} className={`h-[18px] w-[18px] ${isActive ? 'text-clay-light' : 'text-bone/50 group-hover:text-bone/80'}`} />
                                <span className="flex-1">{i.label}</span>
                                {i.planned && <span className="rounded-full border border-bone/15 px-1.5 text-[0.58rem] uppercase tracking-wider text-bone/40">Soon</span>}
                              </>
                            )}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="border-t border-bone/10 px-6 py-4 text-xs text-bone/50">
                <p className="truncate">{user.email}</p>
                <button type="button" className="mt-2 text-bone/80 underline-offset-4 hover:text-bone hover:underline" onClick={() => signOut()}>Sign out</button>
              </div>
            </nav>
            <div className="min-w-0 flex-1">
              <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-black/[0.06] bg-[#f6f3ee]/90 px-4 backdrop-blur sm:px-8">
                <div className="flex items-center gap-3">
                  <button type="button" className="a-icon lg:hidden" aria-label="Open admin menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                    <AdminIcon name="text" />
                  </button>
                  <p className="text-sm text-stone">
                    <span className="hidden sm:inline">Signed in as </span>
                    <span className="font-medium text-ink">{user.displayName?.split(' ')[0] || user.email}</span>
                  </p>
                </div>
                <a href="/" target="_blank" rel="noopener" className="a-btn">
                  <AdminIcon name="globe" className="h-4 w-4" /> View website
                </a>
              </header>
            <main className="px-4 py-8 sm:px-8 sm:py-10">
              {/* Marketing pages (boards, dashboards) use the full width so nothing needs sideways scrolling. */}
              <div className={`mx-auto ${location.pathname.startsWith('/admin/marketing') ? 'max-w-[90rem]' : 'max-w-5xl'}`}>
                <Suspense fallback={<Spinner />}>
                  <Routes>
                    <Route index element={role && SITE.includes(role) ? <Overview /> : <Navigate to="/admin/marketing/dashboard" replace />} />
                    <Route path="marketing/*" element={<MarketingRoutes />} />
                    <Route path="projects" element={site(<ProjectsList />)} />
                    <Route path="projects/:id" element={site(<ProjectEditor />)} />
                    <Route path="featured" element={site(<Featured />)} />
                    <Route path="services" element={site(<ServicesAdmin />)} />
                    <Route path="services/:id" element={site(<ServiceEditor />)} />
                    <Route path="content/:page" element={site(<ContentEditor />)} />
                    <Route path="team" element={site(<CollectionAdmin kind="team" />)} />
                    <Route path="team/:id" element={site(<CollectionEditor kind="team" />)} />
                    <Route path="testimonials" element={site(<CollectionAdmin kind="testimonials" />)} />
                    <Route path="testimonials/:id" element={site(<CollectionEditor kind="testimonials" />)} />
                    <Route path="locations" element={site(<Locations />)} />
                    <Route path="enquiries" element={<Enquiries />} />
                    <Route path="social" element={site(<Social />)} />
                    <Route path="pages" element={site(<PagesVisibility />)} />
                    <Route path="site" element={site(<SiteSeo />)} />
                    <Route path="settings" element={site(<Settings />)} />
                    <Route path="*" element={<p>Page not found. <Link className="underline" to="/admin">Back to overview</Link></p>} />
                  </Routes>
                </Suspense>
              </div>
            </main>
            </div>
          </div>
        </div>
      </ConfirmProvider>
    </ToastProvider>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 font-sans">
      <div className="w-full max-w-md rounded-xl border border-black/10 bg-white p-8 shadow-sm">{children}</div>
    </div>
  )
}
