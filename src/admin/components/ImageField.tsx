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
