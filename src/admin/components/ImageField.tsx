import { useRef, useState } from 'react'
import type { ImageAsset } from '../../lib/types'
import { emptyImage, focusPosition, imageUrl, uploadImage, uploadsConfigured } from '../../lib/images'
import { errorText, MoveButtons, move, useToast } from './ui'

function Thumb({ src, className = '', image }: { src: string; className?: string; image?: ImageAsset }) {
  return src ? (
    <img
      src={imageUrl(src, 400)}
      alt=""
      style={{ objectPosition: focusPosition(image) }}
      className={`h-full w-full ${image?.fit === 'contain' ? 'bg-neutral-100 object-contain' : 'object-cover'} ${className}`}
    />
  ) : (
    <div className={`flex h-full w-full items-center justify-center bg-neutral-100 text-xs text-neutral-500 ${className}`}>No image</div>
  )
}

function useUploader() {
  const toast = useToast()
  const [progress, setProgress] = useState<number | null>(null)
  const upload = async (file: File): Promise<Partial<ImageAsset> | null> => {
    try {
      setProgress(0)
      const r = await uploadImage(file, setProgress)
      return { src: r.src, width: r.width, height: r.height }
    } catch (e) {
      toast(errorText(e), 'error')
      return null
    } finally {
      setProgress(null)
    }
  }
  return { upload, progress }
}

function ImageDetails({ image, onChange, idPrefix }: { image: ImageAsset; onChange: (i: ImageAsset) => void; idPrefix: string }) {
  return (
    <div className="grid flex-1 gap-3">
      <div>
        <label htmlFor={`${idPrefix}-alt`} className="block text-xs font-medium">
          Alt text <span className="font-normal text-stone">(describes the photo for screen readers and Google)</span>
        </label>
        <input id={`${idPrefix}-alt`} className="a-input mt-1" value={image.alt} onChange={(e) => onChange({ ...image, alt: e.target.value })} placeholder="e.g. Living room with double-height window" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-cap`} className="block text-xs font-medium">Caption <span className="font-normal text-stone">(optional, shown under the photo)</span></label>
        <input id={`${idPrefix}-cap`} className="a-input mt-1" value={image.caption ?? ''} onChange={(e) => onChange({ ...image, caption: e.target.value })} />
      </div>
      {image.src && <CropControl image={image} onChange={onChange} />}
      <details className="text-xs">
        <summary className="cursor-pointer text-stone">Use an image address instead of uploading</summary>
        <input
          className="a-input mt-2"
          value={image.src}
          onChange={(e) => onChange({ ...image, src: e.target.value.trim(), width: undefined, height: undefined })}
          placeholder="https://res.cloudinary.com/… or /images/photo.jpg"
          aria-label="Image address"
        />
      </details>
    </div>
  )
}

const SHAPES = [
  { label: 'Wide (home carousel)', aspect: 'aspect-[16/9]' },
  { label: 'Landscape card', aspect: 'aspect-[4/3]' },
  { label: 'Portrait card', aspect: 'aspect-[4/5]' },
]

/** Lets the admin click the important part of a photo, so crops on the website keep it in view. */
function CropControl({ image, onChange }: { image: ImageAsset; onChange: (i: ImageAsset) => void }) {
  const x = image.focusX ?? 50
  const y = image.focusY ?? 50
  const whole = image.fit === 'contain'
  const changed = image.focusX !== undefined || image.focusY !== undefined || whole
  return (
    <details className="rounded border border-black/10 p-3 text-xs" open={changed || undefined}>
      <summary className="cursor-pointer font-medium">Adjust cropping{changed ? ' (adjusted)' : ''}</summary>
      <p className="mt-2 text-stone">
        The website fits photos into set shapes, so edges can be trimmed. Click the most important part of the photo and the crops below will keep it in view.
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <button
          type="button"
          className="relative block w-full cursor-crosshair overflow-hidden rounded bg-neutral-100"
          aria-label="Click to set the focus point of this photo"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const fx = Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)))
            const fy = Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)))
            onChange({ ...image, focusX: fx, focusY: fy })
          }}
        >
          <img src={imageUrl(image.src, 800)} alt="" className="block h-auto w-full" draggable={false} />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink/60 shadow"
            style={{ left: `${x}%`, top: `${y}%` }}
          />
        </button>
        <div className="grid grid-cols-3 content-start gap-2">
          {SHAPES.map((sh) => (
            <figure key={sh.label}>
              <div className={`${sh.aspect} overflow-hidden rounded bg-neutral-100`}>
                <img
                  src={imageUrl(image.src, 400)}
                  alt=""
                  style={{ objectPosition: `${x}% ${y}%` }}
                  className={`h-full w-full ${whole ? 'object-contain' : 'object-cover'}`}
                />
              </div>
              <figcaption className="mt-1 text-[0.65rem] leading-tight text-stone">{sh.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={whole} onChange={(e) => onChange({ ...image, fit: e.target.checked ? 'contain' : undefined })} />
          Show the whole photo, never crop it (adds plain margins)
        </label>
        {changed && (
          <button type="button" className="underline" onClick={() => onChange({ ...image, focusX: undefined, focusY: undefined, fit: undefined })}>
            Reset to centre
          </button>
        )}
      </div>
    </details>
  )
}

/** A single image (cover, hero, portrait…) with upload, alt text and caption. */
export function ImageField({ id, value, onChange }: { id: string; value: ImageAsset | null; onChange: (v: ImageAsset | null) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const { upload, progress } = useUploader()
  const image = value ?? emptyImage()
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-black/10 p-3 sm:flex-row">
      <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded sm:w-44">
        <Thumb src={image.src} image={image} />
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const r = await upload(f)
              if (r) onChange({ ...image, ...r })
            }}
          />
          <button type="button" className="a-btn" onClick={() => input.current?.click()} disabled={progress !== null || !uploadsConfigured}>
            {progress !== null ? `Uploading… ${progress}%` : image.src ? 'Replace photo' : 'Upload photo'}
          </button>
          {image.src && (
            <button type="button" className="a-link-danger" onClick={() => onChange(null)}>
              Remove
            </button>
          )}
        </div>
        {!uploadsConfigured && <p className="text-xs text-amber-700">Uploads are off until Cloudinary is set up (see the setup guide). You can paste an image address below.</p>}
        <ImageDetails image={image} onChange={(i) => onChange(i)} idPrefix={id} />
      </div>
    </div>
  )
}

/** A list of images (project gallery, about photos) with multi-upload, ordering, captions and visibility. */
export function ImageListField({
  id,
  value,
  onChange,
  coverId,
  onSetCover,
}: {
  id: string
  value: ImageAsset[]
  onChange: (v: ImageAsset[]) => void
  coverId?: string
  onSetCover?: (img: ImageAsset) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const { upload, progress } = useUploader()
  const [count, setCount] = useState<[number, number] | null>(null)
  const list = value ?? []

  const addFiles = async (files: FileList) => {
    let current = [...list]
    const arr = Array.from(files)
    for (let i = 0; i < arr.length; i++) {
      setCount([i + 1, arr.length])
      const r = await upload(arr[i])
      if (r) {
        current = [...current, { ...emptyImage(), ...r }]
        onChange(current)
      }
    }
    setCount(null)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          id={id}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            const files = e.target.files
            if (files?.length) addFiles(files).finally(() => (e.target.value = ''))
          }}
        />
        <button type="button" className="a-btn" onClick={() => input.current?.click()} disabled={progress !== null || !uploadsConfigured}>
          {count ? `Uploading ${count[0]} of ${count[1]}… ${progress ?? 0}%` : 'Upload photos'}
        </button>
        <button type="button" className="a-btn" onClick={() => onChange([...list, emptyImage()])}>
          Add by address
        </button>
        <span className="text-xs text-stone">{list.length} image{list.length === 1 ? '' : 's'} · JPEG, PNG or WebP, up to 10 MB each</span>
      </div>
      {!uploadsConfigured && <p className="mt-2 text-xs text-amber-700">Uploads are off until Cloudinary is set up (see the setup guide).</p>}
      <ol className="mt-4 space-y-3">
        {list.map((img, i) => (
          <li key={img.id} className={`flex flex-col gap-3 rounded-xl border p-3 sm:flex-row ${img.visible === false ? 'border-dashed border-black/20 bg-neutral-50' : 'border-black/10'}`}>
            <div className="flex items-start gap-3 sm:flex-col">
              <span className="text-xs font-medium text-stone">{i + 1}</span>
              <MoveButtons
                label={`image ${i + 1}`}
                onUp={i > 0 ? () => onChange(move(list, i, i - 1)) : undefined}
                onDown={i < list.length - 1 ? () => onChange(move(list, i, i + 1)) : undefined}
              />
            </div>
            <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded sm:w-40">
              <Thumb src={img.src} image={img} className={img.visible === false ? 'opacity-40' : ''} />
            </div>
            <div className="flex flex-1 flex-col gap-3">
              <ImageDetails image={img} idPrefix={`${id}-${img.id}`} onChange={(n) => onChange(list.map((x) => (x.id === img.id ? n : x)))} />
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={img.visible !== false} onChange={(e) => onChange(list.map((x) => (x.id === img.id ? { ...x, visible: e.target.checked } : x)))} />
                  Show on website
                </label>
                {onSetCover && img.src && (
                  coverId === img.src ? (
                    <span className="text-xs font-medium text-emerald-700">✓ Cover image</span>
                  ) : (
                    <button type="button" className="text-sm font-medium underline" onClick={() => onSetCover(img)}>
                      Use as cover
                    </button>
                  )
                )}
                <button type="button" className="a-link-danger ml-auto" onClick={() => onChange(list.filter((x) => x.id !== img.id))}>
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * All of a project's photos in one place: drop or choose them all at once, and they upload one after
 * another into a grid. The photo marked with the star is the cover. Click a photo to add alt text, a
 * caption or adjust its cropping.
 */
export function PhotoGrid({
  id,
  value,
  onChange,
  coverSrc,
  onSetCover,
}: {
  id: string
  value: ImageAsset[]
  /** Receives a function, so photos that finish uploading are never lost if something else changes meanwhile. */
  onChange: (update: (current: ImageAsset[]) => ImageAsset[]) => void
  coverSrc?: string
  onSetCover: (img: ImageAsset) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const { upload, progress } = useUploader()
  const [count, setCount] = useState<[number, number] | null>(null)
  const [over, setOver] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const list = value ?? []
  const busy = count !== null

  const addFiles = async (files: File[]) => {
    const images = files.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type))
    if (!images.length) return
    for (let i = 0; i < images.length; i++) {
      setCount([i + 1, images.length])
      const r = await upload(images[i])
      if (r) {
        const added = { ...emptyImage(), ...r }
        onChange((cur) => [...cur, added])
      }
    }
    setCount(null)
  }

  const set = (img: ImageAsset) => onChange((cur) => cur.map((x) => (x.id === img.id ? img : x)))
  const opened = list.find((x) => x.id === open)

  return (
    <div>
      <input
        ref={input}
        id={id}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          addFiles(files)
        }}
      />
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!busy && uploadsConfigured) setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          if (!busy && uploadsConfigured) addFiles(Array.from(e.dataTransfer.files))
        }}
        className={`rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${over ? 'border-clay bg-clay/10' : 'border-clay/40 bg-[#faf3ee]'}`}
      >
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-clay text-white" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
        </span>
        <p className="mt-2 font-semibold">{busy ? `Uploading ${count[0]} of ${count[1]}… ${progress ?? 0}%` : 'Drag all your photos here'}</p>
        {!busy && (
          <>
            <p className="text-sm text-stone">or</p>
            <button type="button" className="a-btn-primary mt-2" onClick={() => input.current?.click()} disabled={!uploadsConfigured}>
              Choose photos
            </button>
          </>
        )}
        <p className="mt-2 text-xs text-stone">Pick as many as you like at once · JPEG, PNG or WebP, up to 10 MB each</p>
        {!uploadsConfigured && <p className="mt-2 text-xs text-amber-700">Uploads are off until Cloudinary is set up (see the setup guide).</p>}
      </div>

      {(list.length > 0 || busy) && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((img, i) => {
            const isCover = !!img.src && img.src === coverSrc
            return (
              <li key={img.id} className={`group relative aspect-[4/3] overflow-hidden rounded-xl border ${open === img.id ? 'border-clay ring-2 ring-clay' : 'border-black/10'}`}>
                <button type="button" className="block h-full w-full" onClick={() => setOpen(open === img.id ? null : img.id)} aria-label={`Photo ${i + 1}: add a caption or adjust`}>
                  <Thumb src={img.src} image={img} className={img.visible === false ? 'opacity-35' : ''} />
                </button>
                {isCover && <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#C8705A] px-2 py-0.5 text-[0.68rem] font-bold text-white">Cover</span>}
                {img.visible === false && <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[0.68rem] text-white">Hidden</span>}
                <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/70 to-transparent p-1.5 pt-6 text-white">
                  <button type="button" title="Make this the cover" aria-label={`Make photo ${i + 1} the cover`} disabled={isCover || !img.src} onClick={() => onSetCover(img)} className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 hover:bg-white/35 disabled:opacity-40">★</button>
                  <button type="button" title="Move earlier" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => onChange((cur) => move(cur, i, i - 1))} className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 hover:bg-white/35 disabled:opacity-40">←</button>
                  <button type="button" title="Move later" aria-label={`Move photo ${i + 1} later`} disabled={i === list.length - 1} onClick={() => onChange((cur) => move(cur, i, i + 1))} className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 hover:bg-white/35 disabled:opacity-40">→</button>
                  <button type="button" title={img.visible === false ? 'Show on website' : 'Hide from website'} aria-label={`${img.visible === false ? 'Show' : 'Hide'} photo ${i + 1}`} onClick={() => set({ ...img, visible: img.visible === false })} className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 hover:bg-white/35">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{img.visible === false && <path d="M3 3l18 18" />}</svg>
                  </button>
                  <button type="button" title="Remove" aria-label={`Remove photo ${i + 1}`} onClick={() => { if (open === img.id) setOpen(null); onChange((cur) => cur.filter((x) => x.id !== img.id)) }} className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 hover:bg-red-600">✕</button>
                </div>
              </li>
            )
          })}
          {busy && (
            <li className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl bg-[#faf3ee] text-xs text-stone">
              <span>Uploading {count[0]} of {count[1]}</span>
              <span className="h-1.5 w-2/3 overflow-hidden rounded-full bg-clay/20"><span className="block h-full bg-clay transition-all" style={{ width: `${progress ?? 0}%` }} /></span>
            </li>
          )}
        </ul>
      )}

      {list.length > 0 && (
        <p className="mt-3 text-xs text-stone">
          ★ makes a photo the cover · ← → change the order · the eye hides a photo without deleting it · ✕ removes it. Click a photo to add a caption or adjust its cropping.
        </p>
      )}

      {opened && (
        <div className="mt-4 rounded-xl border border-clay/40 p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold">Photo {list.indexOf(opened) + 1}</p>
            <button type="button" className="text-sm underline" onClick={() => setOpen(null)}>Done</button>
          </div>
          <ImageDetails image={opened} idPrefix={`${id}-${opened.id}`} onChange={set} />
        </div>
      )}
    </div>
  )
}
