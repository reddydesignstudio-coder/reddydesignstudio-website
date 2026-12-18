// Google Analytics 4 for the public website only (never the Admin Panel). Loads after the page is ready so it
// does not slow the first view. The measurement ID is public by design; it comes from the build settings.
const ID = import.meta.env.VITE_GA_MEASUREMENT_ID

type Gtag = (...args: unknown[]) => void
declare global { interface Window { dataLayer?: unknown[]; gtag?: Gtag } }

let started = false
function start(): boolean {
  if (started) return true
  if (!ID || !/^G-[A-Z0-9]{4,15}$/.test(ID) || typeof window === 'undefined' || location.hostname === 'localhost') return false
  started = true
  window.dataLayer = window.dataLayer || []
  // gtag must push the arguments object itself, as Google's snippet does.
  window.gtag = function gtag() { // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments)
  }
  window.gtag('js', new Date())
  // Page views are sent by hand on each route change (this is a single-page site).
  window.gtag('config', ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`
  document.head.appendChild(s)
  return true
}

export function gaPageView(path: string): void {
  if (path.startsWith('/admin') || !start()) return
  window.gtag!('event', 'page_view', { page_path: path, page_location: location.href, page_title: document.title })
}

/** A key event when an enquiry is sent (no personal details are included). */
export function gaEnquirySent(): void {
  if (!start()) return
  window.gtag!('event', 'generate_lead', { method: 'contact_form' })
}

/** A visitor opened one of the cost estimators (no personal details are included). */
export function gaEstimateClick(kind: 'interiors' | 'construction'): void {
  if (!start()) return
  window.gtag!('event', 'estimate_click', { estimate_type: kind })
}
