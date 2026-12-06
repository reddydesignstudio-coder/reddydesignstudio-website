// Small pieces shared by the lead list and the lead page.
import { useMemo } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { Badge } from '../../components/ui'
import type { Actor } from './data'
import { leadCode, needsAttention, sourceLabel, statusLabel, type Lead } from './model'

export function useActor(): Actor | null {
  const { user, role } = useAuth()
  return useMemo(() => (user && role ? { uid: user.uid, name: user.displayName || user.email || 'Admin', role } : null), [user, role])
}

const TONE: Record<string, 'green' | 'grey' | 'amber' | 'blue'> = {
  NEW: 'amber',
  CONTACTED: 'blue',
  QUALIFIED: 'blue',
  SITE_VISIT_SCHEDULED: 'blue',
  SITE_VISIT_COMPLETED: 'blue',
  PROPOSAL_SENT: 'blue',
  NEGOTIATION: 'blue',
  WON: 'green',
  LOST: 'grey',
}

export const StatusBadge = ({ status }: { status: string }) => <Badge tone={TONE[status] ?? 'grey'}>{statusLabel(status)}</Badge>

export function AttentionBadge({ lead }: { lead: Lead }) {
  const a = needsAttention(lead)
  if (a === 'overdue') return <Badge tone="amber">Follow-up overdue</Badge>
  if (a === 'today') return <Badge tone="amber">Follow up today</Badge>
  if (a === 'uncontacted') return <Badge tone="amber">Not contacted in 24 h</Badge>
  return null
}

export const shortDate = (ms: number | null | undefined) =>
  ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

/** Value for an <input type="date"> from a timestamp, in local time. */
export function dateInput(ms: number | null): string {
  if (!ms) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 10:00 local time on the chosen day, so "today" and "overdue" behave as people expect. */
export function fromDateInput(v: string): number | null {
  if (!v) return null
  const [y, m, d] = v.split('-').map(Number)
  return new Date(y, m - 1, d, 10, 0, 0).getTime()
}

/** Downloads the leads as a spreadsheet file that opens in Excel (UTF-8 CSV). */
export function downloadLeads(leads: Lead[]) {
  const head = ['Lead ID', 'Name', 'Phone', 'Email', 'Location', 'Services', 'Project type', 'Plot size', 'Construction area', 'Budget',
    'Start date', 'Source', 'Campaign', 'Landing page', 'Status', 'Temperature', 'Assigned to', 'Follow-up', 'Last contact', 'Received', 'Possible duplicate of', 'Message']
  const rows = leads.map((l) => [
    leadCode(l.leadNumber), l.fullName, l.phone, l.email, l.location, (l.services ?? []).join('; '), l.projectType, l.plotSize, l.constructionArea, l.budget,
    l.startDate, sourceLabel(l.source), l.campaign, l.attribution?.landingPage ?? '', statusLabel(l.status), l.temperature ?? '', l.assignedName,
    shortDate(l.followUpAt), shortDate(l.lastContactAt), shortDate(l.createdAt), l.duplicateOf ?? '', l.message,
  ])
  // A leading = + - @ would make Excel treat a cell as a formula; prefix those with an apostrophe.
  const cell = (v: unknown) => {
    const s = String(v ?? '')
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  }
  const csv = [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `prds-leads-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
