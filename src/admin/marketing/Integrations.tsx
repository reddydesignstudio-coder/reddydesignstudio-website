import { useEffect, useState } from 'react'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore/lite'
import { getDb } from '../../lib/firebase'
import { useAuth } from '../../context/AuthContext'
import { Badge, Card, FieldWrap, PageTitle, Spinner, errorText, useConfirm, useToast } from '../components/ui'
import { callServer, serverMissing, type BudgetStatus, type IntegrationStatus } from './server'
import { formatDateTime, inr } from './format'
import MetaCard from './ads/MetaCard'
import AssistantSettingsCard from './assistant/SettingsCard'
import CreditsCard from './credits/CreditsCard'

/** Shown when the marketing server is not deployed yet. Mirrors functions/src/config.ts. */
const CATALOGUE: Omit<IntegrationStatus, 'status' | 'account' | 'lastTestedAt' | 'lastError'>[] = [
  { id: 'firebase', label: 'Firebase (database and server)', phase: 2 },
  { id: 'claude', label: 'Claude API', phase: 5 },
  { id: 'metaBusiness', label: 'Meta Business Portfolio', phase: 4 },
  { id: 'facebookAds', label: 'Facebook Ads (Marketing API)', phase: 4 },
  { id: 'instagram', label: 'Instagram professional account', phase: 7 },
  { id: 'whatsapp', label: 'WhatsApp Business Platform', phase: 9 },
  { id: 'imageGeneration', label: 'Image generation (Gemini, Nano Banana)', phase: 6 },
  { id: 'videoGeneration', label: 'Video generation (Kling)', phase: 8 },
  { id: 'voiceover', label: 'Voiceover (Sarvam)', phase: 8 },
  { id: 'googleAnalytics', label: 'Google Analytics 4', phase: 10 },
]

export const BUDGET_FIELDS: { key: string; label: string; help?: string }[] = [
  { key: 'metaAdsMonthlyInr', label: 'Facebook and Instagram ads', help: 'Approved starting budget: ₹2,000 a month. Never raised automatically.' },
  { key: 'claudeMonthlyInr', label: 'Claude API', help: 'Target ₹500 a month.' },
  { key: 'imagesMonthlyInr', label: 'Image generation' },
  { key: 'videoMonthlyInr', label: 'Video generation' },
  { key: 'voiceMonthlyInr', label: 'Voiceover' },
  { key: 'whatsappMonthlyInr', label: 'WhatsApp messages' },
  { key: 'otherMonthlyInr', label: 'Other services' },
]

export const DEFAULT_BUDGETS: Record<string, number> = {
  metaAdsMonthlyInr: 2000, claudeMonthlyInr: 500, imagesMonthlyInr: 400, videoMonthlyInr: 2000,
  voiceMonthlyInr: 100, whatsappMonthlyInr: 200, otherMonthlyInr: 100, alertAtPercent: 80,
}

export async function loadBudgets(): Promise<{ values: Record<string, number>; saved: boolean }> {
  const snap = await getDoc(doc(getDb()!, 'marketingSettings', 'budgets'))
  return { values: { ...DEFAULT_BUDGETS, ...(snap.exists() ? (snap.data() as Record<string, number>) : {}) }, saved: snap.exists() }
}

const TONE = { connected: 'green', error: 'amber', not_connected: 'grey' } as const
const LABEL = { connected: 'Connected', error: 'Test failed', not_connected: 'Not connected' } as const

export default function Integrations() {
  const toast = useToast()
  const confirm = useConfirm()
  const { role, user } = useAuth()
  const [items, setItems] = useState<IntegrationStatus[] | null>(null)
  const [offline, setOffline] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)
  const [budgets, setBudgets] = useState<Record<string, number> | null>(null)
  const [savedOnce, setSavedOnce] = useState(false)
  const [spend, setSpend] = useState<BudgetStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const canTest = role === 'super_admin' || role === 'admin'
  const canEditBudgets = role === 'super_admin'

  const loadStatus = async () => {
    try {
      setItems(await callServer<void, IntegrationStatus[]>('marketingIntegrationStatus'))
      setOffline(false)
    } catch (e) {
      if (!serverMissing(e)) toast(errorText(e), 'error')
      setOffline(true)
      setItems(CATALOGUE.map((c) => ({ ...c, status: 'not_connected', account: null, lastTestedAt: null, lastError: null })))
    }
  }

  useEffect(() => {
    loadStatus()
    loadBudgets().then((b) => { setBudgets(b.values); setSavedOnce(b.saved) }).catch((e) => toast(errorText(e), 'error'))
    if (role !== 'marketing') callServer<void, BudgetStatus>('marketingBudgetStatus').then(setSpend).catch(() => setSpend(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!items || !budgets) return <Spinner />

  const test = async (id: string) => {
    setTesting(id)
    try {
      const r = id === 'claude'
        ? await callServer<void, { ok: boolean; message: string }>('marketingClaudeTest')
        : id === 'imageGeneration'
          ? await callServer<void, { ok: boolean; message: string }>('marketingGeminiTest')
          : id === 'videoGeneration'
            ? await callServer<void, { ok: boolean; message: string }>('marketingKlingTest')
            : id === 'whatsapp'
              ? await callServer<void, { ok: boolean; message: string }>('marketingWaTest')
              : id === 'googleAnalytics'
              ? await callServer<void, { ok: boolean; message: string }>('marketingGa4Test')
            : id === 'voiceover'
              ? await callServer<void, { ok: boolean; message: string }>('marketingSarvamTest')
              : await callServer<{ id: string }, { ok: boolean; message: string }>('marketingTestIntegration', { id })
      toast(r.message, r.ok ? 'ok' : 'error')
      await loadStatus()
    } catch (e) {
      toast(serverMissing(e) ? 'The marketing server is not deployed in this Firebase project yet.' : errorText(e), 'error')
    } finally {
      setTesting(null)
    }
  }

  const saveBudgets = async () => {
    if (!(await confirm({
      title: 'Save the monthly spending limits?',
      body: 'Paid services stop at these limits until the next month. This change is recorded in the audit log.',
      confirmLabel: 'Save limits',
    }))) return
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {}
      for (const f of BUDGET_FIELDS) payload[f.key] = Number(budgets[f.key]) || 0
      payload.alertAtPercent = Math.min(100, Math.max(10, Number(budgets.alertAtPercent) || 80))
      payload.updatedAt = serverTimestamp()
      payload.updatedBy = user!.uid
      await setDoc(doc(getDb()!, 'marketingSettings', 'budgets'), payload)
      setSavedOnce(true)
      toast('Spending limits saved.')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle
        title="Integrations & settings"
        intro="Every outside service the marketing system uses. A service shows as connected only after a real connection test passes."
      />

      {offline && (
        <div role="status" className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          The marketing server (Cloud Functions) is not deployed in this Firebase project yet, so no service can be tested. See docs/MARKETING-SETUP.md.
        </div>
      )}

      <Card title="Connections">
        <ul className="-my-2 divide-y divide-black/[0.06]">
          {items.map((i) => (
            <li key={i.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium">{i.label}</p>
                <p className="text-xs text-stone">
                  {i.status === 'connected' && i.account ? i.account : i.lastError ?? `Set up in Phase ${i.phase}`}
                  {i.lastTestedAt ? ` · last tested ${formatDateTime(i.lastTestedAt)}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge tone={TONE[i.status]}>{LABEL[i.status]}</Badge>
                {canTest && (i.phase <= 2 || ['claude', 'imageGeneration', 'videoGeneration', 'voiceover', 'whatsapp', 'googleAnalytics'].includes(i.id)) && (
                  <button type="button" className="a-btn" disabled={offline || testing === i.id} onClick={() => test(i.id)}>
                    {testing === i.id ? 'Testing…' : 'Test connection'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {role !== 'marketing' && role !== 'viewer' && <MetaCard offline={offline} onTested={loadStatus} />}
      {canTest && <AssistantSettingsCard />}
      {canTest && <CreditsCard />}

      <Card
        title="Monthly spending limits"
        help={
          canEditBudgets
            ? 'In rupees. The server checks these before every paid call and refuses anything over the limit. A warning shows at the alert percentage.'
            : 'In rupees. Only a super admin can change these.'
        }
      >
        {!savedOnce && <p className="text-sm text-amber-800">These are the starting limits. They take effect once a super admin saves them.</p>}
        <div className="grid gap-5 sm:grid-cols-2">
          {BUDGET_FIELDS.map((f) => {
            const s = spend?.providers.find((p) => f.key === `${p.provider}MonthlyInr`)
            return (
              <FieldWrap key={f.key} id={`b-${f.key}`} label={f.label} help={[f.help, s ? `Spent this month: ${inr(s.spentInr)}` : null].filter(Boolean).join(' ')}>
                <input
                  id={`b-${f.key}`}
                  type="number"
                  min={0}
                  step={50}
                  inputMode="numeric"
                  className="a-input"
                  value={budgets[f.key]}
                  disabled={!canEditBudgets}
                  onChange={(e) => setBudgets({ ...budgets, [f.key]: Math.max(0, Number(e.target.value)) })}
                />
              </FieldWrap>
            )
          })}
          <FieldWrap id="b-alert" label="Warn at (% of limit)">
            <input id="b-alert" type="number" min={10} max={100} className="a-input" value={budgets.alertAtPercent} disabled={!canEditBudgets}
              onChange={(e) => setBudgets({ ...budgets, alertAtPercent: Number(e.target.value) })} />
          </FieldWrap>
        </div>
        {canEditBudgets && (
          <button type="button" className="a-btn-primary" disabled={saving} onClick={saveBudgets}>
            {saving ? 'Saving…' : 'Save limits'}
          </button>
        )}
      </Card>
    </>
  )
}
