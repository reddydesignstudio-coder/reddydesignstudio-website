import { DEFAULT_SITE, PAGE_LABELS } from '../../lib/defaults'
import type { SeoEntry, Watermark } from '../../lib/types'
import { useState } from 'react'
import { cloudinaryId, uploadImage, uploadsConfigured } from '../../lib/images'
import { errorText, useToast } from '../components/ui'
import { Card, PageTitle, Spinner } from '../components/ui'
import { FieldControl } from '../components/Form'
import { SaveBar, useDocEditor } from '../components/useDocEditor'

const SEO_PAGES = [{ key: 'home', label: 'Home' }, ...Object.entries(PAGE_LABELS).map(([key, v]) => ({ key, label: v.label }))]

export default function SiteSeo() {
  const ed = useDocEditor('settings', 'site', DEFAULT_SITE as unknown as Record<string, unknown>)
  const toast = useToast()
  const [wmBusy, setWmBusy] = useState(false)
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
      <WatermarkCard
        value={v.watermark as Watermark | undefined}
        busy={wmBusy}
        onChange={async (next) => {
          if (next.enabled && !next.overlayId) {
            setWmBusy(true)
            try {
              const blob = await (await fetch('/watermark.png')).blob()
              const r = await uploadImage(new File([blob], 'studio-watermark.png', { type: 'image/png' }))
              next = { ...next, overlayId: cloudinaryId(r.src) }
            } catch (e) {
              toast(errorText(e), 'error')
              setWmBusy(false)
              return
            }
            setWmBusy(false)
          }
          set('watermark')(next)
        }}
      />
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

const PREVIEW_W = { small: '18%', medium: '24%', large: '30%' }

function WatermarkCard({ value, busy, onChange }: { value?: Watermark; busy: boolean; onChange: (w: Watermark) => void }) {
  const wm: Watermark = { enabled: false, overlayId: '', size: 'medium', ...value }
  const size = wm.size ?? 'medium'
  return (
    <Card
      title="Photo watermark"
      help="Adds your logo and phone number to the bottom-right corner of every photo you upload, as it is shown on the website. Your original photos are never changed, so you can switch it off at any time. The photos that came with the website are not watermarked."
    >
      <div className="grid gap-6 sm:grid-cols-[1fr_16rem]">
        <div className="relative overflow-hidden rounded-xl bg-sand">
          <img src="/images/home-intro.jpg" alt="Example photo with the watermark" className="block w-full" />
          {wm.enabled && (
            <img src="/watermark.png" alt="" className="absolute opacity-[0.85]" style={{ width: PREVIEW_W[size], right: '2%', bottom: '3%' }} />
          )}
        </div>
        <div className="space-y-5">
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-black/[0.08] p-4">
            <span>
              <span className="block text-sm font-medium">Watermark my photos</span>
              <span className="block text-xs text-stone">{wm.enabled ? 'On' : 'Off'}</span>
            </span>
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={wm.enabled}
              disabled={busy || (!uploadsConfigured && !wm.overlayId)}
              onChange={(e) => onChange({ ...wm, enabled: e.target.checked })}
            />
          </label>
          <fieldset disabled={!wm.enabled}>
            <legend className="text-sm font-medium">Size</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['small', 'medium', 'large'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChange({ ...wm, size: s })}
                  className={`rounded-xl border px-3 py-2 text-sm capitalize transition disabled:opacity-40 ${size === s ? 'border-ink bg-ink text-white' : 'border-black/[0.12] bg-white hover:border-black/30'}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </fieldset>
          {busy && <p className="text-xs text-stone">Preparing the watermark…</p>}
          {!uploadsConfigured && <p className="text-xs text-red-700">Connect Cloudinary first (setup guide, Step 4).</p>}
          <p className="text-xs text-stone">Click Save at the bottom of the page to apply it.</p>
        </div>
      </div>
    </Card>
  )
}
