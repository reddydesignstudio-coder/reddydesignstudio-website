import { useState, type FormEvent } from 'react'
import { FieldWrap, errorText, useToast } from '../../components/ui'
import { createLead, isLeadManager, type Actor } from './data'
import { SOURCES, emailKey, phoneKey, type Lead, type LeadSource } from './model'
import { fromDateInput } from './shared'

const blank = { fullName: '', phone: '', email: '', location: '', services: '', projectType: '', plotSize: '', constructionArea: '', budget: '', startDate: '', message: '', source: 'direct' as LeadSource, campaign: '', followUp: '' }

/** Form for a lead that did not come through the website: a phone call, walk-in or referral. */
export default function NewLead({ actor, leads, onDone, onCancel }: { actor: Actor; leads: Lead[]; onDone: (id: string) => void; onCancel: () => void }) {
  const toast = useToast()
  const [f, setF] = useState(blank)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.fullName.trim()) return toast('Please enter the name.', 'error')
    if (!f.phone.trim() && !f.email.trim()) return toast('Please enter a phone number or an email address.', 'error')
    setBusy(true)
    try {
      const mine = !isLeadManager(actor.role)
      const id = await createLead(
        {
          fullName: f.fullName.trim().slice(0, 120),
          phone: f.phone.trim(),
          phoneKey: phoneKey(f.phone),
          email: f.email.trim(),
          emailKey: emailKey(f.email),
          location: f.location.trim(),
          services: f.services.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
          projectType: f.projectType.trim(),
          plotSize: f.plotSize.trim(),
          constructionArea: f.constructionArea.trim(),
          budget: f.budget.trim(),
          startDate: f.startDate.trim(),
          message: f.message.trim(),
          source: f.source,
          campaign: f.campaign.trim(),
          attribution: null,
          enquiryId: null,
          followUpAt: fromDateInput(f.followUp),
          // Sales staff can only add leads for themselves.
          ...(mine ? { assignedTo: actor.uid, assignedName: actor.name } : {}),
        },
        actor,
        leads,
      )
      toast(`Lead ${id} added.`)
      onDone(id)
    } catch (err) {
      toast(errorText(err), 'error')
      setBusy(false)
    }
  }

  const text = (k: keyof typeof blank, label: string, extra: Record<string, unknown> = {}) => (
    <FieldWrap id={`nl-${k}`} label={label}>
      <input id={`nl-${k}`} className="a-input" value={f[k]} onChange={set(k)} {...extra} />
    </FieldWrap>
  )

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="nl-title">
      <form onSubmit={submit} className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="nl-title" className="font-sans text-lg font-semibold">Add a lead</h2>
        <p className="mt-1 text-sm text-stone">For enquiries by phone, walk-in or referral. Website enquiries come in by themselves.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {text('fullName', 'Full name *', { required: true, maxLength: 120, autoFocus: true })}
          {text('phone', 'Phone', { type: 'tel', maxLength: 40 })}
          {text('email', 'Email', { type: 'email', maxLength: 200 })}
          {text('location', 'Location', { maxLength: 200 })}
          {text('services', 'Services (comma separated)')}
          {text('projectType', 'Project type', { maxLength: 120 })}
          {text('plotSize', 'Plot size', { maxLength: 60 })}
          {text('constructionArea', 'Construction area', { maxLength: 60 })}
          {text('budget', 'Budget', { maxLength: 120 })}
          {text('startDate', 'Expected start', { maxLength: 60 })}
          <FieldWrap id="nl-source" label="Source">
            <select id="nl-source" className="a-input" value={f.source} onChange={set('source')}>
              {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </FieldWrap>
          {text('campaign', 'Campaign (if known)', { maxLength: 150 })}
          {text('followUp', 'Follow-up date', { type: 'date' })}
        </div>
        <div className="mt-4">
          <FieldWrap id="nl-message" label="Message or requirement">
            <textarea id="nl-message" className="a-input min-h-[96px]" maxLength={4000} value={f.message} onChange={set('message')} />
          </FieldWrap>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="a-btn" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="submit" className="a-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Add lead'}</button>
        </div>
      </form>
    </div>
  )
}
