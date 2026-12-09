import { DEFAULT_PAGES, PAGE_LABELS } from '../../lib/defaults'
import type { PageKey, PageVisibility } from '../../lib/types'
import { Card, PageTitle, Spinner, Toggle } from '../components/ui'
import { SaveBar, useDocEditor } from '../components/useDocEditor'

const NOTES: Partial<Record<PageKey, string>> = {
  team: 'Keep Off until real, approved team profiles are added.',
  testimonials: 'The full testimonials page. Featured testimonials on the homepage are controlled separately.',
  projects: 'Also hides project pages and the project sections on the homepage.',
  careers: 'Switch Off when you are not taking applications.',
  contact: 'Also hides the enquiry buttons and the contact details in the footer.',
}

export default function PagesVisibility() {
  const ed = useDocEditor('settings', 'pages', { visible: DEFAULT_PAGES })
  if (ed.loading) return <Spinner />
  const vis = { ...DEFAULT_PAGES, ...(ed.values.visible as PageVisibility) }
  return (
    <>
      <PageTitle
        title="Page visibility"
        intro="Switch a page Off to remove it from the menus, footer and sitemap, and block its address for visitors. Its content is kept and comes back when you switch it On. The Home page is always On."
      />
      <Card>
        <Toggle id="pg-home" label="Home" help="Always On." checked onChange={() => {}} />
        {(Object.keys(PAGE_LABELS) as PageKey[]).map((k) => (
          <div key={k} className="border-t border-black/10 pt-5">
            <Toggle id={`pg-${k}`} label={PAGE_LABELS[k].label} help={NOTES[k]} checked={vis[k]} onChange={(v) => ed.setValues({ ...ed.values, visible: { ...vis, [k]: v } })} />
            <a className="mt-1 inline-block text-xs underline" href={PAGE_LABELS[k].path} target="_blank" rel="noopener">
              Preview page{!vis[k] ? ' (only you can see it while it is Off)' : ''}
            </a>
          </div>
        ))}
      </Card>
      <p className="mb-4 text-sm text-stone">The sitemap for Google updates at the next daily rebuild.</p>
      <SaveBar dirty={ed.dirty} saving={ed.saving} onSave={() => ed.save()} onCancel={ed.reset} />
    </>
  )
}
