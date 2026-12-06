// Calls to the marketing Cloud Functions. The Firebase Functions library is loaded only when a
// marketing page needs it, so the public website stays as fast as before.
import { getApp } from '../../lib/firebase'

export const FUNCTIONS_REGION = 'asia-south1'

let ready: Promise<typeof import('firebase/functions') & { fns: import('firebase/functions').Functions }> | null = null

function load() {
  if (!ready) {
    ready = import('firebase/functions').then((mod) => {
      const app = getApp()
      if (!app) throw new Error('Firebase is not set up yet.')
      const fns = mod.getFunctions(app, FUNCTIONS_REGION)
      if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1') mod.connectFunctionsEmulator(fns, '127.0.0.1', 5001)
      return { ...mod, fns }
    })
  }
  return ready
}

/** True when the error means the marketing server has not been deployed yet (or cannot be reached). */
export function serverMissing(e: unknown): boolean {
  const code = (e as { code?: string })?.code ?? ''
  return code === 'functions/not-found' || code === 'functions/unavailable' || code === 'functions/internal'
}

export async function callServer<Req, Res>(name: string, data?: Req): Promise<Res> {
  const { httpsCallable, fns } = await load()
  const res = await httpsCallable<Req, Res>(fns, name)(data as Req)
  return res.data
}

export interface IntegrationStatus {
  id: string
  label: string
  phase: number
  status: 'not_connected' | 'connected' | 'error'
  account: string | null
  lastTestedAt: number | null
  lastError: string | null
}

export interface BudgetStatus {
  month: string
  alertAtPercent: number
  providers: { provider: string; label: string; capInr: number; spentInr: number }[]
}
