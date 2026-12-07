// Phase 10: automation centre. Every automatic job in one place, with an on/off switch and its last run.
// Safety jobs (enquiries become leads, the ad spending guard) always stay on. Switching a job never spends
// money by itself; paid jobs show their cost and still run inside the monthly limits.
import { useCallback, useEffect, useState } from 'react'
import { PageTitle, Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { Glyph } from '../leads/look'
import { api, type Job } from './data'

const ICONS: Record<string, { d: string; cls: string }> = {
  enquiryToLead: { d: 'M4 6h16v12H4zM4 7l8 6 8-6', cls: 'from-sky-500 to-indigo-600' },
  leadsPoll: { d: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4', cls: 'from-blue-500 to-blue-700' },
  leadReminders: { d: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 4h4', cls: 'from-amber-400 to-orange-600' },
  metaGuard: { d: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4', cls: 'from-emerald-500 to-teal-600' },
  creditAlerts: { d: 'M3 7h18v10H3zM3 10h18M7 14h3', cls: 'from-rose-500 to-orange-500' },
  scheduledPosts: { d: 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4M9 15l2 2 4-4', cls: 'from-pink-500 to-fuchsia-600' },
  contentPlan: { d: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5', cls: 'from-violet-500 to-indigo-600' },
  autoQualify: { d: 'M12 3a6 6 0 0 0-4 10.5V17h8v-3.5A6 6 0 0 0 12 3ZM9 21h6', cls: 'from-violet-500 to-purple-700' },
  waThanks: { d: 'M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Z', cls: 'from-green-500 to-emerald-600' },
  waAutoAck: { d: 'M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Zm4-8h8', cls: 'from-teal-500 to-cyan-600' },
  weeklyReport: { d: 'M6 2h9l5 5v15H6zM14 2v6h6M9 17v-3M12 17v-6M15 17v-4', cls: 'from-indigo-500 to-violet-600' },
  monthlyReport: { d: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8', cls: 'from-rose-500 to-red-600' },
}
const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export default function AutomationPage() {
  const toast = useToast()
  const confirm = useConfirm()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [offline, setOffline] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const load = useCallback(() => {
    api.jobs().then((j) => { setJobs(j); setOffline(false) }).catch((e) => { if (serverMissing(e)) setOffline(true); else toast(errorText(e), 'error'); setJobs([]) })
  }, [toast])
  useEffect(load, [load])

  const flip = async (j: Job) => {
    const on = !j.on
    if (on && /₹/.test(j.label) && !(await confirm({ title: `Switch on "${j.label.replace(/ \(.*\)$/, '')}"?`, body: `${j.label.match(/\((.*)\)/)?.[1] ?? 'This has a small cost'}, counted in the monthly limits. It stops by itself when a limit is reached.`, confirmLabel: 'Switch on' }))) return
    setSaving(j.id)
    try {
      await api.setJob(j.id, on)
      setJobs((list) => list?.map((x) => (x.id === j.id ? { ...x, on } : x)) ?? null)
      toast(`${on ? 'Switched on' : 'Switched off'}.`, 'ok')
    } catch (e) { toast(errorText(e), 'error') } finally { setSaving(null) }
  }

  const onCount = jobs?.filter((j) => j.on).length ?? 0
  const failing = jobs?.filter((j) => j.run && j.run.ok === false).length ?? 0
  return (
    <>
      <PageTitle title="Automation centre" intro="Everything the system does by itself, with a switch for each and when it last ran. Safety jobs always stay on. Nothing here publishes, spends on ads or messages anyone without the approvals you already gave." />
      {offline && <p className="mb-6 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">Automatic jobs start with the marketing server after the Blaze upgrade. The switches appear here then.</p>}
      {!jobs ? <Spinner /> : jobs.length > 0 && (
        <>
          <div className="mb-6 grid grid-cols-3 gap-3">
            <Tile label="Switched on" value={`${onCount} of ${jobs.length}`} cls="from-emerald-500 to-teal-600" />
            <Tile label="Ran in the last day" value={String(jobs.filter((j) => j.run?.lastRunAt && Date.now() - j.run.lastRunAt < 86400000).length)} cls="from-sky-500 to-indigo-600" />
            <Tile label="Last run failed" value={String(failing)} cls={failing ? 'from-rose-500 to-red-600' : 'from-stone-400 to-stone-500'} />
          </div>
          <ul className="grid gap-3 lg:grid-cols-2">
            {jobs.map((j) => {
              const ic = ICONS[j.id] ?? ICONS.enquiryToLead
              const r = j.run
              return (
                <li key={j.id} className={`rounded-3xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 transition sm:p-5 ${j.on ? 'ring-black/[0.05]' : 'opacity-80 ring-black/[0.04]'}`}>
                  <div className="flex items-start gap-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br p-2 text-white ${ic.cls} ${j.on ? '' : 'grayscale'}`}><Glyph d={ic.d} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-snug">{j.label}</p>
                      <p className="text-xs text-stone">{j.where}</p>
                    </div>
                    {j.locked ? (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800" title="Safety job: always on">Always on</span>
                    ) : (
                      <button type="button" role="switch" aria-checked={j.on} aria-label={`${j.label}: ${j.on ? 'on' : 'off'}`} disabled={saving === j.id} onClick={() => flip(j)}
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${j.on ? 'bg-emerald-600' : 'bg-neutral-300'}`}>
                        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${j.on ? 'translate-x-6' : 'translate-x-1'}`} />
                      </button>
                    )}
                  </div>
                  <p className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs ${!r ? 'bg-neutral-50 text-stone' : r.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${!r ? 'bg-neutral-300' : r.ok ? 'bg-emerald-500' : 'bg-rose-500'}`} aria-hidden="true" />
                    <span>{!r ? 'Not run yet.' : <><strong>{r.ok ? 'Worked' : 'Failed'}</strong> {r.lastRunAt ? ago(r.lastRunAt) : ''}: {r.summary}{r.error ? ` ${r.error}` : ''}</>}</span>
                  </p>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}

const Tile = ({ label, value, cls }: { label: string; value: string; cls: string }) => (
  <div className={`rounded-2xl bg-gradient-to-br p-4 text-white shadow-md ${cls}`}>
    <p className="text-xs text-white/90">{label}</p>
    <p className="mt-1 font-display text-2xl sm:text-3xl">{value}</p>
  </div>
)
