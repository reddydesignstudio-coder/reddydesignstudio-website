import { siFacebook, siHouzz, siInstagram, siPinterest, siWhatsapp, siX, siYoutube } from 'simple-icons'
import type { SocialLink } from '../../lib/types'
import { isValidUrl } from '../../lib/format'

// Brand marks from the open-source Simple Icons set (CC0). LinkedIn's mark is drawn here
// because Simple Icons no longer includes it.
const PATHS: Record<string, string> = {
  instagram: siInstagram.path,
  facebook: siFacebook.path,
  youtube: siYoutube.path,
  pinterest: siPinterest.path,
  x: siX.path,
  twitter: siX.path,
  houzz: siHouzz.path,
  linkedin:
    'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
}

const GENERIC = 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2c.9 0 2.2 1.7 2.8 5H9.2C9.8 5.7 11.1 4 12 4zm-3 .6A13 13 0 0 0 7.2 9H4.9A8 8 0 0 1 9 4.6zM4.3 11h2.8a19 19 0 0 0 0 2H4.3a8 8 0 0 1 0-2zm.6 4h2.3c.3 1.7.9 3.2 1.8 4.4A8 8 0 0 1 4.9 15zM12 20c-.9 0-2.2-1.7-2.8-5h5.6c-.6 3.3-1.9 5-2.8 5zm3-.6c.9-1.2 1.5-2.7 1.8-4.4h2.3a8 8 0 0 1-4.1 4.4zM16.9 13a19 19 0 0 0 0-2h2.8a8 8 0 0 1 0 2zm-.1-4a13 13 0 0 0-1.8-4.4A8 8 0 0 1 19.1 9zM9.1 11h5.8a17 17 0 0 1 0 2H9.1a17 17 0 0 1 0-2z'

export function activeSocial(links: SocialLink[]): SocialLink[] {
  return links.filter((l) => l.enabled && isValidUrl(l.url))
}

export function SocialIcons({ links, className = '' }: { links: SocialLink[]; className?: string }) {
  const active = activeSocial(links)
  if (!active.length) return null
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label="Social media">
      {active.map((l) => (
        <li key={l.id}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-current/30 opacity-80 transition hover:opacity-100 hover:bg-bone/10"
            aria-label={`${l.label} (opens in a new tab)`}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
              <path d={PATHS[l.id] ?? GENERIC} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  )
}

export const WHATSAPP_PATH = siWhatsapp.path
export const PHONE_PATH =
  'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z'

/** Small icon-only social links, for the home page and its menu. */
export function SocialIconRow({ links, className = '' }: { links: SocialLink[]; className?: string }) {
  const active = activeSocial(links)
  if (!active.length) return null
  return (
    <ul className={`flex items-center gap-4 ${className}`} aria-label="Social media">
      {active.map((l) => (
        <li key={l.id}>
          <a href={l.url} target="_blank" rel="noopener noreferrer" className="block p-1 opacity-85 transition hover:opacity-100" aria-label={`${l.label} (opens in a new tab)`}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
              <path d={PATHS[l.id] ?? GENERIC} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  )
}
