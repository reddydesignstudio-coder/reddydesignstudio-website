// Phase 9: WhatsApp manager. Inbox (free replies within 24 hours, templates after), contacts imported from the phone
// with a clear "agreed to WhatsApp" mark, festival greetings that an admin approves after seeing the count and cost,
// and templates and settings. Every send goes through the server, which checks consent, STOP and the monthly limit.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { PageTitle, Spinner, Toggle, errorText, useConfirm, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { Avatar, Glyph, ICON } from '../leads/look'
import { listImages, type StudioImage } from '../images/data'
import { FESTIVALS } from '../social/festivals'
import {
  DEFAULT_ACK, PRICES, TAGS, api, bodyOf, deleteBroadcast, deleteContact, displayPhone, fill, getSettings, listBroadcasts, listContacts, listMessages,
  listOptOuts, listTemplates, listThreads, needsImage, normalisePhone, paramCount, parseCsv, parseVcf, saveBroadcast, saveContacts, windowOpen,
  type Broadcast, type Contact, type ImportRow, type Message, type Template, type Thread, type WaSettings,
} from './data'
import CostCheck from '../credits/CostCheck'

type Tab = 'inbox' | 'contacts' | 'greetings' | 'setup'
const WA = 'M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Zm5-11c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2L9 9Z'
const SEND = 'M4 12 20 4l-6 16-3-7-7-1Z'
const GIFT = 'M4 10h16v10H4zM4 10V7h16v3M12 7v13M12 7c-2-4-6-3-5 0m5 0c2-4 6-3 5 0'
const COG = 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7-3 2-1-1-3-2 .3-1.5-1.5L17 5l-3-1-1 2h-2l-1-2-3 1 .3 2.5L6 9l-2-.3-1 3 2 1v1l-2 1 1 3 2-.3L7.5 19 7 21l3 1 1-2h2l1 2 3-1-.3-2.2L18 17l2 .3 1-3-2-1v-1Z'
const rupees = (n: number) => `₹${n.toFixed(2)}`
const time = (ms: number) => {
  if (!ms) return ''
  const d = new Date(ms)
  return Date.now() - ms < 86400000 ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
const TABS: { id: Tab; label: string; d: string; tone: string }[] = [
  { id: 'inbox', label: 'Inbox', d: WA, tone: 'from-emerald-400 to-teal-600' },
  { id: 'contacts', label: 'Contacts', d: ICON.users, tone: 'from-sky-500 to-indigo-600' },
  { id: 'greetings', label: 'Festival greetings', d: GIFT, tone: 'from-amber-400 to-orange-600' },
  { id: 'setup', label: 'Templates & settings', d: COG, tone: 'from-fuchsia-500 to-pink-600' },
]

export default function WhatsAppPage() {
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get('tab') as Tab) || 'inbox')
  const [templates, setTemplates] = useState<Template[]>([])
  const [offline, setOffline] = useState(false)
  const loadTemplates = useCallback(() => { listTemplates().then(setTemplates).catch(() => setTemplates([])) }, [])
  useEffect(loadTemplates, [loadTemplates])
  return (
    <>
      <PageTitle title="WhatsApp manager" intro="Your official WhatsApp Business number in one place: reply to people who write to you (free within 24 hours), follow up with approved messages, and send festival greetings only to contacts who agreed. Every paid message shows its cost first." />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="tablist" aria-label="WhatsApp sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition ${tab === t.id ? 'bg-ink text-white shadow' : 'bg-white text-ink ring-1 ring-black/10 hover:ring-black/25'}`}>
            <span className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br ${t.tone} p-1.5 text-white`}><Glyph d={t.d} /></span>{t.label}
          </button>
        ))}
      </div>
      {offline && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">The WhatsApp server is not switched on yet. It starts after the Blaze upgrade and the WhatsApp setup in Templates & settings. You can already import contacts and prepare greetings.</p>}
      {tab === 'inbox' && <Inbox templates={templates} onOffline={() => setOffline(true)} />}
      {tab === 'contacts' && <Contacts />}
      {tab === 'greetings' && <Greetings templates={templates} onOffline={() => setOffline(true)} />}
      {tab === 'setup' && <Setup templates={templates} onTemplates={loadTemplates} onOffline={() => setOffline(true)} />}
    </>
  )
}

/* ---------------- Inbox ---------------- */

function Inbox({ templates, onOffline }: { templates: Template[]; onOffline: () => void }) {
  const toast = useToast()
  const [threads, setThreads] = useState<Thread[] | null>(null)
  const [open, setOpen] = useState<Thread | null>(null)
  const [q, setQ] = useState('')
  const [newTo, setNewTo] = useState(false)
  const load = useCallback(() => { listThreads().then(setThreads).catch((e) => { setThreads([]); toast(errorText(e), 'error') }) }, [toast])
  useEffect(load, [load])
  useEffect(() => { const t = setInterval(load, 30_000); return () => clearInterval(t) }, [load])
  const shown = (threads ?? []).filter((t) => !q || `${t.name} ${t.phone} ${t.lastText}`.toLowerCase().includes(q.toLowerCase()))
  const unread = (threads ?? []).reduce((s, t) => s + t.unread, 0)

  if (threads === null) return <Spinner />
  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <aside className={`${open || newTo ? 'hidden lg:block' : ''} rounded-2xl bg-white ring-1 ring-black/5`}>
        <div className="flex items-center gap-2 border-b border-black/5 p-3">
          <input className="a-input" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search conversations" />
          <button type="button" className="a-btn-primary shrink-0" onClick={() => { setOpen(null); setNewTo(true) }} aria-label="New message"><span className="h-4 w-4"><Glyph d={ICON.plus} /></span></button>
        </div>
        {unread > 0 && <p className="bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">{unread} unread message{unread === 1 ? '' : 's'}</p>}
        {shown.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone">No conversations yet. When someone writes to your WhatsApp number, they appear here and become a lead.</p>
        ) : (
          <ul className="max-h-[70vh] divide-y divide-black/5 overflow-y-auto">
            {shown.map((t) => (
              <li key={t.waId}>
                <button type="button" onClick={() => { setNewTo(false); setOpen(t) }} className={`flex w-full gap-3 p-3 text-left hover:bg-neutral-50 ${open?.waId === t.waId ? 'bg-emerald-50/70' : ''}`}>
                  <Avatar name={t.name || t.phone} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium">{t.name || t.phone}</span>
                      {windowOpen(t) && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" title="Free replies open (wrote within 24 hours)" />}
                      <span className="ml-auto shrink-0 text-xs text-stone">{time(t.lastMessageAt)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2 text-sm text-stone">
                      <span className="truncate">{t.lastDirection === 'out' ? 'You: ' : ''}{t.lastText}</span>
                      {t.unread > 0 && <span className="ml-auto rounded-full bg-emerald-600 px-1.5 text-xs font-semibold text-white">{t.unread}</span>}
                      {t.optedOut && <span className="ml-auto rounded-full bg-rose-100 px-1.5 text-xs text-rose-800">STOP</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
      <section className={`${open || newTo ? '' : 'hidden lg:flex'} min-h-[28rem] flex-col rounded-2xl bg-white ring-1 ring-black/5 lg:flex`}>
        {newTo ? <NewMessage templates={templates} onClose={() => setNewTo(false)} onSent={(t) => { setNewTo(false); load(); setOpen(t) }} onOffline={onOffline} />
          : open ? <Chat key={open.waId} thread={open} templates={templates} onBack={() => setOpen(null)} onChange={load} onOffline={onOffline} />
          : <div className="m-auto max-w-sm p-8 text-center text-stone"><span className="mx-auto mb-3 block h-12 w-12 text-emerald-500"><Glyph d={WA} /></span>Choose a conversation, or start a new one with a lead or a contact.</div>}
      </section>
    </div>
  )
}

const TICKS: Record<string, string> = { sent: '✓', delivered: '✓✓', read: '✓✓', failed: '!' }

function Chat({ thread, templates, onBack, onChange, onOffline }: { thread: Thread; templates: Template[]; onBack: () => void; onChange: () => void; onOffline: () => void }) {
  const toast = useToast()
  const [msgs, setMsgs] = useState<Message[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const load = useCallback(() => { listMessages(thread.waId).then(setMsgs).catch(() => setMsgs([])) }, [thread.waId])
  useEffect(() => { load(); if (thread.unread) api.markRead(thread.waId).then(onChange).catch(() => null) }, [load, thread.waId, thread.unread, onChange])
  useEffect(() => { const t = setInterval(load, 15_000); return () => clearInterval(t) }, [load])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs])
  const open = windowOpen(thread)
  const left = thread.lastInboundAt ? Math.max(0, Math.round((thread.lastInboundAt + 86400000 - Date.now()) / 3600000)) : 0

  const reply = async () => {
    if (!text.trim()) return
    setBusy(true)
    try { await api.send({ to: thread.waId, text }); setText(''); load(); onChange() } catch (e) { if (serverMissing(e)) onOffline(); toast(errorText(e), 'error') } finally { setBusy(false) }
  }
  return (
    <>
      <header className="flex items-center gap-3 border-b border-black/5 p-3">
        <button type="button" className="a-btn !px-2 lg:hidden" onClick={onBack} aria-label="Back to conversations">←</button>
        <Avatar name={thread.name || thread.phone} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{thread.name || thread.phone}</p>
          <p className="text-xs text-stone">{thread.phone}{thread.leadId && <> · <Link className="text-clay underline" to={`/admin/marketing/leads/${thread.leadId}`}>Lead {thread.leadId}</Link></>}</p>
        </div>
        <span className={`hidden rounded-full px-2.5 py-1 text-xs sm:inline ${open ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-100 text-neutral-700'}`}>{open ? `Free replies · ${left} h left` : 'Templates only'}</span>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] p-4" style={{ maxHeight: '60vh' }}>
        {msgs === null ? <Spinner /> : msgs.map((m) => (
          <div key={m.id} className={`flex ${m.direction === 'out' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm ${m.direction === 'out' ? 'rounded-br-sm bg-[#d9fdd3]' : 'rounded-bl-sm bg-white'}`}>
              {m.template && <p className="mb-1 text-[0.7rem] font-medium uppercase tracking-wide text-emerald-700">Template · {m.template}{m.costInr ? ` · ${rupees(m.costInr)}` : ''}</p>}
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              <p className={`mt-1 text-right text-[0.65rem] ${m.status === 'read' ? 'text-sky-600' : m.status === 'failed' ? 'text-rose-700' : 'text-neutral-500'}`}>
                {time(m.at)} {m.direction === 'out' && (TICKS[m.status] ?? '')}{m.status === 'failed' && m.error ? ` ${m.error}` : ''}
              </p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <footer className="border-t border-black/5 p-3">
        {thread.optedOut ? <p className="text-sm text-rose-700">This person replied STOP. Nothing can be sent until they write START.</p>
          : open ? (
            <div className="flex gap-2">
              <textarea className="a-input min-h-11 flex-1" rows={2} value={text} placeholder="Write a reply (free)" aria-label="Reply" onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); reply() } }} />
              <button type="button" className="a-btn-primary self-end" disabled={busy || !text.trim()} onClick={reply}><span className="h-4 w-4"><Glyph d={SEND} /></span>Send</button>
            </div>
          ) : <TemplateSender to={thread.waId} name={thread.name} templates={templates} onSent={() => { load(); onChange() }} onOffline={onOffline} />}
      </footer>
    </>
  )
}

/** Picks an approved template, fills it in, shows the cost and asks before sending. */
function TemplateSender({ to, name, templates, onSent, onOffline, marketing = false }: { to: string; name: string; templates: Template[]; onSent: () => void; onOffline: () => void; marketing?: boolean }) {
  const toast = useToast()
  const confirm = useConfirm()
  const usable = templates.filter((t) => t.status === 'APPROVED' && (t.category === 'UTILITY' || (marketing && t.category === 'MARKETING')) && !needsImage(t))
  const [id, setId] = useState(usable[0]?.id ?? '')
  const t = usable.find((x) => x.id === id) ?? null
  const [params, setParams] = useState<string[]>([])
  useEffect(() => { if (t) setParams(Array.from({ length: paramCount(t) }, (_, i) => (i === 0 ? '{name}' : ''))) }, [t])
  const price = t?.category === 'MARKETING' ? PRICES.marketing : PRICES.utility
  if (!usable.length) return <p className="text-sm text-stone">More than 24 hours have passed since this person wrote, so WhatsApp allows only an approved template. None is approved yet: see Templates & settings.</p>
  const go = async () => {
    if (!t) return
    if (!(await confirm({ title: `Send "${t.name}" to ${name || displayPhone(to)}?`, body: `${fill(bodyOf(t), params, name)}\n\nThis costs about ${rupees(price)} from the WhatsApp monthly limit.`, confirmLabel: `Send · ${rupees(price)}`, extra: <CostCheck area="whatsapp" costInr={price} what="one message" /> }))) return
    try { const r = await api.send({ to, template: t.name, language: t.language, params, name }); toast(`Sent. ${r.costInr ? `It used ${rupees(r.costInr)}.` : 'Free.'}`); onSent() } catch (e) { if (serverMissing(e)) onOffline(); toast(errorText(e), 'error') }
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-stone">More than 24 hours since they last wrote: send an approved template (about {rupees(price)}).</p>
      <div className="flex flex-wrap gap-2">
        <select className="a-input !w-auto" value={id} onChange={(e) => setId(e.target.value)} aria-label="Template">
          {usable.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.category.toLowerCase()})</option>)}
        </select>
        {params.map((p, i) => <input key={i} className="a-input !w-40" value={p} placeholder={`Value {{${i + 1}}}`} aria-label={`Value ${i + 1}`} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} />)}
        <button type="button" className="a-btn-primary" onClick={go}>Send · {rupees(price)}</button>
      </div>
      {t && <p className="rounded-lg bg-[#d9fdd3] p-2 text-sm">{fill(bodyOf(t), params, name)}</p>}
    </div>
  )
}

function NewMessage({ templates, onClose, onSent, onOffline }: { templates: Template[]; onClose: () => void; onSent: (t: Thread) => void; onOffline: () => void }) {
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const waId = normalisePhone(phone)
  return (
    <div className="p-5">
      <div className="mb-4 flex items-center justify-between"><h2 className="font-sans text-lg font-semibold">New WhatsApp message</h2><button type="button" className="a-btn" onClick={onClose}>Close</button></div>
      <p className="mb-3 text-sm text-stone">For a lead or a contact who agreed. The first message must be an approved template; when they reply, you can chat freely for 24 hours.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Mobile number<input className="a-input mt-1" value={phone} inputMode="tel" placeholder="98480 12345" onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="text-sm">Name<input className="a-input mt-1" value={name} placeholder="Ravi Kumar" onChange={(e) => setName(e.target.value)} /></label>
      </div>
      {phone && !waId && <p className="mt-2 text-sm text-rose-700">This does not look like a mobile number.</p>}
      {waId && <div className="mt-4"><TemplateSender to={waId} name={name} templates={templates} onOffline={onOffline}
        onSent={() => onSent({ waId, phone: displayPhone(waId), name, leadId: null, lastInboundAt: null, lastMessageAt: Date.now(), lastText: '', lastDirection: 'out', unread: 0, optedOut: false })} /></div>}
    </div>
  )
}

/* ---------------- Contacts ---------------- */

function Contacts() {
  const { user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [outs, setOuts] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')
  const [rows, setRows] = useState<(ImportRow & { pick: boolean; agreed: boolean })[] | null>(null)
  const [importTag, setImportTag] = useState('client')
  const [note, setNote] = useState('Agreed in person or on a call')
  const file = useRef<HTMLInputElement>(null)
  const load = useCallback(() => {
    listContacts().then(setContacts).catch((e) => { setContacts([]); toast(errorText(e), 'error') })
    listOptOuts().then(setOuts).catch(() => null)
  }, [toast])
  useEffect(load, [load])
  const existing = useMemo(() => new Set((contacts ?? []).map((c) => c.waId)), [contacts])

  const read = async (f: File | undefined) => {
    if (!f) return
    const text = await f.text()
    const parsed = /\.csv$/i.test(f.name) ? parseCsv(text) : parseVcf(text)
    if (!parsed.length) { toast('No contacts found. Export contacts from your phone as a .vcf file, or a CSV with name and phone columns.', 'error'); return }
    setRows(parsed.map((r) => ({ ...r, pick: Boolean(r.waId) && !existing.has(r.waId!), agreed: false })))
  }
  const saveImport = async () => {
    if (!rows) return
    const chosen = rows.filter((r) => r.pick && r.waId)
    const agreed = chosen.filter((r) => r.agreed).length
    if (!chosen.length) { toast('Tick at least one contact.', 'error'); return }
    if (agreed && !(await confirm({ title: `Mark ${agreed} as agreed to WhatsApp?`, body: 'Only people who have told you they are happy to get WhatsApp messages from PRDS should be marked. Festival greetings go only to them, and anyone can reply STOP at any time.', confirmLabel: 'Yes, they agreed' }))) return
    const uniq = new Map(chosen.map((r) => [r.waId!, r]))
    try {
      const n = await saveContacts([...uniq.values()].map((r) => ({ waId: r.waId!, name: r.name || displayPhone(r.waId!), tags: [importTag], optIn: r.agreed, optInNote: r.agreed ? note : '', source: 'import' })), user?.uid ?? '', existing)
      toast(`${n} contact${n === 1 ? '' : 's'} saved.`); setRows(null); load()
    } catch (e) { toast(errorText(e), 'error') }
  }
  const toggle = async (c: Contact) => {
    if (!c.optIn && !(await confirm({ title: `Has ${c.name} agreed to WhatsApp messages?`, body: 'Mark only if they told you they are happy to receive messages from PRDS.', confirmLabel: 'Yes, they agreed' }))) return
    try { await saveContacts([{ ...c, optIn: !c.optIn, optInNote: c.optIn ? '' : note }], user?.uid ?? '', existing); load() } catch (e) { toast(errorText(e), 'error') }
  }
  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const waId = normalisePhone(String(f.get('phone')))
    if (!waId) { toast('This does not look like a mobile number.', 'error'); return }
    const agreed = f.get('agreed') === 'on'
    try { await saveContacts([{ waId, name: String(f.get('name') || displayPhone(waId)), tags: [String(f.get('tag') || 'client')], optIn: agreed, optInNote: agreed ? String(f.get('note') || note) : '', source: 'manual' }], user?.uid ?? '', existing); e.currentTarget.reset(); load(); toast('Contact saved.') } catch (err) { toast(errorText(err), 'error') }
  }
  if (contacts === null) return <Spinner />
  const tags = [...new Set(contacts.flatMap((c) => c.tags))]
  const shown = contacts.filter((c) => (!tag || c.tags.includes(tag)) && (!q || `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase())))
  const agreedCount = contacts.filter((c) => c.optIn && !outs.has(c.waId)).length

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {[{ n: contacts.length, l: 'Contacts', c: 'from-sky-500 to-indigo-600' }, { n: agreedCount, l: 'Agreed to WhatsApp', c: 'from-emerald-400 to-teal-600' }, { n: outs.size, l: 'Replied STOP', c: 'from-rose-400 to-red-500' }].map((s) => (
          <div key={s.l} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/5">
            <span className={`h-10 w-2 rounded-full bg-gradient-to-b ${s.c}`} /><span><span className="block text-2xl font-semibold">{s.n}</span><span className="text-sm text-stone">{s.l}</span></span>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white p-5 ring-1 ring-black/5">
        <h2 className="font-sans text-lg font-semibold">Bring in contacts from your phone</h2>
        <p className="mt-1 text-sm text-stone">On iPhone: Contacts → select → Share → save the .vcf file. On Android: Contacts → Export → .vcf. A CSV with name and phone columns also works. Nothing is sent when you import.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="a-btn-primary" onClick={() => file.current?.click()}>Choose .vcf or .csv file</button>
          <input ref={file} type="file" accept=".vcf,.csv,text/vcard,text/csv" className="hidden" onChange={(e) => { read(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        <form onSubmit={add} className="mt-4 grid gap-2 border-t border-black/5 pt-4 sm:grid-cols-[1fr_1fr_auto_auto_auto] sm:items-end">
          <label className="text-sm">Name<input name="name" className="a-input mt-1" placeholder="Ravi Kumar" /></label>
          <label className="text-sm">Mobile<input name="phone" className="a-input mt-1" inputMode="tel" placeholder="98480 12345" required /></label>
          <label className="text-sm">Group<select name="tag" className="a-input mt-1">{TAGS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="flex items-center gap-2 pb-2 text-sm"><input name="agreed" type="checkbox" />Agreed to WhatsApp</label>
          <button type="submit" className="a-btn">Add contact</button>
        </form>
      </div>
      <div className="rounded-2xl bg-white ring-1 ring-black/5">
        <div className="flex flex-wrap items-center gap-2 border-b border-black/5 p-3">
          <input className="a-input sm:!w-64" placeholder="Search contacts" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search contacts" />
          {['', ...tags].map((t) => <button key={t || 'all'} type="button" onClick={() => setTag(t)} className={`rounded-full px-3 py-1 text-sm ${tag === t ? 'bg-ink text-white' : 'bg-neutral-100'}`}>{t || 'All'}</button>)}
        </div>
        {shown.length === 0 ? <p className="p-6 text-center text-sm text-stone">No contacts yet. Import them from your phone above.</p> : (
          <ul className="grid gap-px bg-black/5 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((c) => {
              const stopped = outs.has(c.waId)
              return (
                <li key={c.waId} className="flex items-center gap-3 bg-white p-3">
                  <Avatar name={c.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-xs text-stone">{c.phone} · {c.tags.join(', ')}</p>
                  </div>
                  {stopped ? <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-800" title="Replied STOP">Stopped</span>
                    : <button type="button" onClick={() => toggle(c)} title={c.optInNote || 'Not asked yet'} className={`rounded-full px-2 py-0.5 text-xs ${c.optIn ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-100 text-neutral-700'}`}>{c.optIn ? '✓ Agreed' : 'Not agreed'}</button>}
                  <button type="button" className="text-neutral-400 hover:text-rose-700" aria-label={`Delete ${c.name}`} onClick={async () => { if (await confirm({ title: `Delete ${c.name}?`, confirmLabel: 'Delete', danger: true })) { await deleteContact(c.waId); load() } }}>✕</button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {rows && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Import contacts">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="border-b border-black/5 p-5">
              <h2 className="font-sans text-lg font-semibold">Import {rows.length} numbers</h2>
              <p className="mt-1 text-sm text-stone">Tick who to keep. Mark <b>Agreed</b> only for people who said they are happy to get WhatsApp messages from PRDS; greetings go only to them.</p>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="text-sm">Group<select className="a-input mt-1 !w-auto" value={importTag} onChange={(e) => setImportTag(e.target.value)}>{TAGS.map((t) => <option key={t}>{t}</option>)}</select></label>
                <label className="min-w-0 flex-1 text-sm">How they agreed<input className="a-input mt-1" value={note} onChange={(e) => setNote(e.target.value)} /></label>
                <button type="button" className="a-btn" onClick={() => setRows(rows.map((r) => ({ ...r, agreed: r.pick })))}>Mark all ticked as agreed</button>
              </div>
            </div>
            <ul className="flex-1 divide-y divide-black/5 overflow-y-auto">
              {rows.map((r, i) => (
                <li key={i} className={`flex flex-wrap items-center gap-3 px-5 py-2 ${!r.waId ? 'opacity-50' : ''}`}>
                  <input type="checkbox" checked={r.pick} disabled={!r.waId} aria-label={`Keep ${r.name}`} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, pick: e.target.checked } : x)))} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.name || 'No name'}</span><span className="text-xs text-stone">{r.waId ? displayPhone(r.waId) : `${r.raw} (not a mobile number)`}{r.waId && existing.has(r.waId) ? ' · already saved' : ''}</span></span>
                  <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={r.agreed} disabled={!r.pick} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, agreed: e.target.checked } : x)))} />Agreed</label>
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 border-t border-black/5 p-4">
              <button type="button" className="a-btn" onClick={() => setRows(null)}>Cancel</button>
              <button type="button" className="a-btn-primary" onClick={saveImport}>Save {rows.filter((r) => r.pick && r.waId).length} contacts</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------------- Festival greetings ---------------- */

const BSTATUS: Record<Broadcast['status'], { l: string; c: string }> = {
  draft: { l: 'Draft', c: 'bg-neutral-100 text-neutral-700' }, review: { l: 'Waiting for approval', c: 'bg-amber-100 text-amber-800' },
  sending: { l: 'Sending…', c: 'bg-sky-100 text-sky-800' }, sent: { l: 'Sent', c: 'bg-emerald-100 text-emerald-800' }, failed: { l: 'Failed', c: 'bg-rose-100 text-rose-800' },
}

function Greetings({ templates, onOffline }: { templates: Template[]; onOffline: () => void }) {
  const toast = useToast()
  const [list, setList] = useState<Broadcast[] | null>(null)
  const [edit, setEdit] = useState<Partial<Broadcast> | null>(null)
  const load = useCallback(() => { listBroadcasts().then(setList).catch((e) => { setList([]); toast(errorText(e), 'error') }) }, [toast])
  useEffect(load, [load])
  const today = new Date().toISOString().slice(0, 10)
  const soon = FESTIVALS.filter((f) => f.date >= today).slice(0, 6)
  if (list === null) return <Spinner />
  if (edit) return <GreetingEditor initial={edit} templates={templates} onClose={() => { setEdit(null); load() }} onOffline={onOffline} />
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-rose-50 p-5 ring-1 ring-amber-100">
        <h2 className="font-sans text-lg font-semibold">Coming up</h2>
        <p className="text-sm text-stone">Prepare a greeting a few days early. It goes only to contacts who agreed, after an admin approves it.</p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {soon.map((f) => (
            <li key={f.date + f.name} className="flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-black/5">
              <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 text-white">
                <span className="text-lg font-semibold leading-none">{Number(f.date.slice(8))}</span><span className="text-[0.6rem] uppercase">{new Date(f.date).toLocaleDateString('en-IN', { month: 'short' })}</span>
              </span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.name}</span>{f.shifts && <span className="text-xs text-stone">date may shift</span>}</span>
              <button type="button" className="a-btn !py-1" onClick={() => setEdit({ title: `${f.name} ${f.date.slice(0, 4)}`, festival: f.name, params: ['{name}', f.name], tags: ['client'] })}>Prepare</button>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl bg-white ring-1 ring-black/5">
        <div className="flex items-center justify-between border-b border-black/5 p-4"><h2 className="font-sans text-lg font-semibold">Greetings</h2><button type="button" className="a-btn-primary" onClick={() => setEdit({ params: ['{name}', ''], tags: ['client'] })}>New greeting</button></div>
        {list.length === 0 ? <p className="p-6 text-center text-sm text-stone">No greetings yet.</p> : (
          <ul className="divide-y divide-black/5">
            {list.map((b) => (
              <li key={b.id}>
                <button type="button" className="flex w-full flex-wrap items-center gap-3 p-4 text-left hover:bg-neutral-50" onClick={() => setEdit(b)}>
                  {b.headerImageUrl ? <img src={b.headerImageUrl} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-amber-100 p-3 text-amber-700"><Glyph d={GIFT} /></span>}
                  <span className="min-w-0 flex-1"><span className="block font-medium">{b.title}</span><span className="text-xs text-stone">{b.tags.join(', ') || 'all groups'}{b.status === 'sent' ? ` · sent to ${b.sentCount} · ${rupees(b.costInr ?? 0)}` : ''}</span></span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs ${BSTATUS[b.status].c}`}>{BSTATUS[b.status].l}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function GreetingEditor({ initial, templates, onClose, onOffline }: { initial: Partial<Broadcast>; templates: Template[]; onClose: () => void; onOffline: () => void }) {
  const { user, role } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const admin = role === 'super_admin' || role === 'admin'
  const usable = templates.filter((t) => t.status === 'APPROVED' && t.category === 'MARKETING')
  const [b, setB] = useState({
    title: initial.title ?? '', festival: initial.festival ?? '', template: initial.template ?? usable[0]?.name ?? 'prds_festival_greeting', language: initial.language ?? usable[0]?.language ?? 'en',
    params: initial.params ?? ['{name}', ''], headerImageUrl: initial.headerImageUrl ?? '', tags: initial.tags ?? ['client'],
  })
  const [id, setId] = useState(initial.id ?? null)
  const [status, setStatus] = useState<Broadcast['status']>(initial.status ?? 'draft')
  const [images, setImages] = useState<StudioImage[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => { listImages().then((l) => setImages(l.filter((i) => i.status === 'saved' && i.url))).catch(() => null) }, [])
  const t = usable.find((x) => x.name === b.template && x.language === b.language) ?? templates.find((x) => x.name === b.template) ?? null
  const locked = status !== 'draft' && status !== 'review'
  const set = (p: Partial<typeof b>) => setB((x) => ({ ...x, ...p }))

  const save = async (next: 'draft' | 'review') => {
    if (!b.title.trim()) { toast('Give the greeting a title.', 'error'); return null }
    try { const nid = await saveBroadcast(id, { ...b, status: next }, user?.uid ?? ''); setId(nid); setStatus(next); toast(next === 'review' ? 'Sent for approval.' : 'Saved.'); return nid } catch (e) { toast(errorText(e), 'error'); return null }
  }
  const send = async () => {
    const nid = id ?? (await save('review'))
    if (!nid) return
    setBusy(true)
    try {
      const p = await api.preview(nid)
      if (p.overLimit) { toast(`${p.count} people is more than ${p.max} in one greeting. Choose fewer groups.`, 'error'); return }
      if (!(await confirm({ title: `Send to ${p.count} people now?`, body: `"${b.title}" goes to ${p.count} contacts who agreed (for example ${p.sample.join(', ')}). It costs about ${rupees(p.estimateInr)} (${rupees(p.priceInr)} each) from the WhatsApp monthly limit. This cannot be undone.`, confirmLabel: `Send · ${rupees(p.estimateInr)}`, extra: <CostCheck area="whatsapp" costInr={p.estimateInr} what={`${p.count} messages`} /> }))) return
      const r = await api.sendBroadcast(nid, p.count, p.estimateInr)
      toast(`Sent to ${r.sent}${r.failed ? `, ${r.failed} failed` : ''}. It used ${rupees(r.costInr)}.`)
      onClose()
    } catch (e) { if (serverMissing(e)) onOffline(); toast(errorText(e), 'error') } finally { setBusy(false) }
  }
  const preview = t ? fill(bodyOf(t), b.params, 'Ravi Kumar') : 'Dear Ravi, warm wishes to you and your family on ' + (b.params[1] || 'the festival') + ' from all of us at Prashanth Reddy Design Studio.'

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-black/5">
        <div className="flex items-center gap-2"><button type="button" className="a-btn" onClick={onClose}>← Greetings</button><span className={`rounded-full px-2.5 py-0.5 text-xs ${BSTATUS[status].c}`}>{BSTATUS[status].l}</span></div>
        <label className="block text-sm">Title<input className="a-input mt-1" value={b.title} disabled={locked} onChange={(e) => set({ title: e.target.value })} placeholder="Sankranti 2027" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Template<select className="a-input mt-1" value={`${b.template}__${b.language}`} disabled={locked} onChange={(e) => { const [n, l] = e.target.value.split('__'); set({ template: n, language: l }) }}>
            {usable.length ? usable.map((x) => <option key={x.id} value={`${x.name}__${x.language}`}>{x.name}</option>) : <option value={`${b.template}__${b.language}`}>{b.template} (not approved yet)</option>}
          </select></label>
          <label className="text-sm">Festival name in the message<input className="a-input mt-1" value={b.params[1] ?? ''} disabled={locked} onChange={(e) => set({ params: [b.params[0] ?? '{name}', e.target.value, ...b.params.slice(2)], festival: e.target.value })} /></label>
        </div>
        <div>
          <p className="text-sm">Send to groups</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {TAGS.map((g) => <button key={g} type="button" disabled={locked} onClick={() => set({ tags: b.tags.includes(g) ? b.tags.filter((x) => x !== g) : [...b.tags, g] })}
              className={`rounded-full px-3 py-1 text-sm ${b.tags.includes(g) ? 'bg-emerald-600 text-white' : 'bg-neutral-100'}`}>{b.tags.includes(g) ? '✓ ' : ''}{g}</button>)}
          </div>
          <p className="mt-1 text-xs text-stone">Only contacts in these groups who agreed to WhatsApp, and never anyone who replied STOP.</p>
        </div>
        <div>
          <p className="text-sm">Image (from the image library)</p>
          <ul className="mt-1 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
            {images.map((i) => (
              <li key={i.id}><button type="button" disabled={locked} onClick={() => set({ headerImageUrl: i.url! })} className={`block w-full overflow-hidden rounded-lg ring-2 ${b.headerImageUrl === i.url ? 'ring-emerald-500' : 'ring-transparent'}`}>
                <img src={i.url!} alt={i.idea} className="aspect-square w-full object-cover" /></button></li>
            ))}
            {images.length === 0 && <li className="col-span-full text-sm text-stone">Make or upload a festival image in the AI image studio first.</li>}
          </ul>
        </div>
        {!locked && (
          <div className="flex flex-wrap gap-2 border-t border-black/5 pt-4">
            <button type="button" className="a-btn" onClick={() => save('draft')}>Save draft</button>
            {status === 'draft' && <button type="button" className="a-btn" onClick={() => save('review')}>Send for approval</button>}
            {admin && <button type="button" className="a-btn-primary" disabled={busy || !b.headerImageUrl} onClick={send}>{busy ? 'Sending…' : 'Check count and send'}</button>}
            {id && <button type="button" className="a-btn ml-auto" onClick={async () => { if (await confirm({ title: 'Delete this greeting?', confirmLabel: 'Delete', danger: true })) { await deleteBroadcast(id); onClose() } }}>Delete</button>}
          </div>
        )}
        {initial.failures?.length ? <details className="text-sm"><summary>{initial.failures.length} not sent</summary><ul className="mt-1 list-disc pl-5 text-stone">{initial.failures.map((f) => <li key={f}>{f}</li>)}</ul></details> : null}
      </div>
      <PhonePreview image={b.headerImageUrl} text={preview} />
    </div>
  )
}

function PhonePreview({ image, text }: { image: string; text: string }) {
  return (
    <figure className="mx-auto w-full max-w-xs">
      <div className="rounded-[2rem] bg-neutral-900 p-2 shadow-xl">
        <div className="overflow-hidden rounded-[1.6rem] bg-[#efeae2]">
          <div className="flex items-center gap-2 bg-[#075e54] px-3 py-2 text-white"><img src="/logo-light.png" alt="" className="h-7 w-7 rounded-full bg-ink p-0.5" /><span className="text-sm font-medium">Prashanth Reddy Design Studio</span></div>
          <div className="min-h-[24rem] p-3">
            <div className="max-w-[92%] overflow-hidden rounded-xl rounded-tl-sm bg-white shadow-sm">
              {image ? <img src={image} alt="" className="aspect-square w-full object-cover" /> : <div className="flex aspect-square items-center justify-center bg-neutral-100 text-xs text-stone">Choose an image</div>}
              <p className="whitespace-pre-wrap p-2 text-sm">{text}</p>
              <p className="px-2 pb-1 text-[0.65rem] text-neutral-500">Reply STOP to stop these messages</p>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-2 text-center text-xs text-stone">How it looks on a phone (for Ravi Kumar)</figcaption>
    </figure>
  )
}

/* ---------------- Templates & settings ---------------- */

const TSTATUS: Record<string, string> = { APPROVED: 'bg-emerald-100 text-emerald-800', PENDING: 'bg-amber-100 text-amber-800', REJECTED: 'bg-rose-100 text-rose-800', PAUSED: 'bg-neutral-200 text-neutral-700' }

function Setup({ templates, onTemplates, onOffline }: { templates: Template[]; onTemplates: () => void; onOffline: () => void }) {
  const { role } = useAuth()
  const toast = useToast()
  const admin = role === 'super_admin' || role === 'admin'
  const [s, setS] = useState<WaSettings | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => { if (admin) getSettings().then(setS).catch(() => setS(null)) }, [admin])
  const run = async (k: string, f: () => Promise<string>) => {
    setBusy(k)
    try { toast(await f()); onTemplates() } catch (e) { if (serverMissing(e)) onOffline(); toast(errorText(e), 'error') } finally { setBusy(null) }
  }
  const webhook = `https://asia-south1-<project-id>.cloudfunctions.net/marketingWaWebhook`
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-sans text-lg font-semibold">Message templates</h2>
          <div className="flex gap-2">
            <button type="button" className="a-btn" disabled={busy !== null} onClick={() => run('sync', async () => `${(await api.sync()).count} templates loaded from Meta.`)}>{busy === 'sync' ? 'Loading…' : 'Get templates from Meta'}</button>
            {admin && <button type="button" className="a-btn-primary" disabled={busy !== null} onClick={() => run('submit', async () => { const r = await api.submitStarters(); return r.submitted.length ? `Sent to Meta for review: ${r.submitted.join(', ')}.` : r.errors.length ? r.errors.join(' ') : 'All PRDS templates are already with Meta.' })}>{busy === 'submit' ? 'Sending…' : 'Submit PRDS templates'}</button>}
          </div>
        </div>
        <p className="mt-1 text-sm text-stone">WhatsApp lets businesses start a conversation only with templates Meta has approved. PRDS starts with three: an enquiry thank-you and a follow-up (utility, about ₹0.25) and a festival greeting with an image (marketing, about ₹1.10). Submitting is free.</p>
        <ul className="mt-4 space-y-3">
          {templates.length === 0 && <li className="text-sm text-stone">No templates loaded yet.</li>}
          {templates.map((t) => (
            <li key={t.id} className="rounded-xl bg-neutral-50 p-3">
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{t.name}</span><span className="text-xs text-stone">{t.language} · {t.category.toLowerCase()}</span>
                <span className={`ml-auto rounded-full px-2 py-0.5 text-xs ${TSTATUS[t.status] ?? 'bg-neutral-100'}`}>{t.status.toLowerCase()}</span></div>
              <p className="mt-1 text-sm text-stone">{needsImage(t) ? '🖼 Image + ' : ''}{bodyOf(t)}</p>
            </li>
          ))}
        </ul>
      </section>
      {admin && (s ? <SettingsCard s={s} onSaved={setS} templates={templates} webhook={webhook} onOffline={onOffline} superAdmin={role === 'super_admin'} /> : <Spinner />)}
    </div>
  )
}

function SettingsCard({ s, onSaved, templates, webhook, onOffline, superAdmin }: { s: WaSettings; onSaved: (s: WaSettings) => void; templates: Template[]; webhook: string; onOffline: () => void; superAdmin: boolean }) {
  const toast = useToast()
  const confirm = useConfirm()
  const [v, setV] = useState(s)
  const [busy, setBusy] = useState(false)
  const utility = templates.filter((t) => t.category === 'UTILITY' && t.status === 'APPROVED')
  const save = async () => {
    if (v.enquiryThanks.enabled && !s.enquiryThanks.enabled && !(await confirm({ title: 'Send a WhatsApp thank-you to every new enquiry?', body: `Each new website or Facebook/Instagram lead with a mobile number gets one "${v.enquiryThanks.template}" message, about ${rupees(v.prices.utility)} each, from the WhatsApp monthly limit.`, confirmLabel: 'Switch on' }))) return
    setBusy(true)
    try {
      await api.saveSettings(superAdmin ? v : { ...v, prices: undefined })
      onSaved(v); toast('Saved.')
    } catch (e) { if (serverMissing(e)) onOffline(); toast(errorText(e), 'error') } finally { setBusy(false) }
  }
  const test = async () => { try { const r = await api.test(); toast(r.message, r.ok ? 'ok' : 'error') } catch (e) { if (serverMissing(e)) onOffline(); toast(errorText(e), 'error') } }
  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-black/5">
      <h2 className="font-sans text-lg font-semibold">Settings</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {([['phoneNumberId', 'Phone number ID'], ['wabaId', 'WhatsApp Business Account ID'], ['appId', 'Meta app ID']] as const).map(([k, l]) => (
          <label key={k} className="text-sm">{l}<input className="a-input mt-1" inputMode="numeric" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value.trim() })} /></label>
        ))}
      </div>
      <Toggle id="wa-thanks" checked={v.enquiryThanks.enabled} onChange={(x) => setV({ ...v, enquiryThanks: { ...v.enquiryThanks, enabled: x } })} label="Thank new enquiries on WhatsApp"
        help={`One utility message to each new lead with a mobile number (about ${rupees(v.prices.utility)} each). Off until you switch it on.`} />
      {v.enquiryThanks.enabled && (
        <select className="a-input" value={`${v.enquiryThanks.template}__${v.enquiryThanks.language}`} onChange={(e) => { const [template, language] = e.target.value.split('__'); setV({ ...v, enquiryThanks: { ...v.enquiryThanks, template, language } }) }} aria-label="Thank-you template">
          {(utility.length ? utility : [{ id: 'x', name: v.enquiryThanks.template, language: v.enquiryThanks.language }]).map((t) => <option key={t.id} value={`${t.name}__${t.language}`}>{t.name}</option>)}
        </select>
      )}
      <Toggle id="wa-ack" checked={v.autoAck.enabled} onChange={(x) => setV({ ...v, autoAck: { ...v.autoAck, enabled: x } })} label="Auto-reply when someone writes first" help="Free (inside the 24-hour window). Sent at most once a day to each person." />
      {v.autoAck.enabled && <textarea className="a-input min-h-20" value={v.autoAck.text} onChange={(e) => setV({ ...v, autoAck: { ...v.autoAck, text: e.target.value || DEFAULT_ACK } })} aria-label="Auto-reply text" />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Marketing message price (₹)<input className="a-input mt-1" type="number" step="0.01" disabled={!superAdmin} value={v.prices.marketing} onChange={(e) => setV({ ...v, prices: { ...v.prices, marketing: Number(e.target.value) } })} /></label>
        <label className="text-sm">Utility message price (₹)<input className="a-input mt-1" type="number" step="0.01" disabled={!superAdmin} value={v.prices.utility} onChange={(e) => setV({ ...v, prices: { ...v.prices, utility: Number(e.target.value) } })} /></label>
      </div>
      <p className="text-xs text-stone">Prices are what the cost ledger records per message (Meta's India rates, 2026). Check them against your first WhatsApp bill. Only a super admin can change them.</p>
      <div className="rounded-xl bg-neutral-50 p-3 text-xs text-stone">Webhook for Meta (WhatsApp → Configuration): <code className="break-all">{webhook}</code>, verify token from Secret Manager (<code>WHATSAPP_VERIFY_TOKEN</code>), subscribe to <b>messages</b>.</div>
      <div className="flex gap-2"><button type="button" className="a-btn-primary" disabled={busy} onClick={save}>Save</button><button type="button" className="a-btn" onClick={test}>Test connection</button></div>
    </section>
  )
}
