import { Card, MoveButtons, PageTitle, Spinner, Toggle, move } from '../components/ui'
import { SaveBar, useDocEditor } from '../components/useDocEditor'
import { DEFAULT_SOCIAL } from '../../lib/defaults'
import { isValidUrl, slugify } from '../../lib/format'
import type { SocialLink } from '../../lib/types'

export default function Social() {
  const ed = useDocEditor('settings', 'social', { platforms: DEFAULT_SOCIAL })
  if (ed.loading) return <Spinner />
  const list = (ed.values.platforms as SocialLink[]) ?? []
  const setList = (l: SocialLink[]) => ed.setValues({ ...ed.values, platforms: l })
  const update = (i: number, patch: Partial<SocialLink>) => setList(list.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const invalid = list.some((l) => l.enabled && !isValidUrl(l.url))

  return (
    <>
      <PageTitle title="Social media" intro="Links appear in the footer and on the Contact page. A platform is shown only when it is On and has a full web address starting with https://." />
      <Card>
        {list.map((l, i) => {
          const bad = l.url && !isValidUrl(l.url)
          return (
            <div key={l.id} className="flex flex-col gap-3 border-b border-black/10 pb-5 last:border-0 last:pb-0 sm:flex-row sm:items-start">
              <MoveButtons label={l.label} onUp={i > 0 ? () => setList(move(list, i, i - 1)) : undefined} onDown={i < list.length - 1 ? () => setList(move(list, i, i + 1)) : undefined} />
              <div className="flex-1">
                <label htmlFor={`s-${l.id}`} className="block text-sm font-medium">{l.label}</label>
                <input
                  id={`s-${l.id}`}
                  type="url"
                  className="a-input mt-1.5"
                  placeholder={`https://www.${l.id}.com/…`}
                  value={l.url}
                  onChange={(e) => update(i, { url: e.target.value.trim() })}
                  aria-invalid={bad ? true : undefined}
                />
                {bad && <p className="mt-1 text-xs text-red-700">Enter the full address, starting with https://</p>}
              </div>
              <div className="w-32 pt-6">
                <Toggle id={`t-${l.id}`} label="Show" checked={l.enabled} onChange={(v) => update(i, { enabled: v })} />
              </div>
            </div>
          )
        })}
        <button
          type="button"
          className="a-btn"
          onClick={() => {
            const name = window.prompt('Platform name, for example “Houzz” or “Behance”')?.trim()
            if (!name) return
            const id = slugify(name) || `link-${list.length + 1}`
            if (list.some((l) => l.id === id)) return
            setList([...list, { id, label: name, url: '', enabled: false }])
          }}
        >
          + Add another platform
        </button>
      </Card>
      {invalid && <p className="mb-4 text-sm text-red-700">Some switched-on platforms have an invalid address and will not be shown.</p>}
      <SaveBar dirty={ed.dirty} saving={ed.saving} onSave={() => ed.save()} onCancel={ed.reset} />
    </>
  )
}
