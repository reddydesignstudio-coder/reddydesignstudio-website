import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchContent, fetchTeam } from '../lib/data'
import { DEFAULT_TEAM_PAGE } from '../lib/defaults'
import { isValidUrl, paragraphs } from '../lib/format'
import { useSeo } from '../lib/seo'
import { Loading, PageHeader } from '../components/ui/Bits'
import { Reveal } from '../components/ui/Reveal'
import { SmartImage } from '../components/ui/SmartImage'

export default function Team() {
  const { site, isSetUp } = useSite()
  const { isAdmin } = useAuth()
  const page = useAsync(() => fetchContent('team', DEFAULT_TEAM_PAGE, isSetUp), [isSetUp, isAdmin])
  const team = useAsync(fetchTeam, [isAdmin])
  useSeo({ title: site.seo.team?.title ?? 'Team', description: site.seo.team?.description, path: '/team' })
  const c = page.data ?? DEFAULT_TEAM_PAGE
  return (
    <>
      <PageHeader eyebrow="Team" title={c.heading} intro={c.intro} />
      <section className="wrap pb-28">
        {team.loading ? (
          <Loading />
        ) : team.data?.length ? (
          <div className="grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
            {team.data.map((m, i) => (
              <article key={m.id}>
                <Reveal image delay={(i % 3) * 80} className="aspect-[4/5] w-full">
                  <SmartImage image={m.image} className="h-full w-full" sizes="(min-width: 1024px) 33vw, 50vw" placeholderLabel="Portrait to be added" />
                </Reveal>
                <h2 className="mt-6 text-3xl">{m.name}</h2>
                {m.role && <p className="eyebrow mt-2">{m.role}</p>}
                <div className="prose-studio mt-4 text-sm leading-relaxed text-stone">
                  {paragraphs(m.bio).map((p, j) => <p key={j}>{p}</p>)}
                </div>
                {m.links?.filter((l) => isValidUrl(l.url)).length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-4">
                    {m.links.filter((l) => isValidUrl(l.url)).map((l) => (
                      <li key={l.url}>
                        <a href={l.url} target="_blank" rel="noopener noreferrer" className="link-line !text-[0.68rem]">
                          {l.label || 'Profile'}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="border border-dashed border-ink/20 px-6 py-20 text-center text-stone">
            Team profiles will be added soon.
            {isAdmin && <span className="mt-3 block text-sm text-clay">Admin note: add team members in Admin → Team.</span>}
          </p>
        )}
      </section>
    </>
  )
}
