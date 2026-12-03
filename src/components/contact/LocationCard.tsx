import { useState } from 'react'
import type { ContactLocation } from '../../lib/types'
import { isValidUrl } from '../../lib/format'
import { handCircle } from '../../lib/handDrawn'
import { useSite } from '../../context/SiteContext'
import { Reveal } from '../ui/Reveal'
import { PHONE_PATH, WHATSAPP_PATH } from '../ui/SocialIcons'

function validCoords(l: ContactLocation) {
  return (
    typeof l.lat === 'number' &&
    typeof l.lng === 'number' &&
    Math.abs(l.lat) <= 90 &&
    Math.abs(l.lng) <= 180 &&
    !(l.lat === 0 && l.lng === 0)
  )
}

/** Map link that opens the visitor's maps app. Uses a standard link, so no paid map service is involved. */
export function mapsLink(l: ContactLocation): string | null {
  if (l.mapUrl && isValidUrl(l.mapUrl)) return l.mapUrl
  if (validCoords(l)) return `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`
  if (l.address.trim()) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address.trim())}`
  return null
}

/**
 * A free map embed with no key: OpenStreetMap when exact coordinates are entered,
 * otherwise Google Maps' public embed for the address.
 */
export function mapEmbed(l: ContactLocation): string | null {
  if (validCoords(l)) {
    const lat = l.lat as number
    const lng = l.lng as number
    const d = 0.006
    const bbox = [lng - d, lat - d * 0.75, lng + d, lat + d * 0.75].map((n) => n.toFixed(6)).join(',')
    return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`
  }
  if (l.address.trim()) return `https://maps.google.com/maps?q=${encodeURIComponent(l.address.trim())}&z=15&output=embed`
  return null
}

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`
export const waHref = (num: string) => `https://wa.me/${num.replace(/\D/g, '')}`

const RING_A = handCircle(50, 50, 49, 21, { overlap: 0.06, wobble: 0.01, drift: 0.02 })
const RING_B = handCircle(50, 50, 52.5, 34, { overlap: 0.1, wobble: 0.014, drift: -0.03 })

/** A round map. Visitors tap it to move and zoom; until then it is a calm, toned picture. */
export function RoundMap({ location, className = '', ringColor = '#C8705A', compact = false }: { location: ContactLocation; className?: string; ringColor?: string; compact?: boolean }) {
  const [live, setLive] = useState(false)
  const src = mapEmbed(location)
  if (!src) return null
  return (
    <div className={`relative aspect-square ${className}`}>
      <div className="absolute inset-0 overflow-hidden rounded-full bg-sand">
        {/* The map is drawn much larger than the circle and centred, so only the middle of it shows.
            The map's own labels and links in its corners (such as "Report a problem") stay out of sight. */}
        <iframe
          title={`Map showing ${location.label}`}
          src={src}
          loading="lazy"
          className={`absolute left-1/2 top-1/2 h-[max(170%,640px)] w-[max(170%,640px)] max-w-none -translate-x-1/2 -translate-y-1/2 border-0 transition-[filter] duration-700 ${live ? '' : 'pointer-events-none [filter:grayscale(0.9)_contrast(1.05)_sepia(0.2)]'}`}
          tabIndex={live ? 0 : -1}
        />
      </div>
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <circle cx="50" cy="50" r="49.6" fill="none" stroke={compact ? ringColor : "#1d1b19"} strokeWidth={compact ? 2.2 : 1.2} />
        {!compact && <path d={RING_A} pathLength={1} fill="none" stroke={ringColor} strokeWidth="0.7" strokeLinecap="round" className="hand-draw" style={{ ['--draw' as string]: '1.6s' }} />}
        {!compact && <path d={RING_B} pathLength={1} fill="none" stroke={ringColor} strokeOpacity="0.55" strokeWidth="0.45" strokeLinecap="round" className="hand-draw" style={{ ['--draw' as string]: '1.6s', ['--delay' as string]: '0.5s' }} />}
      </svg>
      {!live && !compact && (
        <>
          <span className="map-pulse pointer-events-none absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: ringColor }} aria-hidden="true" />
          <button
            type="button"
            onClick={() => setLive(true)}
            className="absolute bottom-[9%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-4 py-2 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-bone shadow-lg transition hover:bg-clay"
          >
            Explore the map
          </button>
        </>
      )}
    </div>
  )
}

function Action({ href, label, icon, external, primary }: { href: string; label: string; icon?: string; external?: boolean; primary?: boolean }) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={`group flex min-h-[46px] items-center justify-center gap-2 border px-4 text-[0.68rem] font-semibold uppercase tracking-[0.16em] transition ${
        primary ? 'border-ink bg-ink text-bone hover:bg-clay hover:border-clay' : 'border-ink/25 text-ink hover:border-ink hover:bg-ink hover:text-bone'
      }`}
    >
      {icon && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true">
          <path d={icon} />
        </svg>
      )}
      {label}
      {external && <span className="sr-only">(opens in a new tab)</span>}
    </a>
  )
}

const PIN_PATH = 'M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z'

export function LocationCard({ location, index, wide = false }: { location: ContactLocation; index: number; wide?: boolean }) {
  const { site } = useSite()
  const link = mapsLink(location)
  const phone = location.phone || site.phone
  const hasMap = Boolean(mapEmbed(location))
  return (
    <article className={`grid items-center gap-8 bg-paper p-6 sm:p-10 ${wide && hasMap ? 'md:grid-cols-[minmax(0,20rem)_1fr] md:gap-14' : ''}`}>
      {hasMap && (
        <Reveal className="mx-auto w-full max-w-[20rem] p-3">
          <RoundMap location={location} />
        </Reveal>
      )}
      <Reveal delay={100}>
        <p className="eyebrow text-clay">Location {String(index + 1).padStart(2, '0')}</p>
        <h3 className="mt-3 text-3xl">{location.label}</h3>
        {location.address && <p className="mt-3 whitespace-pre-line leading-relaxed text-stone">{location.address}</p>}
        <div className="mt-3 space-y-1 text-[0.95rem]">
          {phone && (
            <p>
              <span className="text-stone">Phone </span>
              <a href={telHref(phone)} className="underline-offset-4 hover:underline">{phone}</a>
            </p>
          )}
          {location.email && (
            <p>
              <span className="text-stone">Email </span>
              <a href={`mailto:${location.email}`} className="break-all underline-offset-4 hover:underline">{location.email}</a>
            </p>
          )}
        </div>
        <div className="mt-7 grid grid-cols-2 gap-2">
          {link && <Action href={link} label="Directions" icon={PIN_PATH} external />}
          {phone && <Action href={telHref(phone)} label="Call" icon={PHONE_PATH} />}
          {site.whatsapp && <Action href={waHref(site.whatsapp)} label="WhatsApp" icon={WHATSAPP_PATH} external />}
          <Action href="#enquiry" label="Plan a visit" primary />
        </div>
      </Reveal>
    </article>
  )
}
