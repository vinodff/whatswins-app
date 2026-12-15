import clsx from 'clsx'
import { ChevronDown, Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { MODULES, INDUSTRIES } from '../../content'
import { CONTACT, LEGAL, PRELAUNCH } from '../../lib/launch'
import { MkLogo, PRIMARY_CTA } from './kit'

const navLink = ({ isActive }: { isActive: boolean }) =>
  clsx('rounded-full px-3.5 py-2 text-[15px] font-medium transition-colors', isActive ? 'bg-black text-white' : 'text-black/75 hover:text-black')

function Dropdown({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button className="inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[15px] font-medium text-black/75 hover:text-black" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label} <ChevronDown size={15} className={clsx('transition-transform duration-300', open && 'rotate-180')} />
      </button>
      {open && <div className="absolute left-0 top-full z-40 pt-2"><div className="mk-load w-[580px] rounded-[26px] bg-white p-3 shadow-[0_24px_60px_-20px_rgb(0_0_0/.35)]" style={{ animationDuration: '.45s' }}>{children}</div></div>}
    </div>
  )
}

export function Header() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const ref = useRef<HTMLElement>(null)
  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => {
    let raf = 0
    const on = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const max = document.documentElement.scrollHeight - window.innerHeight
        ref.current?.style.setProperty('--sp', String(max > 0 ? window.scrollY / max : 0))
      })
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf) }
  }, [loc.pathname])
  return (
    <header ref={ref} className="sticky top-0 z-40 border-b border-black/10 bg-paper/90 backdrop-blur-md">
      <span className="mk-progress" aria-hidden="true" />
      <div className="wrap flex h-16 items-center justify-between gap-4">
        <Link to="/" aria-label="ConvoWins home"><MkLogo /></Link>
        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main">
          <Dropdown label="Product">
            <div className="grid grid-cols-2 gap-1">
              {MODULES.map((m) => (
                <Link key={m.key} to={`/features#${m.key}`} className="rounded-2xl p-3 hover:bg-paper">
                  <div className="font-semibold">{m.name}</div>
                  <div className="text-sm leading-snug text-grey">{m.line}</div>
                </Link>
              ))}
            </div>
          </Dropdown>
          <Dropdown label="Solutions">
            <div className="grid grid-cols-2 gap-1">
              {INDUSTRIES.map((i) => (
                <Link key={i.key} to={`/solutions#${i.key}`} className="rounded-2xl p-3 hover:bg-paper">
                  <div className="font-semibold">{i.name}</div>
                  <div className="text-sm leading-snug text-grey">{i.uses[0]}</div>
                </Link>
              ))}
            </div>
          </Dropdown>
          <NavLink to="/pricing" className={navLink}>Pricing</NavLink>
          <NavLink to="/integrations" className={navLink}>Integrations</NavLink>
          <NavLink to="/developers" className={navLink}>Developers</NavLink>
        </nav>
        <div className="hidden items-center gap-1 lg:flex">
          {PRELAUNCH ? (
            <Link to="/contact" className="rounded-full px-3.5 py-2 text-[15px] font-medium text-black/75 hover:text-black">Contact</Link>
          ) : (
            <>
              <Link to="/demo" className="rounded-full px-3.5 py-2 text-[15px] font-medium text-black/75 hover:text-black">Book a demo</Link>
              <Link to="/login" className="rounded-full px-3.5 py-2 text-[15px] font-medium text-black/75 hover:text-black">Log in</Link>
            </>
          )}
          <Link to="/signup" className="mk-btn mk-btn-sm ml-1">{PRELAUNCH ? 'Explore demo' : 'Start free trial'}</Link>
        </div>
        <button className="grid h-11 w-11 place-items-center rounded-full bg-black text-white lg:hidden" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {open && (
        <div className="border-t border-black/10 bg-paper lg:hidden">
          <nav className="wrap flex flex-col py-4" aria-label="Mobile">
            {[['/features', 'Product'], ['/solutions', 'Solutions'], ['/pricing', 'Pricing'], ['/integrations', 'Integrations'], ['/developers', 'Developers'], ...(PRELAUNCH ? [['/contact', 'Contact']] : [['/demo', 'Book a demo'], ['/login', 'Log in']])].map(([to, l], i) => (
              <Link key={to} to={to} className="mk-load border-b border-black/10 py-3 text-[30px] font-[820] uppercase leading-none [font-stretch:66%]" style={{ animationDelay: `${i * 40}ms`, animationDuration: '.6s' }}>{l}</Link>
            ))}
            <Link to="/signup" className="mk-btn mt-5">{PRIMARY_CTA}</Link>
          </nav>
        </div>
      )}
    </header>
  )
}

const footerCols: [string, [string, string][]][] = [
  ['Product', [['Team inbox', '/features#inbox'], ['Broadcasts', '/features#broadcasts'], ['Chatbot builder', '/features#chatbots'], ['CRM', '/features#crm'], ['WhatsApp Forms', '/features#forms'], ['Catalog and payments', '/features#commerce'], ['Pricing', '/pricing']]],
  ['Solutions', INDUSTRIES.map((i) => [i.name, `/solutions#${i.key}`] as [string, string])],
  ['Developers', [['API reference', '/developers'], ['Webhooks', '/developers#webhooks'], ['Integrations', '/integrations']]],
  ['Company', [['About', '/about'], ['Products and services', '/services'], ['Contact us', '/contact'], ['Privacy policy', '/privacy'], ['Terms of service', '/terms'], ['Refunds and cancellation', '/refunds'], ['Shipping and delivery', '/delivery']]],
]

export function Footer() {
  return (
    <footer className="bg-black text-white/75">
      <div className="wrap grid gap-10 pb-12 pt-16 md:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div>
          <MkLogo light />
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed">WhatsApp sales and support for Indian businesses, built on Meta’s official Cloud API.</p>
          <address className="mt-4 max-w-xs text-[15px] not-italic leading-relaxed">
            <span className="block">ConvoWins is owned and operated by <span className="text-white">{LEGAL.name}</span>.</span>
            <span className="mt-2 block">{LEGAL.address}</span>
            <a href={`mailto:${CONTACT.email}`} className="mt-2 block text-white underline underline-offset-4 hover:text-lime">{CONTACT.email}</a>
            <a href={`tel:${CONTACT.phone.replace(/\s/g, '')}`} className="mt-1 block text-white underline underline-offset-4 hover:text-lime">{CONTACT.phone}</a>
          </address>
        </div>
        {footerCols.map(([title, links]) => (
          <div key={title}>
            <h2 className="mb-3 text-[15px] font-bold text-white">{title}</h2>
            <ul className="space-y-2 text-[15px]">
              {links.map(([l, to]) => <li key={l}><Link to={to} className="hover:text-lime">{l}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="wrap" aria-hidden="true">
        <svg viewBox="0 0 1000 176" className="block w-full select-none" role="presentation">
          <text x="0" y="168" textLength="1000" lengthAdjust="spacingAndGlyphs" fill="rgb(255 255 255 / .08)" style={{ font: "820 224px 'Archivo Variable', sans-serif", fontStretch: '62%' }}>CONVOWINS</text>
        </svg>
      </div>
      <div className="border-t border-white/15">
        <div className="wrap flex flex-wrap justify-between gap-3 py-5 text-sm text-white/65">
          <p>© {new Date().getFullYear()} ConvoWins, owned by {LEGAL.name}. All rights reserved.</p>
          <p className="max-w-xl">WhatsApp is a trademark of WhatsApp LLC. ConvoWins is an independent product and is not affiliated with or endorsed by Meta.</p>
        </div>
      </div>
    </footer>
  )
}

export function MarketingLayout() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  return (
    <div className="mk flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-lime focus:px-4 focus:py-2 focus:font-semibold">Skip to content</a>
      <Header />
      <main id="main" className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  )
}
