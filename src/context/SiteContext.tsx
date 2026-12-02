import { createContext, useContext, type ReactNode } from 'react'
import { fetchSiteBundle, type SiteBundle } from '../lib/data'
import { DEFAULT_PAGES, DEFAULT_SITE, DEFAULT_SOCIAL } from '../lib/defaults'
import { useAsync } from '../hooks/useAsync'
import { useAuth } from './AuthContext'

interface SiteState extends SiteBundle {
  loading: boolean
}

const fallback: SiteState = {
  site: DEFAULT_SITE,
  pages: DEFAULT_PAGES,
  social: DEFAULT_SOCIAL,
  isSetUp: false,
  loading: true,
}

const Ctx = createContext<SiteState>(fallback)

export function SiteProvider({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  const { data, loading } = useAsync(fetchSiteBundle, [isAdmin])
  return <Ctx.Provider value={data ? { ...data, loading } : { ...fallback, loading }}>{children}</Ctx.Provider>
}

export function useSite(): SiteState {
  return useContext(Ctx)
}
