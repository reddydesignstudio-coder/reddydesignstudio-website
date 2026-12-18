import { lazy } from 'react'
import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { canOpen, moduleBySlug } from './modules'
import PlannedModule from './PlannedModule'

const Dashboard = lazy(() => import('./Dashboard'))
const Integrations = lazy(() => import('./Integrations'))
const LeadsPage = lazy(() => import('./leads/LeadsPage'))
const LeadDetail = lazy(() => import('./leads/LeadDetail'))
const AssistantPage = lazy(() => import('./assistant/AssistantPage'))
const AdsPage = lazy(() => import('./ads/AdsPage'))
const CampaignEditor = lazy(() => import('./ads/CampaignEditor'))
const ImageStudio = lazy(() => import('./images/ImageStudio'))
const WhatsAppPage = lazy(() => import('./whatsapp/WhatsAppPage'))
const ReelStudio = lazy(() => import('./video/ReelStudio'))
const AnalyticsPage = lazy(() => import('./analytics/AnalyticsPage'))
const ReportsPage = lazy(() => import('./analytics/ReportsPage'))
const AutomationPage = lazy(() => import('./analytics/AutomationPage'))
const DnaPage = lazy(() => import('./prompt/DnaEditor'))
const PlanPage = lazy(() => import('./plan/PlanPage'))
const SocialPage = lazy(() => import('./social/SocialPage').then((m) => ({ default: m.SocialPage })))
const CalendarPage = lazy(() => import('./social/SocialPage').then((m) => ({ default: m.CalendarPage })))

function ModulePage() {
  const { slug = '' } = useParams()
  const { role } = useAuth()
  const m = moduleBySlug(slug)
  if (!m) return <p>Page not found. <Link className="underline" to="/admin/marketing/dashboard">Back to the marketing dashboard</Link></p>
  if (!canOpen(m, role)) return <p>Your role does not include {m.label}. Ask a super admin if you need it.</p>
  if (m.slug === 'dashboard') return <Dashboard />
  if (m.slug === 'integrations') return <Integrations />
  if (m.slug === 'leads') return <LeadsPage />
  if (m.slug === 'assistant') return <AssistantPage />
  if (m.slug === 'facebook-ads') return <AdsPage />
  if (m.slug === 'instagram-ads') return <AdsPage instagram />
  if (m.slug === 'images') return <ImageStudio />
  if (m.slug === 'dna') return <DnaPage />
  if (m.slug === 'video') return <ReelStudio />
  if (m.slug === 'whatsapp') return <WhatsAppPage />
  if (m.slug === 'plan') return <PlanPage />
  if (m.slug === 'social') return <SocialPage />
  if (m.slug === 'calendar') return <CalendarPage />
  if (m.slug === 'analytics') return <AnalyticsPage />
  if (m.slug === 'reports') return <ReportsPage />
  if (m.slug === 'automation') return <AutomationPage />
  return <PlannedModule module={m} />
}

function LeadGuard() {
  const { role } = useAuth()
  const m = moduleBySlug('leads')!
  if (!canOpen(m, role)) return <p>Your role does not include {m.label}. Ask a super admin if you need it.</p>
  return <LeadDetail />
}

function CampaignGuard() {
  const { role } = useAuth()
  if (role !== 'super_admin' && role !== 'admin' && role !== 'marketing') return <p>Only the marketing team can edit campaigns.</p>
  return <CampaignEditor />
}

/** Everything under /admin/marketing. */
export default function MarketingRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="dashboard" replace />} />
      <Route path=":slug" element={<ModulePage />} />
      <Route path="leads/:id" element={<LeadGuard />} />
      <Route path="facebook-ads/new" element={<CampaignGuard />} />
      <Route path="facebook-ads/:id" element={<CampaignGuard />} />
    </Routes>
  )
}
