import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { submitEnquiry, type EnquiryInput } from '../../lib/data'
import { currentAttribution } from '../../lib/attribution'
import { firebaseConfigured } from '../../lib/firebase'

const COUNTRY_CODES = ['+91', '+971', '+966', '+974', '+968', '+965', '+973', '+1', '+44', '+61', '+65', '+49', '+33', '+39', '+90', '+86']
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Values stay the same as the services list, so the admin and the security rules keep working. */
const CREATIONS: { value: string; title: string; note: string; icon: string }[] = [
  { value: 'Architectural Design', title: 'Architecture', note: 'A new home or building', icon: 'M5 34h30M9 34V18l11-9 11 9v16M16 34v-9h8v9' },
  { value: 'Interior Design', title: 'Interior design', note: 'Rooms, furniture and finishes', icon: 'M6 30h28M9 30v-8h22v8M12 22v-5h16v5M11 30v3M29 30v3' },
  { value: 'Turnkey Construction', title: 'Turnkey construction', note: 'Design to handover', icon: 'M6 34h28M10 34V14h20v20M10 14l10-7 10 7M15 20h4v4h-4zM21 20h4v4h-4z' },
  { value: 'Landscaping', title: 'Landscaping', note: 'Gardens and outdoor spaces', icon: 'M20 34V18M20 22c-6 0-9-4-9-9 6 0 9 4 9 9zM20 26c6 0 9-4 9-9-6 0-9 4-9 9M8 34h24' },
  { value: 'Imported Furniture', title: 'Imported furniture', note: 'Pieces sourced for you', icon: 'M10 18h20v8H10zM12 26v6M28 26v6M13 18v-6h14v6' },
  { value: 'Other', title: 'Something else', note: 'Tell us in step 03', icon: 'M20 8a12 12 0 1 0 0 24 12 12 0 0 0 0-24zM20 14v12M14 20h12' },
]
const KINDS: [string, string][] = [
  ['Residential', 'Home'],
  ['Commercial', 'Commercial space'],
  ['Other', 'Other'],
]
const WHEN = ['Immediately', 'Within 3 months', 'Within 6 months', 'Just exploring ideas']

type Values = {
  services: string[]
  projectType: string
  location: string
  message: string
  timeline: string
  fullName: string
  countryCode: string
  phone: string
  email: string
  website: string // hidden spam trap
}
const INITIAL: Values = { services: [], projectType: '', location: '', message: '', timeline: '', fullName: '', countryCode: '+91', phone: '', email: '', website: '' }
type Errors = Partial<Record<keyof Values, string>>

const STEPS: { title: string; sub?: string; keys: (keyof Values)[] }[] = [
  { title: 'What are we creating together?', sub: 'A small beginning to something beautiful.', keys: ['services', 'projectType'] },
  { title: 'Where will your project take shape?', sub: 'Tell us the city or location.', keys: ['location'] },
  { title: 'What do you have in mind?', sub: 'Share your thoughts, requirements or inspiration.', keys: ['message'] },
  { title: 'When are you planning to begin?', keys: ['timeline'] },
  { title: "Let's stay connected.", keys: ['fullName', 'phone', 'email'] },
]

function validate(v: Values): Errors {
  const e: Errors = {}
  if (!v.services.length) e.services = 'Please choose at least one.'
  if (!v.projectType) e.projectType = 'Please tell us who it is for.'
  if (v.message.trim().length < 10) e.message = 'Please tell us a little about your project (at least 10 characters).'
  if (v.fullName.trim().length < 2) e.fullName = 'Please tell us your name.'
  const digits = v.phone.replace(/\D/g, '')
  if (digits.length < 6 || digits.length > 15) e.phone = 'Please enter your WhatsApp number (digits only, without the country code).'
  if (!EMAIL_RE.test(v.email.trim())) e.email = 'Please enter a valid email address, like name@example.com.'
  return e
}

const pad = (n: number) => String(n).padStart(2, '0')

export function StartProjectForm() {
  const [v, setV] = useState<Values>(INITIAL)
  const [errors, setErrors] = useState<Errors>({})
  const [step, setStep] = useState(0)
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [serverError, setServerError] = useState('')
  const startedAt = useRef(Date.now())
  const topRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)
  const moved = useRef(false)

  useEffect(() => {
    if (state === 'sent') doneRef.current?.focus()
  }, [state])

  // After moving between questions, bring the question into view and put focus on it.
  useEffect(() => {
    if (!moved.current) return
    const top = topRef.current?.getBoundingClientRect().top ?? 0
    if (top < 0 || top > window.innerHeight * 0.6) topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    headRef.current?.focus({ preventScroll: true })
  }, [step])

  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((p) => ({ ...p, [k]: value }))
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }))
  }

  const go = (i: number) => {
    moved.current = true
    setErrors({})
    setStep(i)
  }

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (state === 'sending') return
    const all = validate(v)
    const here: Errors = {}
    for (const k of STEPS[step].keys) if (all[k]) here[k] = all[k]
    setErrors(here)
    if (Object.keys(here).length) {
      const first = STEPS[step].keys.find((k) => here[k])
      requestAnimationFrame(() => document.getElementById(`sp-${first}`)?.focus())
      return
    }
    if (step < STEPS.length - 1) {
      go(step + 1)
      return
    }
    const firstBad = STEPS.findIndex((st) => st.keys.some((k) => all[k]))
    if (firstBad >= 0) {
      go(firstBad)
      return
    }
    if (v.website || Date.now() - startedAt.current < 4000) {
      setState('sent')
      return
    }
    const payload: EnquiryInput = {
      fullName: v.fullName.trim(),
      email: v.email.trim().toLowerCase(),
      phone: `${v.countryCode} ${v.phone.trim()}`,
      preferredContact: 'WhatsApp',
      projectType: v.projectType,
      services: v.services,
      location: v.location.trim(),
      propertyStage: '',
      area: '',
      areaUnit: '',
      budget: '',
      timeline: v.timeline,
      message: v.message.trim(),
      consent: true,
    }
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
          ? 'Sorry, your message could not be sent. Please check your connection and try again.'
          : 'The form is not connected yet. Please try again later.',
      )
      setState('error')
    }
  }

  const s = STEPS[step]
  const last = step === STEPS.length - 1

  return (
    <div ref={topRef} className="scroll-mt-24">
      {/* Dark opening with the progress through the five questions */}
      <div className="bg-ink text-bone">
        <div className="wrap grid items-center gap-10 py-16 md:py-20 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <p className="eyebrow mb-5 text-[#d9a48c]">Start a project</p>
            <h2 className="max-w-2xl text-[2.4rem] leading-[1.04] sm:text-5xl lg:text-[3.6rem]">Let's begin with your vision.</h2>
            <p className="mt-6 max-w-xl leading-relaxed text-bone/70">We would love to know what you have in mind. Tell us a little about your project.</p>
            {state !== 'sent' && (
              <ol className="mt-10 grid max-w-xl grid-cols-5 gap-2" aria-label="Questions">
                {STEPS.map((st, i) => (
                  <li key={st.title}>
                    <button
                      type="button"
                      disabled={i >= step}
                      onClick={() => go(i)}
                      className="block w-full text-left disabled:cursor-default"
                      aria-label={`Question ${pad(i + 1)}: ${st.title}`}
                      aria-current={i === step ? 'step' : undefined}
                    >
                      <span className="block h-[3px] overflow-hidden bg-bone/15">
                        <span className={`block h-full bg-[#C8705A] transition-[width] duration-700 ease-out ${i <= step ? 'w-full' : 'w-0'}`} />
                      </span>
                      <span className={`mt-2 block text-[0.68rem] tracking-[0.16em] ${i === step ? 'text-bone' : 'text-bone/50'}`}>{pad(i + 1)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="hidden lg:col-span-4 lg:block" aria-hidden="true">
            <div className="relative mx-auto flex aspect-square w-full max-w-[15rem] items-center justify-center rounded-full border border-[#C8705A]/60">
              <span key={step} className="process-in font-display text-[4.5rem] leading-none text-[#C8705A]">{state === 'sent' ? '✓' : pad(step + 1)}</span>
              <span className="absolute bottom-[22%] text-[0.62rem] font-semibold tracking-[0.22em] text-bone/55">{state === 'sent' ? 'SENT' : `OF ${pad(STEPS.length)}`}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap py-14 md:py-20">
        {state === 'sent' ? (
          <div ref={doneRef} tabIndex={-1} role="status" className="max-w-2xl outline-none">
            <p className="eyebrow text-clay">Message received</p>
            <h3 className="mt-4 text-4xl sm:text-5xl">Thank you{v.fullName ? `, ${v.fullName.trim().split(' ')[0]}` : ''}.</h3>
            <p className="mt-5 leading-relaxed text-stone">
              Your project details have reached Prashanth Reddy Design Studio. We will look through them and get back to you on WhatsApp or by email.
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
              Tell us about another project
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <div key={step} className="process-in">
              <div className="flex items-baseline gap-4 sm:gap-6">
                <span className="font-display text-4xl leading-none text-[#C8705A] sm:text-5xl" aria-hidden="true">{pad(step + 1)}</span>
                <div>
                  <h3 ref={headRef} tabIndex={-1} className="text-[1.7rem] leading-tight outline-none sm:text-4xl">
                    <span className="sr-only">Question {step + 1} of {STEPS.length}: </span>
                    {s.title}
                  </h3>
                  {s.sub && <p className="mt-2 text-stone">{s.sub}</p>}
                </div>
              </div>

              <div className="mt-10">
                {step === 0 && (
                  <>
                    <fieldset aria-describedby={errors.services ? 'e-services' : undefined}>
                      <legend className="sr-only">What are we creating together? Choose all that apply.</legend>
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                        {CREATIONS.map((c, i) => {
                          const on = v.services.includes(c.value)
                          return (
                            <label
                              key={c.value}
                              className={`group flex cursor-pointer flex-col gap-3 border bg-paper p-4 transition sm:p-5 ${on ? 'border-ink shadow-[inset_0_0_0_1px_#1c1b19]' : 'border-ink/15 hover:border-ink/40'} has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-clay`}
                            >
                              <input
                                id={i === 0 ? 'sp-services' : undefined}
                                type="checkbox"
                                className="sr-only"
                                checked={on}
                                onChange={() => set('services', on ? v.services.filter((x) => x !== c.value) : [...v.services, c.value])}
                              />
                              <svg viewBox="0 0 40 40" className={`h-8 w-8 fill-none stroke-current transition-colors ${on ? 'text-ink' : 'text-[#C8705A]'}`} strokeWidth="1.3" aria-hidden="true">
                                <path d={c.icon} />
                              </svg>
                              <span>
                                <span className="block font-semibold">{c.title}</span>
                                <span className="mt-1 block text-xs text-stone">{c.note}</span>
                              </span>
                            </label>
                          )
                        })}
                      </div>
                      <p className="mt-3 text-sm text-stone">You can choose more than one.</p>
                      {errors.services && <p id="e-services" className="err">{errors.services}</p>}
                    </fieldset>
                    <fieldset className="mt-8" aria-describedby={errors.projectType ? 'e-projectType' : undefined}>
                      <legend className="label">It's for a</legend>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {KINDS.map(([value, label], i) => (
                          <label key={value} className={`chip ${v.projectType === value ? 'chip-on' : ''}`}>
                            <input id={i === 0 ? 'sp-projectType' : undefined} type="radio" name="projectType" className="sr-only" checked={v.projectType === value} onChange={() => set('projectType', value)} />
                            {label}
                          </label>
                        ))}
                      </div>
                      {errors.projectType && <p id="e-projectType" className="err">{errors.projectType}</p>}
                    </fieldset>
                  </>
                )}

                {step === 1 && (
                  <div className="max-w-xl">
                    <label htmlFor="sp-location" className="sr-only">City or location</label>
                    <input id="sp-location" className="field" autoComplete="address-level2" value={v.location} onChange={(e) => set('location', e.target.value)} maxLength={200} placeholder="e.g. Kokapet, Hyderabad" />
                    <p className="mt-3 text-sm text-stone">Not sure yet? You can skip this.</p>
                  </div>
                )}

                {step === 2 && (
                  <div className="max-w-3xl">
                    <label htmlFor="sp-message" className="sr-only">Your thoughts, requirements or inspiration</label>
                    <textarea
                      id="sp-message"
                      rows={7}
                      className="field resize-y"
                      value={v.message}
                      onChange={(e) => set('message', e.target.value)}
                      maxLength={4000}
                      placeholder="For example: a 4 bedroom villa with a courtyard, warm wood and lots of daylight…"
                      {...(errors.message ? { 'aria-invalid': true, 'aria-describedby': 'e-message' } : {})}
                    />
                    {errors.message && <p id="e-message" className="err">{errors.message}</p>}
                  </div>
                )}

                {step === 3 && (
                  <fieldset className="max-w-xl">
                    <legend className="sr-only">When are you planning to begin?</legend>
                    <div className="grid gap-3">
                      {WHEN.map((w, i) => {
                        const on = v.timeline === w
                        return (
                          <label key={w} className={`flex cursor-pointer items-center gap-4 border bg-paper px-5 py-4 transition ${on ? 'border-ink' : 'border-ink/15 hover:border-ink/40'} has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-clay`}>
                            <input id={i === 0 ? 'sp-timeline' : undefined} type="radio" name="timeline" className="sr-only" checked={on} onChange={() => set('timeline', w)} />
                            <span className={`h-4 w-4 shrink-0 rounded-full border ${on ? 'border-ink bg-ink shadow-[inset_0_0_0_3px_#f7f3ee]' : 'border-stone'}`} aria-hidden="true" />
                            {w}
                          </label>
                        )
                      })}
                    </div>
                  </fieldset>
                )}

                {step === 4 && (
                  <div className="grid max-w-3xl gap-x-6 gap-y-7 sm:grid-cols-2">
                    <Q id="fullName" label="What should we call you?" error={errors.fullName}>
                      <input id="sp-fullName" className="field" autoComplete="name" value={v.fullName} onChange={(e) => set('fullName', e.target.value)} maxLength={120} placeholder="Your name" {...aria('fullName', errors)} />
                    </Q>
                    <Q id="phone" label="Where can we reach you on WhatsApp?" error={errors.phone}>
                      <div className="flex gap-2">
                        <label htmlFor="sp-countryCode" className="sr-only">Country code</label>
                        <select id="sp-countryCode" className="field w-24 shrink-0" value={v.countryCode} onChange={(e) => set('countryCode', e.target.value)} autoComplete="tel-country-code">
                          {COUNTRY_CODES.map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <input id="sp-phone" type="tel" inputMode="tel" className="field min-w-0 flex-1" autoComplete="tel-national" value={v.phone} onChange={(e) => set('phone', e.target.value)} maxLength={20} {...aria('phone', errors)} />
                      </div>
                    </Q>
                    <Q id="email" label="Where can we share our thoughts? (Email)" error={errors.email} className="sm:col-span-2">
                      <input id="sp-email" type="email" inputMode="email" className="field" autoComplete="email" value={v.email} onChange={(e) => set('email', e.target.value)} maxLength={200} placeholder="name@example.com" {...aria('email', errors)} />
                    </Q>
                    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                      <label htmlFor="sp-website">Leave this field empty</label>
                      <input id="sp-website" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => set('website', e.target.value)} />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {serverError && <p role="alert" className="mt-8 border-l-2 border-red-700 bg-red-50 p-4 text-sm text-red-900">{serverError}</p>}

            <div className="mt-12 flex flex-col-reverse items-stretch gap-5 border-t border-ink/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
              {step > 0 ? (
                <button type="button" className="link-line self-start" onClick={() => go(step - 1)}>← Back</button>
              ) : (
                <span />
              )}
              <div className="flex flex-col items-stretch gap-3 sm:items-end">
                <button
                  type="submit"
                  disabled={state === 'sending'}
                  aria-busy={state === 'sending'}
                  className={last ? 'inline-flex min-h-[52px] items-center justify-center bg-[#C8705A] px-7 text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#b25f4a] disabled:opacity-60' : 'btn-dark'}
                >
                  {last ? (state === 'sending' ? 'Sending…' : "Let's create something beautiful") : step === 1 || step === 3 ? (stepHasValue(step, v) ? 'Next →' : 'Skip →') : 'Next →'}
                </button>
              </div>
            </div>
            {last && <p className="mt-4 text-sm text-stone sm:text-right">By sending, you agree that Prashanth Reddy Design Studio may contact you about your project.</p>}
          </form>
        )}
      </div>
    </div>
  )
}

function stepHasValue(step: number, v: Values) {
  return step === 1 ? !!v.location.trim() : !!v.timeline
}

function aria(k: keyof Values, errors: Errors) {
  return errors[k] ? { 'aria-invalid': true as const, 'aria-describedby': `e-${k}` } : {}
}

function Q({ id, label, error, className = '', children }: { id: string; label: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={`sp-${id}`} className="label">{label}</label>
      <div className="mt-2">{children}</div>
      {error && <p id={`e-${id}`} className="err">{error}</p>}
    </div>
  )
}
