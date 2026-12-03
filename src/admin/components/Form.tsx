import type { ReactNode } from 'react'
import type { ImageAsset, ProcessStage } from '../../lib/types'
import { Card, FieldWrap, MoveButtons, Toggle, move } from './ui'
import { ImageField, ImageListField } from './ImageField'

export type FieldType = 'text' | 'textarea' | 'number' | 'toggle' | 'select' | 'image' | 'images' | 'stages' | 'lines' | 'checklist' | 'links' | 'url'

export interface FieldDef {
  key: string
  label: string
  type: FieldType
  help?: ReactNode
  required?: boolean
  options?: { value: string; label: string }[]
  rows?: number
  placeholder?: string
  maxLength?: number
  suffix?: string
}

export interface SectionDef {
  title: string
  help?: ReactNode
  fields: FieldDef[]
}

type Values = Record<string, unknown>

export function validateSchema(sections: SectionDef[], values: Values): string[] {
  const errors: string[] = []
  for (const s of sections)
    for (const f of s.fields) {
      const v = values[f.key]
      if (f.required && (v === undefined || v === null || (typeof v === 'string' && !v.trim()))) errors.push(`${f.label} is required.`)
      if (f.type === 'url' && typeof v === 'string' && v && !/^https?:\/\//.test(v)) errors.push(`${f.label} must start with https://`)
    }
  return errors
}

export function SchemaForm({ sections, values, onChange }: { sections: SectionDef[]; values: Values; onChange: (v: Values) => void }) {
  const set = (k: string, v: unknown) => onChange({ ...values, [k]: v })
  return (
    <>
      {sections.map((s) => (
        <Card key={s.title} title={s.title} help={s.help}>
          {s.fields.map((f) => (
            <FieldControl key={f.key} field={f} value={values[f.key]} onChange={(v) => set(f.key, v)} />
          ))}
        </Card>
      ))}
    </>
  )
}

export function FieldControl({ field: f, value, onChange }: { field: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  const id = `fld-${f.key}`
  switch (f.type) {
    case 'toggle':
      return <Toggle id={id} label={f.label} help={f.help} checked={Boolean(value)} onChange={onChange} />
    case 'image':
      return (
        <FieldWrap id={id} label={f.label} help={f.help}>
          <ImageField id={id} value={(value as ImageAsset) ?? null} onChange={onChange} />
        </FieldWrap>
      )
    case 'images':
      return (
        <FieldWrap id={id} label={f.label} help={f.help}>
          <ImageListField id={id} value={(value as ImageAsset[]) ?? []} onChange={onChange} />
        </FieldWrap>
      )
    case 'stages':
      return (
        <FieldWrap id={id} label={f.label} help={f.help}>
          <StagesEditor id={id} value={(value as ProcessStage[]) ?? []} onChange={onChange} />
        </FieldWrap>
      )
    case 'links':
      return (
        <FieldWrap id={id} label={f.label} help={f.help}>
          <LinksEditor id={id} value={(value as { label: string; url: string }[]) ?? []} onChange={onChange} />
        </FieldWrap>
      )
    case 'lines':
      return (
        <FieldWrap id={id} label={f.label} help={f.help ?? 'One item per line.'}>
          <textarea
            id={id}
            className="a-input"
            rows={f.rows ?? 4}
            value={((value as string[]) ?? []).join('\n')}
            onChange={(e) => onChange(e.target.value.split('\n'))}
            onBlur={(e) => onChange(e.target.value.split('\n').map((x) => x.trim()).filter(Boolean))}
          />
        </FieldWrap>
      )
    case 'checklist': {
      const arr = (value as string[]) ?? []
      return (
        <fieldset>
          <legend className="text-sm font-medium">{f.label}</legend>
          {f.help && <p className="mt-0.5 text-xs text-stone">{f.help}</p>}
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {f.options?.map((o) => (
              <label key={o.value} className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={arr.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...arr, o.value] : arr.filter((x) => x !== o.value))} />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
      )
    }
    case 'select':
      return (
        <FieldWrap id={id} label={f.label} help={f.help} required={f.required}>
          <select id={id} className="a-input" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)}>
            {f.options?.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </FieldWrap>
      )
    case 'number':
      return (
        <FieldWrap id={id} label={f.label} help={f.help} required={f.required}>
          <div className="flex items-center gap-2">
            <input
              id={id}
              type="number"
              inputMode="decimal"
              min={0}
              className="a-input max-w-[14rem]"
              value={value === null || value === undefined ? '' : String(value)}
              onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
              placeholder={f.placeholder}
            />
            {f.suffix && <span className="text-sm text-stone">{f.suffix}</span>}
          </div>
        </FieldWrap>
      )
    case 'textarea':
      return (
        <FieldWrap id={id} label={f.label} help={f.help} required={f.required}>
          <textarea id={id} className="a-input" rows={f.rows ?? 5} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} maxLength={f.maxLength} />
        </FieldWrap>
      )
    default:
      return (
        <FieldWrap id={id} label={f.label} help={f.help} required={f.required}>
          <input
            id={id}
            type={f.type === 'url' ? 'url' : 'text'}
            className="a-input"
            value={(value as string) ?? ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder={f.placeholder}
            maxLength={f.maxLength}
          />
        </FieldWrap>
      )
  }
}

function StagesEditor({ id, value, onChange }: { id: string; value: ProcessStage[]; onChange: (v: ProcessStage[]) => void }) {
  return (
    <div className="space-y-3">
      {value.map((s, i) => (
        <div key={i} className="flex gap-3 rounded-xl border border-black/10 p-3">
          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-medium text-stone">{i + 1}</span>
            <MoveButtons
              label={`item ${i + 1}`}
              onUp={i > 0 ? () => onChange(move(value, i, i - 1)) : undefined}
              onDown={i < value.length - 1 ? () => onChange(move(value, i, i + 1)) : undefined}
            />
          </div>
          <div className="flex-1 space-y-2">
            <input
              id={i === 0 ? id : undefined}
              aria-label={`Item ${i + 1} title`}
              className="a-input font-medium"
              value={s.title}
              onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
              placeholder="Title"
            />
            <textarea
              aria-label={`Item ${i + 1} description`}
              className="a-input"
              rows={2}
              value={s.description}
              onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))}
              placeholder="Short description"
            />
            <button type="button" className="a-link-danger" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>
          </div>
        </div>
      ))}
      <button type="button" className="a-btn" onClick={() => onChange([...value, { title: '', description: '' }])}>+ Add item</button>
    </div>
  )
}

function LinksEditor({ id, value, onChange }: { id: string; value: { label: string; url: string }[]; onChange: (v: { label: string; url: string }[]) => void }) {
  return (
    <div className="space-y-2">
      {value.map((l, i) => (
        <div key={i} className="flex flex-col gap-2 sm:flex-row">
          <input id={i === 0 ? id : undefined} aria-label="Link label" className="a-input sm:w-40" value={l.label} placeholder="Label, e.g. LinkedIn" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <input aria-label="Link address" className="a-input flex-1" value={l.url} placeholder="https://…" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, url: e.target.value.trim() } : x)))} />
          <button type="button" className="a-link-danger" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <button type="button" className="a-btn" onClick={() => onChange([...value, { label: '', url: '' }])}>+ Add link</button>
    </div>
  )
}
