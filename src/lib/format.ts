const nf = new Intl.NumberFormat('en-IN')

export function formatArea(value: number | null | undefined, unit: 'sq. ft.' | 'sq. yd.'): string | null {
  if (value === null || value === undefined || Number.isNaN(value) || value <= 0) return null
  return `${nf.format(value)} ${unit}`
}

export function paragraphs(text: string | undefined): string[] {
  return (text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

export const CATEGORY_LABEL: Record<string, string> = { residential: 'Residential', commercial: 'Commercial' }

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export function formatDate(ms: number | undefined): string {
  if (!ms) return ''
  return new Date(ms).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

export function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}
