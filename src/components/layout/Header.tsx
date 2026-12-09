import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useSite } from "../../context/SiteContext";
import { NAV_ORDER, PAGE_LABELS } from "../../lib/defaults";

export function Wordmark({ light = false }: { light?: boolean }) {
  const { site } = useSite();
  const [first, ...rest] = site.studioName.split(" Design Studio");
  return (
    <span
      className={`flex items-center gap-3 ${light ? "text-bone" : "text-ink"}`}
    >
      <img
        src={light ? "/logo-light.png" : "/logo-dark.png"}
        alt=""
        width={44}
        height={44}
        className="h-10 w-10 shrink-0 sm:h-11 sm:w-11"
        decoding="async"
      />
      <span className="flex flex-col font-brand font-normal uppercase leading-[1.05] tracking-[0.04em] [--brand:0.9rem] sm:[--brand:1.22rem]">
        <span className="whitespace-nowrap text-[length:var(--brand)]">
          {first}
        </span>
        {rest.length > 0 && (
          <span className="mt-[3px] whitespace-nowrap text-[length:calc(var(--brand)-2px)]">
            Design Studio
          </span>
        )}
      </span>
    </span>
  );
}

export function Header() {
  const { pages } = useSite();
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => setOpen(false), [location.pathname]);

  // Mobile menu: lock page scroll, close on Escape, keep keyboard focus inside the menu.
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const first = menuRef.current?.querySelector<HTMLElement>("a, button");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
      if (e.key === "Tab" && menuRef.current) {
        const items = Array.from(
          menuRef.current.querySelectorAll<HTMLElement>("a, button"),
        );
        const all = [toggleRef.current!, ...items];
        const idx = all.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && idx <= 0) {
          e.preventDefault();
          all[all.length - 1].focus();
        } else if (!e.shiftKey && idx === all.length - 1) {
          e.preventDefault();
          all[0].focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const links = NAV_ORDER.filter((k) => pages[k]).map((k) => PAGE_LABELS[k]);
  const overHero = isHome && !scrolled && !open;
  const solid = !overHero;

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow,color] duration-500 ${
          solid
            ? "bg-bone/95 text-ink shadow-[0_1px_0_rgba(28,27,25,0.08)] backdrop-blur"
            : "bg-transparent text-bone"
        }`}
      >
        <div className="wrap flex h-[76px] items-center justify-between gap-6 lg:h-[88px]">
          <Link
            to="/"
            className="relative z-50 shrink-0"
            aria-label="Prashanth Reddy Design Studio, home"
          >
            <Wordmark light={overHero} />
          </Link>

          <nav aria-label="Main" className="hidden xl:block">
            <ul className="flex items-center gap-5 whitespace-nowrap 2xl:gap-7">
              <li>
                <NavLink to="/" end className={navClass}>
                  Home
                </NavLink>
              </li>
              {links.map((l) => (
                <li key={l.path}>
                  <NavLink to={l.path} className={navClass}>
                    {l.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-3">
            {pages.contact && (
              <Link
                to="/contact#enquiry"
                className={`hidden whitespace-nowrap sm:inline-flex ${overHero ? "btn-light" : "btn-dark"} !min-h-[44px] !px-5`}
              >
                Start a Project
              </Link>
            )}
            <button
              ref={toggleRef}
              type="button"
              className="relative z-50 flex h-11 w-11 items-center justify-center xl:hidden"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((o) => !o)}
            >
              <span className="relative block h-3 w-7" aria-hidden="true">
                <span
                  className={`absolute left-0 h-px w-7 bg-current transition-transform duration-500 ease-arch ${open ? "top-1.5 rotate-45" : "top-0"}`}
                />
                <span
                  className={`absolute left-0 h-px w-7 bg-current transition-transform duration-500 ease-arch ${open ? "top-1.5 -rotate-45" : "top-3"}`}
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* The menu sits outside the header: the header's blur effect would otherwise trap it. */}
      <div
        id="mobile-menu"
        ref={menuRef}
        className={`fixed inset-0 z-30 flex flex-col bg-bone text-ink transition-[clip-path] duration-700 ease-arch xl:hidden ${
          open
            ? "[clip-path:inset(0_0_0_0)]"
            : "pointer-events-none [clip-path:inset(0_0_100%_0)]"
        }`}
        inert={!open}
      >
        <nav
          aria-label="Mobile"
          className="wrap flex flex-1 flex-col justify-center overflow-y-auto pb-10 pt-28"
        >
          <ul className="space-y-1">
            {[{ label: "Home", path: "/" }, ...links].map((l, i) => (
              <li
                key={l.path}
                style={{ transitionDelay: open ? `${120 + i * 50}ms` : "0ms" }}
                className={`transition duration-700 ease-out ${open ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
              >
                <NavLink
                  to={l.path}
                  end={l.path === "/"}
                  className={({ isActive }) =>
                    `block py-2 font-display text-4xl sm:text-5xl ${isActive ? "text-clay" : ""}`
                  }
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
          {pages.contact && (
            <Link to="/contact#enquiry" className="btn-dark mt-10 self-start">
              Start a Project
            </Link>
          )}
        </nav>
      </div>
    </>
  );
}

function navClass({ isActive }: { isActive: boolean }) {
  return `relative py-2 text-[0.72rem] font-semibold uppercase tracking-[0.16em] transition-opacity hover:opacity-100 ${
    isActive
      ? "opacity-100 after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:bg-current"
      : "opacity-75"
  }`;
}
