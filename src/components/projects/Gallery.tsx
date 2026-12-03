import { useCallback, useEffect, useRef, useState } from 'react'
import type { ImageAsset } from '../../lib/types'
import { imageUrl } from '../../lib/images'
import { SmartImage } from '../ui/SmartImage'
import { Reveal } from '../ui/Reveal'
import { Arrow } from '../ui/Bits'
import { useSite } from '../../context/SiteContext'

/** Mixed-orientation gallery (landscape, portrait, square) with a full-screen viewer. */
export function Gallery({ images, title }: { images: ImageAsset[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const items = images.filter((i) => i.visible !== false && i.src)
  if (!items.length) return null
  return (
    <>
      <div className="columns-1 gap-6 sm:columns-2 lg:gap-8 [&>*]:mb-6 lg:[&>*]:mb-8">
        {items.map((img, i) => (
          <figure key={img.id} className="break-inside-avoid">
            <button type="button" onClick={() => setOpen(i)} className="group block w-full cursor-zoom-in text-left" aria-label={`View larger: ${img.alt || `${title}, image ${i + 1}`}`}>
              <Reveal image delay={(i % 2) * 80}>
                <SmartImage
                  image={img}
                  className="w-full"
                  imgClassName="!h-auto transition-transform duration-[1.2s] ease-out group-hover:scale-[1.03]"
                  sizes="(min-width: 640px) 50vw, 100vw"
                />
              </Reveal>
            </button>
            {img.caption && <figcaption className="mt-3 text-sm text-stone">{img.caption}</figcaption>}
          </figure>
        ))}
      </div>
      {open !== null && <Lightbox items={items} start={open} onClose={() => setOpen(null)} title={title} />}
    </>
  )
}

function Lightbox({ items, start, onClose, title }: { items: ImageAsset[]; start: number; onClose: () => void; title: string }) {
  const { site } = useSite()
  const [i, setI] = useState(start)
  const ref = useRef<HTMLDivElement>(null)
  const touch = useRef<number | null>(null)
  const prev = useCallback(() => setI((v) => (v - 1 + items.length) % items.length), [items.length])
  const next = useCallback(() => setI((v) => (v + 1) % items.length), [items.length])

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', onKey)
      previouslyFocused?.focus()
    }
  }, [next, prev, onClose])

  const img = items[i]
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} gallery, image ${i + 1} of ${items.length}`}
      className="fixed inset-0 z-[70] flex flex-col bg-ink/[0.97] text-bone outline-none"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return
        const dx = e.changedTouches[0].clientX - touch.current
        touch.current = null
        if (dx < -45) next()
        if (dx > 45) prev()
      }}
    >
      <div className="flex items-center justify-between px-5 py-4 sm:px-8">
        <p className="text-sm tabular-nums text-bone/70">
          {i + 1} / {items.length}
        </p>
        <button type="button" onClick={onClose} className="carousel-btn" aria-label="Close gallery">
          <svg viewBox="0 0 12 12" className="h-3 w-3" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11" /></svg>
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-20">
        <img
          key={img.id}
          src={imageUrl(img.src, 2400, site.watermark)}
          alt={img.alt || ''}
          className="max-h-full max-w-full animate-[fade-in_0.4s_ease] object-contain"
        />
        {items.length > 1 && (
          <>
            <button type="button" onClick={prev} className="carousel-btn absolute left-3 top-1/2 hidden -translate-y-1/2 sm:flex" aria-label="Previous image">
              <Arrow className="h-3 w-6 rotate-180" />
            </button>
            <button type="button" onClick={next} className="carousel-btn absolute right-3 top-1/2 hidden -translate-y-1/2 sm:flex" aria-label="Next image">
              <Arrow />
            </button>
          </>
        )}
      </div>
      <p className="min-h-[3.5rem] px-5 py-4 text-center text-sm text-bone/75">{img.caption}</p>
    </div>
  )
}
