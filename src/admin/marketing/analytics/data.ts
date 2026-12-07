// Phase 10: analytics, reports and the automation centre. Figures are counted on the server from real records;
// this file only calls it, reads saved reports and builds downloads in the browser.
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { callServer } from '../server'

export type PeriodId = 'this-month' | 'last-month' | 'last-3-months' | 'this-year' | 'last-7-days'
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: 'last-7-days', label: 'Last 7 days' }, { id: 'this-month', label: 'This month' }, { id: 'last-month', label: 'Last month' },
  { id: 'last-3-months', label: 'Last 3 months' }, { id: 'this-year', label: 'This year' },
]

export interface Ga4 { sessions: number; users: number; pageViews: number; keyEvents: number; channels: { name: string; value: number }[]; pages: { name: string; value: number }[] }
export interface Analytics {
  period: { id: PeriodId; label: string; from: number; to: number; months: string[] }
  leads: {
    total: number; previous: number; changePct: number | null; bySource: Record<string, number>; funnel: { id: string; label: string; count: number }[]
    won: number; lost: number; winRatePct: number | null; hot: number; daily: { day: string; count: number }[]
  }
  spend: { byProvider: Record<string, number>; totalInr: number; adSpendInr: number; costPerAdLeadInr: number | null; costPerWonLeadInr: number | null }
  campaigns: { name: string; state: string; spendInr: number; impressions: number; clicks: number; leads: number; costPerLeadInr: number | null }[]
  content: { postsPublished: number; facebookPosts: number; instagramPosts: number; reelsMade: number; imagesAdded: number; whatsappConversations: number; greetingsSent: number; greetingPeople: number }
  ga4: Ga4 | null
  ga4Status: string
  metaConnected: boolean
  generatedAt: number
}

export interface Report {
  id: string; title: string; period: string; markdown: string; csv?: string; status: string; source: string; costInr?: number; createdAt: number
}

export interface Job {
  id: string; label: string; locked: boolean; where: string; on: boolean
  run: { lastRunAt?: number; ok?: boolean; summary?: string; error?: string | null } | null
}

const db = () => { const d = getDb(); if (!d) throw new Error('Firebase is not set up yet.'); return d }
const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : Number(v) || 0)

export async function listReports(): Promise<Report[]> {
  const snap = await getDocs(query(collection(db(), 'marketingReports'), orderBy('createdAt', 'desc'), limit(100)))
  return snap.docs.map((d) => {
    const x = d.data()
    return { id: d.id, title: x.title ?? 'Report', period: x.period ?? '', markdown: x.markdown ?? '', csv: x.csv, status: x.status ?? 'draft', source: x.source ?? 'assistant', costInr: x.costInr, createdAt: millis(x.createdAt) }
  })
}

export async function getGa4PropertyId(): Promise<string> {
  const s = await getDoc(doc(db(), 'marketingSettings', 'analytics'))
  return s.exists() ? String(s.get('ga4PropertyId') ?? '') : ''
}

export const api = {
  analytics: (period: PeriodId) => callServer<{ period: PeriodId }, Analytics>('marketingAnalytics', { period }),
  report: (period: PeriodId) => callServer<{ period: PeriodId }, { id: string; title: string; costInr: number }>('marketingReportGenerate', { period }),
  saveGa4: (propertyId: string) => callServer<{ propertyId: string }, { ok: boolean }>('marketingGa4SaveSettings', { propertyId }),
  testGa4: () => callServer<void, { ok: boolean; message: string }>('marketingGa4Test'),
  jobs: () => callServer<void, Job[]>('marketingAutomationStatus'),
  setJob: (id: string, on: boolean) => callServer<{ id: string; on: boolean }, { ok: boolean }>('marketingAutomationSave', { id, on }),
}

export const PROVIDER_LABEL: Record<string, string> = {
  metaAds: 'Meta ads', claude: 'Claude AI', images: 'AI images', video: 'AI video', voice: 'Voiceover', whatsapp: 'WhatsApp', other: 'Other',
}

/** Saves text as a file. CSV gets a byte-order mark so Excel reads ₹ and Telugu names correctly. */
export function download(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([type === 'text/csv' ? '﻿' + text : text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function analyticsCsv(a: Analytics): string {
  const rows: [string, string | number][] = [
    ['Period', a.period.label], ['New leads', a.leads.total], ['Leads in the period before', a.leads.previous],
    ...Object.entries(a.leads.bySource).map(([k, v]) => [`Leads from ${k}`, v] as [string, number]),
    ['Won', a.leads.won], ['Lost', a.leads.lost], ['Rated hot', a.leads.hot],
    ...a.leads.funnel.map((f) => [`Funnel: ${f.label}`, f.count] as [string, number]),
    ...Object.entries(a.spend.byProvider).map(([k, v]) => [`Spent: ${PROVIDER_LABEL[k] ?? k} (INR)`, v] as [string, number]),
    ['Spent total (INR)', a.spend.totalInr], ['Cost per Facebook/Instagram lead (INR)', a.spend.costPerAdLeadInr ?? 'not available'],
    ['Posts published', a.content.postsPublished], ['Reels made', a.content.reelsMade], ['Images added', a.content.imagesAdded],
    ['WhatsApp conversations', a.content.whatsappConversations], ['Festival greetings sent', a.content.greetingsSent],
    ...(a.ga4 ? [['Website visits', a.ga4.sessions], ['Website visitors', a.ga4.users], ['Page views', a.ga4.pageViews]] as [string, number][] : [['Website visits', 'Google Analytics not connected'] as [string, string]]),
    ...a.leads.daily.map((d) => [`Leads on ${d.day}`, d.count] as [string, number]),
  ]
  return rows.map(([k, v]) => `"${k.replace(/"/g, '""')}",${typeof v === 'number' ? v : `"${v.replace(/"/g, '""')}"`}`).join('\n')
}
