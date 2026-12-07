// Everything the Admin home dashboard reads. Each source loads on its own: if one fails or is not set up yet,
// it comes back as null and the dashboard says "Not connected" for that part instead of showing a number.
import { exists, listAll, listEnquiries } from '../api'
import type { ContactLocation, Enquiry, Project } from '../../lib/types'
import { callServer, type BudgetStatus } from '../marketing/server'
import { loadBudgets } from '../marketing/Integrations'
import { listLeads, type Actor } from '../marketing/leads/data'
import type { Lead } from '../marketing/leads/model'
import { listEvents, listPosts, type CalendarEvent, type SocialPost } from '../marketing/social/data'
import { listClips, listReels, type Reel, type SavedClip } from '../marketing/video/data'
import { listCredits, type Credit, type CreditId } from '../marketing/credits/data'
import { api as analyticsApi, type Ga4 } from '../marketing/analytics/data'
import { getSettings as getWaSettings, listThreads, type Thread } from '../marketing/whatsapp/data'
import { getMetaIds, getSummary, type Summary } from '../marketing/ads/data'
import { listImages, type StudioImage } from '../marketing/images/data'
import { getPlanSettings, listPlan, type PlanItem } from '../marketing/plan/data'

export interface HomeData {
  now: number
  enquiries: Enquiry[] | null
  leads: Lead[] | null
  projects: Project[] | null
  setup: { starterInstalled: boolean; locationsReady: number } | null
  posts: SocialPost[] | null
  events: CalendarEvent[] | null
  reels: Reel[] | null
  clips: SavedClip[] | null
  images: StudioImage[] | null
  credits: Partial<Record<CreditId, Credit>> | null
  budgets: Record<string, number> | null
  /** Spending recorded by the marketing server; null when the server is not deployed or not reachable. */
  spend: BudgetStatus | null
  /** Website visits from Google Analytics (this month); null with a reason when not connected. */
  ga4: Ga4 | null
  ga4Status: string
  ads: Summary | null
  metaLinked: boolean
  whatsapp: { configured: boolean; threads: Thread[] | null }
  /** Content plan items (create and post reminders); null when not readable. */
  plan: PlanItem[] | null
  planAuto: boolean
}

const ok = async <T,>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p
  } catch {
    return null
  }
}

export async function loadHome(actor: Actor | null): Promise<HomeData> {
  const [enquiries, leads, projects, starter, locations, posts, events, reels, clips, images, credits, budgets, spend, analytics, ads, meta, wa, threads, plan, planSettings] = await Promise.all([
    ok(listEnquiries<Enquiry>()),
    actor ? ok(listLeads(actor)) : Promise.resolve(null),
    ok(listAll<Project>('projects')),
    ok(exists('settings', 'site')),
    ok(listAll<ContactLocation>('locations')),
    ok(listPosts()),
    ok(listEvents()),
    ok(listReels()),
    ok(listClips()),
    ok(listImages()),
    ok(listCredits()),
    ok(loadBudgets().then((b) => b.values)),
    ok(callServer<void, BudgetStatus>('marketingBudgetStatus')),
    ok(analyticsApi.analytics('this-month')),
    ok(getSummary()),
    ok(getMetaIds()),
    ok(getWaSettings()),
    ok(listThreads()),
    ok(listPlan()),
    ok(getPlanSettings()),
  ])
  return {
    now: Date.now(),
    enquiries,
    leads,
    projects,
    setup: starter === null ? null : { starterInstalled: starter, locationsReady: (locations ?? []).filter((l) => l.visible && l.address).length },
    posts,
    events,
    reels,
    clips,
    images,
    credits,
    budgets,
    spend,
    ga4: analytics?.ga4 ?? null,
    ga4Status: analytics ? analytics.ga4Status : 'Marketing server not deployed yet',
    ads,
    metaLinked: Boolean(meta?.adAccountId),
    whatsapp: { configured: Boolean(wa?.phoneNumberId), threads },
    plan,
    planAuto: Boolean(planSettings?.autoMake),
  }
}
