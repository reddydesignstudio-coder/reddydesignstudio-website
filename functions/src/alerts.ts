// Credit alerts: tells the owner by email (from the studio's Gmail) and phone push notification when a paid service is
// running low or has run out, with where to go, what to buy and which login the account uses. Nothing is bought here.
import './init.js'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { defineSecret } from 'firebase-functions/params'
import { onDocumentWritten } from 'firebase-functions/firestore'
import { logger } from 'firebase-functions'
import { createHash } from 'node:crypto'
import nodemailer from 'nodemailer'
import { CREDITS, describe, shouldAlert, type CreditId, type Level } from './creditsCore.js'

/** A Gmail app password for the sending address (Google Account → Security → App passwords). */
export const gmailAppPassword = defineSecret('GMAIL_APP_PASSWORD')
const db = () => getFirestore()

export interface AlertSettings { to: string; from: string; logins: Partial<Record<CreditId, string>> }
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i

export function cleanAlertSettings(raw: unknown): AlertSettings {
  const s = (raw ?? {}) as Record<string, unknown>
  const mail = (v: unknown) => (typeof v === 'string' && EMAIL.test(v.trim()) ? v.trim() : '')
  const logins: AlertSettings['logins'] = {}
  const l = (s.logins ?? {}) as Record<string, unknown>
  for (const id of Object.keys(CREDITS) as CreditId[]) if (typeof l[id] === 'string' && l[id]) logins[id] = String(l[id]).replace(/\p{Cc}+/gu, ' ').trim().slice(0, 120)
  return { to: mail(s.to), from: mail(s.from), logins }
}

export async function alertSettings(): Promise<AlertSettings> {
  return cleanAlertSettings((await db().doc('marketingSettings/alerts').get()).data())
}

/** What to do for each service, in plain words. Prices were checked on 7 Dec 2026; check the page before paying. */
export function advice(id: CreditId, extra: { adAccountId?: string } = {}): { where: string; buy: string } {
  switch (id) {
    case 'claude': return {
      where: 'Claude Console → Billing (https://platform.claude.com/settings/billing), organisation "Prashanth Reddy Design Studio".',
      buy: 'Buy US$10 of credits (about ₹920 plus GST). Keep auto-reload off. Then enter the new balance in Admin → Integrations → Credits.',
    }
    case 'gemini': return {
      where: 'Google AI Studio → Spend (https://aistudio.google.com/spend), project "PRDS Marketing".',
      buy: 'Nothing to buy: Gemini is billed monthly to your Google billing account. The limit resets on the 1st. To allow more images this month, raise "Image generation" in Admin → Integrations → Monthly limits and the spend cap in AI Studio.',
    }
    case 'kling': return {
      where: 'Kling API → Pricing & Purchase (https://kling.ai/dev/pricing) → Video API → "Advanced (Trial Package)".',
      buy: 'Advanced Trial Package: US$9.80 for 100 units (about 25 five-second clips; valid 30 days, 30% first-buy price allowed 5 times). Do not buy the Flagship or 180-day packs (US$300 and up) without checking first.',
    }
    case 'sarvam': return {
      where: 'Sarvam dashboard (https://indus.sarvam.ai/billing) → "Sarvam API" section → Billing → Add credits.',
      buy: 'Add ₹1,000 of credits (₹1,180 with GST). Credits never expire. Then enter the new balance in Admin → Integrations → Credits.',
    }
    case 'metaAds': return {
      where: `Meta Billing & payments (https://business.facebook.com/billing_hub/payment_settings)${extra.adAccountId ? `, ad account ${extra.adAccountId}` : ''} → Add funds.`,
      buy: 'Add ₹2,000 (one month of the approved ad budget). Then enter the new balance in Admin → Integrations → Credits.',
    }
  }
}

function emailBody(id: CreditId, level: Level, summary: string, login: string, a: { where: string; buy: string }) {
  const head = level === 'out' ? `${CREDITS[id].label} has run out.` : `${CREDITS[id].label} is running low.`
  const lines = [
    head, '', summary, '',
    `Where to go: ${a.where}`,
    `What to buy: ${a.buy}`,
    `Account login: ${login || 'not recorded yet. Add it in Admin → Integrations → Credits.'}`,
    '',
    level === 'out' ? 'Until it is topped up, the features that use it stop with a clear message. Nothing else is affected.' : 'Everything still works. Top up when convenient.',
    '',
    'Sent by the PRDS AI Marketing Manager (Admin → Integrations → Credits). It never buys credits by itself.',
  ]
  return lines.join('\n')
}

async function sendEmail(s: AlertSettings, subject: string, text: string): Promise<string | null> {
  if (!s.to || !s.from) return 'No alert email address saved yet.'
  const pass = gmailAppPassword.value().replace(/\s+/g, '')
  if (!pass) return 'The Gmail app password is not stored yet.'
  const host = process.env.SMTP_TEST_HOST
  const transport = host
    ? nodemailer.createTransport({ host, port: Number(process.env.SMTP_TEST_PORT || 2525), secure: false, auth: { user: s.from, pass }, tls: { rejectUnauthorized: false } })
    : nodemailer.createTransport({ service: 'gmail', auth: { user: s.from, pass } })
  try {
    await transport.sendMail({ from: `PRDS Marketing <${s.from}>`, to: s.to, subject, text })
    return null
  } catch (e) {
    logger.warn('Alert email failed', (e as Error).message)
    return `Email failed: ${(e as Error).message.slice(0, 200)}`
  }
}

/** Phone and computer push, to every Admin Panel that switched notifications on. Broken tokens are removed. */
async function sendPush(title: string, body: string): Promise<{ sent: number; error: string | null }> {
  const snap = await db().collection('marketingPushTokens').limit(50).get()
  const tokens = snap.docs.map((d) => String(d.get('token') ?? '')).filter(Boolean)
  if (!tokens.length) return { sent: 0, error: 'No phone or computer has switched on notifications yet.' }
  if (process.env.PUSH_TEST_MODE === '1') {
    await db().collection('marketingPushTest').add({ title, body, tokens, at: Date.now() })
    return { sent: tokens.length, error: null }
  }
  try {
    const r = await getMessaging().sendEachForMulticast({
      tokens,
      webpush: { notification: { title, body, icon: '/icon-512.png', badge: '/favicon-32.png', tag: 'prds-credits' }, fcmOptions: { link: '/admin/marketing/integrations#credits' } },
      data: { link: '/admin/marketing/integrations#credits' },
    })
    await Promise.all(r.responses.map((x, i) => (!x.success && /registration-token-not-registered|invalid-argument|invalid-registration-token/.test(x.error?.code ?? '')
      ? db().doc(`marketingPushTokens/${tokenId(tokens[i])}`).delete() : null)))
    return { sent: r.successCount, error: r.failureCount ? `${r.failureCount} device(s) did not take it.` : null }
  } catch (e) {
    return { sent: 0, error: `Push failed: ${(e as Error).message.slice(0, 200)}` }
  }
}

export const tokenId = (token: string) => createHash('sha256').update(token).digest('hex').slice(0, 40)

/** Sends one alert by every channel and keeps a record the Admin Panel shows. */
export async function notify(id: CreditId, level: Level, summary: string, extra: { adAccountId?: string } = {}, test = false) {
  const s = await alertSettings()
  const a = advice(id, extra)
  const login = s.logins[id] ?? ''
  const subject = `${test ? '[Test] ' : ''}PRDS: ${CREDITS[id].label} ${level === 'out' ? 'has run out' : 'is running low'}`
  const emailError = await sendEmail(s, subject, emailBody(id, level, summary, login, a))
  const push = await sendPush(subject.replace(/^PRDS: /, ''), `${summary}. ${a.buy.split('. ')[0]}.`)
  await db().collection('marketingAlerts').add({
    kind: 'credits', credit: id, level, test, subject, summary, where: a.where, buy: a.buy, login,
    email: emailError ? { ok: false, error: emailError } : { ok: true, to: s.to },
    push: { sent: push.sent, error: push.error }, createdAt: FieldValue.serverTimestamp(),
  })
  return { emailError, push }
}

/**
 * Saves a balance check. When it got worse (ok → low → out) a pending alert is written on the same document;
 * marketingCreditAlert (below) sends it. That way every function can raise an alert without holding the mail password.
 */
export async function recordCredit(id: CreditId, next: { level: Level; remaining: number | null; total: number | null; note: string }, extra: { adAccountId?: string } = {}) {
  const ref = db().doc(`marketingCredits/${id}`)
  await db().runTransaction(async (tx) => {
    const prev = (await tx.get(ref)).data() ?? {}
    const alerted = prev.alertedLevel as Level | undefined
    const fire = next.level !== 'unknown' && shouldAlert(alerted, next.level)
    const keep: Level = next.level === 'unknown' ? (alerted ?? 'ok') : next.level === 'ok' ? 'ok' : fire ? next.level : (alerted ?? next.level)
    const summary = describe(id, next)
    tx.set(ref, {
      ...next, unit: CREDITS[id].unit, label: CREDITS[id].label, summary, checkedAt: Date.now(), alertedLevel: keep,
      ...(fire ? { pendingAlert: { level: next.level, summary, adAccountId: extra.adAccountId ?? null, at: Date.now() } } : {}),
    }, { merge: true })
  })
}

/** Called right where a provider says "no credit left", so the alert goes out at once instead of at the next hourly check. */
export async function markOut(id: CreditId, message: string) {
  try {
    await db().doc(`marketingCredits/${id}`).set({ outAt: Date.now(), outMessage: message.slice(0, 300) }, { merge: true })
    await recordCredit(id, { level: 'out', remaining: 0, total: null, note: message.slice(0, 300) })
  } catch (e) {
    logger.error('Could not record an out-of-credit alert', (e as Error).message)
  }
}

export const marketingCreditAlert = onDocumentWritten({ document: 'marketingCredits/{id}', secrets: [gmailAppPassword], retry: false }, async (event) => {
  const id = event.params.id as CreditId
  const after = event.data?.after
  const p = after?.get('pendingAlert') as { level: Level; summary: string; adAccountId: string | null; at: number } | undefined
  if (!after || !p || !(id in CREDITS)) return
  // Claim it first so a repeated trigger cannot send twice.
  const claimed = await db().runTransaction(async (tx) => {
    const cur = (await tx.get(after.ref)).get('pendingAlert') as { at?: number } | undefined
    if (!cur || cur.at !== p.at) return false
    tx.update(after.ref, { pendingAlert: FieldValue.delete(), lastAlertAt: Date.now() })
    return true
  })
  if (claimed) await notify(id, p.level, p.summary, { adAccountId: p.adAccountId ?? undefined })
})
