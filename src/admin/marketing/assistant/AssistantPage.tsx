// Phase 5: the AI marketing assistant. Chat (Claude reads real data and saves drafts only), the idea
// library (approve or reject what it suggests) and saved reports.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, errorText, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { Glyph, ICON } from '../leads/look'
import Markdown from './Markdown'
import { KIND, SUGGESTIONS, api, listChats, listIdeas, listMessages, listReports, type Chat, type ChatMessage, type Idea, type IdeaStatus, type Report } from './data'
import { CostLine } from '../credits/CostCheck'

type Tab = 'chat' | 'ideas' | 'reports'
const SPARK = 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6'
const SEND = 'M4 12 20 4l-6 16-3-7-7-1Z'
const day = (ms: number) => (ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '')

export default function AssistantPage() {
  const [params, setParams] = useSearchParams()
  const tab = (['chat', 'ideas', 'reports'].includes(params.get('tab') ?? '') ? params.get('tab') : 'chat') as Tab
  const [ideaCount, setIdeaCount] = useState<number | null>(null)
  const setTab = (t: Tab) => setParams(t === 'chat' ? {} : { tab: t })

  useEffect(() => { listIdeas().then((l) => setIdeaCount(l.filter((i) => i.status === 'suggested').length)).catch(() => setIdeaCount(null)) }, [tab])

  return (
    <>
      <PageTitle
        title="AI marketing assistant"
        intro="Ask in plain language. Claude looks at your real leads, ads and budgets, and can save drafts: campaigns, post ideas, Reel scripts and reports. It cannot publish, spend, change budgets or message anyone."
      />
      <div className="mb-5 flex flex-wrap gap-1.5" role="tablist" aria-label="Assistant sections">
        {([['chat', 'Chat'], ['ideas', 'Idea library'], ['reports', 'Reports']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${tab === id ? 'bg-ink text-white shadow' : 'bg-white text-ink ring-1 ring-black/10 hover:ring-black/25'}`}>
            {label}
            {id === 'ideas' && ideaCount ? <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-ink">{ideaCount}</span> : null}
          </button>
        ))}
      </div>
      {tab === 'chat' && <ChatView />}
      {tab === 'ideas' && <IdeasView onChange={setIdeaCount} />}
      {tab === 'reports' && <ReportsView />}
    </>
  )
}

/* ---------------- Chat ---------------- */

function ChatView() {
  const toast = useToast()
  const { user } = useAuth()
  const [chats, setChats] = useState<Chat[] | null>(null)
  const [chatId, setChatId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  const loadChats = useCallback(() => { if (user) listChats(user.uid).then(setChats).catch((e) => { setChats([]); toast(errorText(e), 'error') }) }, [user, toast])
  useEffect(loadChats, [loadChats])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, busy])

  const open = async (id: string | null) => {
    setChatId(id)
    setMessages([])
    if (id) { try { setMessages(await listMessages(id)) } catch (e) { toast(errorText(e), 'error') } }
  }

  const send = async (text: string) => {
    const t = text.trim()
    if (!t || busy) return
    setDraft('')
    setBusy(true)
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: 'user', text: t, at: Date.now() }])
    try {
      const r = await api.chat(chatId, t)
      setOffline(false)
      setMessages((m) => [...m, { id: `reply-${Date.now()}`, role: 'assistant', text: r.reply, actions: r.actions, costInr: r.costInr, at: Date.now() }])
      if (!chatId) setChatId(r.chatId)
      loadChats()
    } catch (e) {
      if (serverMissing(e)) setOffline(true)
      else toast(errorText(e), 'error')
      setMessages((m) => m.slice(0, -1))
      setDraft(t)
    } finally {
      setBusy(false)
    }
  }

  const current = chats?.find((c) => c.id === chatId)
  const full = (current?.turns ?? 0) >= 30

  return (
    <div className="grid gap-5 lg:grid-cols-[17rem_1fr]">
      {/* Chat list */}
      <aside className="order-2 lg:order-1">
        <button type="button" className="a-btn-primary mb-3 w-full justify-center" onClick={() => open(null)}>
          <Glyph d={ICON.plus} className="h-4 w-4" />New chat
        </button>
        <div className="rounded-3xl bg-white p-2 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05]">
          {!chats ? <div className="p-4"><Spinner /></div> : chats.length === 0 ? (
            <p className="px-3 py-4 text-sm text-stone">Your chats appear here. Only you can see them.</p>
          ) : (
            <ul className="max-h-[28rem] space-y-0.5 overflow-y-auto">
              {chats.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => open(c.id)}
                    className={`w-full rounded-2xl px-3 py-2 text-left text-sm transition ${c.id === chatId ? 'bg-indigo-50 text-indigo-900' : 'hover:bg-black/[0.03]'}`}>
                    <span className="block truncate font-medium">{c.title}</span>
                    <span className="text-xs text-stone">{day(c.updatedAt)} · {c.turns} message{c.turns === 1 ? '' : 's'} · ₹{c.costInr.toFixed(2)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-3 px-1 text-xs text-stone">Each answer shows what it cost. Claude stops for the month when the Claude limit in Integrations is reached (₹500 to start).</p>
        <div className="mt-1 px-1"><CostLine area="claude" costInr={0.3} each="each answer" /></div>
      </aside>

      {/* Conversation */}
      <section className="order-1 flex min-h-[32rem] min-w-0 flex-col lg:h-[calc(100vh-15rem)] lg:max-h-[56rem] overflow-hidden rounded-3xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] lg:order-2">
        {offline && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
            The assistant needs the marketing server and a Claude API key. It switches on after the Blaze upgrade (see Integrations).
          </div>
        )}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {messages.length === 0 && !busy ? (
            <Welcome onPick={send} />
          ) : (
            messages.map((m) => <Bubble key={m.id} m={m} />)
          )}
          {busy && (
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow"><Glyph d={SPARK} className="h-4 w-4 animate-spin [animation-duration:3s]" /></span>
              <span className="flex gap-1" aria-label="Claude is working">
                {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-indigo-400" style={{ animationDelay: `${i * 150}ms` }} />)}
              </span>
              <span className="text-sm text-stone">Looking at your data…</span>
            </div>
          )}
          <div ref={end} />
        </div>
        <form className="border-t border-black/[0.06] bg-[#fbfaf8] p-3 sm:p-4" onSubmit={(e) => { e.preventDefault(); send(draft) }}>
          {full ? (
            <p className="text-sm text-stone">This chat is full. <button type="button" className="font-medium text-indigo-700 underline" onClick={() => open(null)}>Start a new chat</button> to keep answers quick and low-cost.</p>
          ) : (
            <div className="flex items-end gap-2">
              <label htmlFor="ai-msg" className="sr-only">Message</label>
              <textarea id="ai-msg" rows={1} maxLength={4000} value={draft} disabled={busy}
                placeholder="Ask anything…"
                className="a-input max-h-40 min-h-[48px] flex-1 resize-none py-3"
                onChange={(e) => { setDraft(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px` }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(draft) } }} />
              <button type="submit" disabled={busy || !draft.trim()} aria-label="Send"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow-md transition hover:-translate-y-px hover:shadow-lg disabled:opacity-40">
                <Glyph d={SEND} className="h-5 w-5" />
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  )
}

function Welcome({ onPick }: { onPick: (t: string) => void }) {
  return (
    <div className="mx-auto max-w-3xl py-2">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-lg sm:p-8">
        <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" aria-hidden="true" />
        <span className="absolute -bottom-12 right-24 h-28 w-28 rounded-full bg-white/10" aria-hidden="true" />
        <p className="relative text-sm text-white/80">Your marketing department, on call</p>
        <p className="relative mt-1 font-display text-2xl sm:text-3xl">What shall we work on?</p>
        <p className="relative mt-2 max-w-xl text-sm text-white/85">Drafts only: anything that publishes, spends or messages clients still needs your approval in the right place.</p>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {SUGGESTIONS.map((g) => (
          <div key={g.group} className="rounded-2xl bg-[#fbfaf8] p-3 ring-1 ring-black/[0.05]">
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone">
              <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${g.tone}`} aria-hidden="true" />{g.group}
            </p>
            <div className="flex flex-col gap-1.5">
              {g.items.map((s) => (
                <button key={s} type="button" onClick={() => onPick(s)}
                  className="rounded-xl bg-white px-3 py-2 text-left text-sm shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.06] transition hover:-translate-y-px hover:shadow-md hover:ring-indigo-200">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Bubble({ m }: { m: ChatMessage }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-line rounded-3xl rounded-br-lg bg-ink px-4 py-2.5 text-sm text-white shadow-sm">{m.text}</p>
      </div>
    )
  }
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow"><Glyph d={SPARK} className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        {m.actions && m.actions.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {m.actions.map((a, i) => {
              const cls = 'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset'
              return a.link ? (
                <Link key={i} to={a.link} className={`${cls} bg-indigo-50 text-indigo-800 ring-indigo-200 hover:bg-indigo-100`}><Glyph d={ICON.arrow} className="h-3 w-3" />{a.label}</Link>
              ) : (
                <span key={i} className={`${cls} bg-neutral-50 text-stone ring-black/10`}><Glyph d={ICON.check} className="h-3 w-3" />{a.label}</span>
              )
            })}
          </div>
        )}
        <div className="rounded-3xl rounded-tl-lg bg-[#f7f5f2] px-4 py-3 text-sm text-ink">
          <Markdown text={m.text} />
        </div>
        {typeof m.costInr === 'number' && <p className="mt-1 pl-2 text-[0.7rem] text-stone">Cost ₹{m.costInr.toFixed(2)}</p>}
      </div>
    </div>
  )
}

/* ---------------- Idea library ---------------- */

function IdeasView({ onChange }: { onChange: (n: number) => void }) {
  const toast = useToast()
  const [ideas, setIdeas] = useState<Idea[] | null>(null)
  const [filter, setFilter] = useState<IdeaStatus>('suggested')
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => { listIdeas().then(setIdeas).catch((e) => { setIdeas([]); toast(errorText(e), 'error') }) }, [toast])
  const counts = useMemo(() => ({
    suggested: ideas?.filter((i) => i.status === 'suggested').length ?? 0,
    approved: ideas?.filter((i) => i.status === 'approved').length ?? 0,
    rejected: ideas?.filter((i) => i.status === 'rejected').length ?? 0,
  }), [ideas])
  useEffect(() => { if (ideas) onChange(counts.suggested) }, [counts.suggested, ideas, onChange])
  if (!ideas) return <Spinner />

  const decide = async (i: Idea, d: IdeaStatus) => {
    setBusy(i.id)
    try {
      await api.decide(i.id, d)
      setIdeas((l) => l!.map((x) => (x.id === i.id ? { ...x, status: d } : x)))
      toast(d === 'approved' ? 'Approved. It will be ready for the content calendar.' : d === 'rejected' ? 'Rejected.' : 'Moved back to suggestions.')
    } catch (e) { toast(serverMissing(e) ? 'Needs the marketing server (after Blaze).' : errorText(e), 'error') } finally { setBusy(null) }
  }
  const copy = (i: Idea) => { navigator.clipboard?.writeText([i.caption, i.hashtags.join(' ')].filter(Boolean).join('\n\n')).then(() => toast('Caption copied.')) }
  const shown = ideas.filter((i) => i.status === filter)

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(['suggested', 'approved', 'rejected'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setFilter(s)}
            className={`rounded-full px-3.5 py-1.5 text-sm transition ${filter === s ? 'bg-ink text-white' : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>
            {s === 'suggested' ? 'Waiting for you' : s === 'approved' ? 'Approved' : 'Rejected'} <span className="opacity-60">{counts[s]}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-black/[0.05]">
          <p className="font-medium">{filter === 'suggested' ? 'No ideas waiting.' : 'Nothing here yet.'}</p>
          <p className="mt-1 text-sm text-stone">Ask the assistant for posts, Reel scripts, image concepts or festival greetings. They land here for your decision.</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((i) => {
            const k = KIND[i.kind] ?? KIND.post
            return (
              <li key={i.id} className="flex min-w-0 flex-col overflow-hidden rounded-3xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05]">
                <div className={`flex items-center justify-between gap-2 bg-gradient-to-r px-4 py-2.5 text-white ${k.cls}`}>
                  <span className="text-sm font-semibold">{k.label}</span>
                  <span className="text-xs text-white/85">{[i.aspectRatio, i.suggestedDate && new Date(i.suggestedDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4 text-sm">
                  <p className="font-semibold">{i.title}</p>
                  <div className="flex flex-wrap gap-1">
                    {i.platforms.map((p) => <span key={p} className="rounded-full bg-neutral-100 px-2 py-0.5 text-[0.7rem] capitalize text-stone">{p}</span>)}
                    {i.category && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[0.7rem] text-amber-800">{i.category}</span>}
                  </div>
                  {i.caption && <p className="whitespace-pre-line text-ink/85">{i.caption}</p>}
                  {i.hashtags.length > 0 && <p className="text-xs text-indigo-700">{i.hashtags.join(' ')}</p>}
                  {i.visualBrief && (
                    <details className="rounded-xl bg-[#f7f5f2] px-3 py-2">
                      <summary className="cursor-pointer text-xs font-medium text-stone">{i.kind === 'reel' ? 'Script & scenes' : 'Visual brief'}</summary>
                      <p className="mt-1 whitespace-pre-line text-xs">{i.visualBrief}</p>
                    </details>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 border-t border-black/[0.05] pt-3">
                    {i.status !== 'approved' && <button type="button" disabled={busy === i.id} onClick={() => decide(i, 'approved')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-3 text-sm font-semibold text-white shadow hover:shadow-md disabled:opacity-50"><Glyph d={ICON.check} className="h-4 w-4" />Approve</button>}
                    {i.status !== 'rejected' && <button type="button" className="a-btn" disabled={busy === i.id} onClick={() => decide(i, 'rejected')}>Reject</button>}
                    {i.status !== 'suggested' && <button type="button" className="a-btn" disabled={busy === i.id} onClick={() => decide(i, 'suggested')}>Undo</button>}
                    {i.caption && <button type="button" className="ml-auto text-sm text-stone hover:text-ink" onClick={() => copy(i)}>Copy caption</button>}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/* ---------------- Reports ---------------- */

function ReportsView() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [reports, setReports] = useState<Report[] | null>(null)
  useEffect(() => { listReports().then(setReports).catch((e) => { setReports([]); toast(errorText(e), 'error') }) }, [toast])
  if (!reports) return <Spinner />
  const open = reports.find((r) => r.id === params.get('id'))
  if (open) {
    const download = () => {
      const url = URL.createObjectURL(new Blob([`# ${open.title}\n\n${open.markdown}`], { type: 'text/markdown' }))
      const a = document.createElement('a'); a.href = url; a.download = `${open.title.replace(/[^\w\- ]+/g, '').trim() || 'report'}.md`; a.click(); URL.revokeObjectURL(url)
    }
    return (
      <article className="rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:p-8">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <button type="button" className="mb-2 text-sm text-stone hover:text-ink" onClick={() => setParams({ tab: 'reports' })}>← All reports</button>
            <h2 className="font-display text-2xl">{open.title}</h2>
            <p className="text-sm text-stone">{[open.period, `Draft by the AI assistant, ${day(open.createdAt)}`].filter(Boolean).join(' · ')}</p>
          </div>
          <button type="button" className="a-btn" onClick={download}>Download (.md)</button>
        </div>
        <Markdown text={open.markdown} className="max-w-3xl text-sm" />
      </article>
    )
  }
  return reports.length === 0 ? (
    <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-black/[0.05]">
      <p className="font-medium">No reports yet.</p>
      <p className="mt-1 text-sm text-stone">Ask: “Prepare this month's marketing report”. Saved reports also appear in Marketing reports, with PDF and Excel downloads.</p>
    </div>
  ) : (
    <ul className="grid gap-3 md:grid-cols-2">
      {reports.map((r) => (
        <li key={r.id}>
          <button type="button" onClick={() => setParams({ tab: 'reports', id: r.id })}
            className="w-full rounded-3xl bg-white p-5 text-left shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">Draft</span>
            <p className="mt-2 font-semibold">{r.title}</p>
            <p className="text-sm text-stone">{[r.period, day(r.createdAt)].filter(Boolean).join(' · ')}</p>
          </button>
        </li>
      ))}
    </ul>
  )
}
