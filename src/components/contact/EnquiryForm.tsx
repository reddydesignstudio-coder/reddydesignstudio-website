import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { submitEnquiry, type EnquiryInput } from '../../lib/data'
import { currentAttribution } from '../../lib/attribution'
import { SERVICE_OPTIONS } from '../../lib/defaults'
import { firebaseConfigured } from '../../lib/firebase'

const COUNTRY_CODES = ['+91', '+971', '+966', '+974', '+968', '+965', '+973', '+1', '+44', '+61', '+65', '+49', '+33', '+39', '+90', '+86']
const STAGES = ['Plot or land only', 'Building under construction', 'Completed building or shell', 'Existing space to renovate', 'Not sure yet', 'Other']
const TIMELINES = ['As soon as possible', 'Within 3 months', '3 to 6 months', '6 to 12 months', 'More than a year away', 'Not sure yet']
const CONTACT_METHODS = ['Email', 'Phone call', 'WhatsApp']

type Values = {
  fullName: string
  email: string
  countryCode: string
  phone: string
  preferredContact: string
  projectType: string
  services: string[]
  location: string
  propertyStage: string
  area: string
  areaUnit: string
  budget: string
  timeline: string
  message: string
  consent: boolean
  website: string // hidden spam trap; people never see or fill this
}

const INITIAL: Values = {
  fullName: '',
  email: '',
  countryCode: '+91',
  phone: '',
  preferredContact: '',
  projectType: '',
  services: [],
  location: '',
  propertyStage: '',
  area: '',
  areaUnit: 'sq. ft.',
  budget: '',
  timeline: '',
  message: '',
  consent: false,
  website: '',
}

type Errors = Partial<Record<keyof Values, string>>

const STEPS: { title: string; keys: (keyof Values)[] }[] = [
  { title: 'About you', keys: ['fullName', 'email', 'phone', 'preferredContact'] },
  { title: 'Your project', keys: ['projectType', 'services', 'location', 'propertyStage', 'area', 'budget', 'timeline'] },
  { title: 'Your message', keys: ['message', 'consent'] },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function validate(v: Values): Errors {
  const e: Errors = {}
  if (v.fullName.trim().length < 2) e.fullName = 'Please enter your full name.'
  if (!EMAIL_RE.test(v.email.trim())) e.email = 'Please enter a valid email address, like name@example.com.'
  const digits = v.phone.replace(/\D/g, '')
  if (digits.length < 6 || digits.length > 15) e.phone = 'Please enter a valid phone number (digits only, without the country code).'
  if (!v.projectType) e.projectType = 'Please choose a project type.'
  if (!v.services.length) e.services = 'Please choose at least one service.'
  if (v.area && !/^\d[\d,.]*$/.test(v.area.trim())) e.area = 'Please enter the area as a number, for example 2400.'
  if (v.message.trim().length < 10) e.message = 'Please tell us a little about your project (at least 10 characters).'
  if (v.message.length > 4000) e.message = 'Please keep your message under 4,000 characters.'
  if (!v.consent) e.consent = 'Please confirm that we may contact you about your enquiry.'
  return e
}

const LABELS: Partial<Record<keyof Values, string>> = {
  fullName: 'Full name',
  email: 'Email address',
  phone: 'Phone number',
  projectType: 'Project type',
  services: 'Services required',
  area: 'Approximate project area',
  message: 'Message',
  consent: 'Consent',
}

export function EnquiryForm() {
  const [v, setV] = useState<Values>(INITIAL)
  const [errors, setErrors] = useState<Errors>({})
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [serverError, setServerError] = useState('')
  const [step, setStep] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)
  const startedAt = useRef(Date.now())
  const summaryRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state === 'sent') doneRef.current?.focus()
  }, [state])

  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((p) => ({ ...p, [k]: value }))
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }))
  }

  const stepErrors = (i: number) => {
    const all = validate(v)
    const e: Errors = {}
    for (const k of STEPS[i].keys) if (all[k]) e[k] = all[k]
    return e
  }

  const moveTo = (i: number) => {
    setStep(i)
    requestAnimationFrame(() => {
      const top = formRef.current?.getBoundingClientRect().top ?? 0
      if (top < 90) window.scrollBy({ top: top - 120, behavior: 'smooth' })
      formRef.current?.querySelector<HTMLElement>('[data-step-start]')?.focus({ preventScroll: true })
    })
  }

  const next = () => {
    const e = stepErrors(step)
    setErrors(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    moveTo(step + 1)
  }

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (state === 'sending') return
    if (step < STEPS.length - 1) {
      next()
      return
    }
    const e = validate(v)
    const firstBad = STEPS.findIndex((st) => st.keys.some((k) => e[k]))
    if (firstBad >= 0 && firstBad < step) setStep(firstBad)
    setErrors(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    // Basic, free spam protection: a hidden field bots tend to fill, and a minimum time on the page.
    if (v.website || Date.now() - startedAt.current < 3000) {
      setState('sent')
      return
    }
    const payload: EnquiryInput = {
      fullName: v.fullName.trim(),
      email: v.email.trim().toLowerCase(),
      phone: `${v.countryCode} ${v.phone.trim()}`,
      preferredContact: v.preferredContact,
      projectType: v.projectType,
      services: v.services,
      location: v.location.trim(),
      propertyStage: v.propertyStage,
      area: v.area.trim(),
      areaUnit: v.area.trim() ? v.areaUnit : '',
      budget: v.budget.trim(),
      timeline: v.timeline,
      message: v.message.trim(),
      consent: true,
    }
    // Avoid accidental double submissions of the same enquiry.
    const fingerprint = `${payload.email}|${payload.message.slice(0, 80)}`
    try {
      const last = JSON.parse(sessionStorage.getItem('prds-last-enquiry') || 'null')
      if (last && last.f === fingerprint && Date.now() - last.t < 10 * 60_000) {
        setState('sent')
        return
      }
    } catch {
      /* ignore */
    }
    setState('sending')
    setServerError('')
    try {
      await submitEnquiry(payload, currentAttribution())
      try {
        sessionStorage.setItem('prds-last-enquiry', JSON.stringify({ f: fingerprint, t: Date.now() }))
      } catch {
        /* ignore */
      }
      setState('sent')
    } catch (err) {
      console.error(err)
      setServerError(
        firebaseConfigured
          ? 'Sorry, your enquiry could not be sent. Please check your connection and try again.'
          : 'The enquiry form is not connected yet. Please try again later.',
      )
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="border border-ink/15 bg-paper p-10 outline-none sm:p-14">
        <p className="eyebrow text-clay">Enquiry received</p>
        <h3 className="mt-4 text-4xl">Thank you{v.fullName ? `, ${v.fullName.split(' ')[0]}` : ''}.</h3>
        <p className="mt-4 max-w-lg leading-relaxed text-stone">
          Your enquiry has been sent to Prashanth Reddy Design Studio. We will review the details and get back to you.
        </p>
        <button
          type="button"
          className="link-line mt-8"
          onClick={() => {
            setV(INITIAL)
            setStep(0)
            setState('idle')
            startedAt.current = Date.now()
          }}
        >
          Send another enquiry
        </button>
      </div>
    )
  }

  const errorList = Object.entries(errors).filter(([, m]) => m) as [keyof Values, string][]

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-10" aria-describedby="form-note">
      <ol className="grid grid-cols-3 gap-3" aria-label="Form steps">
        {STEPS.map((st, i) => {
          const done = i < step
          const on = i === step
          return (
            <li key={st.title}>
              <button
                type="button"
                disabled={i > step}
                onClick={() => i < step && moveTo(i)}
                className="group block w-full text-left disabled:cursor-default"
                aria-current={on ? 'step' : undefined}
              >
                <span className="block h-[3px] w-full overflow-hidden bg-ink/10">
                  <span className={`block h-full bg-clay transition-[width] duration-700 ease-out ${done || on ? 'w-full' : 'w-0'} ${on ? 'opacity-60' : ''}`} />
                </span>
                <span className={`mt-3 flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em] transition-colors ${on ? 'text-ink' : done ? 'text-clay group-hover:text-ink' : 'text-stone/70'}`}>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[0.6rem] ${on ? 'border-ink bg-ink text-bone' : done ? 'border-clay bg-clay text-bone' : 'border-stone/40'}`}>
                    {done ? '✓' : i + 1}
                  </span>
                  <span className="hidden sm:inline">{st.title}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      <p id="form-note" className="text-sm text-stone">
        Step {step + 1} of {STEPS.length}: <span className="font-semibold text-ink">{STEPS[step].title}</span>. Fields marked <span className="font-semibold text-ink">Required</span> must be filled in.
      </p>

      {errorList.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="border-l-2 border-red-700 bg-red-50 p-5 text-sm text-red-900 outline-none">
          <p className="font-semibold">Please check {errorList.length === 1 ? 'one field' : `${errorList.length} fields`}:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {errorList.map(([k, m]) => (
              <li key={k}>
                <a href={`#f-${k}`} className="underline">{LABELS[k] ?? k}</a>: {m}
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === 0 && (
      <div key="s0" className="process-in">
      <Group title="About you">
        <Field id="fullName" label="Full name" required error={errors.fullName}>
          <input id="f-fullName" className="field" autoComplete="name" value={v.fullName} onChange={(e) => set('fullName', e.target.value)} {...aria('fullName', errors)} maxLength={120} />
        </Field>
        <Field id="email" label="Email address" required error={errors.email}>
          <input id="f-email" type="email" inputMode="email" className="field" autoComplete="email" value={v.email} onChange={(e) => set('email', e.target.value)} {...aria('email', errors)} maxLength={200} />
        </Field>
        <Field id="phone" label="Phone number" required error={errors.phone} hint="Choose your country code, then enter your number.">
          <div className="flex gap-2">
            <label htmlFor="f-countryCode" className="sr-only">Country code</label>
            <select id="f-countryCode" className="field w-28 shrink-0" value={v.countryCode} onChange={(e) => set('countryCode', e.target.value)} autoComplete="tel-country-code">
              {COUNTRY_CODES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input id="f-phone" type="tel" inputMode="tel" className="field min-w-0 flex-1" autoComplete="tel-national" value={v.phone} onChange={(e) => set('phone', e.target.value)} {...aria('phone', errors)} maxLength={20} />
          </div>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="label">How should we reach you? <span className="ml-1 font-normal normal-case tracking-normal text-stone">(optional)</span></legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {CONTACT_METHODS.map((c, i) => (
              <label key={c} className={`chip ${v.preferredContact === c ? 'chip-on' : ''}`}>
                <input id={i === 0 ? 'f-preferredContact' : undefined} type="radio" name="preferredContact" className="sr-only" checked={v.preferredContact === c} onChange={() => set('preferredContact', c)} onClick={() => v.preferredContact === c && set('preferredContact', '')} />
                {c}
              </label>
            ))}
          </div>
        </fieldset>
      </Group>
      </div>
      )}

      {step === 1 && (
      <div key="s1" className="process-in">
      <Group title="Your project">
        <fieldset className="sm:col-span-2" aria-describedby={errors.projectType ? 'e-projectType' : undefined}>
          <legend className="label">Project type <Req /></legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {['Residential', 'Commercial', 'Other'].map((t) => (
              <label key={t} className={`chip ${v.projectType === t ? 'chip-on' : ''}`}>
                <input id={t === 'Residential' ? 'f-projectType' : undefined} type="radio" name="projectType" className="sr-only" checked={v.projectType === t} onChange={() => set('projectType', t)} />
                {t}
              </label>
            ))}
          </div>
          {errors.projectType && <p id="e-projectType" className="err">{errors.projectType}</p>}
        </fieldset>

        <fieldset className="sm:col-span-2" aria-describedby={errors.services ? 'e-services' : undefined}>
          <legend className="label">Services required <Req /> <span className="font-normal normal-case tracking-normal text-stone">(choose all that apply)</span></legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {SERVICE_OPTIONS.map((s, i) => {
              const on = v.services.includes(s)
              return (
                <label key={s} className={`chip ${on ? 'chip-on' : ''}`}>
                  <input
                    id={i === 0 ? 'f-services' : undefined}
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    onChange={() => set('services', on ? v.services.filter((x) => x !== s) : [...v.services, s])}
                  />
                  {s}
                </label>
              )
            })}
          </div>
          {errors.services && <p id="e-services" className="err">{errors.services}</p>}
        </fieldset>

        <Field id="location" label="Project location">
          <input id="f-location" className="field" value={v.location} onChange={(e) => set('location', e.target.value)} maxLength={200} placeholder="City or area" />
        </Field>
        <Field id="propertyStage" label="Property status or project stage">
          <select id="f-propertyStage" className="field" value={v.propertyStage} onChange={(e) => set('propertyStage', e.target.value)}>
            <option value="">Select</option>
            {STAGES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field id="area" label="Approximate project area" error={errors.area}>
          <div className="flex gap-2">
            <input id="f-area" inputMode="decimal" className="field min-w-0 flex-1" value={v.area} onChange={(e) => set('area', e.target.value)} {...aria('area', errors)} maxLength={20} />
            <label htmlFor="f-areaUnit" className="sr-only">Area unit</label>
            <select id="f-areaUnit" className="field w-32 shrink-0" value={v.areaUnit} onChange={(e) => set('areaUnit', e.target.value)}>
              <option value="sq. ft.">sq. ft.</option>
              <option value="sq. yd.">sq. yd.</option>
              <option value="acres">acres</option>
            </select>
          </div>
        </Field>
        <Field id="budget" label="Estimated budget or range">
          <input id="f-budget" className="field" value={v.budget} onChange={(e) => set('budget', e.target.value)} maxLength={120} placeholder="In your own words" />
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="label">When would you like to start? <span className="ml-1 font-normal normal-case tracking-normal text-stone">(optional)</span></legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {TIMELINES.map((t, i) => (
              <label key={t} className={`chip ${v.timeline === t ? 'chip-on' : ''}`}>
                <input id={i === 0 ? 'f-timeline' : undefined} type="radio" name="timeline" className="sr-only" checked={v.timeline === t} onChange={() => set('timeline', t)} onClick={() => v.timeline === t && set('timeline', '')} />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
      </Group>
      </div>
      )}

      {step === 2 && (
      <div key="s2" className="process-in space-y-10">
      <div>
        <Field id="message" label="Message or project requirements" required error={errors.message} hint="Tell us what you have in mind: rooms, style, anything you love or want to avoid.">
          <textarea id="f-message" rows={6} className="field resize-y" value={v.message} onChange={(e) => set('message', e.target.value)} {...aria('message', errors)} maxLength={4000} />
        </Field>
        <p className={`mt-2 text-right text-xs tabular-nums ${v.message.trim().length < 10 ? 'text-stone' : 'text-clay'}`} aria-live="polite">
          {v.message.trim().length < 10 ? `${10 - v.message.trim().length} more characters needed` : `${v.message.length} / 4000`}
        </p>
      </div>

      {/* Spam trap: hidden from people and screen readers. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="f-website">Leave this field empty</label>
        <input id="f-website" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => set('website', e.target.value)} />
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-4 text-[0.95rem] leading-relaxed">
          <input
            id="f-consent"
            type="checkbox"
            className="mt-1 h-5 w-5 shrink-0 accent-ink"
            checked={v.consent}
            onChange={(e) => set('consent', e.target.checked)}
            {...aria('consent', errors)}
          />
          <span>
            I agree that Prashanth Reddy Design Studio may contact me about this enquiry using the details above. <Req />
          </span>
        </label>
        {errors.consent && <p id="e-consent" className="err">{errors.consent}</p>}
      </div>
      </div>
      )}

      {serverError && <p role="alert" className="border-l-2 border-red-700 bg-red-50 p-4 text-sm text-red-900">{serverError}</p>}

      <div className="flex flex-col-reverse items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 ? (
          <button type="button" className="link-line self-start" onClick={() => moveTo(step - 1)}>
            ← Back
          </button>
        ) : (
          <span />
        )}
        <button type="submit" className="btn-dark w-full sm:w-auto" disabled={state === 'sending'} aria-busy={state === 'sending'}>
          {step < STEPS.length - 1 ? `Next: ${STEPS[step + 1].title}` : state === 'sending' ? 'Sending…' : 'Send enquiry'}
        </button>
      </div>
    </form>
  )
}

function aria(k: keyof Values, errors: Errors) {
  return errors[k] ? { 'aria-invalid': true as const, 'aria-describedby': `e-${k}` } : {}
}

function Req() {
  return <span className="ml-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-clay">Required</span>
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend data-step-start tabIndex={-1} className="mb-6 font-display text-2xl outline-none">{title}</legend>
      <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

function Field({ id, label, required, error, hint, children }: { id: string; label: string; required?: boolean; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={`f-${id}`} className="label">
        {label} {required ? <Req /> : <span className="ml-1 font-normal normal-case tracking-normal text-stone">(optional)</span>}
      </label>
      {hint && <p className="mt-1 text-xs text-stone">{hint}</p>}
      <div className="mt-2">{children}</div>
      {error && <p id={`e-${id}`} className="err">{error}</p>}
    </div>
  )
}
