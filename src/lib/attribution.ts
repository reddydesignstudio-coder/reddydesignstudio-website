// Where a visitor came from, for advertising attribution. Kept only in this browser
// (localStorage/sessionStorage) until they send an enquiry; nothing is sent anywhere else.

const FIRST_TOUCH = 'prds-first-touch'
const PAGES = 'prds-pages'
const KEEP_DAYS = 30
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const

export interface Attribution {
  landingPage: string
  referrer: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
  utmContent: string
  utmTerm: string
  /** True when the visit came from a Facebook/Instagram ad click (fbclid) or a Google ad (gclid). */
  fromMetaClick: boolean
  fromGoogleClick: boolean
  firstSeenAt: number
  /** The page viewed just before the contact page, e.g. a project. */
  sourcePage: string
}

const cut = (s: string, n: number) => s.slice(0, n)

/** Call on every page view. Records the first visit's details and the recent pages. */
export function recordPageView(path: string, search: string): void {
  try {
    const params = new URLSearchParams(search)
    const hasCampaign = UTM_KEYS.some((k) => params.get(k)) || params.has('fbclid') || params.has('gclid')
    const saved = JSON.parse(localStorage.getItem(FIRST_TOUCH) || 'null')
    const expired = !saved || Date.now() - saved.firstSeenAt > KEEP_DAYS * 86400000
    // A new campaign visit replaces an older one; otherwise the first visit is kept.
    if (expired || hasCampaign) {
      const ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : ''
      localStorage.setItem(
        FIRST_TOUCH,
        JSON.stringify({
          landingPage: cut(path, 200),
          referrer: cut(ref, 300),
          utmSource: cut(params.get('utm_source') ?? '', 100),
          utmMedium: cut(params.get('utm_medium') ?? '', 100),
          utmCampaign: cut(params.get('utm_campaign') ?? '', 150),
          utmContent: cut(params.get('utm_content') ?? '', 150),
          utmTerm: cut(params.get('utm_term') ?? '', 100),
          fromMetaClick: params.has('fbclid'),
          fromGoogleClick: params.has('gclid'),
          firstSeenAt: Date.now(),
        }),
      )
    }
    const pages: string[] = JSON.parse(sessionStorage.getItem(PAGES) || '[]')
    if (pages[pages.length - 1] !== path) sessionStorage.setItem(PAGES, JSON.stringify([...pages, path].slice(-5)))
  } catch {
    /* storage unavailable: attribution is optional */
  }
}

/** The details to store with an enquiry, or null if nothing was recorded. */
export function currentAttribution(): Attribution | null {
  try {
    const saved = JSON.parse(localStorage.getItem(FIRST_TOUCH) || 'null')
    if (!saved) return null
    const pages: string[] = JSON.parse(sessionStorage.getItem(PAGES) || '[]')
    const before = pages.filter((p) => p !== location.pathname).pop() ?? ''
    return { ...saved, sourcePage: cut(before, 200) }
  } catch {
    return null
  }
}
