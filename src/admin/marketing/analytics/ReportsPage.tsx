// Phase 10: marketing reports. Claude writes a short summary from the real figures; the tables come straight
// from the data. Making a report costs about ₹0.50 of Claude credit and is confirmed first. Save as PDF uses
// the browser's print dialog; Excel uses the CSV download.
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import Markdown from '../assistant/Markdown'
import { Glyph } from '../leads/look'
import { PERIODS, api, download, listReports, type PeriodId, type Report } from './data'
import CostCheck from '../credits/CostCheck'

const DOC = 'M6 2h9l5 5v15H6zM14 2v6h6M9 17v-3M12 17v-6M15 17v-4'
const KIND: Record<string, { label: string; cls: string }> = {
  manual: { label: 'Made by the team', cls: 'bg-sky-50 text-sky-800' },
  auto: { label: 'Automatic', cls: 'bg-emerald-50 text-emerald-800' },
  assistant: { label: 'Assistant draft', cls: 'bg-amber-50 text-amber-800' },
}
const TONES = ['from-sky-500 to-indigo-600', 'from-emerald-500 to-teal-600', 'from-amber-500 to-orange-600', 'from-fuchsia-500 to-pink-600']
const day = (ms: number) => (ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const fileName = (t: string) => t.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'report'

export default function ReportsPage() {
  const toast = useToast()
  const confirm = useConfirm()
  const { role } = useAuth()
  const canMake = role === 'super_admin' || role === 'admin' || role === 'marketing'
  const [params, setParams] = useSearchParams()
  const [reports, setReports] = useState<Report[] | null>(null)
  const [period, setPeriod] = useState<PeriodId>('last-month')
  const [making, setMaking] = useState(false)
  const load = useCallback(() => { listReports().then(setReports).catch((e) => { setReports([]); toast(errorText(e), 'error') }) }, [toast])
  useEffect(load, [load])

  const make = async () => {
    const label = PERIODS.find((p) => p.id === period)!.label.toLowerCase()
    const ok = await confirm({
      title: `Make a report for ${label}?`,
      body: 'Claude writes the summary from your real figures. Nothing is published or sent.',
      confirmLabel: 'Make report · ≈ ₹0.50',
      extra: <CostCheck area="claude" costInr={0.5} what="one report" />,
    })
    if (!ok) return
    setMaking(true)
    try {
      const r = await api.report(period)
      toast(`Report saved (₹${r.costInr.toFixed(2)}).`, 'ok')
      load()
      setParams({ id: r.id })
    } catch (e) {
      toast(serverMissing(e) ? 'Reports are made by the marketing server, which starts after the Blaze upgrade.' : errorText(e), 'error')
    } finally { setMaking(false) }
  }

  if (!reports) return <Spinner />
  const open = reports.find((r) => r.id === params.get('id'))
  if (open) return <ReportView r={open} onBack={() => setParams({})} />

  return (
    <>
      <PageTitle title="Marketing reports" intro="Weekly and monthly reports: a short summary by Claude, problems found and next steps, with every table built from your real figures. Save as PDF or download for Excel." />
      {canMake && (
        <section className="mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-5 text-white shadow-lg sm:p-6">
          <h2 className="font-semibold">Make a report now</h2>
          <p className="mt-1 text-sm text-white/85">Pick the period. Automatic weekly and monthly reports can be switched on in the Automation centre.</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-1 rounded-xl bg-white/15 p-1" role="group" aria-label="Report period">
              {PERIODS.map((p) => (
                <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${period === p.id ? 'bg-white text-ink shadow' : 'text-white/90 hover:bg-white/10'}`}>{p.label}</button>
              ))}
            </div>
            <button type="button" disabled={making} onClick={make} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow transition hover:-translate-y-0.5 disabled:opacity-60">
              {making ? 'Claude is writing…' : 'Make report (about ₹0.50)'}
            </button>
          </div>
        </section>
      )}
      {reports.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-black/[0.05]">
          <p className="font-medium">No reports yet.</p>
          <p className="mt-1 text-sm text-stone">{canMake ? 'Make the first one above.' : 'The marketing team makes reports here.'}</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {reports.map((r, i) => {
            const k = KIND[r.source] ?? KIND.assistant
            return (
              <li key={r.id}>
                <button type="button" onClick={() => setParams({ id: r.id })}
                  className="flex w-full gap-4 rounded-3xl bg-white p-5 text-left shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] transition hover:-translate-y-0.5 hover:shadow-lg">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br p-2.5 text-white ${TONES[i % TONES.length]}`}><Glyph d={DOC} /></span>
                  <span className="min-w-0">
                    <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-medium ${k.cls}`}>{k.label}</span>
                    <span className="mt-1.5 block font-semibold leading-snug">{r.title}</span>
                    <span className="block text-sm text-stone">{day(r.createdAt)}{r.costInr ? ` · ₹${r.costInr.toFixed(2)}` : ''}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function ReportView({ r, onBack }: { r: Report; onBack: () => void }) {
  const k = KIND[r.source] ?? KIND.assistant
  const text = r.markdown.startsWith('# ') ? r.markdown : `# ${r.title}\n\n${r.markdown}`
  return (
    <>
      {/* Only the report is printed: the browser's "Save as PDF" gives a clean document. */}
      <style>{`@media print { body * { visibility: hidden !important } #prds-report, #prds-report * { visibility: visible !important } #prds-report { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; padding: 0 !important } .no-print { display: none !important } }`}</style>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="text-sm text-stone hover:text-ink" onClick={onBack}>← All reports</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="a-btn-primary" onClick={() => window.print()}>Save as PDF</button>
          {r.csv && <button type="button" className="a-btn" onClick={() => download(`${fileName(r.title)}.csv`, r.csv!)}>Excel (CSV)</button>}
          <button type="button" className="a-btn" onClick={() => download(`${fileName(r.title)}.md`, text, 'text/markdown')}>Markdown</button>
        </div>
      </div>
      <article id="prds-report" className="rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-8">
        <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-stone">
          <span className={`rounded-full px-2 py-0.5 font-medium ${k.cls}`}>{k.label}</span>
          Prashanth Reddy Design Studio · {day(r.createdAt)}
        </p>
        <Markdown text={text} className="max-w-3xl text-sm" />
      </article>
    </>
  )
}
