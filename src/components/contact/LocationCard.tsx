import type { ContactLocation } from '../../lib/types'
import { isValidUrl } from '../../lib/format'
import { Reveal } from '../ui/Reveal'
import { Arrow } from '../ui/Bits'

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
  return null
}

/** OpenStreetMap's free embed. Needs exact coordinates, so it is only shown when they are entered. */
function embedUrl(lat: number, lng: number) {
  const d = 0.006
  const bbox = [lng - d, lat - d * 0.75, lng + d, lat + d * 0.75].map((n) => n.toFixed(6)).join(',')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`
}

export function LocationCard({ location, index }: { location: ContactLocation; index: number }) {
  const link = mapsLink(location)
  const coords = validCoords(location)
  return (
    <article className="grid items-center gap-10 border-t border-ink/10 pt-12 first:border-0 first:pt-0 sm:grid-cols-[minmax(0,24rem)_1fr] sm:gap-16 lg:gap-24">
      {coords && (
        <Reveal className="mx-auto w-full max-w-[24rem]">
          <div className="relative aspect-square w-full">
            {/* A true circle: the map is clipped with clip-path, not rounded corners. */}
            <div className="absolute inset-0 overflow-hidden bg-sand [clip-path:circle(50%_at_50%_50%)]">
              <iframe
                title={`Map showing ${location.label}`}
                src={embedUrl(location.lat as number, location.lng as number)}
                loading="lazy"
                className="pointer-events-none h-[130%] w-[130%] -translate-x-[11.5%] -translate-y-[11.5%] border-0 [filter:grayscale(0.85)_contrast(1.05)_sepia(0.15)]"
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
            <span className="pointer-events-none absolute inset-0 rounded-full border-2 border-ink/80" aria-hidden="true" />
            <span className="pointer-events-none absolute inset-[-10px] rounded-full border border-ink/45" aria-hidden="true" />
          </div>
        </Reveal>
      )}
      <Reveal delay={100} className={coords ? '' : 'sm:col-span-2'}>
        <p className="eyebrow">Location {String(index + 1).padStart(2, '0')}</p>
        <h3 className="mt-3 text-3xl sm:text-4xl">{location.label}</h3>
        {location.address && <p className="mt-4 whitespace-pre-line leading-relaxed text-stone">{location.address}</p>}
        <div className="mt-5 space-y-1 text-[0.95rem]">
          {location.phone && (
            <p>
              <span className="text-stone">Phone </span>
              <a href={`tel:${location.phone.replace(/[^\d+]/g, '')}`} className="underline-offset-4 hover:underline">{location.phone}</a>
            </p>
          )}
          {location.email && (
            <p>
              <span className="text-stone">Email </span>
              <a href={`mailto:${location.email}`} className="underline-offset-4 hover:underline">{location.email}</a>
            </p>
          )}
        </div>
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="link-line mt-7">
            Open in Maps <span className="sr-only">(opens in a new tab)</span> <Arrow />
          </a>
        )}
      </Reveal>
    </article>
  )
}
