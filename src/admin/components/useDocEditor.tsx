import { useCallback, useEffect, useState } from 'react'
import { getOne, saveOne } from '../api'
import { withDefaults } from '../../lib/data'
import { errorText, useToast } from './ui'

type Values = Record<string, unknown>

/** Loads one document for editing, tracks unsaved changes and saves it. */
export function useDocEditor(col: string, id: string, defaults: Values) {
  const toast = useToast()
  const [original, setOriginal] = useState<Values | null>(null)
  const [values, setValues] = useState<Values>(defaults)
  const [exists, setExists] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const doc = await getOne<Values>(col, id)
      const merged = withDefaults(doc ?? {}, defaults)
      setExists(Boolean(doc))
      setOriginal(merged)
      setValues(merged)
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [col, id])

  useEffect(() => {
    load()
  }, [load])

  const dirty = original !== null && JSON.stringify(original) !== JSON.stringify(values)

  useWarnUnsaved(dirty)

  const save = async (override?: Values) => {
    const data = override ?? values
    setSaving(true)
    try {
      await saveOne(col, id, data, !exists)
      setExists(true)
      setOriginal(data)
      setValues(data)
      toast('Saved. Changes are live on the website.')
      return true
    } catch (e) {
      toast(errorText(e), 'error')
      return false
    } finally {
      setSaving(false)
    }
  }

  const reset = () => original && setValues(original)

  return { values, setValues, dirty, loading, saving, save, reset, exists }
}

export function useWarnUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const on = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', on)
    return () => window.removeEventListener('beforeunload', on)
  }, [dirty])
}

export function SaveBar({
  dirty,
  saving,
  onSave,
  onCancel,
  saveLabel = 'Save changes',
  extra,
}: {
  dirty: boolean
  saving: boolean
  onSave: () => void
  onCancel: () => void
  saveLabel?: string
  extra?: React.ReactNode
}) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-6 flex flex-wrap items-center gap-2 border-t border-black/10 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
      <p className="mr-auto text-sm text-stone" aria-live="polite">{saving ? 'Saving…' : dirty ? 'You have unsaved changes.' : 'All changes saved.'}</p>
      {extra}
      <button type="button" className="a-btn" onClick={onCancel} disabled={!dirty || saving}>Cancel changes</button>
      <button type="button" className="a-btn-primary" onClick={onSave} disabled={!dirty || saving}>{saveLabel}</button>
    </div>
  )
}
