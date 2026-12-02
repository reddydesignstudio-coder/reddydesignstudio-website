import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { exportBackup, listAll, saveOne } from '../api'
import { Card, PageTitle, errorText, useConfirm, useToast } from '../components/ui'

const RESTORABLE = ['settings', 'content', 'projects', 'services', 'team', 'testimonials', 'locations']

export default function Settings() {
  const { user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [admins, setAdmins] = useState<{ id: string; email?: string; name?: string }[] | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listAll<{ id: string; email?: string; name?: string }>('admins').then(setAdmins).catch(() => setAdmins([]))
  }, [])

  const download = async () => {
    setBusy(true)
    try {
      const blob = await exportBackup()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `prds-website-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast('Backup downloaded. Keep it somewhere safe, such as Google Drive.')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const restore = async (file: File) => {
    try {
      const json = JSON.parse(await file.text())
      const data = json?.data as Record<string, { id: string }[]> | undefined
      if (!data) throw new Error('This file is not a website backup.')
      const count = RESTORABLE.reduce((n, c) => n + (data[c]?.length ?? 0), 0)
      if (!(await confirm({ title: `Restore ${count} items from this backup?`, body: 'Items in the backup replace the current versions with the same name. Items not in the backup are left alone. Enquiries are not restored.', confirmLabel: 'Restore', danger: true }))) return
      setBusy(true)
      for (const col of RESTORABLE) for (const item of data[col] ?? []) await saveOne(col, item.id, item as unknown as Record<string, unknown>, true)
      toast('Backup restored.')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle title="Admin settings & backup" />
      <Card title="Your account">
        <p className="text-sm">Signed in as <strong>{user?.email}</strong></p>
        <p className="text-xs text-stone">Account code (User UID): <code className="select-all">{user?.uid}</code></p>
      </Card>
      <Card
        title="Who can use this dashboard"
        help="For security, admins can only be added or removed in the Firebase console, never from the website. See the setup guide, Step 7."
      >
        <ul className="space-y-1 text-sm">
          {(admins ?? []).map((a) => (
            <li key={a.id} className="font-mono text-xs">
              {a.email || a.name || 'Admin'} · {a.id} {a.id === user?.uid && <span className="font-sans text-emerald-700">(you)</span>}
            </li>
          ))}
        </ul>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone">
          <li>Ask the new person to open reddydesignstudio.com/admin and sign in with Google. They will see their account code.</li>
          <li>In the Firebase console, open Firestore Database → admins → Add document.</li>
          <li>Paste their code as the Document ID, add a field “email” with their address, and save.</li>
        </ol>
      </Card>
      <Card title="Backup and recovery" help="Download a copy of all website content (text, projects, settings and enquiries). Photos themselves stay safe in Cloudinary.">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="a-btn-primary" disabled={busy} onClick={download}>{busy ? 'Working…' : 'Download backup'}</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" id="restore" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(f) }} />
          <button type="button" className="a-btn" disabled={busy} onClick={() => fileRef.current?.click()}>Restore from a backup file…</button>
        </div>
        <p className="text-xs text-stone">Tip: download a backup on the first of each month and after large changes.</p>
      </Card>
    </>
  )
}
