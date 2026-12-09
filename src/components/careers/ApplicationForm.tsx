import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { submitApplication, type ApplicationInput } from '../../lib/data'
import { firebaseConfigured } from '../../lib/firebase'
import type { ApplicationKind } from '../../lib/types'

const COUNTRY_CODES = ['+91', '+971', '+966', '+974', '+968', '+965', '+973', '+1', '+44', '+61', '+65', '+49', '+33', '+39', '+90', '+86']
export const WORK_AREAS = ['Architecture', 'Interior design', 'Site & construction', '3D visualisation', 'Other']
export const GENERAL_ROLE = 'General application'

type Values = {
  kind: ApplicationKind
  role: string
  fullName: string
  email: string
  countryCode: string
  phone: string
  city: string
  areas: string[]
  experience: string
  available: string
  cvLink: string
  message: string
  consent: boolean
  website: string // hidden spam trap
}

const INITIAL: Values = {
  kind: 'job',
  role: GENERAL_ROLE,
  fullName: '',
  email: '',
  countryCode: '+91',
  phone: '',
  city: '',
  areas: [],
  experience: '',
  available: '',
  cvLink: '',
  message: '',
  consent: false,
  website: '',
}

type Errors = Partial<Record<keyof Values, string>>
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const ORDER: (keyof Values)[] = ['fullName', 'email', 'phone', 'cvLink', 'message', 'consent']
const LABELS: Partial<Record<keyof Values, string>> = {
  fullName: 'Full name',
  email: 'Email',
  phone: 'Phone',
  cvLink: 'Link to your CV or portfolio',
  message: 'A few words about you',
  consent: 'Consent',
}

/** Adds https:// when someone pastes a link without it. */
function normaliseLink(s: string) {
  const t = s.trim()
  if (!t) return ''
  return /^https?:\/\//i.test(t) ? t : `https://${t}`
}

function validate(v: Values): Errors {
  const e: Errors = {}
  if (v.fullName.trim().length < 2) e.fullName = 'Please enter your full name.'
  if (!EMAIL_RE.test(v.email.trim())) e.email = 'Please enter a valid email address, like name@example.com.'
  const digits = v.phone.replace(/\D/g, '')
  if (digits.length < 6 || digits.length > 15) e.phone = 'Please enter a valid phone number (digits only, without the country code).'
  const link = normaliseLink(v.cvLink)
  let ok = false
  try {
    const u = new URL(link)
    ok = /^https?:$/.test(u.protocol) && u.hostname.includes('.')
  } catch {
    ok = false
  }
  if (!ok || link.length > 500) e.cvLink = 'Please paste a link to your CV or portfolio, for example a Google Drive or Behance link.'
  if (v.message.length > 3000) e.message = 'Please keep this under 3,000 characters.'
  if (!v.consent) e.consent = 'Please confirm that we may keep your details to consider your application.'
  return e
}

export function ApplicationForm({ roles, role, onRoleChange }: { roles: string[]; role?: string; onRoleChange?: (r: string) => void }) {
  const [v, setV] = useState<Values>(INITIAL)
  const [errors, setErrors] = useState<Errors>({})
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [serverError, setServerError] = useState('')
  const startedAt = useRef(Date.now())
  const summaryRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)

  // An opening chosen from the list above the form fills in "Applying for".
  useEffect(() => {
    if (role) setV((p) => ({ ...p, role }))
  }, [role])

  useEffect(() => {
    if (state === 'sent') doneRef.current?.focus()
  }, [state])

  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((p) => ({ ...p, [k]: value }))
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }))
  }

  const intern = v.kind === 'internship'

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (state === 'sending') return
    const e = validate(v)
    setErrors(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    if (v.website || Date.now() - startedAt.current < 3000) {
      setState('sent')
      return
    }
    const payload: ApplicationInput = {
      kind: v.kind,
      role: v.role === GENERAL_ROLE ? '' : v.role.slice(0, 120),
      fullName: v.fullName.trim(),
      email: v.email.trim().toLowerCase(),
      phone: `${v.countryCode} ${v.phone.trim()}`,
      city: v.city.trim(),
      areas: v.areas,
      experience: v.experience.trim(),
      available: v.available.trim(),
      cvLink: normaliseLink(v.cvLink),
      message: v.message.trim(),
      consent: true,
    }
    const fingerprint = `${payload.email}|${payload.cvLink}`
    try {
      const last = JSON.parse(sessionStorage.getItem('prds-last-application') || 'null')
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
      await submitApplication(payload)
      try {
        sessionStorage.setItem('prds-last-application', JSON.stringify({ f: fingerprint, t: Date.now() }))
      } catch {
        /* ignore */
      }
      setState('sent')
    } catch (err) {
      console.error(err)
      setServerError(
        firebaseConfigured
          ? 'Sorry, your application could not be sent. Please check your connection and try again.'
          : 'The application form is not connected yet. Please try again later.',
      )
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="border border-ink/15 bg-paper p-10 outline-none sm:p-14">
        <p className="eyebrow text-clay">Application received</p>
        <h3 className="mt-4 text-4xl">Thank you{v.fullName ? `, ${v.fullName.trim().split(' ')[0]}` : ''}.</h3>
        <p className="mt-4 max-w-lg leading-relaxed text-stone">
          Your application has been sent to Prashanth Reddy Design Studio. We will look through your work and get in touch if there is a fit.
        </p>
        <button
          type="button"
          className="link-line mt-8"
          onClick={() => {
            setV(INITIAL)
            onRoleChange?.(GENERAL_ROLE)
            setState('idle')
            startedAt.current = Date.now()
          }}
        >
          Send another application
        </button>
      </div>
    )
  }

  const errorList = ORDER.filter((k) => errors[k]).map((k) => [k, errors[k]!] as const)

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      {errorList.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="border-l-2 border-red-700 bg-red-50 p-5 text-sm text-red-900 outline-none">
          <p className="font-semibold">Please check {errorList.length === 1 ? 'one field' : `${errorList.length} fields`}:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {errorList.map(([k, m]) => (
              <li key={k}>
                <a href={`#a-${k}`} className="underline">{LABELS[k] ?? k}</a>: {m}
              </li>
            ))}
          </ul>
        </div>
      )}

      <fieldset>
        <legend className="label">I'm applying for</legend>
        <div className="mt-3 inline-flex border border-ink" role="radiogroup">
          {(['job', 'internship'] as const).map((k) => (
            <label key={k} className={`cursor-pointer px-5 py-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] transition-colors ${v.kind === k ? 'bg-ink text-bone' : 'hover:bg-ink/5'}`}>
              <input type="radio" name="kind" className="sr-only" checked={v.kind === k} onChange={() => set('kind', k)} />
              {k === 'job' ? 'A job' : 'An internship'}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2">
        {roles.length > 0 && (
          <Field id="role" label="Opening" className="sm:col-span-2">
            <select
              id="a-role"
              className="field"
              value={v.role}
              onChange={(e) => {
                set('role', e.target.value)
                onRoleChange?.(e.target.value)
              }}
            >
              <option>{GENERAL_ROLE}</option>
              {roles.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
        )}
        <Field id="fullName" label="Full name" required error={errors.fullName}>
          <input id="a-fullName" className="field" autoComplete="name" value={v.fullName} onChange={(e) => set('fullName', e.target.value)} {...aria('fullName', errors)} maxLength={120} />
        </Field>
        <Field id="email" label="Email" required error={errors.email}>
          <input id="a-email" type="email" inputMode="email" className="field" autoComplete="email" value={v.email} onChange={(e) => set('email', e.target.value)} {...aria('email', errors)} maxLength={200} />
        </Field>
        <Field id="phone" label="Phone" required error={errors.phone}>
          <div className="flex gap-2">
            <label htmlFor="a-countryCode" className="sr-only">Country code</label>
            <select id="a-countryCode" className="field w-28 shrink-0" value={v.countryCode} onChange={(e) => set('countryCode', e.target.value)} autoComplete="tel-country-code">
              {COUNTRY_CODES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input id="a-phone" type="tel" inputMode="tel" className="field min-w-0 flex-1" autoComplete="tel-national" value={v.phone} onChange={(e) => set('phone', e.target.value)} {...aria('phone', errors)} maxLength={20} />
          </div>
        </Field>
        <Field id="city" label="City">
          <input id="a-city" className="field" autoComplete="address-level2" value={v.city} onChange={(e) => set('city', e.target.value)} maxLength={120} placeholder="e.g. Hyderabad" />
        </Field>

        <fieldset className="sm:col-span-2">
          <legend className="label">Area of work <span className="ml-1 font-normal normal-case tracking-normal text-stone">(choose any)</span></legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {WORK_AREAS.map((a) => {
              const on = v.areas.includes(a)
              return (
                <label key={a} className={`chip ${on ? 'chip-on' : ''}`}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => set('areas', on ? v.areas.filter((x) => x !== a) : [...v.areas, a])} />
                  {a}
                </label>
              )
            })}
          </div>
        </fieldset>

        <Field id="experience" label={intern ? 'College and year of study' : 'Years of experience'}>
          <input id="a-experience" className="field" value={v.experience} onChange={(e) => set('experience', e.target.value)} maxLength={120} placeholder={intern ? 'e.g. 4th year, B.Arch' : 'e.g. 3'} />
        </Field>
        <Field id="available" label={intern ? 'Available from' : 'Notice period / available from'}>
          <input id="a-available" className="field" value={v.available} onChange={(e) => set('available', e.target.value)} maxLength={120} placeholder={intern ? 'e.g. January 2027' : 'e.g. 30 days'} />
        </Field>

        <Field id="cvLink" label="Link to your CV or portfolio" required error={errors.cvLink} hint="Google Drive, Dropbox, Behance or your website. Please make sure the link can be opened by anyone with it." className="sm:col-span-2">
          <input id="a-cvLink" type="url" inputMode="url" className="field" value={v.cvLink} onChange={(e) => set('cvLink', e.target.value)} {...aria('cvLink', errors)} maxLength={500} placeholder="https://" />
        </Field>

        <Field id="message" label="A few words about you" error={errors.message} hint="What kind of work excites you, and why our studio?" className="sm:col-span-2">
          <textarea id="a-message" rows={5} className="field resize-y" value={v.message} onChange={(e) => set('message', e.target.value)} {...aria('message', errors)} maxLength={3000} />
        </Field>
      </div>

      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="a-website">Leave this field empty</label>
        <input id="a-website" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => set('website', e.target.value)} />
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-4 text-[0.95rem] leading-relaxed">
          <input id="a-consent" type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-ink" checked={v.consent} onChange={(e) => set('consent', e.target.checked)} {...aria('consent', errors)} />
          <span>
            I agree that Prashanth Reddy Design Studio may store my details to consider my application. <Req />
          </span>
        </label>
        {errors.consent && <p id="e-consent" className="err">{errors.consent}</p>}
      </div>

      {serverError && <p role="alert" className="border-l-2 border-red-700 bg-red-50 p-4 text-sm text-red-900">{serverError}</p>}

      <button type="submit" className="btn-dark w-full sm:w-auto" disabled={state === 'sending'} aria-busy={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : 'Send application'}
      </button>
    </form>
  )
}

function aria(k: keyof Values, errors: Errors) {
  return errors[k] ? { 'aria-invalid': true as const, 'aria-describedby': `e-${k}` } : {}
}

function Req() {
  return <span className="ml-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-clay">Required</span>
}

function Field({ id, label, required, error, hint, className = '', children }: { id: string; label: string; required?: boolean; error?: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={`a-${id}`} className="label">
        {label} {required ? <Req /> : <span className="ml-1 font-normal normal-case tracking-normal text-stone">(optional)</span>}
      </label>
      {hint && <p className="mt-1 text-xs text-stone">{hint}</p>}
      <div className="mt-2">{children}</div>
      {error && <p id={`e-${id}`} className="err">{error}</p>}
    </div>
  )
}
