import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteOne, exists, getOne, listAll, moveDoc, patchOne, saveOne } from '../api'
import type { Project } from '../../lib/types'
import { SERVICE_OPTIONS } from '../../lib/defaults'
import { CATEGORY_LABEL, slugify } from '../../lib/format'
import { imageUrl } from '../../lib/images'
import { Badge, Card, Empty, PageTitle, Spinner, errorText, useConfirm, useToast } from '../components/ui'
import { FieldControl, SchemaForm, type SectionDef } from '../components/Form'
import { ImageField, ImageListField } from '../components/ImageField'
import { SaveBar, useWarnUnsaved } from '../components/useDocEditor'
import { describeProject } from '../describeProject'
import { AdminIcon } from '../components/AdminIcon'

const NEW_PROJECT: Omit<Project, 'id'> = {
  title: '',
  category: 'residential',
  status: 'draft',
  showInPortfolio: true,
  featured: false,
  featuredOrder: 99,
  order: 99,
  summary: '',
  story: '',
  location: '',
  showLocation: false,
  builtUpAreaSqft: null,
  plotAreaSqyd: null,
  interiorAreaSqft: null,
  cost: '',
  showCost: false,
  services: [],
  year: '',
  projectStatus: '',
  cover: null,
  gallery: [],
  seoTitle: '',
  seoDescription: '',
  rooms: '',
  materials: '',
  designStyle: '',
  designNotes: '',
}

export function ProjectsList() {
  const toast = useToast()
  const confirm = useConfirm()
  const [list, setList] = useState<Project[] | null>(null)
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all')

  const load = () =>
    listAll<Project>('projects')
      .then((l) => setList(l.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (b.createdAt ?? 0) - (a.createdAt ?? 0))))
      .catch((e) => toast(errorText(e), 'error'))

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setStatus = async (p: Project, status: Project['status']) => {
    try {
      await patchOne('projects', p.id, { status })
      toast(status === 'published' ? `“${p.title}” is now published.` : `“${p.title}” is now a draft and hidden from the public.`)
      load()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const remove = async (p: Project) => {
    if (!(await confirm({ title: `Delete “${p.title}”?`, body: 'This permanently removes the project and its details. Photos stay in Cloudinary. This cannot be undone.', confirmLabel: 'Delete project', danger: true }))) return
    try {
      await deleteOne('projects', p.id)
      toast('Project deleted.')
      load()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const reorder = async (i: number, dir: -1 | 1) => {
    if (!list) return
    const a = list[i]
    const b = list[i + dir]
    if (!b) return
    const copy = [...list]
    copy[i] = b
    copy[i + dir] = a
    setList(copy)
    try {
      await Promise.all(copy.map((p, idx) => (p.order !== idx ? patchOne('projects', p.id, { order: idx }) : null)))
      load()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  if (!list) return <Spinner />
  const shown = filter === 'all' ? list : list.filter((p) => p.status === filter)

  return (
    <>
      <PageTitle
        title="Projects & galleries"
        intro="Add projects, their photos and details. Only published projects appear on the website. The order here is the order on the Projects page."
        actions={<Link to="/admin/projects/new" className="a-btn-primary">+ New project</Link>}
      />
      <div className="mb-4 flex gap-2" role="group" aria-label="Filter">
        {(['all', 'published', 'draft'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-1.5 text-sm transition ${filter === f ? 'bg-ink text-white shadow' : 'bg-white ring-1 ring-black/10 hover:ring-black/25'}`}>
            {f === 'all' ? 'All' : f === 'published' ? 'Published' : 'Drafts'}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty title="No projects yet">Click “New project” to add your first one.</Empty>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => {
            const i = list.indexOf(p)
            const live = p.status === 'published'
            return (
              <li key={p.id} className="group flex flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition hover:-translate-y-0.5 hover:shadow-lg">
                <Link to={`/admin/projects/${p.id}`} className="relative block aspect-[4/3] overflow-hidden bg-[#ece6dc]">
                  {p.cover?.src ? (
                    <img src={imageUrl(p.cover.src, 600)} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-xs uppercase tracking-[0.18em] text-stone">No cover photo yet</span>
                  )}
                  <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider shadow ${live ? 'bg-emerald-600 text-white' : 'bg-amber-400 text-ink'}`}>{live ? 'Live' : 'Draft'}</span>
                    {p.featured && <span className="rounded-full bg-ink/85 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider text-white shadow">★ Home slider</span>}
                  </span>
                  <span className="absolute bottom-3 right-3 rounded-full bg-white/90 px-2.5 py-1 text-[0.65rem] text-stone shadow">{(p.gallery?.length ?? 0)} photos</span>
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <Link to={`/admin/projects/${p.id}`} className="font-display text-xl leading-tight hover:text-clay">{p.title || '(untitled)'}</Link>
                  <p className="mt-1 text-xs text-stone">
                    {CATEGORY_LABEL[p.category]}
                    {p.location ? ` · ${p.location}` : ''}
                    {!p.showInPortfolio ? ' · Hidden from list' : ''}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link to={`/admin/projects/${p.id}`} className="a-btn !min-h-[36px] !px-3">Edit</Link>
                    <button type="button" className={`a-btn !min-h-[36px] !px-3 ${live ? '' : '!border-emerald-600 !text-emerald-700'}`} onClick={() => setStatus(p, live ? 'draft' : 'published')}>
                      {live ? 'Unpublish' : 'Publish'}
                    </button>
                    <a href={`/projects/${p.id}`} target="_blank" rel="noopener" className="a-btn !min-h-[36px] !px-3">Preview</a>
                  </div>
                  <div className="mt-auto flex items-center justify-between border-t border-black/[0.06] pt-3 text-xs">
                    {filter === 'all' ? (
                      <span className="flex items-center gap-1 text-stone">
                        Order
                        <button type="button" className="a-icon !h-7 !w-7" disabled={i === 0} onClick={() => reorder(i, -1)} aria-label={`Move ${p.title} earlier`}>←</button>
                        <button type="button" className="a-icon !h-7 !w-7" disabled={i === list.length - 1} onClick={() => reorder(i, 1)} aria-label={`Move ${p.title} later`}>→</button>
                      </span>
                    ) : (
                      <span />
                    )}
                    <button type="button" className="a-link-danger !text-xs" onClick={() => remove(p)}>Delete</button>
                  </div>
                </div>
              </li>
            )
          })}
          <li>
            <Link to="/admin/projects/new" className="flex h-full min-h-[18rem] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-clay/40 text-clay transition hover:border-clay hover:bg-white">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-clay text-2xl text-white">+</span>
              <span className="text-sm font-semibold">Add a new project</span>
            </Link>
          </li>
        </ul>
      )}
    </>
  )
}

const SECTIONS: SectionDef[] = [
  {
    title: 'Project details',
    help: 'Leave any optional field empty and it will simply not appear on the website.',
    fields: [
      { key: 'summary', label: 'Short description', type: 'textarea', rows: 2, maxLength: 300, help: 'One or two sentences, shown on project cards.' },
      { key: 'story', label: 'Design story / overview', type: 'textarea', rows: 8, help: 'Separate paragraphs with an empty line.' },
      { key: 'services', label: 'Services provided', type: 'checklist', options: SERVICE_OPTIONS.filter((s) => s !== 'Other').map((s) => ({ value: s, label: s })) },
      { key: 'year', label: 'Year', type: 'text', placeholder: 'e.g. 2025', maxLength: 20 },
      { key: 'projectStatus', label: 'Project status', type: 'text', placeholder: 'e.g. Completed, Under construction', maxLength: 60 },
    ],
  },
  {
    title: 'Location',
    fields: [
      { key: 'location', label: 'Location', type: 'text', placeholder: 'e.g. Jubilee Hills, Hyderabad' },
      { key: 'showLocation', label: 'Show the location on the website', type: 'toggle', help: 'Turn on only if the client has approved publishing it.' },
    ],
  },
  {
    title: 'Areas',
    help: 'Each area is separate and optional. The website never converts one into another.',
    fields: [
      { key: 'builtUpAreaSqft', label: 'Built-up area', type: 'number', suffix: 'sq. ft.' },
      { key: 'plotAreaSqyd', label: 'Plot area', type: 'number', suffix: 'sq. yd.' },
      { key: 'interiorAreaSqft', label: 'Interior area', type: 'number', suffix: 'sq. ft.' },
    ],
  },
  {
    title: 'Project cost',
    fields: [
      { key: 'cost', label: 'Project cost', type: 'text', placeholder: 'As you want it shown, e.g. ₹1.2 crore' },
      { key: 'showCost', label: 'Show the cost on the website', type: 'toggle', help: 'Off by default. Only publish costs the studio and client are comfortable sharing.' },
    ],
  },
  {
    title: 'Search engines (optional)',
    fields: [
      { key: 'seoTitle', label: 'Page title for Google', type: 'text', maxLength: 70, help: 'Leave empty to use “Project name | Prashanth Reddy Design Studio”.' },
      { key: 'seoDescription', label: 'Description for Google', type: 'textarea', rows: 2, maxLength: 160, help: 'Leave empty to use the short description.' },
    ],
  },
]

export function ProjectEditor() {
  const { id = 'new' } = useParams()
  const isNew = id === 'new'
  const nav = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const [original, setOriginal] = useState<Project | null>(null)
  const [v, setV] = useState<Project | null>(null)
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [variant, setVariant] = useState(0)

  useEffect(() => {
    if (isNew) {
      const blank = { id: '', ...NEW_PROJECT }
      setOriginal(blank)
      setV(blank)
      setSlug('')
      return
    }
    getOne<Project>('projects', id)
      .then((p) => {
        if (!p) {
          toast('Project not found.', 'error')
          nav('/admin/projects')
          return
        }
        const merged = { ...NEW_PROJECT, ...p } as Project
        setOriginal(merged)
        setV(merged)
        setSlug(p.id)
      })
      .catch((e) => toast(errorText(e), 'error'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const dirty = useMemo(() => JSON.stringify(original) !== JSON.stringify(v) || (!isNew && slug !== id), [original, v, slug, id, isNew])
  useWarnUnsaved(dirty)

  if (!v) return <Spinner />

  const update = (patch: Partial<Project>) => {
    setV({ ...v, ...patch })
    if (patch.title !== undefined && isNew && !slugTouched) setSlug(slugify(patch.title))
  }

  const save = async (status?: Project['status']) => {
    const data: Project = { ...v, status: status ?? v.status }
    if (!data.title.trim()) return toast('Please enter a project name.', 'error')
    const finalSlug = slugify(slug || data.title)
    if (!finalSlug) return toast('Please enter a web address for the project.', 'error')
    if (data.status === 'published' && !data.cover?.src) {
      const ok = await confirm({ title: 'Publish without a cover photo?', body: 'Visitors will see a placeholder until you add one.', confirmLabel: 'Publish anyway' })
      if (!ok) return
    }
    setSaving(true)
    try {
      if (isNew) {
        if (await exists('projects', finalSlug)) throw new Error('Another project already uses this web address. Please change it.')
        await saveOne('projects', finalSlug, data as unknown as Record<string, unknown>, true)
      } else if (finalSlug !== id) {
        if (await exists('projects', finalSlug)) throw new Error('Another project already uses this web address. Please change it.')
        await moveDoc('projects', id, finalSlug, data as unknown as Record<string, unknown>)
      } else {
        await saveOne('projects', id, data as unknown as Record<string, unknown>)
      }
      const saved = { ...data, id: finalSlug }
      setOriginal(saved)
      setV(saved)
      setSlug(finalSlug)
      toast(data.status === 'published' ? 'Saved and published.' : 'Saved as a draft. Only admins can see it.')
      if (finalSlug !== id) nav(`/admin/projects/${finalSlug}`, { replace: true })
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!(await confirm({ title: `Delete “${v.title}”?`, body: 'This cannot be undone.', confirmLabel: 'Delete project', danger: true }))) return
    try {
      await deleteOne('projects', id)
      toast('Project deleted.')
      nav('/admin/projects')
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const published = v.status === 'published'

  return (
    <>
      <PageTitle
        title={isNew ? 'New project' : v.title || 'Edit project'}
        intro={
          <>
            <Link to="/admin/projects" className="underline">← All projects</Link>
            <span className="ml-3">
              <Badge tone={published ? 'green' : 'amber'}>{published ? 'Published' : 'Draft'}</Badge>
            </span>
          </>
        }
        actions={
          !isNew && (
            <a href={`/projects/${id}`} target="_blank" rel="noopener" className="a-btn">
              Preview {dirty ? '(last saved version)' : ''}
            </a>
          )
        }
      />

      <Card title="Basics">
        <FieldControl field={{ key: 'title', label: 'Project name', type: 'text', required: true, maxLength: 120 }} value={v.title} onChange={(x) => update({ title: x as string })} />
        <div>
          <label htmlFor="slug" className="block text-sm font-medium">Web address</label>
          <p className="mt-0.5 text-xs text-stone">Lowercase words joined by dashes. Changing it later breaks old links that people may have shared.</p>
          <div className="mt-1.5 flex items-center rounded-xl border border-black/15 bg-neutral-50 pl-3 text-sm">
            <span className="shrink-0 text-stone">reddydesignstudio.com/projects/</span>
            <input
              id="slug"
              className="a-input !border-0 !shadow-none"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true)
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))
              }}
              onBlur={() => setSlug(slugify(slug))}
            />
          </div>
        </div>
        <FieldControl
          field={{ key: 'category', label: 'Category', type: 'select', options: [{ value: 'residential', label: 'Residential' }, { value: 'commercial', label: 'Commercial' }] }}
          value={v.category}
          onChange={(x) => update({ category: x as Project['category'] })}
        />
        <FieldControl field={{ key: 'showInPortfolio', label: 'Show in the public Projects list', type: 'toggle', help: 'When off, a published project is left out of the list but its page still works by direct link.' }} value={v.showInPortfolio} onChange={(x) => update({ showInPortfolio: x as boolean })} />
        <FieldControl field={{ key: 'featured', label: 'Feature in the homepage carousel', type: 'toggle', help: 'Order featured projects in “Homepage featured”. Only published projects appear.' }} value={v.featured} onChange={(x) => update({ featured: x as boolean })} />
      </Card>

      <Card title="Photos" help="Upload the gallery, then choose one photo as the cover. Use the arrows to reorder. Add alt text so everyone, including Google, knows what each photo shows.">
        <div>
          <p className="mb-2 text-sm font-medium">Cover image</p>
          <ImageField id="cover" value={v.cover} onChange={(c) => update({ cover: c })} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Gallery</p>
          <ImageListField id="gallery" value={v.gallery} onChange={(g) => update({ gallery: g })} coverId={v.cover?.src} onSetCover={(img) => update({ cover: { ...img } })} />
        </div>
      </Card>

      <section className="mb-6 overflow-hidden rounded-2xl border border-clay/30 bg-gradient-to-br from-white to-[#faf3ee] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex items-start gap-4 border-b border-clay/15 p-5 sm:p-7">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-clay text-white">
            <AdminIcon name="text" />
          </span>
          <div>
            <h2 className="text-[1.05rem] font-semibold">Write the description for me</h2>
            <p className="mt-1 text-sm text-stone">
              List the rooms and a few details. The website writes the short description and the design story in architectural language, using only what you enter here and in the
              fields below (location, areas, services, year). Read it through and change anything before saving.
            </p>
          </div>
        </div>
        <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-7">
          <FieldControl
            field={{ key: 'rooms', label: 'Rooms and spaces', type: 'textarea', rows: 3, placeholder: 'e.g. Living room, Kitchen, Master bedroom, Pooja room, Courtyard', help: 'Separate with commas. Left empty, the photo captions are used.' }}
            value={v.rooms ?? ''}
            onChange={(x) => update({ rooms: x as string })}
          />
          <FieldControl
            field={{ key: 'materials', label: 'Main materials and finishes', type: 'textarea', rows: 3, placeholder: 'e.g. Italian marble, teak wood, exposed concrete, brass accents', help: 'Separate with commas.' }}
            value={v.materials ?? ''}
            onChange={(x) => update({ materials: x as string })}
          />
          <FieldControl
            field={{ key: 'designStyle', label: 'Design style', type: 'text', placeholder: 'e.g. Contemporary, Minimal, Tropical modern' }}
            value={v.designStyle ?? ''}
            onChange={(x) => update({ designStyle: x as string })}
          />
          <FieldControl
            field={{ key: 'designNotes', label: 'Anything else to mention (optional)', type: 'textarea', rows: 2, placeholder: 'A sentence in your own words, added as it is.' }}
            value={v.designNotes ?? ''}
            onChange={(x) => update({ designNotes: x as string })}
          />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button
              type="button"
              className="a-btn-primary"
              onClick={async () => {
                if ((v.summary.trim() || v.story.trim()) && variant === 0) {
                  const ok = await confirm({ title: 'Replace the current description?', body: 'The short description and design story below will be rewritten. You can still cancel before saving.', confirmLabel: 'Write it' })
                  if (!ok) return
                }
                const captions = v.gallery.map((g) => g.caption || '').filter(Boolean).join(', ')
                const out = describeProject({ project: v, rooms: v.rooms?.trim() || captions, materials: v.materials ?? '', style: v.designStyle ?? '', notes: v.designNotes ?? '' }, variant)
                setV({ ...v, summary: out.summary.slice(0, 300), story: out.story })
                setVariant((n) => n + 1)
                toast('Description written below. Check it, then save.')
              }}
            >
              {variant === 0 ? 'Write the description' : 'Try another wording'}
            </button>
            <span className="text-xs text-stone">Free and instant. Nothing is sent anywhere.</span>
          </div>
        </div>
      </section>

      <SchemaForm sections={SECTIONS} values={v as unknown as Record<string, unknown>} onChange={(x) => setV(x as unknown as Project)} />

      {!isNew && (
        <Card title="Danger zone">
          <button type="button" className="a-btn-danger" onClick={remove}>Delete this project</button>
        </Card>
      )}

      <SaveBar
        dirty={dirty || isNew}
        saving={saving}
        onCancel={() => {
          setV(original)
          setSlug(isNew ? '' : id)
        }}
        onSave={() => save()}
        saveLabel={published ? 'Save changes' : 'Save draft'}
        extra={
          published ? (
            <button type="button" className="a-btn" disabled={saving} onClick={() => save('draft')}>Unpublish</button>
          ) : (
            <button type="button" className="a-btn border-emerald-700 text-emerald-800" disabled={saving} onClick={() => save('published')}>Save & publish</button>
          )
        }
      />
    </>
  )
}
