import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent } from '../lib/data'
import { DEFAULT_PRIVACY } from '../lib/defaults'
import { paragraphs } from '../lib/format'
import { useSeo } from '../lib/seo'
import { Loading, PageHeader } from '../components/ui/Bits'

export default function Privacy() {
  const { site, isSetUp } = useSite()
  const { isAdmin } = useAuth()
  const { data, loading } = useAsync(() => fetchContent('privacy', DEFAULT_PRIVACY, isSetUp), [isSetUp, isAdmin])
  useSeo({ title: site.seo.privacy?.title ?? 'Privacy Policy', description: site.seo.privacy?.description, path: '/privacy' })
  if (loading) return <Loading />
  const c = data ?? DEFAULT_PRIVACY
  return (
    <>
      <PageHeader title={c.heading} intro={c.intro} />
      <section className="wrap max-w-3xl pb-28">
        {paragraphs(c.body).map((block, i) => {
          const [first, ...rest] = block.split('\n')
          const isHeading = rest.length > 0 && first.length < 60
          return (
            <div key={i} className="border-t border-ink/10 py-8">
              {isHeading ? (
                <>
                  <h2 className="text-2xl">{first}</h2>
                  <p className="mt-3 leading-relaxed text-stone">{rest.join(' ')}</p>
                </>
              ) : (
                <p className="leading-relaxed text-stone">{block}</p>
              )}
            </div>
          )
        })}
      </section>
    </>
  )
}
