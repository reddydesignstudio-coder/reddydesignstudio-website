import type { ImageAsset, Watermark } from './types'

const CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
const PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET

export const uploadsConfigured = Boolean(CLOUD && PRESET)

/** The public Cloudinary account name and unsigned preset (both already in the site's code). */
export const cloudinarySettings = () => ({ cloud: String(CLOUD ?? ''), preset: String(PRESET ?? '') })

const isCloudinary = (src: string) => /res\.cloudinary\.com\/.+\/image\/upload\//.test(src)

const WM_SIZE = { small: 0.18, medium: 0.24, large: 0.3 }

/** The Cloudinary steps that place the studio watermark in the bottom-right corner, sized to the photo. */
function watermarkStep(wm?: Watermark | null): string {
  if (!wm?.enabled || !wm.overlayId) return ''
  const id = wm.overlayId.replace(/\//g, ':')
  const w = WM_SIZE[wm.size ?? 'medium']
  return `/l_${id}/c_scale,fl_relative,w_${w}/fl_layer_apply,g_south_east,x_0.025,y_0.035`
}

/**
 * Where a photo will be cropped to fit its frame: the frame's shape (width / height) and the focus point.
 * When the watermark is on, the photo is cropped to this shape first and the watermark placed after,
 * so the watermark always lands in the visible corner instead of being cut off.
 */
export interface CropFrame {
  aspect: number
  focusX?: number
  focusY?: number
  /** The photo's own size in pixels, as saved when it was uploaded. */
  width: number
  height: number
}

function cropStep(c?: CropFrame | null): string {
  if (!c || !c.width || !c.height || !c.aspect) return ''
  const own = c.width / c.height
  // Already the right shape (within 2%): nothing to cut.
  if (Math.abs(own / c.aspect - 1) < 0.02) return ''
  const w = own > c.aspect ? Math.round(c.height * c.aspect) : c.width
  const h = own > c.aspect ? c.height : Math.round(c.width / c.aspect)
  // Same rule as CSS object-position: the focus % slides the crop across the spare space.
  const x = Math.round(((c.width - w) * (c.focusX ?? 50)) / 100)
  const y = Math.round(((c.height - h) * (c.focusY ?? 50)) / 100)
  return `c_crop,w_${w},h_${h},x_${x},y_${y}/`
}

/** Returns an optimised URL. Cloudinary images are resized and converted to WebP/AVIF on the fly. */
export function imageUrl(src: string, width: number, wm?: Watermark | null, crop?: CropFrame | null): string {
  if (!src) return ''
  if (isCloudinary(src)) {
    const marked = Boolean(wm?.enabled && wm.overlayId)
    // Crop first, then watermark the cropped photo, then resize.
    const steps = marked ? `${cropStep(crop)}${watermarkStep(wm).slice(1)}/c_limit,w_${width}` : `c_limit,w_${width}`
    return src.replace('/image/upload/', `/image/upload/${steps}/f_auto,q_auto/`)
  }
  return src
}

/** The Cloudinary id of an uploaded image, from its address. */
export function cloudinaryId(src: string): string {
  const m = src.match(/\/image\/upload\/(?:[^/]*,[^/]*\/|v\d+\/)*(.+?)(\.\w+)?$/)
  return m ? m[1] : ''
}

const WIDTHS = [480, 768, 1080, 1440, 1920, 2560]

export function imageSrcSet(src: string, width?: number, wm?: Watermark | null, crop?: CropFrame | null): string | undefined {
  // Photos that ship with the website have an 800px copy beside them (name-800.jpg).
  if (src && /^\/images\/[\w-]+\.jpg$/.test(src) && width && width > 800) {
    return `${src.replace(/\.jpg$/, '-800.jpg')} 800w, ${src} ${width}w`
  }
  if (!src || !isCloudinary(src)) return undefined
  return WIDTHS.map((w) => `${imageUrl(src, w, wm, crop)} ${w}w`).join(', ')
}

/**
 * The shape (width / height) to give a photo's frame so the photo shows whole, kept between min and max
 * so a very tall or very wide photo doesn't take over the page. Uses the fallback when the size isn't known.
 */
export function frameAspect(image: Pick<ImageAsset, 'width' | 'height'> | null | undefined, min: number, max: number, fallback: number): number {
  if (!image?.width || !image?.height) return fallback
  return Math.min(max, Math.max(min, image.width / image.height))
}

/** CSS object-position for an image's chosen focus point (the part kept in view when cropped). */
export function focusPosition(image: Pick<ImageAsset, 'focusX' | 'focusY'> | null | undefined): string {
  return `${image?.focusX ?? 50}% ${image?.focusY ?? 50}%`
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

export function emptyImage(): ImageAsset {
  return { id: newId(), src: '', alt: '', caption: '', visible: true }
}

const MAX_EDGE = 2560

/** Shrinks very large photos in the browser before upload, to save free-plan storage. */
async function prepareFile(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size < 4_000_000) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88))
    return blob ?? file
  } catch {
    return file
  }
}

export interface UploadResult {
  src: string
  width: number
  height: number
}

/** Uploads one image to the studio's Cloudinary folder using the unsigned upload preset. */
export async function uploadImage(file: File, onProgress?: (pct: number) => void): Promise<UploadResult> {
  if (!uploadsConfigured) throw new Error('Photo uploads are not set up yet. Add the Cloudinary settings first.')
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (JPEG, PNG or WebP).')
  const body = await prepareFile(file)
  if (body.size > 10_000_000) throw new Error('This photo is larger than 10 MB, the free-plan limit. Please export a smaller version.')
  const form = new FormData()
  form.append('file', body)
  form.append('upload_preset', PRESET as string)
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({ src: data.secure_url, width: data.width, height: data.height })
        } else {
          reject(new Error(data?.error?.message || 'Upload failed. Please try again.'))
        }
      } catch {
        reject(new Error('Upload failed. Please try again.'))
      }
    }
    xhr.onerror = () => reject(new Error('Upload failed. Check your internet connection and try again.'))
    xhr.send(form)
  })
}
