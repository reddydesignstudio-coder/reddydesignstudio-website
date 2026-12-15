// The admin sidebar: a search box, then colour-coded sections that open and close. Only the section you are
// in starts open, so the menu stays short. Modules that are not built yet are gathered under "Coming soon".
import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import type { AdminRole } from '../../context/AuthContext'
import { moduleBySlug, MARKETING_MODULES } from '../marketing/modules'
import { AdminIcon } from './AdminIcon'

type Item = { to: string; label: string; icon: string; roles?: AdminRole[] }
type Section = { id: string; label: string; icon: string; tone: Tone; roles?: AdminRole[]; items: Item[] }
type Tone = { chip: string; active: string; dot: string }

const TONES: Record<string, Tone> = {
  sky: { chip: 'from-sky-400 to-indigo-500', active: 'bg-sky-400/15 text-white ring-1 ring-inset ring-sky-300/30', dot: 'bg-sky-300' },
  pink: { chip: 'from-fuchsia-500 to-pink-500', active: 'bg-fuchsia-400/15 text-white ring-1 ring-inset ring-fuchsia-300/30', dot: 'bg-fuchsia-300' },
  violet: { chip: 'from-violet-500 to-purple-600', active: 'bg-violet-400/15 text-white ring-1 ring-inset ring-violet-300/30', dot: 'bg-violet-300' },
  amber: { chip: 'from-amber-400 to-orange-500', active: 'bg-amber-400/15 text-white ring-1 ring-inset ring-amber-300/30', dot: 'bg-amber-300' },
  emerald: { chip: 'from-emerald-400 to-teal-600', active: 'bg-emerald-400/15 text-white ring-1 ring-inset ring-emerald-300/30', dot: 'bg-emerald-300' },
  stone: { chip: 'from-stone-400 to-stone-600', active: 'bg-white/10 text-white ring-1 ring-inset ring-white/15', dot: 'bg-stone-300' },
}

const SITE: AdminRole[] = ['super_admin', 'admin']
const m = (slug: string): Item => {
  const x = moduleBySlug(slug)!
  return { to: `/admin/marketing/${slug}`, label: x.label, icon: x.icon, roles: x.roles }
}
const live = (slugs: string[]) => slugs.filter((s) => moduleBySlug(s)?.status === 'available').map(m)

/** Marketing modules by job, then the website editor. Order inside a section = order of daily use. */
const SECTIONS: Section[] = [
  { id: 'leads', label: 'Leads & enquiries', icon: 'users', tone: TONES.sky, items: [
    ...live(['dashboard', 'leads']),
    { to: '/admin/enquiries', label: 'Contact enquiries', icon: 'mail', roles: ['super_admin', 'admin', 'marketing', 'sales'] },
    { to: '/admin/applications', label: 'Job applications', icon: 'users', roles: SITE },
    ...live(['whatsapp']),
  ] },
  { id: 'ads', label: 'Advertising', icon: 'megaphone', tone: TONES.pink, items: live(['facebook-ads', 'instagram-ads', 'analytics']) },
  { id: 'ai', label: 'AI & content', icon: 'spark', tone: TONES.violet, items: live(['plan', 'assistant', 'images', 'dna', 'video', 'social', 'calendar']) },
  { id: 'setup', label: 'Reports & setup', icon: 'plug', tone: TONES.stone, items: live(['reports', 'automation', 'integrations']) },
  { id: 'portfolio', label: 'Portfolio', icon: 'grid', tone: TONES.amber, roles: SITE, items: [
    { to: '/admin/projects', label: 'Projects & galleries', icon: 'grid' },
    { to: '/admin/featured', label: 'Home page slider', icon: 'star' },
  ] },
  { id: 'pages', label: 'Website pages', icon: 'page', tone: TONES.emerald, roles: SITE, items: [
    { to: '/admin/content/home', label: 'Home page', icon: 'home' },
    { to: '/admin/services', label: 'Services', icon: 'tools' },
    { to: '/admin/content/about', label: 'About page', icon: 'page' },
    { to: '/admin/team', label: 'Team', icon: 'users' },
    { to: '/admin/testimonials', label: 'Testimonials', icon: 'quote' },
    { to: '/admin/content/furniture', label: 'Imported Furniture', icon: 'sofa' },
    { to: '/admin/locations', label: 'Contact locations', icon: 'pin' },
    { to: '/admin/content/careers', label: 'Careers page', icon: 'page' },
    { to: '/admin/content/more', label: 'Other page text', icon: 'text' },
  ] },
  { id: 'site', label: 'Website settings', icon: 'cog', tone: TONES.stone, roles: SITE, items: [
    { to: '/admin/pages', label: 'Page visibility', icon: 'eye' },
    { to: '/admin/social', label: 'Social media links', icon: 'share' },
    { to: '/admin/site', label: 'Site details & SEO', icon: 'globe' },
    { to: '/admin/settings', label: 'Admin settings & backup', icon: 'cog' },
  ] },
]

const WORKSPACES = [
  { label: 'Marketing', sections: ['leads', 'ads', 'ai', 'setup'] },
  { label: 'Website', sections: ['portfolio', 'pages', 'site'] },
]

const KEY = 'prds-admin-nav-open'
const matches = (to: string, path: string) => (to === '/admin' ? path === '/admin' || path === '/admin/' : path === to || path.startsWith(`${to}/`))

export default function AdminNav({ role, email, onSignOut }: { role: AdminRole | null; email: string; onSignOut: () => void }) {
  const { pathname } = useLocation()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
  })
  const allowed = (r?: AdminRole[]) => !r || (role !== null && r.includes(role))

  const sections = useMemo(
    () => SECTIONS.filter((s) => allowed(s.roles)).map((s) => ({ ...s, items: s.items.filter((i) => allowed(i.roles)) })).filter((s) => s.items.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [role],
  )
  const soon = MARKETING_MODULES.filter((x) => x.status === 'planned' && allowed(x.roles))
  const current = sections.find((s) => s.items.some((i) => matches(i.to, pathname)))?.id

  // The section holding the page you are on always opens.
  useEffect(() => { if (current) setOpen((o) => (o[current] ? o : { ...o, [current]: true })) }, [current])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(open)) } catch { /* private mode */ } }, [open])

  const query = q.trim().toLowerCase()
  const hits = query ? sections.flatMap((s) => s.items.filter((i) => i.label.toLowerCase().includes(query)).map((i) => ({ ...i, tone: s.tone, section: s.label }))) : []

  const link = (i: Item, tone: Tone, extra = '') => (
    <NavLink key={i.to} to={i.to} end={i.to === '/admin'}
      className={({ isActive }) => `group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[0.84rem] transition ${isActive ? tone.active : 'text-bone/70 hover:bg-white/[0.06] hover:text-bone'} ${extra}`}>
      {({ isActive }) => (
        <>
          <AdminIcon name={i.icon} className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-bone/45 group-hover:text-bone/80'}`} />
          <span className="min-w-0 flex-1 truncate">{i.label}</span>
          {isActive && <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />}
        </>
      )}
    </NavLink>
  )

  return (
    <>
      <Link to="/admin" className="flex items-center gap-3 px-5 pb-4 pt-6">
        <img src="/logo-light.png" alt="" width={36} height={36} className="h-9 w-9" />
        <span className="flex flex-col font-brand uppercase leading-[1.1] tracking-[0.04em]">
          <span className="text-[0.9rem]">Prashanth Reddy</span>
          <span className="text-[0.72rem] text-bone/60">Studio admin</span>
        </span>
      </Link>

      <div className="px-3 pb-3">
        <label htmlFor="nav-search" className="sr-only">Find a page</label>
        <div className="flex items-center gap-2 rounded-xl bg-white/[0.07] px-3 ring-1 ring-inset ring-white/10 focus-within:ring-white/30">
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-bone/40" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4.3-4.3" /></svg>
          <input id="nav-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a page…"
            className="h-9 w-full border-0 bg-transparent p-0 text-sm text-bone placeholder:text-bone/40 focus:outline-none focus:ring-0" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {query ? (
          hits.length ? (
            <ul className="space-y-0.5">{hits.map((h) => <li key={h.to}>{link(h, h.tone)}</li>)}</ul>
          ) : <p className="px-3 py-2 text-sm text-bone/50">No page called “{q}”.</p>
        ) : (
          <>
            {role && SITE.includes(role) && <div className="mb-2">{link({ to: '/admin', label: 'Overview', icon: 'home' }, TONES.stone)}</div>}
            {WORKSPACES.map((w) => {
              const list = sections.filter((s) => w.sections.includes(s.id))
              if (!list.length) return null
              return (
                <div key={w.label} className="mb-3">
                  <p className="mb-1 mt-2 px-3 text-[0.6rem] font-semibold uppercase tracking-[0.22em] text-bone/35">{w.label}</p>
                  {list.map((s) => {
                    const isOpen = Boolean(open[s.id])
                    const here = s.id === current
                    return (
                      <div key={s.id} className="mb-0.5">
                        <button type="button" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [s.id]: !isOpen }))}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm transition hover:bg-white/[0.05] ${here ? 'text-white' : 'text-bone/85'}`}>
                          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow-sm ${s.tone.chip}`}>
                            <AdminIcon name={s.icon} className="h-4 w-4" />
                          </span>
                          <span className="flex-1 font-medium">{s.label}</span>
                          {!isOpen && here && <span className={`h-1.5 w-1.5 rounded-full ${s.tone.dot}`} aria-label="You are here" />}
                          <svg viewBox="0 0 24 24" className={`h-4 w-4 text-bone/40 transition-transform ${isOpen ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                        </button>
                        {isOpen && (
                          <ul className="mb-1.5 ml-[1.35rem] mt-0.5 space-y-0.5 border-l border-white/10 pl-2">
                            {s.items.map((i) => <li key={i.to}>{link(i, s.tone)}</li>)}
                          </ul>
                        )}
                      </div>
                    )
                  })}
                  {w.label === 'Marketing' && soon.length > 0 && (
                    <details className="group/soon mt-1 rounded-xl px-2 py-1 text-sm text-bone/55">
                      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-lg py-1 hover:text-bone/80">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-dashed border-white/20 text-[0.7rem] font-semibold">{soon.length}</span>
                        <span className="flex-1">Coming soon</span>
                        <svg viewBox="0 0 24 24" className="h-4 w-4 text-bone/40 transition-transform group-open/soon:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                      </summary>
                      <ul className="ml-[1.35rem] mt-1 space-y-0.5 border-l border-white/10 pl-2">
                        {soon.map((x) => (
                          <li key={x.slug}>
                            <NavLink to={`/admin/marketing/${x.slug}`} className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-[0.8rem] text-bone/50 hover:bg-white/[0.05] hover:text-bone/80">
                              <AdminIcon name={x.icon} className="h-4 w-4 shrink-0 text-bone/35" />
                              <span className="min-w-0 flex-1 truncate">{x.label}</span>
                              <span className="text-[0.6rem] text-bone/35">Phase {x.phase}</span>
                            </NavLink>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )
            })}
          </>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-white/10 px-5 py-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-rose-500 text-xs font-semibold uppercase text-white">{email.slice(0, 1)}</span>
        <div className="min-w-0 flex-1 text-xs">
          <p className="truncate text-bone/70">{email}</p>
          <button type="button" className="text-bone/90 underline-offset-4 hover:text-white hover:underline" onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </>
  )
}
