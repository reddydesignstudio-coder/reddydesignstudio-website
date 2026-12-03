import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useSite } from '../../context/SiteContext'
import { NAV_ORDER, PAGE_LABELS } from '../../lib/defaults'
import { Wordmark } from '../layout/Header'
import { MovingWords, SERVICE_WORDS, taglinePhrases } from './MovingWords'
import { PHONE_PATH, SocialIconRow, WHATSAPP_PATH } from '../ui/SocialIcons'

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`
const waHref = (num: string) => `https://wa.me/${num.replace(/\D/g, '')}`

function Icon({ d, className = 'h-[18px] w-[18px]' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

/**
 * The home page's own header: menu button on the left, the studio mark in the centre,
 * WhatsApp and call on the right. The menu opens full screen with the pages in a row,
 * and the phone number and social links underneath.
 */
export function HomeHeader() {
  const { site, pages, social } = useSite()
  const [open, setOpen] = useState(false)
  const [solid, setSolid] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const links = [{ label: 'Home', path: '/' }, ...NAV_ORDER.filter((k) => pages[k]).map((k) => PAGE_LABELS[k])]

  useEffect(() => {
    const on = () => setSolid(window.scrollY > window.innerHeight * 0.75)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        toggleRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <>
      <header className={`fixed inset-x-0 top-0 ${open ? "z-[60]" : "z-40"} text-bone transition-colors duration-500 ${solid && !open ? 'bg-ink/95 backdrop-blur' : 'bg-transparent'}`}>
        <div className="flex h-[76px] items-center justify-between px-4 sm:px-8 lg:h-[88px]">
          <button
            ref={toggleRef}
            type="button"
            className="relative z-[60] flex h-11 w-11 items-center justify-center"
            aria-expanded={open}
            aria-controls="home-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? (
              <svg viewBox="0 0 20 20" className="h-5 w-5" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2 2l16 16M18 2L2 18" /></svg>
            ) : (
              <span className="flex w-7 flex-col gap-[7px]" aria-hidden="true">
                <span className="h-px w-7 bg-current" />
                <span className="h-px w-7 bg-current" />
                <span className="h-px w-7 bg-current" />
              </span>
            )}
          </button>

          <Link to="/" className="absolute left-1/2 origin-center -translate-x-1/2 scale-[0.82] min-[400px]:scale-90 sm:scale-100" aria-label={`${site.studioName}, home`} onClick={() => setOpen(false)}>
            <Wordmark light />
          </Link>

          {/* Wide screens: what the studio does on the logo's left, the tagline on its right */}
          {!open && (
            <>
              <div className="pointer-events-none absolute right-[calc(50%+10.5rem)] top-1/2 hidden -translate-y-1/2 text-right text-[0.62rem] uppercase tracking-[0.2em] text-bone/90 min-[1440px]:block">
                <MovingWords words={SERVICE_WORDS} />
              </div>
              <p className="pointer-events-none absolute left-1/2 top-[calc(50%+2.15rem)] hidden -translate-x-1/2 text-[0.62rem] uppercase tracking-[0.32em] text-bone/90 min-[1440px]:block">Hyderabad</p>
              <div className="pointer-events-none absolute left-[calc(50%+10.5rem)] top-1/2 hidden -translate-y-1/2 text-[0.6rem] uppercase tracking-[0.2em] text-bone/80 min-[1440px]:block">
                <MovingWords words={taglinePhrases(site.tagline)} first={SERVICE_WORDS.length} />
              </div>
            </>
          )}

          <div className="relative z-[60] flex items-center gap-3 sm:gap-4">
            {site.whatsapp && (
              <a href={waHref(site.whatsapp)} target="_blank" rel="noopener noreferrer" className="p-1.5 opacity-90 hover:opacity-100" aria-label="Chat on WhatsApp (opens in a new tab)">
                <Icon d={WHATSAPP_PATH} />
              </a>
            )}
            {site.whatsapp && site.phone && <span className="h-4 w-px bg-bone/60" aria-hidden="true" />}
            {site.phone && (
              <a href={telHref(site.phone)} className="p-1.5 opacity-90 hover:opacity-100" aria-label={`Call ${site.phone}`}>
                <Icon d={PHONE_PATH} />
              </a>
            )}
          </div>
        </div>
      </header>

      <div
        id="home-menu"
        className={`fixed inset-0 z-50 flex flex-col bg-ink text-bone transition-[opacity,visibility] duration-500 ${open ? 'visible opacity-100' : 'invisible opacity-0'}`}
        inert={!open}
      >
        <svg className="pointer-events-none absolute left-1/2 top-1/2 h-[min(90vw,88vh)] w-[min(90vw,88vh)] -translate-x-1/2 -translate-y-1/2 text-clay/40" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="49" fill="none" stroke="currentColor" strokeWidth="0.15" />
        </svg>
        <nav aria-label="Main" className="relative flex flex-1 items-center justify-center px-6 pt-20">
          <ul className="flex w-full max-w-6xl flex-col items-center gap-6 md:flex-row md:justify-between md:gap-4">
            {links.map((l, i) => (
              <li
                key={l.path}
                style={{ transitionDelay: open ? `${100 + i * 60}ms` : '0ms' }}
                className={`transition duration-700 ease-out ${open ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}
              >
                <NavLink
                  to={l.path}
                  end={l.path === '/'}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) => `font-sans text-xl uppercase tracking-[0.08em] transition-colors hover:text-clay-light md:text-[1.3rem] ${isActive ? 'text-bone' : 'text-bone/85'}`}
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="relative flex flex-col items-center gap-5 pb-10">
          {site.phone && (
            <a href={telHref(site.phone)} className="flex items-center gap-2 text-sm tracking-wide hover:text-clay-light">
              <Icon d={PHONE_PATH} className="h-4 w-4" />
              {site.phone}
            </a>
          )}
          <SocialIconRow links={social} />
        </div>
      </div>

      {site.whatsapp && (
        <a
          href={waHref(site.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-5 left-5 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105"
          aria-label="Chat on WhatsApp (opens in a new tab)"
        >
          <Icon d={WHATSAPP_PATH} className="h-6 w-6" />
        </a>
      )}
    </>
  )
}
