// Credit alerts: balances and alert history (written by Cloud Functions), the owner's alert settings, and switching
// push notifications on for this browser. Firebase Messaging is loaded only when someone presses the button.
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore/lite'
import { getApp, getDb } from '../../../lib/firebase'
import { callServer } from '../server'

export type CreditId = 'claude' | 'gemini' | 'kling' | 'sarvam' | 'metaAds'
export type Level = 'ok' | 'low' | 'out' | 'unknown'
export interface Credit {
  id: CreditId; level: Level; remaining: number | null; total: number | null; unit: string; summary: string; note: string
  checkedAt: number; reading: { amount: number; at: number } | null
}
export interface AlertRecord { id: string; credit: CreditId; level: Level; test: boolean; subject: string; email: { ok: boolean; error?: string; to?: string }; push: { sent: number; error: string | null }; createdAt: number }
export interface AlertSettings { to: string; from: string; logins: Partial<Record<CreditId, string>> }

/** Display order and how each balance is known (matches functions/src/creditsCore.ts). */
export const CREDIT_INFO: { id: CreditId; label: string; how: 'reading' | 'live' | 'cap'; unit: string; tone: string; topUp: string; buy: string }[] = [
  { id: 'claude', label: 'Claude API', how: 'reading', unit: 'US$', tone: 'from-orange-400 to-amber-600', topUp: 'https://platform.claude.com/settings/billing', buy: 'Buy US$10 of credits. Keep auto-reload off.' },
  { id: 'gemini', label: 'Gemini images', how: 'cap', unit: '₹', tone: 'from-sky-500 to-indigo-600', topUp: 'https://aistudio.google.com/spend', buy: 'Monthly limit; resets on the 1st. Raise it only if needed.' },
  { id: 'kling', label: 'Kling video', how: 'live', unit: 'units', tone: 'from-fuchsia-500 to-pink-600', topUp: 'https://kling.ai/dev/pricing', buy: 'Advanced Trial Package: US$9.80 for 100 units (30 days).' },
  { id: 'sarvam', label: 'Sarvam voiceover', how: 'reading', unit: 'credits', tone: 'from-emerald-500 to-teal-600', topUp: 'https://indus.sarvam.ai/billing', buy: 'Add ₹1,000 of credits (₹1,180 with GST). Never expire.' },
  { id: 'metaAds', label: 'Meta ads (prepaid)', how: 'reading', unit: '₹', tone: 'from-blue-500 to-blue-700', topUp: 'https://business.facebook.com/billing_hub/payment_settings', buy: 'Add ₹2,000 (one month of the ad budget).' },
]

const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : Number(v) || 0)
function db() {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}

export async function listCredits(): Promise<Partial<Record<CreditId, Credit>>> {
  const snap = await getDocs(collection(db(), 'marketingCredits'))
  return Object.fromEntries(snap.docs.map((d) => {
    const x = d.data()
    return [d.id, {
      id: d.id as CreditId, level: (x.level as Level) ?? 'unknown', remaining: typeof x.remaining === 'number' ? x.remaining : null, total: typeof x.total === 'number' ? x.total : null,
      unit: String(x.unit ?? ''), summary: String(x.summary ?? ''), note: String(x.note ?? ''), checkedAt: Number(x.checkedAt) || 0,
      reading: x.reading ? { amount: Number(x.reading.amount) || 0, at: Number(x.reading.at) || 0 } : null,
    }]
  }))
}
export async function listAlerts(): Promise<AlertRecord[]> {
  const snap = await getDocs(query(collection(db(), 'marketingAlerts'), orderBy('createdAt', 'desc'), limit(10)))
  return snap.docs.map((d) => {
    const x = d.data()
    return { id: d.id, credit: x.credit, level: x.level, test: x.test === true, subject: String(x.subject ?? ''), email: x.email ?? { ok: false }, push: x.push ?? { sent: 0, error: null }, createdAt: millis(x.createdAt) }
  })
}
export async function loadAlertSettings(): Promise<AlertSettings> {
  const s = (await getDoc(doc(db(), 'marketingSettings', 'alerts'))).data() ?? {}
  return { to: String(s.to ?? ''), from: String(s.from ?? ''), logins: (s.logins as AlertSettings['logins']) ?? {} }
}

export const api = {
  setBalance: (id: CreditId, amount: number) => callServer<object, { ok: boolean }>('marketingCreditsSetBalance', { id, amount }),
  check: () => callServer<object, { results: Record<string, string> }>('marketingCreditsCheck', {}),
  saveSettings: (s: AlertSettings) => callServer<AlertSettings, { ok: boolean }>('marketingCreditsSettings', s),
  testAlert: () => callServer<object, { emailOk: boolean; emailError: string | null; pushSent: number; pushError: string | null }>('marketingCreditsTestAlert', {}),
}

// ---------- Push notifications on this browser ----------
const VAPID = import.meta.env.VITE_FCM_VAPID_KEY
const KEY = 'prds-push-token-id'
export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const pushConfigured = () => Boolean(VAPID && /^[A-Za-z0-9_-]{60,120}$/.test(VAPID))
export const pushOnHere = () => typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(KEY)) && typeof Notification !== 'undefined' && Notification.permission === 'granted'

async function sha(text: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 40)
}
function device() {
  const ua = navigator.userAgent
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'computer'
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'browser'
  return `${br} on ${os}`
}

/** Asks the browser for permission and registers this device for credit alerts. */
export async function enablePush(uid: string): Promise<void> {
  if (!pushSupported()) throw new Error('This browser cannot show notifications. On iPhone, first add the Admin Panel to the Home Screen (Share → Add to Home Screen) and open it from there.')
  if (!pushConfigured()) throw new Error('Push notifications are not switched on for this site yet.')
  const app = getApp()
  if (!app) throw new Error('Firebase is not set up yet.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications were not allowed. Allow them for this site in the browser settings, then try again.')
  const reg = await navigator.serviceWorker.register('/push-sw.js', { scope: '/admin/' })
  await navigator.serviceWorker.ready
  const m = await import('firebase/messaging')
  // The sender id is the project number, which is part of the web app id ("1:<number>:web:…").
  if (!app.options.messagingSenderId) Object.assign(app.options, { messagingSenderId: String(app.options.appId ?? '').split(':')[1] })
  const token = await m.getToken(m.getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg })
  if (!token) throw new Error('The browser did not give a notification address. Try again.')
  const id = await sha(token)
  await setDoc(doc(db(), 'marketingPushTokens', id), { token, uid, device: device(), createdAt: serverTimestamp() })
  localStorage.setItem(KEY, id)
}
export async function disablePush(): Promise<void> {
  const id = localStorage.getItem(KEY)
  if (id) await deleteDoc(doc(db(), 'marketingPushTokens', id)).catch(() => {})
  localStorage.removeItem(KEY)
  const reg = await navigator.serviceWorker?.getRegistration('/admin/')
  const sub = await reg?.pushManager.getSubscription()
  await sub?.unsubscribe().catch(() => {})
}
