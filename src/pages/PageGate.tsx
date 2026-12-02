import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { useSite } from '../context/SiteContext'
import type { PageKey } from '../lib/types'
import { AdminNotice, Loading } from '../components/ui/Bits'
import NotFound from './NotFound'

/**
 * Shows a page only when it is switched On. When it is Off, visitors get "page not found",
 * while a signed-in admin sees a preview with a notice.
 */
export function PageGate({ page, children }: { page: PageKey; children: ReactNode }) {
  const { pages, loading } = useSite()
  const { isAdmin, ready } = useAuth()
  if (loading || !ready) return <Loading />
  if (pages[page]) return <>{children}</>
  if (isAdmin)
    return (
      <>
        {children}
        <AdminNotice>Preview: this page is switched Off and hidden from visitors. Turn it On in Admin → Page visibility.</AdminNotice>
      </>
    )
  return <NotFound />
}
