// SAMPLE DATA for the design preview of the Admin home dashboard. Every number here is made up so the layout
// can be judged before the real connections are switched on. The real build reads live data and shows
// "Not connected" wherever a source is missing; it never shows these values.
export type SourceId = 'website' | 'facebook' | 'whatsapp' | 'instagram'

export const SOURCES: { id: SourceId; label: string; color: string; dot: string }[] = [
  // Order is fixed (validated for colour-blind separation): sky, indigo, amber, fuchsia.
  { id: 'website', label: 'Website', color: '#0ea5e9', dot: 'bg-sky-500' },
  { id: 'facebook', label: 'Facebook', color: '#6366f1', dot: 'bg-indigo-500' },
  { id: 'whatsapp', label: 'WhatsApp', color: '#d97706', dot: 'bg-amber-600' },
  { id: 'instagram', label: 'Instagram', color: '#c026d3', dot: 'bg-fuchsia-600' },
]

export type Week = { label: string } & Record<SourceId, number>
export const WEEKS: Week[] = [
  { label: '14 Sep', website: 2, facebook: 1, whatsapp: 1, instagram: 0 },
  { label: '21 Sep', website: 1, facebook: 2, whatsapp: 0, instagram: 1 },
  { label: '28 Sep', website: 3, facebook: 1, whatsapp: 1, instagram: 1 },
  { label: '5 Oct', website: 2, facebook: 3, whatsapp: 2, instagram: 1 },
  { label: '12 Oct', website: 1, facebook: 2, whatsapp: 1, instagram: 2 },
  { label: '19 Oct', website: 3, facebook: 4, whatsapp: 1, instagram: 1 },
  { label: '26 Oct', website: 2, facebook: 3, whatsapp: 2, instagram: 2 },
  { label: '2 Nov', website: 4, facebook: 2, whatsapp: 1, instagram: 3 },
  { label: '9 Nov', website: 2, facebook: 5, whatsapp: 2, instagram: 2 },
  { label: '16 Nov', website: 3, facebook: 4, whatsapp: 3, instagram: 2 },
  { label: '23 Nov', website: 5, facebook: 3, whatsapp: 2, instagram: 3 },
  { label: '30 Nov', website: 4, facebook: 6, whatsapp: 3, instagram: 4 },
]

export const KPIS = [
  { id: 'enq', label: 'New enquiries', value: '17', sub: '+4 vs last week', spark: [6, 8, 7, 9, 12, 13, 17], grad: 'from-sky-500 to-indigo-500', icon: 'users', to: '/admin/enquiries' },
  { id: 'active', label: 'Active leads', value: '23', sub: '5 need a call today', spark: [14, 15, 17, 16, 19, 21, 23], grad: 'from-fuchsia-600 to-pink-500', icon: 'star', to: '/admin/marketing/leads' },
  { id: 'visits', label: 'Site visits this week', value: '4', sub: 'Next: Thu 11:00, Kondapur', spark: [1, 2, 2, 3, 2, 3, 4], grad: 'from-amber-500 to-orange-500', icon: 'pin', to: '/admin/marketing/leads' },
  { id: 'won', label: 'Won this month', value: '2', sub: '₹18.4 lakh in proposals open', spark: [0, 1, 0, 1, 1, 2, 2], grad: 'from-emerald-500 to-teal-600', icon: 'trophy', to: '/admin/marketing/leads' },
]

export type TaskKind = 'leads' | 'content' | 'money'
export const TASKS: { id: string; kind: TaskKind; title: string; detail: string; when: string; urgent?: boolean; to: string }[] = [
  { id: 't1', kind: 'leads', title: 'Call Ananya Rao back', detail: '3BHK, Gachibowli · Facebook lead · hot', when: 'Overdue 1 day', urgent: true, to: '/admin/marketing/leads' },
  { id: 't2', kind: 'leads', title: 'Confirm site visit with Vikram S.', detail: 'Villa interiors, Kokapet', when: 'Today 4:00 pm', to: '/admin/marketing/leads' },
  { id: 't3', kind: 'content', title: 'Approve 2 posts for this week', detail: 'Modular kitchen carousel, Christmas greeting', when: 'Due tomorrow', to: '/admin/marketing/social' },
  { id: 't4', kind: 'leads', title: 'Reply to 3 WhatsApp chats', detail: 'Oldest waiting 5 hours', when: 'Today', urgent: true, to: '/admin/marketing/whatsapp' },
  { id: 't5', kind: 'money', title: 'Ad budget 62% used', detail: '₹1,240 of ₹2,000 with 24 days left', when: 'This month', to: '/admin/marketing/facebook-ads' },
  { id: 't6', kind: 'content', title: 'Review reel draft "Living room makeover"', detail: '4 clips ready, voiceover in Telugu', when: 'This week', to: '/admin/marketing/video' },
  { id: 't7', kind: 'money', title: 'Kling video credits not bought yet', detail: 'Needed before the first AI reel', when: 'When ready', to: '/admin/marketing/integrations' },
]

export const STAGES = [
  { id: 'new', label: 'New', n: 6, cls: 'bg-sky-500', soft: 'bg-sky-50 text-sky-900', names: ['Ananya Rao', 'Harish K.', 'Meera Nair', 'Sai Teja', 'Lakshmi P.', 'Rohit Varma'] },
  { id: 'talks', label: 'In talks', n: 7, cls: 'bg-indigo-500', soft: 'bg-indigo-50 text-indigo-900', names: ['Vikram S.', 'Deepa R.', 'Arjun M.', 'Kavya N.', 'Srinivas G.', 'Pooja D.', 'Naveen T.'] },
  { id: 'visit', label: 'Site visit', n: 4, cls: 'bg-amber-500', soft: 'bg-amber-50 text-amber-900', names: ['Ramesh B.', 'Swathi K.', 'Kiran Reddy', 'Anil J.'] },
  { id: 'proposal', label: 'Proposal', n: 4, cls: 'bg-fuchsia-600', soft: 'bg-fuchsia-50 text-fuchsia-900', names: ['Bhavana C.', 'Prakash L.', 'Divya M.', 'Suresh P.'] },
  { id: 'won', label: 'Won', n: 2, cls: 'bg-emerald-600', soft: 'bg-emerald-50 text-emerald-900', names: ['Madhavi & Ravi', 'Ajay Kumar'] },
]

export type EventKind = 'post' | 'visit' | 'festival' | 'call'
export const EVENT_STYLE: Record<EventKind, { label: string; dot: string; chip: string }> = {
  post: { label: 'Post', dot: 'bg-fuchsia-500', chip: 'bg-fuchsia-50 text-fuchsia-900 ring-fuchsia-200' },
  visit: { label: 'Site visit', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-900 ring-amber-200' },
  festival: { label: 'Festival', dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-900 ring-rose-200' },
  call: { label: 'Follow-up', dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-900 ring-sky-200' },
}
export const WEEK_DAYS: { day: string; date: number; today?: boolean; items: { kind: EventKind; text: string; time?: string }[] }[] = [
  { day: 'Mon', date: 7, today: true, items: [{ kind: 'call', text: 'Call Ananya Rao', time: '11:00' }, { kind: 'call', text: 'Follow up Harish K.', time: '15:00' }] },
  { day: 'Tue', date: 8, items: [{ kind: 'post', text: 'Modular kitchen carousel (FB + IG)', time: '19:00' }] },
  { day: 'Wed', date: 9, items: [] },
  { day: 'Thu', date: 10, items: [{ kind: 'visit', text: 'Site visit, Kondapur 3BHK', time: '11:00' }, { kind: 'post', text: 'Reel: Living room makeover', time: '18:30' }] },
  { day: 'Fri', date: 11, items: [{ kind: 'call', text: 'Proposal follow-up, Bhavana C.', time: '12:00' }] },
  { day: 'Sat', date: 12, items: [{ kind: 'visit', text: 'Site visit, Kokapet villa', time: '10:00' }, { kind: 'visit', text: 'Site visit, Manikonda flat', time: '16:00' }] },
  { day: 'Sun', date: 13, items: [{ kind: 'post', text: 'Weekend inspiration post', time: '10:00' }] },
]

export const BUDGET = { adsSpent: 1240, adsCap: 2000, daysLeft: 24 }
export const CREDITS = [
  { name: 'Claude (AI assistant)', left: '$40.00', pct: 100, note: 'Prepaid, auto top-up off', tone: 'ok' as const },
  { name: 'Gemini (AI images)', left: '₹500 cap', pct: 100, note: 'Monthly spend cap', tone: 'ok' as const },
  { name: 'Sarvam (voiceovers)', left: '1,100 credits', pct: 100, note: 'Never expire', tone: 'ok' as const },
  { name: 'Kling (AI video clips)', left: 'Not bought', pct: 0, note: '$9.80 trial after server is live', tone: 'off' as const },
]

export const CONNECTIONS: { name: string; state: 'live' | 'waiting' | 'off'; note: string }[] = [
  { name: 'Website', state: 'live', note: 'Published' },
  { name: 'Lead CRM', state: 'live', note: 'Working' },
  { name: 'Google Analytics', state: 'live', note: 'Tag live' },
  { name: 'Marketing server', state: 'waiting', note: 'Needs Blaze plan' },
  { name: 'Meta ads + posts', state: 'waiting', note: 'Needs server' },
  { name: 'AI tools', state: 'waiting', note: 'Needs server' },
  { name: 'WhatsApp', state: 'off', note: 'Partner not chosen' },
  { name: 'Credit alerts', state: 'waiting', note: 'Needs server' },
]

export const WEBSITE = {
  published: 14, drafts: 3, featured: 5,
  views: [210, 260, 240, 310, 290, 340, 380, 360, 420, 410, 470, 520],
  viewsTotal: '4,210', viewsChange: '+18%',
  topPages: [
    { page: 'Projects', views: 1320 },
    { page: 'Home', views: 1180 },
    { page: 'Services', views: 640 },
    { page: 'Contact', views: 410 },
  ],
}

export const CONTENT = [
  { label: 'Drafts', n: 5, cls: 'from-slate-400 to-slate-500' },
  { label: 'Waiting approval', n: 2, cls: 'from-amber-400 to-orange-500' },
  { label: 'Scheduled', n: 3, cls: 'from-sky-500 to-indigo-500' },
  { label: 'Published (Nov)', n: 11, cls: 'from-emerald-500 to-teal-600' },
]

export const ACTIVITY = [
  { who: 'AI assistant', what: 'rated new lead Ananya Rao as Hot', when: '12 min ago', icon: 'spark', cls: 'bg-violet-100 text-violet-700' },
  { who: 'Website', what: 'new enquiry from Harish K. (2BHK, Kondapur)', when: '1 h ago', icon: 'mail', cls: 'bg-sky-100 text-sky-700' },
  { who: 'You', what: 'moved Kiran Reddy to Site visit', when: '3 h ago', icon: 'users', cls: 'bg-amber-100 text-amber-700' },
  { who: 'Image studio', what: 'saved 4 images to the library', when: 'Yesterday', icon: 'image', cls: 'bg-fuchsia-100 text-fuchsia-700' },
  { who: 'Facebook', what: 'post "Before & after: Jubilee Hills" reached 1,920 people', when: 'Yesterday', icon: 'megaphone', cls: 'bg-indigo-100 text-indigo-700' },
]
