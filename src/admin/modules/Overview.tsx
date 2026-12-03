import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { exists, installStarterContent, listAll, updateStarterText } from '../api'
import { uploadsConfigured } from '../../lib/images'
import type { ContactLocation, Enquiry, Project } from '../../lib/types'
import { Card, Spinner, errorText, useToast } from '../components/ui'
import { useAuth } from '../../context/AuthContext'
import { AdminIcon } from '../components/AdminIcon'

interface Stats {
  setUp: boolean
  projects: Project[]
  newEnquiries: number
  recent: Enquiry[]
  locationsReady: number
}

export default function Overview() {
  const toast = useToast()
  const { user } = useAuth()
  const [stats, setStats] = useState<Stats | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const [setUp, projects, enquiries, locations] = await Promise.all([
        exists('settings', 'site'),
        listAll<Project>('projects'),
        listAll<Enquiry>('enquiries'),
        listAll<ContactLocation>('locations'),
      ])
      setStats({
        setUp,
        projects,
        newEnquiries: enquiries.filter((e) => e.status === 'new').length,
        recent: enquiries.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)).slice(0, 4),
        locationsReady: locations.filter((l) => l.visible && l.address).length,
      })
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!stats) return <Spinner />
  const published = stats.projects.filter((p) => p.status === 'published')
  const featured = published.filter((p) => p.featured)

  const steps = [
    { done: stats.setUp, label: 'Install the starter content so every page can be edited', to: '' },
    { done: uploadsConfigured, label: 'Connect Cloudinary for photo uploads (setup guide, Step 4)', to: '' },
    { done: published.length > 0, label: 'Add and publish your first project', to: '/admin/projects' },
    { done: featured.length > 0, label: 'Choose featured projects for the homepage carousel', to: '/admin/featured' },
    { done: stats.locationsReady > 0, label: 'Add your studio locations and switch them On', to: '/admin/locations' },
  ]

  return (
    <>
      <div className="relative mb-8 overflow-hidden rounded-3xl bg-ink p-7 text-bone sm:p-10">
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 text-clay-light/25" aria-hidden="true">
          <circle cx="100" cy="100" r="90" fill="none" stroke="currentColor" strokeWidth="0.8" />
          <circle cx="104" cy="96" r="76" fill="none" stroke="currentColor" strokeWidth="0.5" />
        </svg>
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-bone/55">{greeting()}</p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl">{user?.displayName?.split(' ')[0] ? `Welcome back, ${user.displayName.split(' ')[0]}` : 'Welcome back'}</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-bone/70">Everything on the website can be changed from here. Pick a shortcut below or use the menu on the left.</p>
        <div className="mt-7 grid grid-cols-3 gap-3 sm:max-w-lg">
          <Stat label="Published" value={published.length} to="/admin/projects" />
          <Stat label="Drafts" value={stats.projects.length - published.length} to="/admin/projects" />
          <Stat label="New enquiries" value={stats.newEnquiries} to="/admin/enquiries" highlight={stats.newEnquiries > 0} />
        </div>
      </div>

      <h2 className="mb-3 text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-stone">Shortcuts</h2>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Shortcut to="/admin/projects/new" icon="grid" title="Add a project" body="Upload photos and let the website write the description." primary />
        <Shortcut to="/admin/enquiries" icon="mail" title="Read enquiries" body={stats.newEnquiries ? `${stats.newEnquiries} waiting for a reply` : 'No new enquiries'} />
        <Shortcut to="/admin/featured" icon="star" title="Home page slider" body="Choose which projects appear first." />
        <Shortcut to="/admin/locations" icon="pin" title="Contact details" body="Addresses, phone numbers and maps." />
      </div>

      {stats.recent.length > 0 && (
        <Card title="Latest enquiries">
          <ul className="-my-2 divide-y divide-black/[0.06]">
            {stats.recent.map((e) => (
              <li key={e.id}>
                <Link to="/admin/enquiries" className="flex items-center gap-4 py-3 transition hover:opacity-80">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-clay/15 text-sm font-semibold text-clay">{(e.fullName || '?').charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.fullName}</span>
                    <span className="block truncate text-xs text-stone">{[e.projectType, e.services?.join(', '), e.location].filter(Boolean).join(' · ')}</span>
                  </span>
                  {e.status === 'new' && <span className="rounded-full bg-clay px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-white">New</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Getting started" help={`${steps.filter((x) => x.done).length} of ${steps.length} done. Work through these once.`}>
        <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.06]" aria-hidden="true">
          <div className="h-full rounded-full bg-clay transition-[width] duration-700" style={{ width: `${(steps.filter((x) => x.done).length / steps.length) * 100}%` }} />
        </div>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3 text-sm">
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${s.done ? 'bg-emerald-600 text-white' : 'border border-black/25'}`} aria-hidden="true">
                {s.done ? '✓' : ''}
              </span>
              <span className={s.done ? 'text-stone line-through' : ''}>
                {s.to && !s.done ? <Link className="underline" to={s.to}>{s.label}</Link> : s.label}
                <span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
              </span>
            </li>
          ))}
        </ol>
        {!stats.setUp && (
          <button
            type="button"
            className="a-btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                const n = await installStarterContent()
                toast(`Starter content installed (${n} items). You can now edit every page.`)
                await load()
              } catch (e) {
                toast(errorText(e), 'error')
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Installing…' : 'Install starter content'}
          </button>
        )}
      </Card>

      {stats.setUp && (
        <Card
          title="Studio profile content"
          help="Brings in the text from your company profile (who we are, history, virtues, team, services, process), the starter photos, your studio contact details and the client words. Only empty fields and fields still holding earlier starter text are changed. Anything you have written or uploaded yourself is never touched."
        >
          <button
            type="button"
            className="a-btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                const r = await updateStarterText()
                toast(r.fields ? `Updated ${r.fields} fields in ${r.docs} places.` : 'Everything is already up to date, or you have written your own content.')
              } catch (e) {
                toast(errorText(e), 'error')
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Updating…' : 'Update starter content'}
          </button>
        </Card>
      )}

      <Card title="Good to know">
        <ul className="list-disc space-y-2 pl-5 text-sm text-stone">
          <li>Text and settings changes appear on the website straight away. No redeploy is needed.</li>
          <li>Drafts are only visible to you. Open a draft’s page while signed in to preview it.</li>
          <li>Starter text is general. Replace anything marked “Placeholder” and check every page before launch.</li>
          <li>Download a backup from Admin settings every month, or after big changes.</li>
        </ul>
      </Card>
    </>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function Stat({ label, value, to, highlight }: { label: string; value: number; to: string; highlight?: boolean }) {
  return (
    <Link to={to} className={`rounded-2xl border p-4 transition hover:bg-bone/10 ${highlight ? 'border-clay-light bg-clay/20' : 'border-bone/15'}`}>
      <p className="font-display text-3xl tabular-nums">{value}</p>
      <p className="mt-1 text-[0.7rem] uppercase tracking-[0.14em] text-bone/60">{label}</p>
    </Link>
  )
}

function Shortcut({ to, icon, title, body, primary }: { to: string; icon: string; title: string; body: string; primary?: boolean }) {
  return (
    <Link
      to={to}
      className={`group flex flex-col rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:shadow-lg ${primary ? 'border-clay bg-clay text-white' : 'border-black/[0.06] bg-white'}`}
    >
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${primary ? 'bg-white/20' : 'bg-[#f6f3ee] text-clay'}`}>
        <AdminIcon name={icon} />
      </span>
      <span className="mt-4 text-[0.95rem] font-semibold">{title}</span>
      <span className={`mt-1 text-xs leading-relaxed ${primary ? 'text-white/80' : 'text-stone'}`}>{body}</span>
      <span className={`mt-3 text-xs font-semibold transition group-hover:translate-x-1 ${primary ? 'text-white' : 'text-clay'}`}>Open →</span>
    </Link>
  )
}
