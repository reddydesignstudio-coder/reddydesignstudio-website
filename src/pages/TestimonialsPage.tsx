import { useSite } from '../context/SiteContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { fetchTestimonials } from '../lib/data'
import { useSeo } from '../lib/seo'
import { Loading, PageHeader } from '../components/ui/Bits'
import { Reveal } from '../components/ui/Reveal'
import { TestimonialQuote } from '../components/home/TestimonialsSection'

export default function TestimonialsPage() {
  const { site } = useSite()
  const { isAdmin } = useAuth()
  const { data, loading } = useAsync(fetchTestimonials, [isAdmin])
  useSeo({ title: site.seo.testimonials?.title ?? 'Testimonials', description: site.seo.testimonials?.description, path: '/testimonials' })
  return (
    <>
      <PageHeader eyebrow="Testimonials" title="In our clients’ words" />
      <section className="wrap pb-28">
        {loading ? (
          <Loading />
        ) : data?.length ? (
          <div className="grid gap-x-16 gap-y-20 md:grid-cols-2">
            {data.map((t, i) => (
              <Reveal key={t.id} delay={(i % 2) * 100}>
                <TestimonialQuote t={t} />
              </Reveal>
            ))}
          </div>
        ) : (
          <p className="border border-dashed border-ink/20 px-6 py-20 text-center text-stone">No testimonials have been published yet.</p>
        )}
      </section>
    </>
  )
}
