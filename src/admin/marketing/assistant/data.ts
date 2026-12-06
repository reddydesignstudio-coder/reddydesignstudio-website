// AI marketing assistant: reads come from Firestore (written only by the server); chatting, rating leads
// and approving ideas go through Cloud Functions, which hold the Claude key and the spending limit.
import { collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore/lite'
import { getDb } from '../../../lib/firebase'
import { callServer } from '../server'

export interface Action { label: string; link?: string }
export interface ChatMessage { id: string; role: 'user' | 'assistant'; text: string; actions?: Action[]; costInr?: number; at: number }
export interface Chat { id: string; title: string; turns: number; costInr: number; updatedAt: number }
export type IdeaKind = 'post' | 'reel' | 'story' | 'image' | 'ad' | 'festival'
export type IdeaStatus = 'suggested' | 'approved' | 'rejected'
export interface Idea {
  id: string; kind: IdeaKind; platforms: string[]; title: string; caption: string; hashtags: string[]; visualBrief: string
  aspectRatio: string; category: string; suggestedDate: string; status: IdeaStatus; createdAt: number
}
export interface Report { id: string; title: string; period: string; markdown: string; status: string; createdAt: number }
export interface Qualification { temperature: 'HOT' | 'WARM' | 'COLD'; score: number; reasons: string[]; askNext: string[]; applied: boolean; at?: number }

function db() {
  const d = getDb()
  if (!d) throw new Error('Firebase is not set up yet.')
  return d
}
const millis = (v: unknown) => (v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis: () => number }).toMillis() : Number(v) || 0)

export async function listChats(uid: string): Promise<Chat[]> {
  const snap = await getDocs(query(collection(db(), 'marketingAssistantChats'), where('uid', '==', uid), limit(100)))
  return snap.docs
    .map((d) => { const x = d.data(); return { id: d.id, title: x.title ?? 'Chat', turns: x.turns ?? 0, costInr: x.costInr ?? 0, updatedAt: millis(x.updatedAt) } })
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function listMessages(chatId: string): Promise<ChatMessage[]> {
  const snap = await getDocs(query(collection(db(), 'marketingAssistantChats', chatId, 'messages'), orderBy('at')))
  return snap.docs.map((d) => { const x = d.data(); return { id: d.id, role: x.role, text: x.text ?? '', actions: x.actions ?? [], costInr: x.costInr, at: millis(x.at) } })
}

export async function listIdeas(): Promise<Idea[]> {
  const snap = await getDocs(query(collection(db(), 'marketingIdeas'), orderBy('createdAt', 'desc'), limit(300)))
  return snap.docs.map((d) => ({ ...(d.data() as Omit<Idea, 'id' | 'createdAt'>), id: d.id, createdAt: millis(d.get('createdAt')) }))
}

export async function listReports(): Promise<Report[]> {
  const snap = await getDocs(query(collection(db(), 'marketingReports'), orderBy('createdAt', 'desc'), limit(100)))
  return snap.docs.map((d) => ({ ...(d.data() as Omit<Report, 'id' | 'createdAt'>), id: d.id, createdAt: millis(d.get('createdAt')) }))
}

export async function getAssistantSettings(): Promise<{ autoQualify: boolean }> {
  const s = await getDoc(doc(db(), 'marketingSettings', 'assistant'))
  return { autoQualify: s.exists() ? s.get('autoQualify') !== false : true }
}
export async function setAutoQualify(on: boolean, uid: string) {
  await setDoc(doc(db(), 'marketingSettings', 'assistant'), { autoQualify: on, updatedAt: serverTimestamp(), updatedBy: uid })
}

export const api = {
  chat: (chatId: string | null, message: string) =>
    callServer<{ chatId?: string; message: string }, { chatId: string; reply: string; actions: Action[]; costInr: number }>('marketingAssistantChat', { chatId: chatId ?? undefined, message }),
  decide: (id: string, decision: IdeaStatus) => callServer('marketingIdeaDecide', { id, decision }),
  qualify: (id: string) => callServer<{ id: string }, Qualification & { id: string }>('marketingLeadQualify', { id }),
  test: () => callServer<void, { ok: boolean; message: string }>('marketingClaudeTest'),
}

/** Starting points, from the brief. Each one sends exactly this text. */
export const SUGGESTIONS: { group: string; tone: string; items: string[] }[] = [
  { group: 'Leads', tone: 'from-sky-500 to-indigo-500', items: ['Show all new leads received today', 'Show leads who have not been contacted', 'Which leads are hot right now, and why?'] },
  { group: 'Ads', tone: 'from-fuchsia-500 to-pink-500', items: ['Analyse our Facebook advertising expenditure', 'Which advertisement is generating the best enquiries?', 'Create a campaign for premium interior design'] },
  { group: 'Content', tone: 'from-amber-500 to-orange-500', items: ['Prepare five Instagram posts for next week', 'Write a 30-second Reel script showcasing a completed villa', 'Plan festival greetings for January (Sankranti, Republic Day)'] },
  { group: 'Plans & reports', tone: 'from-emerald-500 to-teal-600', items: ["Prepare this month's marketing report", 'Create a marketing strategy for December', 'Suggest improvements to our current campaigns'] },
]

export const KIND: Record<IdeaKind, { label: string; cls: string }> = {
  post: { label: 'Post', cls: 'from-sky-500 to-indigo-500' },
  reel: { label: 'Reel', cls: 'from-fuchsia-500 to-pink-500' },
  story: { label: 'Story', cls: 'from-violet-500 to-purple-600' },
  image: { label: 'Image concept', cls: 'from-amber-500 to-orange-500' },
  ad: { label: 'Ad idea', cls: 'from-rose-500 to-red-500' },
  festival: { label: 'Festival greeting', cls: 'from-emerald-500 to-teal-600' },
}
