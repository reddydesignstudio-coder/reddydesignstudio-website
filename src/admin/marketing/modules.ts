import type { AdminRole } from '../../context/AuthContext'

/** Status shown on every module, so nothing looks finished before it is. */
export type ModuleStatus = 'available' | 'planned'

export interface MarketingModule {
  slug: string
  label: string
  icon: string
  /** Development phase that delivers the working module (see docs/MARKETING-CHANGELOG.md). */
  phase: number
  status: ModuleStatus
  roles: AdminRole[]
  summary: string
  /** What must be in place before it can work: accounts, keys, approvals. */
  needs: string[]
}

const ALL: AdminRole[] = ['super_admin', 'admin', 'marketing', 'sales', 'viewer']
const TEAM: AdminRole[] = ['super_admin', 'admin', 'marketing']

export const MARKETING_MODULES: MarketingModule[] = [
  { slug: 'dashboard', label: 'Marketing dashboard', icon: 'chart', phase: 2, status: 'available', roles: ALL,
    summary: 'Leads, advertising, social media, creative production and spending in one view. Shows connected data only.', needs: [] },
  { slug: 'assistant', label: 'AI marketing assistant', icon: 'spark', phase: 5, status: 'available', roles: TEAM,
    summary: 'Ask in plain language: create an ad, list today’s leads, prepare a monthly report. Claude drafts and proposes; publishing, spending and bulk messages wait for approval.',
    needs: ['Claude API account with prepaid credits'] },
  { slug: 'facebook-ads', label: 'Facebook ads', icon: 'megaphone', phase: 4, status: 'available', roles: TEAM,
    summary: 'Campaigns, ad sets and ads through the official Meta Marketing API. Everything is created paused; only a super admin can activate it, inside the monthly budget.',
    needs: ['Meta Business Portfolio and ad account with payment method', 'Meta developer app and system user', 'Business verification (if Meta asks)'] },
  { slug: 'instagram-ads', label: 'Instagram ads', icon: 'megaphone', phase: 4, status: 'available', roles: TEAM,
    summary: 'Instagram placements and Instagram lead forms, managed together with Facebook ads.', needs: ['Instagram professional account linked to the Facebook Page'] },
  { slug: 'images', label: 'AI image studio', icon: 'image', phase: 6, status: 'available', roles: TEAM,
    summary: 'Photorealistic architecture, interiors, landscaping and furniture images in 1:1, 4:5, 9:16 and 16:9, with optional PRDS logo and tagline.',
    needs: ['Gemini API key with billing (Nano Banana 2.1)'] },
  { slug: 'dna', label: 'PRDS DNA', icon: 'spark', phase: 6, status: 'available', roles: [...TEAM, 'viewer'],
    summary: 'The studio’s signature look, materials, colours and “never” list. Added to every interior and exterior prompt the builder writes, and kept when the prompt is copied to another AI app.', needs: [] },
  { slug: 'video', label: 'AI reel & video studio', icon: 'video', phase: 8, status: 'available', roles: TEAM,
    summary: 'Script, storyboard, AI video clips, voiceover, subtitles, music and branding, assembled into 1080 × 1920 reels. Cost shown before any paid clip.',
    needs: ['Kling API credits', 'Sarvam voiceover account', 'Licensed royalty-free music'] },
  { slug: 'social', label: 'Social content studio', icon: 'share', phase: 7, status: 'available', roles: TEAM,
    summary: 'Captions (with Claude), hashtags, post drafts and approved publishing to Instagram and Facebook, now or at a scheduled time.', needs: ['Meta app permissions: pages_manage_posts, instagram_basic, instagram_content_publish'] },
  { slug: 'plan', label: 'Content plan', icon: 'calendar', phase: 11, status: 'available', roles: [...TEAM, 'viewer'],
    summary: 'Every planned post, reel and ad at its best time for reaching new people in Hyderabad. Made automatically 2 days ahead (when switched on), then waits for your approval. Next week is added every week.',
    needs: ['The marketing server (Blaze plan) for automatic making and posting'] },
  { slug: 'calendar', label: 'Content calendar', icon: 'calendar', phase: 7, status: 'available', roles: TEAM,
    summary: 'Month view of festivals, studio events and every planned post, with drag-and-drop rescheduling of drafts.', needs: [] },
  { slug: 'leads', label: 'Lead management CRM', icon: 'users', phase: 3, status: 'available', roles: ['super_admin', 'admin', 'marketing', 'sales'],
    summary: 'Every enquiry from the website, Facebook, Instagram, WhatsApp and referrals in one place, with lead IDs, statuses, Kanban, follow-ups and duplicate detection.', needs: [] },
  { slug: 'whatsapp', label: 'WhatsApp manager', icon: 'chat', phase: 9, status: 'available', roles: ['super_admin', 'admin', 'marketing'],
    summary: 'Official WhatsApp Business Platform inbox, approved welcome and follow-up messages, and human handover. No unsolicited bulk messages.',
    needs: ['Phone number registered on the WhatsApp Business Platform', 'Meta-approved display name and message templates'] },
  { slug: 'analytics', label: 'Campaign analytics', icon: 'chart', phase: 10, status: 'available', roles: ALL,
    summary: 'Leads by day and source, funnel, spending, cost per lead, campaign results, content and website visits, from real records, Meta Insights and Google Analytics.', needs: ['Google Analytics 4 property (optional)'] },
  { slug: 'reports', label: 'Marketing reports', icon: 'report', phase: 10, status: 'available', roles: ['super_admin', 'admin', 'marketing', 'viewer'],
    summary: 'Weekly and monthly reports with a Claude summary, problems found and recommendations. Save as PDF or download for Excel.', needs: ['Claude API'] },
  { slug: 'automation', label: 'Automation centre', icon: 'bolt', phase: 10, status: 'available', roles: ['super_admin', 'admin'],
    summary: 'Every automatic job, each switchable on and off (safety jobs always on), with its last run.', needs: [] },
  { slug: 'integrations', label: 'Integrations & settings', icon: 'plug', phase: 2, status: 'available', roles: ['super_admin', 'admin', 'marketing', 'viewer'],
    summary: 'Connection status of every service, real connection tests and monthly spending limits.', needs: [] },
]

export const moduleBySlug = (slug: string) => MARKETING_MODULES.find((m) => m.slug === slug)
export const canOpen = (m: MarketingModule, role: AdminRole | null) => Boolean(role && m.roles.includes(role))
