import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { doc, getDoc } from 'firebase/firestore/lite'
import type { User } from 'firebase/auth'
import { getApp, getDb } from '../lib/firebase'
import { clearPublicCache } from '../lib/data'

// Sign-in code is only downloaded for people who use the admin area, keeping the public site fast.
const SESSION_FLAG = 'prds-admin-session'

/** Admin roles. An admin document without a role is a super admin (everyone added before roles existed). */
export type AdminRole = 'super_admin' | 'admin' | 'marketing' | 'sales' | 'viewer'
const ROLES: AdminRole[] = ['super_admin', 'admin', 'marketing', 'sales', 'viewer']

interface AuthState {
  user: User | null
  isAdmin: boolean
  /** The signed-in admin's role; null when not an admin. */
  role: AdminRole | null
  ready: boolean
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  ensureLoaded: () => void
}

const Ctx = createContext<AuthState | null>(null)

async function loadAuth() {
  const mod = await import('firebase/auth')
  const app = getApp()
  if (!app) throw new Error('Firebase is not set up yet.')
  const auth = mod.getAuth(app)
  if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1' && !auth.emulatorConfig) {
    mod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  }
  return { mod, auth }
}

function readFlag() {
  try {
    return localStorage.getItem(SESSION_FLAG) === '1'
  } catch {
    return false
  }
}

function writeFlag(on: boolean) {
  try {
    if (on) localStorage.setItem(SESSION_FLAG, '1')
    else localStorage.removeItem(SESSION_FLAG)
  } catch {
    /* storage unavailable */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [wanted, setWanted] = useState(readFlag)
  const [user, setUser] = useState<User | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [role, setRole] = useState<AdminRole | null>(null)
  const [ready, setReady] = useState(!readFlag())

  const ensureLoaded = useCallback(() => setWanted(true), [])

  useEffect(() => {
    if (!wanted || !getApp()) {
      setReady(true)
      return
    }
    let unsub: (() => void) | undefined
    let alive = true
    setReady(false)
    loadAuth()
      .then(({ mod, auth }) => {
        unsub = mod.onAuthStateChanged(auth, async (u) => {
          if (!alive) return
          setUser(u)
          let admin = false
          let r: AdminRole | null = null
          if (u) {
            try {
              // Admin access is decided by the security rules: only a user listed in "admins" can read this.
              const snap = await getDoc(doc(getDb()!, 'admins', u.uid))
              admin = snap.exists()
              if (admin) {
                const value = snap.get('role')
                r = value === undefined ? 'super_admin' : ROLES.includes(value) ? value : null
                // An unknown role value gets no access rather than full access.
                if (!r) admin = false
              }
            } catch {
              admin = false
            }
          }
          if (!alive) return
          setIsAdmin(admin)
          setRole(r)
          writeFlag(Boolean(u))
          clearPublicCache()
          setReady(true)
        })
      })
      .catch(() => setReady(true))
    return () => {
      alive = false
      unsub?.()
    }
  }, [wanted])

  const signIn = useCallback(async () => {
    const { mod, auth } = await loadAuth()
    const provider = new mod.GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    setWanted(true)
    if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1') {
      // Local testing only: the auth emulator accepts a test Google account without a real Google popup.
      const email = window.prompt('Test Google account email (emulator)', 'studio.owner@example.com') || 'studio.owner@example.com'
      const token = JSON.stringify({ sub: email, email, email_verified: true, name: 'Test Admin' })
      await mod.signInWithCredential(auth, mod.GoogleAuthProvider.credential(token))
      return
    }
    try {
      await mod.signInWithPopup(auth, provider)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await mod.signInWithRedirect(auth, provider)
        return
      }
      throw e
    }
  }, [])

  const signOut = useCallback(async () => {
    const { mod, auth } = await loadAuth()
    await mod.signOut(auth)
    writeFlag(false)
    setIsAdmin(false)
    setRole(null)
    setUser(null)
    clearPublicCache()
  }, [])

  return (
    <Ctx.Provider value={{ user, isAdmin, role, ready, signIn, signOut, ensureLoaded }}>{children}</Ctx.Provider>
  )
}

export function useAuth(): AuthState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}
