import clsx from 'clsx'
import { LogOut, Menu, Search, Workflow, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { primaryNumber, WhatsAppContext } from '../../lib/whatsapp'
import { useAuth } from '../../lib/auth'
import { inr } from '../../lib/format'
import { resetDemo, useTable } from '../../lib/store'
import { feeTotal, useAnalytics } from '../../lib/useAnalytics'
import { Avatar, Logo, useToast } from '../ui'
import { CommandPalette } from './CommandPalette'
import { groups } from './nav'

export default function AppLayout() {
  const { org, user, demo, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const toast = useToast()
  const { rows: convos } = useTable('conversations')
  const accounts = useTable('wa_accounts')
  const refreshAccounts = accounts.refresh
  useEffect(() => {
    if (demo) return
    const check = () => { if (document.visibilityState === 'visible') refreshAccounts() }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [demo, refreshAccounts])
  const { data: stats, live } = useAnalytics(30)
  const fees = live ? feeTotal(stats?.fees) : 3732
  const unread = convos.reduce((a, c) => a + (c.status !== 'resolved' ? c.unread_count : 0), 0)
  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch((v) => !v) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const lapsed = org ? (org.plan === 'trial' ? !!org.trial_ends_at && new Date(org.trial_ends_at).getTime() < Date.now() : !!org.paid_until && new Date(org.paid_until).getTime() < Date.now() - 3 * 864e5) : false
  const trialDays = org?.trial_ends_at ? Math.max(0, Math.ceil((new Date(org.trial_ends_at).getTime() - Date.now()) / 864e5)) : null
  const primary = primaryNumber(accounts.rows)
  const pending = !primary && accounts.rows.some(a => a.status === 'pending')
  const needsSetup = !accounts.loading && !accounts.error && !primary && !pending

  const sidebar = (
    <div className="flex h-full flex-col bg-black text-white">
      <div className="flex h-16 items-center justify-between px-5">
        <Link to="/app" aria-label="ConvoWins home"><Logo light /></Link>
        <button className="rounded-full p-1.5 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
      </div>
      <div className="mx-3 mb-2 rounded-2xl bg-white/[.08] px-3.5 py-3">
        <div className="truncate font-semibold">{org?.name ?? 'Workspace'}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-white/75">
          <span className={clsx('h-2 w-2 rounded-full', primary ? 'bg-lime' : 'bg-marigold')} />
          {accounts.loading ? 'Checking WhatsApp…' : accounts.error
            ? <Link to="/app/settings" className="underline">Check WhatsApp status</Link>
            : primary ? <Link to="/app/settings" className="truncate hover:underline">{primary.phone}</Link>
              : pending ? <Link to="/app/settings" className="underline underline-offset-2">Check pending setup</Link>
              : <Link to="/app/onboarding" className="underline underline-offset-2">Connect your number</Link>}
        </div>
      </div>
      <button type="button" onClick={() => setSearch(true)} className="mx-3 flex items-center gap-2.5 rounded-xl bg-white/[.08] px-3 py-2.5 text-left text-[15px] text-white/75 transition-colors hover:bg-white/[.14] hover:text-white">
        <Search size={17} /><span className="flex-1">Search</span><kbd className="rounded-md bg-white/15 px-1.5 py-0.5 text-[12px] font-semibold">Ctrl K</kbd>
      </button>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="App">
        {groups.map((g) => (
          <div key={g.label} className="mt-4">
            <div className="px-3 pb-1.5 text-[12px] font-semibold uppercase tracking-[.1em] text-white/60">{g.label}</div>
            {g.items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.end}
                className={({ isActive }) => clsx('ww-nav group flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] font-medium transition-colors duration-200', isActive ? 'active bg-lime text-black' : 'text-white/80 hover:bg-white/10 hover:text-white')}>
                <it.icon size={18} className="transition-transform duration-300 group-hover:scale-110" />
                <span className="flex-1">{it.label}</span>
                {it.label === 'Inbox' && unread > 0 && <span className="rounded-full bg-tick px-1.5 text-[12px] font-bold text-white">{unread}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <Avatar name={user?.name ?? 'You'} size={32} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[15px] font-semibold">{user?.name}</div>
            <div className="truncate text-[13px] text-white/75">{user?.email}</div>
          </div>
          <button onClick={async () => {
            try { await signOut(); nav('/login') } catch { toast('Could not log out. Please try again.', 'error') }
          }} className="rounded-full p-2 text-white/75 hover:bg-white/10 hover:text-white" aria-label="Log out"><LogOut size={18} /></button>
        </div>
      </div>
    </div>
  )

  return (
    <WhatsAppContext.Provider value={accounts}>
    <div className="min-h-screen bg-mist lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div className="anim-rise absolute inset-y-0 left-0 w-[280px] max-w-[85vw]">{sidebar}</div>
        </div>
      )}
      <div className="flex min-h-screen flex-col">
        <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-mist/90 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-full bg-black text-white" aria-label="Open menu"><Menu size={19} /></button>
          <Logo />
          <button onClick={() => setSearch(true)} className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-white ring-1 ring-line" aria-label="Search or jump to a page"><Search size={18} /></button>
        </div>
        {(demo || trialDays != null || live) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-white px-6 py-2 text-sm">
            {lapsed && <span className="font-semibold text-[#a32020]">{org?.plan === 'trial' ? 'Your free trial has ended.' : 'Your plan has expired.'} Messages are paused until you <Link to="/app/settings?tab=billing" className="underline">choose a plan</Link>.</span>}
            {!lapsed && trialDays != null && org?.plan === 'trial' && <span><b>{trialDays} days</b> left in your free trial. <Link to="/app/settings?tab=billing" className="font-semibold underline underline-offset-2">Choose a plan</Link></span>}
            <span className="text-ink-3">Meta fees this month: <b className="text-ink tabular-nums">{live && !stats ? '–' : inr(fees, { decimals: 2 })}</b> <span className="hidden sm:inline">(billed by Meta)</span></span>
            {needsSetup && <Link to="/app/onboarding" className="rounded-full bg-lime px-3 py-0.5 font-semibold">Connect your WhatsApp number</Link>}
            {demo && <span className="ml-auto flex items-center gap-2 text-ink-3"><Workflow size={14} />Demo mode with sample data <button onClick={resetDemo} className="font-semibold text-black underline underline-offset-2">Reset</button></span>}
          </div>
        )}
        <CommandPalette open={search} onClose={() => setSearch(false)} />
        <main key={loc.pathname.startsWith('/app/inbox') ? 'inbox' : loc.pathname} className={clsx('anim-page flex-1', loc.pathname.startsWith('/app/inbox') || /\/app\/chatbots\/./.test(loc.pathname) ? '' : 'px-4 py-6 sm:px-6 lg:px-8 lg:py-8')}>
          <Outlet />
        </main>
      </div>
    </div>
    </WhatsAppContext.Provider>
  )
}
