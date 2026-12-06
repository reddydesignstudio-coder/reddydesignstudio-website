import { useEffect, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { Card, FieldWrap, errorText, useToast } from '../../components/ui'
import { serverMissing } from '../server'
import { api, getMetaIds } from './data'

type Check = { label: string; ok: boolean; detail: string }

/** Meta IDs (super admin) and the live connection test (super admin, admin). The token itself never touches the browser. */
export default function MetaCard({ offline, onTested }: { offline: boolean; onTested: () => void }) {
  const toast = useToast()
  const { role } = useAuth()
  const canEdit = role === 'super_admin'
  const canTest = canEdit || role === 'admin'
  const [ids, setIds] = useState({ adAccountId: '', pageId: '', instagramUserId: '' })
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [checks, setChecks] = useState<Check[] | null>(null)

  useEffect(() => {
    getMetaIds()
      .then((v) => { if (v) { setIds({ adAccountId: v.adAccountId ?? '', pageId: v.pageId ?? '', instagramUserId: v.instagramUserId ?? '' }); setSaved(true) } })
      .catch(() => undefined)
  }, [])

  const save = async () => {
    setBusy('save')
    try {
      await api.saveSettings(ids)
      setSaved(true)
      toast('Meta IDs saved.')
    } catch (e) {
      toast(serverMissing(e) ? 'The marketing server is not deployed yet.' : errorText(e), 'error')
    } finally { setBusy(null) }
  }

  const test = async () => {
    setBusy('test')
    try {
      const r = await api.test()
      setChecks(r.checks)
      toast(r.ok ? 'Meta connection works.' : 'Meta connection test found a problem.', r.ok ? 'ok' : 'error')
      onTested()
    } catch (e) {
      toast(serverMissing(e) ? 'The marketing server is not deployed yet.' : errorText(e), 'error')
    } finally { setBusy(null) }
  }

  const field = (key: keyof typeof ids, label: string, help: string) => (
    <FieldWrap id={`meta-${key}`} label={label} help={help}>
      <input id={`meta-${key}`} className="a-input" inputMode="numeric" value={ids[key]} disabled={!canEdit}
        onChange={(e) => setIds({ ...ids, [key]: e.target.value.trim() })} />
    </FieldWrap>
  )

  return (
    <Card
      title="Meta (Facebook & Instagram ads)"
      help="IDs are not secret. The system user token and app secret are stored on the server only (Secret Manager) and are never shown here."
    >
      <div className="grid gap-5 sm:grid-cols-3">
        {field('adAccountId', 'Ad account ID', 'Like act_575313325867816')}
        {field('pageId', 'Facebook Page ID', 'From Business settings → Pages')}
        {field('instagramUserId', 'Instagram account ID', 'Optional. Needed for Instagram placements.')}
      </div>
      <div className="flex flex-wrap gap-2">
        {canEdit && <button type="button" className="a-btn-primary" disabled={offline || busy !== null || !ids.adAccountId || !ids.pageId} onClick={save}>{busy === 'save' ? 'Saving…' : 'Save IDs'}</button>}
        {canTest && <button type="button" className="a-btn" disabled={offline || busy !== null || !saved} onClick={test}>{busy === 'test' ? 'Testing…' : 'Test Meta connection'}</button>}
      </div>
      {checks && (
        <ul className="mt-2 space-y-2">
          {checks.map((c) => (
            <li key={c.label} className={`flex gap-3 rounded-xl px-4 py-3 text-sm ${c.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
              <span aria-hidden className="font-bold">{c.ok ? '✓' : '!'}</span>
              <span><span className="font-medium">{c.label}:</span> {c.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
