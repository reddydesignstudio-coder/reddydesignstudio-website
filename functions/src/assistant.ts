// Phase 5: AI marketing assistant (Claude) and AI lead qualification.
// Claude is called only from here, with the API key from Secret Manager. Every call reserves its cost
// against the monthly Claude limit first (budget.ts) and records the real cost afterwards.
import './init.js'
import Anthropic from '@anthropic-ai/sdk'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/https'
import { onDocumentCreated } from 'firebase-functions/firestore'
import { defineSecret } from 'firebase-functions/params'
import { markOut } from './alerts.js'
import { outOfCredit } from './creditsCore.js'
import { requireRole } from './roles.js'
import { audit } from './audit.js'
import { loadBudgets, reserveSpend, settleSpend, spentThisMonth, monthKeyIst } from './budget.js'
import { PROVIDERS, type Provider, type Role } from './config.js'
import { validateSpec } from './metaCore.js'
import { recordRun } from './jobs.js'
import {
  CHAT_MODEL, HOURLY_LIMIT, MAX_ROUNDS, MAX_TURNS, QUALIFY_MODEL, QUALIFY_SCHEMA, QUALIFY_SYSTEM, RESERVE_CHAT_INR, RESERVE_QUALIFY_INR,
  SYSTEM_PROMPT, TOOLS, chatTitle, cleanIdeas, cleanQualification, costInr, filterLeads, istDate, leadForModel, qualifyPrompt,
  redact, specFromAssistant, summarise, type LeadFilter, type LeadRow,
} from './assistantCore.js'

export const claudeKey = defineSecret('ANTHROPIC_API_KEY')
const TEAM: Role[] = ['super_admin', 'admin', 'marketing']
const db = () => getFirestore()
const ms = (v: unknown): number | null => (v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : null)

function client() {
  return new Anthropic({ apiKey: claudeKey.value(), baseURL: process.env.CLAUDE_API_BASE || undefined, maxRetries: 1, timeout: 55_000 })
}

/** One Claude call inside the monthly limit: reserve, call, then record the real cost (or cancel the reservation). */
export async function paidCall(params: Anthropic.MessageCreateParamsNonStreaming, reserveInr: number, who: { uid: string; purpose: string }) {
  let reservation: { id: string }
  try {
    reservation = await reserveSpend('claude', reserveInr, who)
  } catch (e) {
    throw new HttpsError('resource-exhausted', `Claude monthly limit: ${(e as Error).message}`)
  }
  try {
    const res = await client().messages.create(params)
    const cost = costInr(params.model, res.usage)
    await settleSpend(reservation.id, cost)
    return { res, cost }
  } catch (e) {
    await settleSpend(reservation.id, null)
    if (e instanceof Anthropic.AuthenticationError) throw new HttpsError('failed-precondition', 'The Claude API key was refused. A super admin should check it in Secret Manager.')
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError('resource-exhausted', 'Claude is busy right now. Try again in a minute.')
    if (e instanceof Anthropic.APIError && outOfCredit('claude', e.status ?? 0, e.error ?? e.message)) {
      await markOut('claude', 'Claude says the credit balance is too low.')
      throw new HttpsError('resource-exhausted', 'Claude credits are used up. The owner has been emailed; top up in the Claude Console, then try again.')
    }
    if (e instanceof Anthropic.APIError) throw new HttpsError('unavailable', `Claude could not answer (${e.status ?? 'network'}). Try again shortly.`)
    throw e
  }
}

/* ---------------- Data the tools read ---------------- */

async function allLeads(): Promise<(LeadRow & { message: string })[]> {
  const snap = await db().collection('marketingLeads').orderBy('createdAt', 'desc').limit(2000).get()
  return snap.docs.map((d) => {
    const x = d.data()
    return {
      id: d.id, fullName: x.fullName ?? '', status: x.status ?? 'NEW', source: x.source ?? 'website', temperature: x.temperature ?? null,
      services: Array.isArray(x.services) ? x.services : [], projectType: x.projectType ?? '', location: x.location ?? '', budget: x.budget ?? '',
      plotSize: x.plotSize ?? '', constructionArea: x.constructionArea ?? '', startDate: x.startDate ?? '', campaign: x.campaign ?? '',
      createdAt: ms(x.createdAt) ?? 0, lastContactAt: ms(x.lastContactAt), followUpAt: ms(x.followUpAt), assignedName: x.assignedName ?? '',
      message: x.message ?? '',
    }
  })
}

async function budgetStatus() {
  const [b, spent] = await Promise.all([loadBudgets(), spentThisMonth()])
  return {
    month: monthKeyIst(),
    alertAtPercent: b.alertAtPercent,
    services: (Object.keys(PROVIDERS) as Provider[]).map((p) => ({
      service: PROVIDERS[p].label, monthlyLimitInr: Number(b[PROVIDERS[p].capField]) || 0, spentInr: Math.round(spent[p] * 100) / 100,
    })),
  }
}

/* ---------------- Lead qualification ---------------- */

export async function qualifyLead(id: string, by: { uid: string | null; name: string }) {
  const ref = db().doc(`marketingLeads/${id}`)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('not-found', `Lead ${id} was not found.`)
  const x = snap.data()!
  const { res } = await paidCall(
    {
      model: QUALIFY_MODEL,
      max_tokens: 1500,
      system: QUALIFY_SYSTEM,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema: QUALIFY_SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: 'user', content: qualifyPrompt({ ...x, createdAt: ms(x.createdAt) ?? 0 } as Partial<LeadRow> & { message?: string }, Date.now()) }],
    },
    RESERVE_QUALIFY_INR,
    { uid: by.uid ?? 'system', purpose: `qualify ${id}` },
  )
  const text = res.content.find((b) => b.type === 'text')
  let parsed: unknown = null
  try { parsed = text && text.type === 'text' ? JSON.parse(text.text) : null } catch { parsed = null }
  const q = cleanQualification(parsed)
  if (!q) throw new HttpsError('internal', 'The qualification answer could not be read. Nothing was changed.')
  // A person's own rating always wins: the AI only fills an empty temperature.
  const applied = !x.temperature
  const ai = { ...q, model: QUALIFY_MODEL, at: FieldValue.serverTimestamp(), applied }
  const batch = db().batch()
  batch.update(ref, applied ? { ai, temperature: q.temperature } : { ai })
  batch.set(ref.collection('activities').doc(), {
    type: 'ai',
    text: `AI suggests ${q.temperature} (${q.score}/100)${applied ? '' : `; the team's rating ${x.temperature} is kept`}: ${q.reasons.join('; ')}.`.slice(0, 2000),
    by: by.uid ?? 'system', byName: by.name, at: FieldValue.serverTimestamp(),
  })
  await batch.commit()
  return { id, ...q, applied }
}

/** New leads are rated automatically when enabled in Automation settings (on by default) and the Claude limit allows. */
export const marketingLeadQualifyOnCreate = onDocumentCreated({ document: 'marketingLeads/{id}', secrets: [claudeKey] }, async (event) => {
  const settings = await db().doc('marketingSettings/assistant').get()
  if (settings.exists && settings.get('autoQualify') === false) return
  try {
    const q = await qualifyLead(event.params.id, { uid: null, name: 'AI assistant' })
    await recordRun('autoQualify', true, `${event.params.id} rated ${q.temperature}.`)
  } catch (e) {
    await recordRun('autoQualify', false, `${event.params.id} not rated.`, (e as Error).message)
    // Out of budget or Claude unavailable: the lead is untouched and can be rated later from its page.
    console.warn('auto-qualify skipped', event.params.id, (e as Error).message)
  }
})

/** "Ask AI to rate" on a lead page. */
export const marketingLeadQualify = onCall({ secrets: [claudeKey] }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin', 'marketing'])
  const id = String((request.data as { id?: unknown })?.id ?? '')
  if (!/^PRDS-L-\d{4,}$/.test(id)) throw new HttpsError('invalid-argument', 'Unknown lead.')
  const name = (await db().doc(`admins/${uid}`).get()).get('name') ?? 'Team member'
  return qualifyLead(id, { uid, name: `${name} (asked AI)` })
})

/* ---------------- Tools ---------------- */

interface Ctx { uid: string; chatId: string; now: number; leads?: (LeadRow & { message: string })[] }
interface Action { label: string; link?: string }

async function runTool(name: string, input: Record<string, unknown>, ctx: Ctx): Promise<{ result: unknown; action?: Action }> {
  const leads = async () => (ctx.leads ??= await allLeads())
  switch (name) {
    case 'find_leads': {
      const found = filterLeads(await leads(), input as LeadFilter, ctx.now)
      return { result: { count: found.length, leads: found.map(leadForModel) }, action: { label: `Looked at ${found.length} lead${found.length === 1 ? '' : 's'}` } }
    }
    case 'lead_details': {
      const id = String(input.id ?? '')
      const l = (await leads()).find((x) => x.id === id)
      if (!l) return { result: { error: `No lead with id ${id}.` } }
      const acts = await db().collection(`marketingLeads/${id}/activities`).orderBy('at', 'desc').limit(15).get()
      const lead = (await db().doc(`marketingLeads/${id}`).get()).data() ?? {}
      return {
        result: {
          ...leadForModel(l), message: redact(l.message).slice(0, 2000), aiRating: lead.ai ? { temperature: lead.ai.temperature, reasons: lead.ai.reasons } : null,
          history: acts.docs.map((a) => ({ date: istDate(ms(a.get('at'))), type: a.get('type'), text: redact(String(a.get('text') ?? '')).slice(0, 300), by: a.get('byName') })),
        },
        action: { label: `Opened ${id}`, link: `/admin/marketing/leads/${id}` },
      }
    }
    case 'lead_summary': {
      const days = typeof input.days === 'number' && input.days > 0 ? Math.min(366, Math.round(input.days)) : null
      const all = days ? (await leads()).filter((l) => l.createdAt >= ctx.now - days * 86400000) : await leads()
      return { result: { period: days ? `last ${days} days` : 'all time', ...summarise(all, ctx.now) }, action: { label: 'Counted leads' } }
    }
    case 'ads_overview': {
      const [sum, camps] = await Promise.all([db().doc('marketingMetaState/summary').get(), db().collection('marketingCampaigns').get()])
      const s = sum.exists ? sum.data()! : null
      return {
        result: {
          syncedAt: s ? new Date(s.syncedAt).toISOString() : null,
          note: s ? undefined : 'Meta has not been synced yet, so there are no advertising figures.',
          thisMonth: s ? { month: s.month, ...s.monthStats } : null,
          monthlyLimitInr: s?.capInr ?? null, committedInr: s?.committedInr ?? null,
          campaigns: camps.docs.map((c) => {
            const x = c.data()
            return {
              id: c.id, name: x.name, state: x.state, madeOutsideAdminPanel: Boolean(x.external),
              budgetInr: x.spec?.budgetInr ?? x.meta?.budgetInr ?? null,
              start: istDate(x.spec?.startAt ?? x.startAt ?? null), end: istDate(x.spec?.endAt ?? x.endAt ?? null),
              lifetime: x.insights ?? null, stillNeeded: x.problems ?? [],
            }
          }),
        },
        action: { label: 'Checked Facebook & Instagram ads', link: '/admin/marketing/facebook-ads' },
      }
    }
    case 'budget_status':
      return { result: await budgetStatus(), action: { label: 'Checked spending limits' } }
    case 'create_campaign_draft': {
      const { spec, problems } = validateSpec(specFromAssistant(input, ctx.now), ctx.now)
      if (!spec.name) return { result: { error: 'The campaign needs a name.' } }
      const ref = await db().collection('marketingCampaigns').add({
        spec, problems, name: spec.name, state: 'DRAFT', meta: { campaignId: null }, insights: null, external: false, madeBy: 'assistant',
        createdAt: FieldValue.serverTimestamp(), createdBy: ctx.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: ctx.uid,
      })
      await audit('assistant.campaign.draft', { id: ref.id, name: spec.name, budgetInr: spec.budgetInr, chatId: ctx.chatId }, ctx.uid)
      return {
        result: { saved: true, state: 'DRAFT', id: ref.id, stillNeeded: problems, note: 'Not sent to Meta. Nothing will be spent until a super admin approves it.' },
        action: { label: `Saved campaign draft "${spec.name}"`, link: `/admin/marketing/facebook-ads/${ref.id}` },
      }
    }
    case 'save_content_ideas': {
      const ideas = cleanIdeas(input)
      if (!ideas.length) return { result: { error: 'No ideas to save.' } }
      const batch = db().batch()
      for (const i of ideas) {
        batch.set(db().collection('marketingIdeas').doc(), {
          ...i, status: 'suggested', source: 'assistant', chatId: ctx.chatId, createdBy: ctx.uid, createdAt: FieldValue.serverTimestamp(), decidedAt: null, decidedBy: null,
        })
      }
      await batch.commit()
      return { result: { saved: ideas.length, status: 'waiting for approval in the idea library' }, action: { label: `Saved ${ideas.length} idea${ideas.length === 1 ? '' : 's'} for approval`, link: '/admin/marketing/assistant?tab=ideas' } }
    }
    case 'save_report_draft': {
      const title = String(input.title ?? '').slice(0, 150) || 'Marketing report'
      const ref = await db().collection('marketingReports').add({
        title, period: String(input.period ?? '').slice(0, 60), markdown: String(input.markdown ?? '').slice(0, 30000), status: 'draft', source: 'assistant',
        chatId: ctx.chatId, createdBy: ctx.uid, createdAt: FieldValue.serverTimestamp(),
      })
      return { result: { saved: true, id: ref.id }, action: { label: `Saved report "${title}"`, link: `/admin/marketing/assistant?tab=reports&id=${ref.id}` } }
    }
    case 'qualify_lead': {
      const id = String(input.id ?? '')
      if (!/^PRDS-L-\d{4,}$/.test(id)) return { result: { error: 'Unknown lead id.' } }
      const q = await qualifyLead(id, { uid: ctx.uid, name: 'AI assistant' })
      return { result: q, action: { label: `Rated ${id} ${q.temperature}`, link: `/admin/marketing/leads/${id}` } }
    }
    default:
      return { result: { error: `Unknown tool ${name}.` } }
  }
}

/* ---------------- Chat ---------------- */

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const marketingAssistantChat = onCall({ secrets: [claudeKey], timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
  const { uid, role } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { chatId?: unknown; message?: unknown }
  const message = String(d.message ?? '').trim().slice(0, 4000)
  if (!message) throw new HttpsError('invalid-argument', 'Type a message first.')
  const now = Date.now()

  // Rate limit: a fixed number of messages per person per hour.
  const hourRef = db().doc(`marketingAssistantUsage/${uid}-${Math.floor(now / 3600000)}`)
  const used = await db().runTransaction(async (tx) => {
    const s = await tx.get(hourRef)
    const n = (s.exists ? Number(s.get('count')) : 0) + 1
    if (n <= HOURLY_LIMIT) tx.set(hourRef, { uid, count: n, expiresAt: Timestamp.fromMillis(now + 2 * 86400000) })
    return n
  })
  if (used > HOURLY_LIMIT) throw new HttpsError('resource-exhausted', `You have sent ${HOURLY_LIMIT} messages this hour. Please wait a little.`)

  // Load or start the chat. Chats are private to the person who started them.
  let chatId = typeof d.chatId === 'string' && /^[A-Za-z0-9]{10,40}$/.test(d.chatId) ? d.chatId : null
  const chatRef = chatId ? db().doc(`marketingAssistantChats/${chatId}`) : db().collection('marketingAssistantChats').doc()
  chatId = chatRef.id
  const historyRef = db().doc(`marketingAssistantChats/${chatId}/private/history`)
  const [chatSnap, histSnap] = await Promise.all([chatRef.get(), historyRef.get()])
  if (chatSnap.exists && chatSnap.get('uid') !== uid) throw new HttpsError('permission-denied', 'This chat belongs to someone else.')
  const turns = chatSnap.exists ? Number(chatSnap.get('turns')) || 0 : 0
  if (turns >= MAX_TURNS) throw new HttpsError('failed-precondition', 'This chat is full. Start a new chat to keep answers quick and low-cost.')
  const history: Anthropic.MessageParam[] = histSnap.exists ? (histSnap.get('messages') as Anthropic.MessageParam[]) : []

  const admin = (await db().doc(`admins/${uid}`).get()).data() ?? {}
  const ist = new Date(now + 330 * 60000)
  const header = `[${WEEKDAY[ist.getUTCDay()]} ${istDate(now)}, ${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')} India time. Asked by ${admin.name ?? 'a team member'} (${role}).]`
  const messages: Anthropic.MessageParam[] = [...history, { role: 'user', content: `${header}\n\n${message}` }]

  const ctx: Ctx = { uid, chatId, now }
  const actions: Action[] = []
  let cost = 0
  let reply = ''
  let stopped: string | null = null

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const { res, cost: c } = await paidCall(
      {
        model: CHAT_MODEL,
        max_tokens: 8000,
        system: SYSTEM_PROMPT,
        tools: TOOLS as unknown as Anthropic.Tool[],
        tool_choice: round === MAX_ROUNDS ? { type: 'none' } : { type: 'auto' },
        thinking: { type: 'between_tools' },
        output_config: { effort: 'medium' },
        cache_control: { type: 'ephemeral' },
        messages,
      },
      RESERVE_CHAT_INR,
      { uid, purpose: `assistant chat ${chatId}` },
    )
    cost += c
    messages.push({ role: 'assistant', content: res.content as unknown as Anthropic.ContentBlockParam[] })
    reply = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('\n\n').trim() || reply
    if (res.stop_reason === 'refusal') { stopped = 'Claude declined to answer this request.'; break }
    if (res.stop_reason === 'max_tokens') { stopped = 'The answer was cut short because it was very long. Ask for a shorter version or one part at a time.'; break }
    if (res.stop_reason !== 'tool_use') break
    const results: Anthropic.ToolResultBlockParam[] = []
    for (const b of res.content) {
      if (b.type !== 'tool_use') continue
      try {
        const { result, action } = await runTool(b.name, (b.input ?? {}) as Record<string, unknown>, ctx)
        if (action) actions.push(action)
        results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(result) })
      } catch (e) {
        results.push({ type: 'tool_result', tool_use_id: b.id, content: `Error: ${(e as Error).message}`, is_error: true })
      }
    }
    messages.push({ role: 'user', content: results })
  }
  if (!reply) reply = stopped ?? 'I could not finish that. Please try asking in a different way.'
  else if (stopped) reply = `${reply}\n\n_${stopped}_`

  // Keep the transcript append-only (required for Claude's thinking blocks), and the visible messages separately.
  const batch = db().batch()
  batch.set(historyRef, { messages, updatedAt: FieldValue.serverTimestamp() })
  batch.set(chatRef, {
    uid, title: chatSnap.exists ? chatSnap.get('title') : chatTitle(message), turns: turns + 1, costInr: FieldValue.increment(cost),
    updatedAt: FieldValue.serverTimestamp(), ...(chatSnap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
  }, { merge: true })
  const msgs = chatRef.collection('messages')
  batch.set(msgs.doc(), { role: 'user', text: message, at: Timestamp.fromMillis(now) })
  batch.set(msgs.doc(), { role: 'assistant', text: reply, actions, costInr: Math.round(cost * 100) / 100, at: Timestamp.fromMillis(Date.now()) })
  await batch.commit()
  return { chatId, reply, actions, costInr: Math.round(cost * 100) / 100 }
})

/** Approve or reject an idea from the idea library (a person's decision; nothing is published). */
export const marketingIdeaDecide = onCall(async (request) => {
  const { uid } = await requireRole(request, TEAM)
  const d = (request.data ?? {}) as { id?: unknown; decision?: unknown }
  const id = String(d.id ?? '')
  const decision = d.decision === 'approved' || d.decision === 'rejected' || d.decision === 'suggested' ? d.decision : null
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || !decision) throw new HttpsError('invalid-argument', 'Unknown idea or decision.')
  await db().doc(`marketingIdeas/${id}`).update({ status: decision, decidedAt: decision === 'suggested' ? null : FieldValue.serverTimestamp(), decidedBy: decision === 'suggested' ? null : uid })
  return { ok: true }
})

/** Claude connection test for the Integrations page: lists models (free) without spending anything. */
export async function testClaude(): Promise<{ ok: boolean; message: string; account?: string }> {
  try {
    const page = await client().models.list({ limit: 20 })
    const ids = page.data.map((m) => m.id)
    const missing = [CHAT_MODEL, QUALIFY_MODEL].filter((m) => !ids.includes(m))
    if (missing.length) return { ok: false, message: `The key works, but these models are not available to it: ${missing.join(', ')}.` }
    return { ok: true, message: `The key works. ${CHAT_MODEL} and ${QUALIFY_MODEL} are available.`, account: `Models: ${CHAT_MODEL}, ${QUALIFY_MODEL}` }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, message: 'The Claude API key was refused.' }
    return { ok: false, message: `Could not reach Claude: ${(e as Error).message}` }
  }
}

export const marketingClaudeTest = onCall({ secrets: [claudeKey] }, async (request) => {
  const { uid } = await requireRole(request, ['super_admin', 'admin'])
  const r = await testClaude()
  await db().doc('marketingIntegrations/claude').set({
    status: r.ok ? 'connected' : 'error', account: r.ok ? r.account : null, lastError: r.ok ? null : r.message, lastTestedAt: FieldValue.serverTimestamp(),
  }, { merge: true })
  await audit('integration.test', { id: 'claude', ok: r.ok, message: r.message }, uid)
  return { ok: r.ok, message: r.message }
})
