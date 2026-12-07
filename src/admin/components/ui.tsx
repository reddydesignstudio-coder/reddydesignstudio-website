import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

/* ---------- Toast messages ---------- */

type Toast = { id: number; text: string; kind: 'ok' | 'error' }
const ToastCtx = createContext<(text: string, kind?: 'ok' | 'error') => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text, kind }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 8000 : 3500)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex max-w-sm flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm shadow-lg ${t.kind === 'error' ? 'bg-red-800 text-white' : 'bg-ink text-bone'}`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)

/** Turns Firebase errors into plain-language messages. */
export function errorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  if (code === 'permission-denied') return 'You do not have permission to do this. Make sure you are signed in with an admin account.'
  if (code === 'unavailable') return 'Cannot reach the database. Check your internet connection and try again.'
  if (code === 'resource-exhausted') return 'The free daily database limit has been reached. It resets within 24 hours.'
  return (e as Error)?.message || 'Something went wrong. Please try again.'
}

/* ---------- Confirm dialog ---------- */

type ConfirmOpts = { title: string; body?: string; confirmLabel?: string; danger?: boolean; extra?: ReactNode }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOpts | null>(null)
  const resolver = useRef<(v: boolean) => void>(() => {})
  const btn = useRef<HTMLButtonElement>(null)
  const ask = useCallback((o: ConfirmOpts) => {
    setOpts(o)
    return new Promise<boolean>((r) => (resolver.current = r))
  }, [])
  const close = (v: boolean) => {
    resolver.current(v)
    setOpts(null)
  }
  useEffect(() => {
    if (!opts) return
    btn.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [opts])
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      {opts && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <h2 id="confirm-title" className="font-sans text-lg font-semibold">{opts.title}</h2>
            {opts.body && <p className="mt-2 whitespace-pre-line text-sm text-stone">{opts.body}</p>}
            {opts.extra}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="a-btn" onClick={() => close(false)}>Cancel</button>
              <button ref={btn} type="button" className={opts.danger ? 'a-btn-danger' : 'a-btn-primary'} onClick={() => close(true)}>
                {opts.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmCtx.Provider>
  )
}

export const useConfirm = () => useContext(ConfirmCtx)

/* ---------- Layout pieces ---------- */

export function PageTitle({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-3xl font-normal tracking-tight sm:text-[2.1rem]">{title}</h1>
        {intro && <div className="mt-1 max-w-2xl text-sm text-stone">{intro}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, help, children }: { title?: string; help?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-6 rounded-2xl border border-black/[0.06] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-7">
      {title && <h2 className="font-sans text-[1.05rem] font-semibold">{title}</h2>}
      {help && <div className="mt-1 text-sm text-stone">{help}</div>}
      <div className={title || help ? 'mt-5 space-y-5' : 'space-y-5'}>{children}</div>
    </section>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-black/20 bg-white px-6 py-14 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-2 text-sm text-stone">{children}</div>}
    </div>
  )
}

export function Badge({ tone = 'grey', children }: { tone?: 'green' | 'grey' | 'amber' | 'blue'; children: ReactNode }) {
  const c = {
    green: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    grey: 'bg-neutral-100 text-neutral-700 ring-neutral-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    blue: 'bg-sky-50 text-sky-800 ring-sky-200',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${c}`}>{children}</span>
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16" role="status">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-black/15 border-t-ink" />
      <span className="sr-only">Loading</span>
    </div>
  )
}

/* ---------- Fields ---------- */

export function FieldWrap({ id, label, help, required, children }: { id: string; label: string; help?: ReactNode; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label} {required && <span className="text-red-700">*</span>}
      </label>
      {help && <p className="mt-0.5 text-xs text-stone">{help}</p>}
      <div className="mt-1.5">{children}</div>
    </div>
  )
}

export function Toggle({ id, checked, onChange, label, help }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; help?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {help && <p className="mt-0.5 text-xs text-stone">{help}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-emerald-600' : 'bg-neutral-300'}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
        <span className="sr-only">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  )
}

export function MoveButtons({ onUp, onDown, label }: { onUp?: () => void; onDown?: () => void; label: string }) {
  return (
    <div className="flex gap-1">
      <button type="button" className="a-icon" onClick={onUp} disabled={!onUp} aria-label={`Move ${label} up`}>↑</button>
      <button type="button" className="a-icon" onClick={onDown} disabled={!onDown} aria-label={`Move ${label} down`}>↓</button>
    </div>
  )
}

export function move<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}
