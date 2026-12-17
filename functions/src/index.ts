// PRDS AI Marketing Manager: server functions.
// Phase 2 (foundation): integration status, a real server connection test, budget status and
// an audit trail of budget changes. Provider integrations are added phase by phase.
import './init.js'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { onDocumentWritten } from 'firebase-functions/firestore'
import { INTEGRATIONS, PROVIDERS, REGION, type Provider } from './config.js'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { loadBudgets, monthKeyIst, spentThisMonth } from './budget.js'


/** Lists every integration with its last tested status. Nothing is "connected" until a test passes. */
export const marketingIntegrationStatus = onCall(async (request) => {
  await requireRole(request, ['super_admin', 'admin', 'marketing'])
  const snap = await getFirestore().collection('marketingIntegrations').get()
  const saved = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))
  return INTEGRATIONS.map((i) => {
    const s = saved[i.id] ?? {}
    return {
      ...i,
      status: s.status ?? 'not_connected',
      account: s.account ?? null,
      lastTestedAt: s.lastTestedAt?.toMillis?.() ?? null,
      lastError: s.lastError ?? null,
    }
  })
})

/** Runs a real connection test. Phase 2 can test only the server itself (Firestore read and write). */
export const marketingTestIntegration = onCall(async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  const id = String((request.data as { id?: unknown })?.id ?? '')
  const known = INTEGRATIONS.find((i) => i.id === id)
  if (!known) throw new HttpsError('invalid-argument', 'Unknown integration.')
  const ref = getFirestore().doc(`marketingIntegrations/${id}`)
  if (id !== 'firebase') {
    await ref.set({ status: 'not_connected', lastError: `Connected in Phase ${known.phase}.`, lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
    return { ok: false, message: `${known.label} is connected in Phase ${known.phase}. It has not been set up yet.` }
  }
  try {
    const probe = getFirestore().doc('marketingIntegrations/_probe')
    const token = `${Date.now()}`
    await probe.set({ token })
    const back = await probe.get()
    await probe.delete()
    if (back.get('token') !== token) throw new Error('Database read did not match the write.')
    await ref.set({ status: 'connected', account: `Project ${process.env.GCLOUD_PROJECT ?? 'unknown'}, region ${REGION}`, lastError: null, lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
    await audit('integration.test', { id, ok: true }, uid)
    return { ok: true, message: 'The server can read and write the database.' }
  } catch (e) {
    const message = (e as Error).message
    await ref.set({ status: 'error', lastError: message, lastTestedAt: FieldValue.serverTimestamp() }, { merge: true })
    await audit('integration.test', { id, ok: false, message }, uid)
    return { ok: false, message }
  }
})

/** Month-to-date spend against each monthly cap, from the cost ledger. */
export const marketingBudgetStatus = onCall(async (request) => {
  await requireRole(request, ['super_admin', 'admin', 'viewer'])
  const month = monthKeyIst()
  const [budgets, spent] = await Promise.all([loadBudgets(), spentThisMonth(month)])
  return {
    month,
    alertAtPercent: budgets.alertAtPercent,
    providers: (Object.keys(PROVIDERS) as Provider[]).map((p) => ({
      provider: p,
      label: PROVIDERS[p].label,
      capInr: Number(budgets[PROVIDERS[p].capField]) || 0,
      spentInr: Math.round(spent[p] * 100) / 100,
    })),
  }
})

/** Every change to the spending limits is written to the audit log, with before and after values. */
export const marketingOnBudgetsWritten = onDocumentWritten('marketingSettings/budgets', async (event) => {
  const before = event.data?.before.exists ? event.data.before.data() : null
  const after = event.data?.after.exists ? event.data.after.data() : null
  await audit('budgets.changed', { before, after }, (after?.updatedBy as string) ?? null)
})

export { marketingLeadFromEnquiry, marketingLeadAttribution, marketingLeadReminders } from './leads.js'
export {
  marketingMetaSaveSettings, marketingMetaTest, marketingMetaSync, marketingMetaGuard, marketingMetaSaveDraft, marketingMetaDuplicate,
  marketingMetaPush, marketingMetaApprove, marketingMetaPause, marketingMetaArchive, marketingMetaUploadImage, marketingMetaUploadVideo, marketingMetaTargeting, marketingMetaLeadForms,
  marketingMetaPreview, marketingMetaLeadsNow, marketingMetaLeadsPoll,
} from './meta.js'
export { marketingAssistantChat, marketingIdeaDecide, marketingLeadQualify, marketingLeadQualifyOnCreate, marketingClaudeTest } from './assistant.js'
export { marketingImageGenerate, marketingImageDecide, marketingGeminiTest } from './images.js'
export { marketingPostApprove, marketingPostUnschedule, marketingPostCaption } from './social.js'
export { marketingReelStoryboard, marketingReelClip, marketingReelClipCheck, marketingReelVoice, marketingReelAssemble, marketingClipMake, marketingClipCheck, marketingReelUseClip, marketingKlingTest, marketingSarvamTest } from './reels.js'
export {
  marketingWaSaveSettings, marketingWaTest, marketingWaSyncTemplates, marketingWaSubmitStarters, marketingWaSend, marketingWaBroadcastPreview,
  marketingWaBroadcastSend, marketingWaBroadcastReturn, marketingWaWebhook, marketingWaLeadWelcome, marketingWaMarkRead,
} from './whatsapp.js'
export {
  marketingAnalytics, marketingGa4SaveSettings, marketingGa4Test, marketingReportGenerate, marketingAutomationStatus, marketingAutomationSave,
} from './analytics.js'

export { marketingPresenterSave, marketingPresenterDelete, marketingTalkStart, marketingTalkCheck } from './presenter.js'
export { marketingCreditsSetBalance, marketingCreditsCheck, marketingCreditsSettings, marketingCreditsTestAlert, marketingSpendPreview } from './credits.js'
export { marketingCreditAlert } from './alerts.js'
export { marketingPlanLoad, marketingPlanSettings, marketingPlanSave, marketingPlanAction, marketingPlanMakeNow, marketingPlanRunNow, marketingPlanAssemble } from './plan.js'
