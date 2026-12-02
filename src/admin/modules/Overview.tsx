import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { exists, installStarterContent, listAll, updateStarterText } from '../api'
import { uploadsConfigured } from '../../lib/images'
import type { ContactLocation, Enquiry, Project } from '../../lib/types'
import { Card, PageTitle, Spinner, errorText, useToast } from '../components/ui'

interface Stats {
  setUp: boolean
  projects: Project[]
  newEnquiries: number
  locationsReady: number
}

export default function Overview() {
  const toast = useToast()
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
      <PageTitle title="Overview" intro="Welcome. Everything on the website can be edited from here, with no code." />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Published projects" value={published.length} to="/admin/projects" />
        <Stat label="Draft projects" value={stats.projects.length - published.length} to="/admin/projects" />
        <Stat label="New enquiries" value={stats.newEnquiries} to="/admin/enquiries" highlight={stats.newEnquiries > 0} />
      </div>

      <Card title="Getting started" help="Work through these once. Ticked items are done.">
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

function Stat({ label, value, to, highlight }: { label: string; value: number; to: string; highlight?: boolean }) {
  return (
    <Link to={to} className={`rounded-lg border bg-white p-5 transition hover:border-black/30 ${highlight ? 'border-amber-400' : 'border-black/10'}`}>
      <p className="text-3xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-stone">{label}</p>
    </Link>
  )
}
