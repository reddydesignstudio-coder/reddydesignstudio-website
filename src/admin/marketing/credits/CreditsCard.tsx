// Credits & alerts: one colourful tile per paid service with its balance, where to top up and what to buy, plus
// where alerts go (email from the studio Gmail and push notifications on phones and computers).
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { Card, errorText, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { formatDateTime } from '../format'
import {
  CREDIT_INFO, api, disablePush, enablePush, listAlerts, listCredits, loadAlertSettings, pushConfigured, pushOnHere, pushSupported,
  type AlertRecord, type AlertSettings, type Credit, type CreditId, type Level,
} from './data'

export const LEVEL: Record<Level, { label: string; cls: string; bar: string }> = {
  ok: { label: 'Fine', cls: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-500' },
  low: { label: 'Running low', cls: 'bg-amber-100 text-amber-900', bar: 'bg-amber-500' },
  out: { label: 'Used up', cls: 'bg-rose-100 text-rose-800', bar: 'bg-rose-500' },
  unknown: { label: 'Not known yet', cls: 'bg-neutral-100 text-neutral-700', bar: 'bg-neutral-300' },
}
const fmt = (unit: string, n: number) => (unit === 'US$' ? `$${n.toFixed(2)}` : unit === '₹' ? `₹${Math.round(n).toLocaleString('en-IN')}` : `${Math.round(n * 10) / 10} ${unit}`)

export default function CreditsCard() {
  const { user, role } = useAuth()
  const toast = useToast()
  const [credits, setCredits] = useState<Partial<Record<CreditId, Credit>> | null>(null)
  const [alerts, setAlerts] = useState<AlertRecord[]>([])
  const [settings, setSettings] = useState<AlertSettings>({ to: '', from: '', logins: {} })
  const [entry, setEntry] = useState<Partial<Record<CreditId, string>>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [pushHere, setPushHere] = useState(pushOnHere())
  const owner = role === 'super_admin'

  const load = useCallback(() => {
    listCredits().then(setCredits).catch(() => setCredits({}))
    listAlerts().then(setAlerts).catch(() => setAlerts([]))
    loadAlertSettings().then(setSettings).catch(() => {})
  }, [])
  useEffect(load, [load])
  useEffect(() => { if (location.hash === '#credits') document.getElementById('credits')?.scrollIntoView({ behavior: 'smooth' }) }, [credits])

  const run = async (key: string, f: () => Promise<unknown>, done: string) => {
    setBusy(key)
    try { await f(); if (done) toast(done); load() } catch (e) { toast(serverMissing(e) ? 'The marketing server is not switched on yet (after the Blaze upgrade).' : errorText(e), 'error') } finally { setBusy(null) }
  }
  const saveBalance = (id: CreditId) => {
    const n = Number(String(entry[id] ?? '').replace(/[₹$,\s]/g, ''))
    if (!Number.isFinite(n) || n < 0) { toast('Enter the balance as a number.', 'error'); return }
    void run(`bal-${id}`, () => api.setBalance(id, n), 'Balance saved. Alerts start again from this figure.')
  }
  const togglePush = () => run('push', async () => {
    if (pushHere) { await disablePush(); setPushHere(false) } else { await enablePush(user!.uid); setPushHere(true) }
  }, pushHere ? 'Notifications switched off on this device.' : 'Notifications are on for this device.')
  const test = () => run('test', async () => {
    const r = await api.testAlert()
    toast(`Test sent. Email: ${r.emailOk ? 'sent' : r.emailError}. Push: ${r.pushSent ? `${r.pushSent} device(s)` : r.pushError}.`, r.emailOk || r.pushSent ? 'ok' : 'error')
  }, '')

  return (
    <Card title="Credits & alerts" help="Balances of the prepaid services, checked every hour. You get an email and a phone notification when one drops to about 20% and again when it runs out, with where to top up and what to buy. Nothing is ever bought automatically.">
      <div id="credits" className="scroll-mt-24" />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CREDIT_INFO.map((c) => {
          const s = credits?.[c.id]
          const lv = LEVEL[s?.level ?? 'unknown']
          const pct = s && s.total && s.remaining !== null ? Math.max(0, Math.min(100, (s.remaining / s.total) * 100)) : null
          return (
            <li key={c.id} className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/10">
              <div className={`flex items-center justify-between bg-gradient-to-r ${c.tone} px-4 py-2.5 text-white`}>
                <span className="font-medium">{c.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${lv.cls}`}>{lv.label}</span>
              </div>
              <div className="space-y-2 p-4 text-sm">
                <p className="text-2xl font-semibold tabular-nums">{s?.remaining !== null && s?.remaining !== undefined ? fmt(c.unit, s.remaining) : '—'}
                  {s?.total ? <span className="ml-1 text-sm font-normal text-stone">of {fmt(c.unit, s.total)}</span> : null}</p>
                <div className="h-2 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
                  {pct !== null && <div className={`h-full ${lv.bar}`} style={{ width: `${pct}%` }} />}
                </div>
                <p className="text-xs text-stone">{s?.note || (c.how === 'reading' ? 'Enter the balance shown on the provider’s page.' : 'Checked every hour once the server is on.')}{s?.checkedAt ? ` · checked ${formatDateTime(s.checkedAt)}` : ''}</p>
                <p className="text-xs"><b>To top up:</b> {c.buy} <a className="text-clay underline" href={c.topUp} target="_blank" rel="noreferrer">Open page ↗</a></p>
                {settings.logins[c.id] && <p className="text-xs text-stone">Login: {settings.logins[c.id]}</p>}
                {c.how === 'reading' && (owner || role === 'admin') && (
                  <div className="flex gap-2 pt-1">
                    <input className="a-input !py-1.5 text-sm" inputMode="decimal" placeholder={`Balance now (${c.unit})`} aria-label={`${c.label} balance now`}
                      value={entry[c.id] ?? ''} onChange={(e) => setEntry({ ...entry, [c.id]: e.target.value })} />
                    <button type="button" className="a-btn !py-1.5" disabled={busy !== null || !entry[c.id]} onClick={() => saveBalance(c.id)}>{busy === `bal-${c.id}` ? 'Saving…' : 'Save'}</button>
                  </div>
                )}
                {c.id === 'gemini' && <p className="text-xs text-stone">Change the limit under <a className="underline" href="#b-imagesMonthlyInr">Monthly spending limits</a>.</p>}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="a-btn" disabled={busy !== null} onClick={() => run('check', api.check, 'Balances checked.')}>{busy === 'check' ? 'Checking…' : 'Check balances now (free)'}</button>
        {pushSupported() && pushConfigured() && (
          <button type="button" className={pushHere ? 'a-btn' : 'a-btn-primary'} disabled={busy !== null} onClick={togglePush}>
            {busy === 'push' ? 'Working…' : pushHere ? 'Turn off notifications on this device' : '🔔 Turn on notifications on this device'}
          </button>
        )}
        {owner && <button type="button" className="a-btn" disabled={busy !== null} onClick={test}>{busy === 'test' ? 'Sending…' : 'Send a test alert'}</button>}
      </div>
      {!pushSupported() && <p className="text-xs text-stone">This browser cannot show notifications. On iPhone, add the Admin Panel to the Home Screen first (Share → Add to Home Screen) and open it from there.</p>}

      {owner && (
        <details className="rounded-xl bg-neutral-50 p-4 ring-1 ring-black/5">
          <summary className="cursor-pointer text-sm font-medium">Where alerts go, and which login each account uses</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Send alerts to<input className="a-input mt-1" type="email" value={settings.to} onChange={(e) => setSettings({ ...settings, to: e.target.value })} /></label>
            <label className="text-sm">Send from (Gmail with an app password)<input className="a-input mt-1" type="email" value={settings.from} onChange={(e) => setSettings({ ...settings, from: e.target.value })} /></label>
            {CREDIT_INFO.map((c) => (
              <label key={c.id} className="text-sm">{c.label} login
                <input className="a-input mt-1" value={settings.logins[c.id] ?? ''} placeholder="Email or sign-in method"
                  onChange={(e) => setSettings({ ...settings, logins: { ...settings.logins, [c.id]: e.target.value } })} />
              </label>
            ))}
          </div>
          <button type="button" className="a-btn-primary mt-3" disabled={busy !== null} onClick={() => run('settings', () => api.saveSettings(settings), 'Alert settings saved.')}>
            {busy === 'settings' ? 'Saving…' : 'Save alert settings'}
          </button>
        </details>
      )}

      {alerts.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium">Recent alerts</p>
          <ul className="space-y-1 text-sm">
            {alerts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs ${LEVEL[a.level]?.cls ?? ''}`}>{a.test ? 'Test' : LEVEL[a.level]?.label}</span>
                <span>{a.subject.replace(/^(\[Test\] )?PRDS: /, '')}</span>
                <span className="text-xs text-stone">{formatDateTime(a.createdAt)} · email {a.email.ok ? 'sent' : 'not sent'} · push {a.push.sent ? `${a.push.sent} device(s)` : 'none'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-stone">See also <Link className="underline" to="/admin/marketing/automation">Automation</Link>: “Credit alerts” runs every hour.</p>
    </Card>
  )
}

/** A strip on every Admin Panel page while a balance is low or used up (admins only). */
export function CreditBanner() {
  const { role } = useAuth()
  const [items, setItems] = useState<Credit[]>([])
  useEffect(() => {
    if (role !== 'super_admin' && role !== 'admin') return
    listCredits().then((c) => setItems(Object.values(c).filter((x): x is Credit => !!x && (x.level === 'low' || x.level === 'out')))).catch(() => setItems([]))
  }, [role])
  if (!items.length) return null
  const out = items.some((x) => x.level === 'out')
  return (
    <div role="status" className={`mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3 text-sm ring-1 ${out ? 'bg-rose-50 text-rose-900 ring-rose-200' : 'bg-amber-50 text-amber-900 ring-amber-200'}`}>
      <span className="font-medium">{out ? 'Credits used up:' : 'Credits running low:'}</span>
      <span className="min-w-0 flex-1">{items.map((x) => x.summary).join(' · ')}</span>
      <Link className="font-medium underline" to="/admin/marketing/integrations#credits">What to top up</Link>
    </div>
  )
}
