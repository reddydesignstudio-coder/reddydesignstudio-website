import { useState } from 'react'
import { focusPosition, imageSrcSet, imageUrl } from '../../lib/images'
import type { ImageAsset } from '../../lib/types'
import { Placeholder } from './Placeholder'
import { useSite } from '../../context/SiteContext'

interface Props {
  image: ImageAsset | null | undefined
  sizes?: string
  className?: string
  imgClassName?: string
  /** Load straight away (for the first screen). Otherwise the image loads as it nears the screen. */
  priority?: boolean
  placeholderLabel?: string
  tone?: 'light' | 'dark'
  fit?: 'cover' | 'contain'
  cornerLabel?: boolean
}

/** Responsive, lazy-loaded image that crops without distortion and falls back to a placeholder. */
export function SmartImage({
  image,
  sizes = '100vw',
  className = '',
  imgClassName = '',
  priority = false,
  placeholderLabel,
  tone,
  fit = 'cover',
  cornerLabel = false,
}: Props) {
  const { site } = useSite()
  // If a watermarked photo ever fails to load, fall back to the plain photo instead of a broken image.
  const [wmFailed, setWmFailed] = useState(false)
  const wm = wmFailed ? null : site.watermark
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const mode = image?.fit === 'contain' ? 'contain' : fit
  if (!image?.src || failed) {
    return (
      <div className={className}>
        <Placeholder label={failed ? 'Image unavailable' : placeholderLabel} tone={tone} corner={cornerLabel} />
      </div>
    )
  }
  return (
    <div className={`overflow-hidden bg-sand ${className}`}>
      <img
        src={imageUrl(image.src, 1600, wm)}
        srcSet={imageSrcSet(image.src, image.width, wm)}
        sizes={sizes}
        alt={image.alt || ''}
        width={image.width}
        height={image.height}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={() => (wm?.enabled && !wmFailed ? setWmFailed(true) : setFailed(true))}
        onLoad={() => setLoaded(true)}
        style={{ objectPosition: focusPosition(image) }}
        className={`h-full w-full ${mode === 'cover' ? 'object-cover' : 'object-contain'} transition-opacity duration-700 ${loaded ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
      />
    </div>
  )
}
