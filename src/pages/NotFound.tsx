import { Link } from 'react-router-dom'
import { useSeo } from '../lib/seo'

export default function NotFound() {
  useSeo({ title: 'Page not found | Prashanth Reddy Design Studio', noindex: true })
  return (
    <section className="wrap flex min-h-[80vh] flex-col items-start justify-center pt-28">
      <p className="eyebrow mb-5">404</p>
      <h1 className="text-5xl sm:text-7xl">This page isn’t here.</h1>
      <p className="mt-6 max-w-md text-stone">The page may have moved or is not available right now.</p>
      <Link to="/" className="btn-dark mt-10">Back to home</Link>
    </section>
  )
}
