import { DEFAULT_SITE, PAGE_LABELS } from '../../lib/defaults'
import type { SeoEntry } from '../../lib/types'
import { Card, PageTitle, Spinner } from '../components/ui'
import { FieldControl } from '../components/Form'
import { SaveBar, useDocEditor } from '../components/useDocEditor'

const SEO_PAGES = [{ key: 'home', label: 'Home' }, ...Object.entries(PAGE_LABELS).map(([key, v]) => ({ key, label: v.label }))]

export default function SiteSeo() {
  const ed = useDocEditor('settings', 'site', DEFAULT_SITE as unknown as Record<string, unknown>)
  if (ed.loading) return <Spinner />
  const v = ed.values
  const seo = { ...DEFAULT_SITE.seo, ...(v.seo as Record<string, SeoEntry>) }
  const set = (k: string) => (x: unknown) => ed.setValues({ ...v, [k]: x })
  const setSeo = (page: string, patch: Partial<SeoEntry>) => ed.setValues({ ...v, seo: { ...seo, [page]: { ...seo[page], ...patch } } })

  return (
    <>
      <PageTitle title="Site-wide content & SEO" intro="Text used across the whole website, and how each page appears in Google and when shared." />
      <Card title="Studio">
        <FieldControl field={{ key: 'studioName', label: 'Studio name', type: 'text', help: 'Always use the full name: Prashanth Reddy Design Studio.' }} value={v.studioName} onChange={set('studioName')} />
        <FieldControl field={{ key: 'tagline', label: 'Tagline', type: 'text' }} value={v.tagline} onChange={set('tagline')} />
        <FieldControl field={{ key: 'shortIntro', label: 'One-line description', type: 'textarea', rows: 2 }} value={v.shortIntro} onChange={set('shortIntro')} />
        <FieldControl field={{ key: 'phone', label: 'Phone number', type: 'text', help: 'Shown in the home page header and menu, e.g. +91 88860 23222.' }} value={v.phone} onChange={set('phone')} />
        <FieldControl field={{ key: 'whatsapp', label: 'WhatsApp number', type: 'text', help: 'Country code and number, digits only, e.g. 918886023222. Used for the WhatsApp buttons. Leave empty to hide them.' }} value={v.whatsapp} onChange={set('whatsapp')} />
        <FieldControl field={{ key: 'footerNote', label: 'Footer contact line', type: 'text', help: 'Shown in the footer when no locations are switched On. Leave empty to show “Hyderabad, India”.' }} value={v.footerNote} onChange={set('footerNote')} />
        <FieldControl field={{ key: 'defaultShareImage', label: 'Default sharing image address', type: 'url', help: 'Shown when the site is shared on WhatsApp or social media. Paste the address of an uploaded photo (1200 × 630 works best).' }} value={v.defaultShareImage} onChange={set('defaultShareImage')} />
      </Card>
      <Card title="Search engine titles and descriptions" help="Titles are best under 60 characters and descriptions under 155. Project and service pages have their own fields.">
        {SEO_PAGES.map((p) => (
          <fieldset key={p.key} className="border-t border-black/10 pt-4 first:border-0 first:pt-0">
            <legend className="text-sm font-semibold">{p.label}</legend>
            <div className="mt-2 space-y-3">
              <input aria-label={`${p.label} page title`} className="a-input" value={seo[p.key]?.title ?? ''} maxLength={90} onChange={(e) => setSeo(p.key, { title: e.target.value })} />
              <textarea aria-label={`${p.label} description`} className="a-input" rows={2} value={seo[p.key]?.description ?? ''} maxLength={200} onChange={(e) => setSeo(p.key, { description: e.target.value })} />
            </div>
          </fieldset>
        ))}
      </Card>
      <SaveBar dirty={ed.dirty} saving={ed.saving} onSave={() => ed.save()} onCancel={ed.reset} />
    </>
  )
}
