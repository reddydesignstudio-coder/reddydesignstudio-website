import { useEffect } from 'react'
import { imageUrl } from './images'

export const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://reddydesignstudio.com').replace(/\/$/, '')

interface SeoInput {
  title: string
  description?: string
  path?: string
  image?: string
  noindex?: boolean
}

function setMeta(attr: 'name' | 'property', key: string, value: string | undefined) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!value) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = value
}

/** Sets the page title, description, canonical link and social sharing tags. */
export function useSeo({ title, description, path, image, noindex }: SeoInput) {
  useEffect(() => {
    document.title = title
    const url = SITE_URL + (path ?? window.location.pathname)
    setMeta('name', 'description', description)
    setMeta('property', 'og:title', title)
    setMeta('property', 'og:description', description)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:image', image ? imageUrl(image, 1200) : undefined)
    setMeta('name', 'robots', noindex ? 'noindex, nofollow' : undefined)
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'canonical'
      document.head.appendChild(link)
    }
    link.href = url
  }, [title, description, path, image, noindex])
}
