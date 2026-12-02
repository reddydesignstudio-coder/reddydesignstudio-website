import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteOne, listAll, patchOne, saveOne, getOne } from '../api'
import type { Project, TeamMember, Testimonial } from '../../lib/types'
import { newId, imageUrl } from '../../lib/images'
import { Badge, Card, Empty, PageTitle, Spinner, Toggle, errorText, useConfirm, useToast } from '../components/ui'
import { SchemaForm, validateSchema, type SectionDef } from '../components/Form'
import { SaveBar, useWarnUnsaved } from '../components/useDocEditor'

type Kind = 'team' | 'testimonials'
type Item = (TeamMember | Testimonial) & { order: number; visible: boolean }

const CONFIG: Record<Kind, { title: string; singular: string; intro: string; page: string; blank: Record<string, unknown>; sections: SectionDef[]; name: (i: Item) => string }> = {
  team: {
    title: 'Team',
    singular: 'team member',
    intro: 'Add only real, approved profiles. The Team page starts switched Off; turn it On in Page visibility once profiles are ready.',
    page: '/team',
    blank: { name: '', role: '', bio: '', image: null, links: [], order: 99, visible: false },
    name: (i) => (i as TeamMember).name,
    sections: [
      {
        title: 'Profile',
        fields: [
          { key: 'name', label: 'Name', type: 'text', required: true },
          { key: 'role', label: 'Role or designation', type: 'text' },
          { key: 'bio', label: 'Short biography', type: 'textarea', rows: 4 },
          { key: 'image', label: 'Profile photo', type: 'image' },
          { key: 'links', label: 'Social or profile links (optional)', type: 'links' },
        ],
      },
      { title: 'Display', fields: [{ key: 'visible', label: 'Show on the website', type: 'toggle' }, { key: 'order', label: 'Position', type: 'number', help: 'Lower numbers appear first.' }] },
    ],
  },
  testimonials: {
    title: 'Testimonials',
    singular: 'testimonial',
    intro: 'Publish only real testimonials that the client has approved. Never write them on a client’s behalf.',
    page: '/testimonials',
    blank: { name: '', text: '', projectId: '', projectTitle: '', date: '', image: null, visible: false, featured: false, order: 99 },
    name: (i) => (i as Testimonial).name,
    sections: [
      {
        title: 'Testimonial',
        fields: [
          { key: 'name', label: 'Client name or approved display name', type: 'text', required: true },
          { key: 'text', label: 'Testimonial text', type: 'textarea', rows: 5, required: true },
          { key: 'date', label: 'Date (optional, if approved)', type: 'text', placeholder: 'e.g. March 2026' },
          { key: 'image', label: 'Client photo (optional)', type: 'image' },
        ],
      },
      {
        title: 'Display',
        fields: [
          { key: 'visible', label: 'Show on the website', type: 'toggle', help: 'Confirms the client approved publishing it.' },
          { key: 'featured', label: 'Feature on the homepage', type: 'toggle' },
          { key: 'order', label: 'Position', type: 'number' },
        ],
      },
    ],
  },
}

export function CollectionList({ kind }: { kind: Kind }) {
  const c = CONFIG[kind]
  const toast = useToast()
  const confirm = useConfirm()
  const [list, setList] = useState<Item[] | null>(null)
  const load = () => listAll<Item>(kind).then((l) => setList(l.sort((a, b) => a.order - b.order))).catch((e) => toast(errorText(e), 'error'))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind])
  if (!list) return <Spinner />
  return (
    <>
      <PageTitle title={c.title} intro={c.intro} actions={<Link to={`/admin/${kind}/new`} className="a-btn-primary">+ Add {c.singular}</Link>} />
      {list.length === 0 ? (
        <Empty title={`No ${c.title.toLowerCase()} yet`}>{kind === 'team' ? 'The Team page stays hidden from visitors until profiles are added and the page is switched On.' : 'The testimonials section stays hidden until you add one.'}</Empty>
      ) : (
        <ul className="divide-y divide-black/10 rounded-lg border border-black/10 bg-white">
          {list.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-neutral-100">{i.image?.src && <img src={imageUrl(i.image.src, 120)} alt="" className="h-full w-full object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <Link to={`/admin/${kind}/${i.id}`} className="font-medium hover:underline">{c.name(i) || '(no name)'}</Link>
                <div className="mt-1 flex gap-1.5">
                  <Badge tone={i.visible ? 'green' : 'grey'}>{i.visible ? 'Shown' : 'Hidden'}</Badge>
                  {(i as Testimonial).featured && <Badge tone="blue">On homepage</Badge>}
                </div>
              </div>
              <div className="w-36">
                <Toggle id={`v-${i.id}`} label="Show" checked={i.visible} onChange={async (v) => { try { await patchOne(kind, i.id, { visible: v }); load() } catch (e) { toast(errorText(e), 'error') } }} />
              </div>
              <Link to={`/admin/${kind}/${i.id}`} className="a-btn">Edit</Link>
              <button
                type="button"
                className="a-link-danger"
                onClick={async () => {
                  if (!(await confirm({ title: `Delete this ${c.singular}?`, body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true }))) return
                  try {
                    await deleteOne(kind, i.id)
                    toast('Deleted.')
                    load()
                  } catch (e) {
                    toast(errorText(e), 'error')
                  }
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function CollectionEditor({ kind }: { kind: Kind }) {
  const c = CONFIG[kind]
  const { id = 'new' } = useParams()
  const isNew = id === 'new'
  const nav = useNavigate()
  const toast = useToast()
  const [original, setOriginal] = useState<Record<string, unknown> | null>(null)
  const [v, setV] = useState<Record<string, unknown> | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const p = isNew ? Promise.resolve(c.blank) : getOne<Record<string, unknown>>(kind, id).then((d) => ({ ...c.blank, ...(d ?? {}) }))
    p.then((d) => {
      setOriginal(d)
      setV(d)
    }).catch((e) => toast(errorText(e), 'error'))
    if (kind === 'testimonials') listAll<Project>('projects').then(setProjects).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id])

  const dirty = JSON.stringify(v) !== JSON.stringify(original)
  useWarnUnsaved(dirty)
  if (!v) return <Spinner />

  const save = async () => {
    const errors = validateSchema(c.sections, v)
    if (errors.length) return toast(errors.join(' '), 'error')
    setSaving(true)
    try {
      const docId = isNew ? newId() : id
      await saveOne(kind, docId, v, isNew)
      setOriginal(v)
      toast('Saved.')
      if (isNew) nav(`/admin/${kind}/${docId}`, { replace: true })
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle title={isNew ? `New ${c.singular}` : String(v.name || c.singular)} intro={<Link to={`/admin/${kind}`} className="underline">← All {c.title.toLowerCase()}</Link>} />
      <SchemaForm sections={c.sections} values={v} onChange={setV} />
      {kind === 'testimonials' && (
        <Card title="Related project (optional)">
          <label htmlFor="proj" className="block text-sm font-medium">Project</label>
          <select
            id="proj"
            className="a-input mt-1.5"
            value={String(v.projectId ?? '')}
            onChange={(e) => {
              const p = projects.find((x) => x.id === e.target.value)
              setV({ ...v, projectId: p?.id ?? '', projectTitle: p?.title ?? '' })
            }}
          >
            <option value="">None</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </Card>
      )}
      <SaveBar dirty={dirty || isNew} saving={saving} onSave={save} onCancel={() => setV(original)} />
    </>
  )
}
