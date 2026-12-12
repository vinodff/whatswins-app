import clsx from 'clsx'
import {
  CalendarDays, ChartColumn, Bot, ClipboardList, CodeXml, FileText, Inbox, LayoutDashboard, LogOut, Megaphone, Menu, Plug, Settings, ShoppingBag, Users, Workflow, X, Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { inr } from '../../lib/format'
import { resetDemo, useTable } from '../../lib/store'
import { feeTotal, useAnalytics } from '../../lib/useAnalytics'
import { Avatar, Logo } from '../ui'

const groups: { label: string; items: { to: string; label: string; icon: typeof Inbox; end?: boolean }[] }[] = [
  { label: 'Workspace', items: [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/inbox', label: 'Inbox', icon: Inbox },
    { to: '/app/contacts', label: 'Contacts', icon: Users },
  ] },
  { label: 'Marketing', items: [
    { to: '/app/broadcasts', label: 'Broadcasts', icon: Megaphone },
    { to: '/app/templates', label: 'Templates', icon: FileText },
  ] },
  { label: 'Automation', items: [
    { to: '/app/chatbots', label: 'Chatbots', icon: Bot },
    { to: '/app/automations', label: 'Auto follow-ups', icon: Zap },
    { to: '/app/forms', label: 'Forms', icon: ClipboardList },
  ] },
  { label: 'Sales', items: [
    { to: '/app/commerce', label: 'Catalog and orders', icon: ShoppingBag },
    { to: '/app/bookings', label: 'Bookings and follow-ups', icon: CalendarDays },
    { to: '/app/analytics', label: 'Analytics', icon: ChartColumn },
  ] },
  { label: 'Connect', items: [
    { to: '/app/integrations', label: 'Integrations', icon: Plug },
    { to: '/app/developers', label: 'API and webhooks', icon: CodeXml },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ] },
]

export default function AppLayout() {
  const { org, user, demo, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const { rows: convos } = useTable('conversations')
  const { rows: accounts } = useTable('wa_accounts')
  const { data: stats, live } = useAnalytics(30)
  const fees = live ? feeTotal(stats?.fees) : 3732
  const unread = convos.reduce((a, c) => a + (c.status !== 'resolved' ? c.unread_count : 0), 0)
  useEffect(() => setOpen(false), [loc.pathname])

  const lapsed = org ? (org.plan === 'trial' ? !!org.trial_ends_at && new Date(org.trial_ends_at).getTime() < Date.now() : !!org.paid_until && new Date(org.paid_until).getTime() < Date.now() - 3 * 864e5) : false
  const trialDays = org?.trial_ends_at ? Math.max(0, Math.ceil((new Date(org.trial_ends_at).getTime() - Date.now()) / 864e5)) : null
  const connected = accounts.some((a) => a.status === 'connected')

  const sidebar = (
    <div className="flex h-full flex-col bg-forest text-white">
      <div className="flex h-16 items-center justify-between px-5">
        <Link to="/app"><Logo light /></Link>
        <button className="rounded-full p-1.5 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
      </div>
      <div className="mx-3 mb-3 rounded-xl bg-white/8 px-3 py-2.5">
        <div className="truncate font-semibold">{org?.name ?? 'Workspace'}</div>
        <div className="flex items-center gap-1.5 text-[13px] text-white/70">
          <span className={clsx('h-2 w-2 rounded-full', connected ? 'bg-bubble' : 'bg-marigold')} />
          {connected ? accounts[0]?.phone : 'Number not connected'}
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="App">
        {groups.map((g) => (
          <div key={g.label} className="mt-3">
            <div className="px-3 pb-1 text-[13px] text-white/50">{g.label}</div>
            {g.items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.end}
                className={({ isActive }) => clsx('flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] font-medium transition-colors', isActive ? 'bg-bubble text-forest' : 'text-white/80 hover:bg-white/10 hover:text-white')}>
                <it.icon size={18} />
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
            <div className="truncate text-[13px] text-white/60">{user?.email}</div>
          </div>
          <button onClick={async () => { await signOut(); nav('/login') }} className="rounded-full p-2 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Log out"><LogOut size={18} /></button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-mist lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div className="anim-rise absolute inset-y-0 left-0 w-[280px] max-w-[85vw]">{sidebar}</div>
        </div>
      )}
      <div className="flex min-h-screen flex-col">
        <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-white px-4 lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-full p-2" aria-label="Open menu"><Menu size={20} /></button>
          <Logo />
        </div>
        {(demo || trialDays != null || live) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-white px-6 py-2 text-sm">
            {lapsed && <span className="font-semibold text-[#a32020]">{org?.plan === 'trial' ? 'Your free trial has ended.' : 'Your plan has expired.'} Messages are paused until you <Link to="/app/settings" className="underline">choose a plan</Link>.</span>}
            {!lapsed && trialDays != null && org?.plan === 'trial' && <span><b>{trialDays} days</b> left in your free trial. <Link to="/app/settings" className="font-semibold text-forest underline">Choose a plan</Link></span>}
            <span className="text-ink-3">Meta fees this month: <b className="text-ink tabular-nums">{inr(fees, { decimals: 2 })}</b> <span className="hidden sm:inline">(billed by Meta)</span></span>
            {!connected && <Link to="/app/onboarding" className="font-semibold text-tick underline">Connect your WhatsApp number</Link>}
            {demo && <span className="ml-auto flex items-center gap-2 text-ink-3"><Workflow size={14} />Demo mode with sample data <button onClick={resetDemo} className="font-semibold text-forest underline">Reset</button></span>}
          </div>
        )}
        <main className={clsx('flex-1', loc.pathname.startsWith('/app/inbox') || /\/app\/chatbots\/./.test(loc.pathname) ? '' : 'px-4 py-6 sm:px-6 lg:px-8 lg:py-8')}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
