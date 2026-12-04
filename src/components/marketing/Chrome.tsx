import clsx from 'clsx'
import { ChevronDown, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { MODULES, INDUSTRIES, TRIAL_DAYS } from '../../content'
import { Logo } from '../ui'

const navLink = (dark: boolean) => ({ isActive }: { isActive: boolean }) =>
  clsx('rounded-full px-3 py-2 text-[15px] font-medium transition-colors', dark ? (isActive ? 'text-bubble' : 'text-white/75 hover:text-white') : isActive ? 'text-forest' : 'text-ink-2 hover:text-ink')

function Dropdown({ label, dark, children }: { label: string; dark: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button className={clsx('inline-flex items-center gap-1 rounded-full px-3 py-2 text-[15px] font-medium', dark ? 'text-white/75 hover:text-white' : 'text-ink-2 hover:text-ink')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label} <ChevronDown size={15} />
      </button>
      {open && <div className="absolute left-0 top-full z-40 pt-2"><div className="anim-rise w-[560px] rounded-2xl border border-line bg-white p-3 text-ink shadow-xl">{children}</div></div>}
    </div>
  )
}

export function Header() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  const dark = loc.pathname === '/'
  const quiet = dark ? 'text-white/75 hover:text-white' : 'text-ink-2 hover:text-ink'
  return (
    <header className={clsx('sticky top-0 z-40 border-b backdrop-blur', dark ? 'border-white/10 bg-night text-white' : 'border-line bg-white/95')}>
      <div className="wrap flex h-16 items-center justify-between gap-4">
        <Link to="/" aria-label="WhatsWins home"><Logo light={dark} /></Link>
        <nav className="hidden items-center lg:flex" aria-label="Main">
          <Dropdown label="Product" dark={dark}>
            <div className="grid grid-cols-2 gap-1">
              {MODULES.map((m) => (
                <Link key={m.key} to={`/features#${m.key}`} className="rounded-xl p-3 hover:bg-mist">
                  <div className="font-semibold">{m.name}</div>
                  <div className="text-sm text-ink-3 leading-snug">{m.line}</div>
                </Link>
              ))}
            </div>
          </Dropdown>
          <Dropdown label="Solutions" dark={dark}>
            <div className="grid grid-cols-2 gap-1">
              {INDUSTRIES.map((i) => (
                <Link key={i.key} to={`/solutions#${i.key}`} className="rounded-xl p-3 hover:bg-mist">
                  <div className="font-semibold">{i.name}</div>
                  <div className="text-sm text-ink-3 leading-snug">{i.uses[0]}</div>
                </Link>
              ))}
            </div>
          </Dropdown>
          <NavLink to="/pricing" className={navLink(dark)}>Pricing</NavLink>
          <NavLink to="/integrations" className={navLink(dark)}>Integrations</NavLink>
          <NavLink to="/developers" className={navLink(dark)}>Developers</NavLink>
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <Link to="/demo" className={clsx('rounded-full px-3 py-2 text-[15px] font-medium', quiet)}>Book a demo</Link>
          <Link to="/login" className={clsx('rounded-full px-3 py-2 text-[15px] font-medium', quiet)}>Log in</Link>
          <Link to="/signup" className={clsx('inline-flex h-10 items-center rounded-full px-4 text-[15px] font-semibold', dark ? 'bg-bubble text-forest hover:bg-white' : 'bg-leaf text-white hover:bg-leaf-2')}>Start free trial</Link>
        </div>
        <button className="rounded-full p-2 lg:hidden" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <div className="border-t border-line bg-white text-ink lg:hidden">
          <nav className="wrap flex flex-col py-3" aria-label="Mobile">
            {[['/features', 'Product'], ['/solutions', 'Solutions'], ['/pricing', 'Pricing'], ['/integrations', 'Integrations'], ['/developers', 'Developers'], ['/demo', 'Book a demo'], ['/login', 'Log in']].map(([to, l]) => (
              <Link key={to} to={to} className="rounded-xl px-2 py-3 text-lg font-semibold hover:bg-mist">{l}</Link>
            ))}
            <Link to="/signup" className="mt-2 inline-flex h-12 items-center justify-center rounded-full bg-leaf font-semibold text-white">Start {TRIAL_DAYS}-day free trial</Link>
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
  ['Company', [['Book a demo', '/demo'], ['Contact', '/demo'], ['Privacy policy', '/privacy'], ['Terms of service', '/terms']]],
]

export function Footer() {
  return (
    <footer className="bg-forest text-white/80">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed">WhatsApp automation for Indian businesses, built on Meta’s official Cloud API.</p>
        </div>
        {footerCols.map(([title, links]) => (
          <div key={title}>
            <h3 className="mb-3 text-[15px] font-bold text-white">{title}</h3>
            <ul className="space-y-2 text-[15px]">
              {links.map(([l, to]) => <li key={l}><Link to={to} className="hover:text-white">{l}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="wrap flex flex-wrap justify-between gap-3 py-5 text-sm text-white/60">
          <p>© {new Date().getFullYear()} WhatsWins. All rights reserved.</p>
          <p className="max-w-xl">WhatsApp is a trademark of WhatsApp LLC. WhatsWins is an independent product and is not affiliated with or endorsed by Meta.</p>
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
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  )
}
