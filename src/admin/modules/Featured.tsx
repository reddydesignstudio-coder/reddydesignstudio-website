import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listAll, patchOne, getOne, saveOne } from '../api'
import type { HomeContent, Project } from '../../lib/types'
import { imageUrl } from '../../lib/images'
import { Card, Empty, MoveButtons, PageTitle, Spinner, Toggle, errorText, move, useToast } from '../components/ui'
import { SaveBar, useWarnUnsaved } from '../components/useDocEditor'

export default function Featured() {
  const toast = useToast()
  const [all, setAll] = useState<Project[] | null>(null)
  const [featured, setFeatured] = useState<string[]>([])
  const [original, setOriginal] = useState<string[]>([])
  const [autoplay, setAutoplay] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    try {
      const [list, home] = await Promise.all([listAll<Project>('projects'), getOne<HomeContent>('content', 'home')])
      setAll(list)
      const f = list.filter((p) => p.featured).sort((a, b) => a.featuredOrder - b.featuredOrder).map((p) => p.id)
      setFeatured(f)
      setOriginal(f)
      setAutoplay(home?.carouselAutoplay ?? true)
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const dirty = JSON.stringify(featured) !== JSON.stringify(original)
  useWarnUnsaved(dirty)
  if (!all) return <Spinner />
  const byId = new Map(all.map((p) => [p.id, p]))
  const others = all.filter((p) => !featured.includes(p.id))

  const save = async () => {
    setSaving(true)
    try {
      for (const p of all) {
        const idx = featured.indexOf(p.id)
        const want = { featured: idx >= 0, featuredOrder: idx >= 0 ? idx : 99 }
        if (p.featured !== want.featured || (want.featured && p.featuredOrder !== want.featuredOrder)) await patchOne('projects', p.id, want)
      }
      toast('Homepage carousel updated.')
      await load()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle title="Homepage featured projects" intro="Choose which projects appear in the large carousel on the homepage, and in what order. Drafts never appear, even if selected." />
      <Card title="Carousel">
        <Toggle
          id="autoplay"
          label="Move to the next project automatically"
          help="Every 7 seconds. It pauses on hover and is turned off for visitors who prefer reduced motion."
          checked={autoplay}
          onChange={async (val) => {
            setAutoplay(val)
            try {
              await saveOne('content', 'home', { carouselAutoplay: val })
              toast('Saved.')
            } catch (e) {
              toast(errorText(e), 'error')
            }
          }}
        />
      </Card>
      <Card title={`Featured (${featured.length})`} help="Use the arrows to set the order.">
        {featured.length === 0 ? (
          <Empty title="No featured projects">Visitors see a tasteful placeholder until you add some below.</Empty>
        ) : (
          <ol className="space-y-2">
            {featured.map((id, i) => {
              const p = byId.get(id)
              if (!p) return null
              return (
                <li key={id} className="flex items-center gap-3 rounded-md border border-black/10 p-2">
                  <MoveButtons label={p.title} onUp={i > 0 ? () => setFeatured(move(featured, i, i - 1)) : undefined} onDown={i < featured.length - 1 ? () => setFeatured(move(featured, i, i + 1)) : undefined} />
                  <Thumb p={p} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.title}</p>
                    {p.status !== 'published' && <p className="text-xs text-amber-700">Draft: not shown until published</p>}
                    {!p.cover?.src && <p className="text-xs text-amber-700">No cover photo</p>}
                  </div>
                  <button type="button" className="a-link-danger px-2" onClick={() => setFeatured(featured.filter((x) => x !== id))}>Remove</button>
                </li>
              )
            })}
          </ol>
        )}
      </Card>
      <Card title="Other projects">
        {others.length === 0 ? (
          <p className="text-sm text-stone">
            No other projects. <Link to="/admin/projects/new" className="underline">Add a project</Link>.
          </p>
        ) : (
          <ul className="space-y-2">
            {others.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-md border border-black/10 p-2">
                <Thumb p={p} />
                <p className="min-w-0 flex-1 truncate text-sm">{p.title} {p.status !== 'published' && <span className="text-xs text-stone">(draft)</span>}</p>
                <button type="button" className="a-btn" onClick={() => setFeatured([...featured, p.id])}>Add</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <SaveBar dirty={dirty} saving={saving} onSave={save} onCancel={() => setFeatured(original)} />
    </>
  )
}

function Thumb({ p }: { p: Project }) {
  return (
    <div className="h-12 w-16 shrink-0 overflow-hidden rounded bg-neutral-100">
      {p.cover?.src && <img src={imageUrl(p.cover.src, 160)} alt="" className="h-full w-full object-cover" />}
    </div>
  )
}
