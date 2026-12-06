import { useEffect, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { Card, errorText, useToast } from '../../components/ui'
import { getAssistantSettings, setAutoQualify } from './data'

/** AI assistant settings on the Integrations page (super admin and admin). */
export default function AssistantSettingsCard() {
  const toast = useToast()
  const { user } = useAuth()
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => { getAssistantSettings().then((s) => setOn(s.autoQualify)).catch(() => setOn(true)) }, [])
  if (on === null || !user) return null
  const toggle = async () => {
    try { await setAutoQualify(!on, user.uid); setOn(!on); toast(!on ? 'New leads will be rated by AI.' : 'Automatic AI rating is off.') }
    catch (e) { toast(errorText(e), 'error') }
  }
  return (
    <Card title="AI assistant (Claude)" help="The Claude API key is stored on the server only (Secret Manager). Every call counts against the Claude monthly limit below.">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-indigo-50 to-fuchsia-50 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Rate new leads automatically</p>
          <p className="text-xs text-stone">Hot, warm or cold with reasons, about ₹0.05 a lead. Only fills an empty rating; never rejects a lead.</p>
        </div>
        <button type="button" role="switch" aria-checked={on} onClick={toggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-gradient-to-r from-indigo-500 to-fuchsia-500' : 'bg-neutral-300'}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-6' : 'left-1'}`} />
          <span className="sr-only">Rate new leads automatically</span>
        </button>
      </div>
    </Card>
  )
}
