import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { listAll, patchOne } from '../api'
import type { Service } from '../../lib/types'
import { DEFAULT_SERVICES, servicePath } from '../../lib/defaults'
import { Badge, Empty, PageTitle, Spinner, Toggle, errorText, useToast } from '../components/ui'
import { SchemaForm, type SectionDef } from '../components/Form'
import { SaveBar, useDocEditor } from '../components/useDocEditor'

export function ServicesList() {
  const toast = useToast()
  const [list, setList] = useState<Service[] | null>(null)
  const load = () => listAll<Service>('services').then((l) => setList(l.sort((a, b) => a.order - b.order))).catch((e) => toast(errorText(e), 'error'))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!list) return <Spinner />
  return (
    <>
      <PageTitle title="Services" intro="Edit the text and image for each service, or hide a service. To hide the whole Services page, use Page visibility." />
      {list.length === 0 ? (
        <Empty title="Services have not been set up">Go to Overview and click “Install starter content”.</Empty>
      ) : (
        <ul className="divide-y divide-black/10 rounded-lg border border-black/10 bg-white">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <Link to={`/admin/services/${s.id}`} className="font-medium hover:underline">{s.title}</Link>
                <div className="mt-1"><Badge tone={s.visible ? 'green' : 'grey'}>{s.visible ? 'Shown' : 'Hidden'}</Badge></div>
              </div>
              <div className="w-40">
                <Toggle
                  id={`vis-${s.id}`}
                  label="Show"
                  checked={s.visible}
                  onChange={async (v) => {
                    try {
                      await patchOne('services', s.id, { visible: v })
                      load()
                    } catch (e) {
                      toast(errorText(e), 'error')
                    }
                  }}
                />
              </div>
              <Link to={`/admin/services/${s.id}`} className="a-btn">Edit</Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-stone">Imported Furniture has its own page. Edit its full content under “Imported Furniture”; this list controls its card on the Services page.</p>
    </>
  )
}

const SECTIONS: SectionDef[] = [
  {
    title: 'Content',
    fields: [
      { key: 'title', label: 'Service name', type: 'text', required: true },
      { key: 'summary', label: 'Short description', type: 'textarea', rows: 2, help: 'Shown on the homepage and Services page.' },
      { key: 'body', label: 'Full description', type: 'textarea', rows: 8, help: 'Separate paragraphs with an empty line.' },
      { key: 'highlights', label: '“What it can include” list', type: 'lines' },
      { key: 'image', label: 'Image', type: 'image' },
    ],
  },
  {
    title: 'Display',
    fields: [
      { key: 'visible', label: 'Show this service on the website', type: 'toggle' },
      { key: 'order', label: 'Position', type: 'number', help: 'Lower numbers appear first.' },
    ],
  },
  {
    title: 'Search engines (optional)',
    fields: [
      { key: 'seoTitle', label: 'Page title for Google', type: 'text', maxLength: 70 },
      { key: 'seoDescription', label: 'Description for Google', type: 'textarea', rows: 2, maxLength: 160 },
    ],
  },
]

export function ServiceEditor() {
  const { id = '' } = useParams()
  const defaults = (DEFAULT_SERVICES.find((s) => s.id === id) ?? DEFAULT_SERVICES[0]) as unknown as Record<string, unknown>
  const ed = useDocEditor('services', id, { ...defaults, id })
  if (ed.loading) return <Spinner />
  return (
    <>
      <PageTitle
        title={String(ed.values.title)}
        intro={<Link to="/admin/services" className="underline">← All services</Link>}
        actions={<a className="a-btn" target="_blank" rel="noopener" href={servicePath(id)}>View page</a>}
      />
      <SchemaForm sections={SECTIONS} values={ed.values} onChange={ed.setValues} />
      <SaveBar dirty={ed.dirty} saving={ed.saving} onSave={() => ed.save()} onCancel={ed.reset} />
    </>
  )
}
