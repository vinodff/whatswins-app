import clsx from 'clsx'
import { ArrowRight, Bot, Check, Inbox, Megaphone, ShoppingBag } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWhatsApp } from '../../lib/whatsapp'
import { ConnectionNotice } from '../../components/app/ConnectionNotice'
import { useAuth } from '../../lib/auth'
import { inr, num, pct, timeAgo } from '../../lib/format'
import { useTable } from '../../lib/store'
import { Avatar, Badge, PageHeader, Panel, Stat } from '../../components/ui'
import { Lines, Meter } from '../../components/app/Charts'
import { useAnalytics } from '../../lib/useAnalytics'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const sampleSent = [820, 1240, 980, 1610, 1420, 2310, 1880]
const sampleRead = [690, 1020, 830, 1350, 1190, 1960, 1570]

export default function Overview() {
  const { user } = useAuth()
  const { rows: convos } = useTable('conversations')
  const contactQuery = useTable('contacts')
  const { rows: contacts } = contactQuery
  const campaignQuery = useTable('campaigns')
  const { rows: campaigns } = campaignQuery
  const templateQuery = useTable('templates')
  const { rows: templates } = templateQuery
  const { rows: orders } = useTable('orders')
  const account = useWhatsApp()
  const flowQuery = useTable('flows')
  const { rows: flows } = flowQuery
  const setupQueries = [contactQuery, campaignQuery, templateQuery, flowQuery]
  const { data: stats, live, error: statsError } = useAnalytics(30)
  const week = live ? stats?.messages_by_day ?? [] : days.map((d, i) => ({ day: d, sent: sampleSent[i], read: sampleRead[i] }))
  const fees = live ? stats?.fees ?? {} : { marketing: 3460, utility: 214, authentication: 58, service: 0 }

  const open = convos.filter((c) => c.status === 'open')
  const unassigned = open.filter((c) => !c.assignee_id).length
  const revenue = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'pending').reduce((a, o) => a + o.total, 0)
  const won = contacts.filter((c) => c.stage === 'won').length
  const totals = campaigns.reduce((a, c) => ({ sent: a.sent + c.stats.sent, read: a.read + c.stats.read, replied: a.replied + c.stats.replied }), { sent: 0, read: 0, replied: 0 })
  const byId = new Map(contacts.map((c) => [c.id, c]))

  const pendingNumber = !account.primary && account.rows.some(a => a.status === 'pending')
  const checklist = [
    { done: !!account.primary, label: account.primary ? 'WhatsApp connected' : pendingNumber ? 'WhatsApp setup pending' : 'Connect your WhatsApp number', to: account.primary || pendingNumber ? '/app/settings' : '/app/onboarding', why: pendingNumber ? 'Check your number with Meta before sending or receiving messages.' : 'Everything else runs on it. Meta’s signup takes about 10 minutes.', cta: pendingNumber ? 'Check setup' : 'Connect now' },
    { done: templates.some((t) => t.status === 'approved'), label: 'Get a template approved', to: '/app/templates', why: 'Templates let you message customers first, like offers and reminders.', cta: 'Write a template' },
    { done: contacts.length > 0, label: 'Import your contacts', to: '/app/contacts', why: 'Bring customers in so broadcasts and follow-ups have someone to reach.', cta: 'Import contacts' },
    { done: flows.some((f) => f.active), label: 'Switch on a welcome chatbot', to: '/app/chatbots', why: 'It greets every new customer and answers the common questions for you.', cta: 'Set up the chatbot' },
    { done: campaigns.some((c) => c.status === 'completed'), label: 'Send your first broadcast', to: '/app/broadcasts?new=1', why: 'Send an offer to the customers who matter and watch the results live.', cta: 'Start a broadcast' },
  ]
  const doneCount = checklist.filter((c) => c.done).length
  const next = checklist.find((c) => !c.done)
  const quick = [
    { icon: Inbox, label: 'Reply to chats', sub: `${open.length} open, ${unassigned} unassigned`, to: '/app/inbox' },
    { icon: Megaphone, label: 'Send a broadcast', sub: 'Offer, reminder or update', to: '/app/broadcasts?new=1' },
    { icon: ShoppingBag, label: 'Add a product', sub: 'Price, photo and stock', to: '/app/commerce' },
    { icon: Bot, label: 'Build a chatbot', sub: 'Menus and auto replies', to: '/app/chatbots' },
  ]

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user?.name?.split(' ')[0] ?? ''}`} sub={`${open.length} open chats, ${unassigned} waiting for an owner.`} />

      {account.loading || account.error ? <ConnectionNotice />
        : setupQueries.some((q) => q.error) ? (
          <Panel className="p-5"><p role="alert">Could not load your setup progress. <button className="underline" onClick={() => setupQueries.forEach((q) => { if (q.error) q.refresh() })}>Try again</button></p></Panel>
        ) : setupQueries.some((q) => q.loading) ? <p role="status">Checking setup progress…</p>
          : <NextStep steps={checklist} next={next} done={doneCount} />}

      <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {quick.map((q, i) => (
          <li key={q.label} className="anim-rise" style={{ animationDelay: `${120 + i * 70}ms` }}>
            <Link to={q.to} className="group flex h-full flex-col rounded-[22px] bg-white p-4 ring-1 ring-[#e6e6df] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_-18px_rgb(0_0_0/.45)] hover:ring-black">
              <span className="flex items-center justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-mist transition-colors duration-300 group-hover:bg-lime"><q.icon size={20} /></span>
                <ArrowRight size={18} className="-translate-x-1 opacity-0 transition-[transform,opacity] duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
              </span>
              <span className="mt-4 text-[17px] font-bold leading-tight">{q.label}</span>
              <span className="mt-0.5 text-[14px] text-ink-3">{q.sub}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Panel className="mt-5 grid grid-cols-2 md:grid-cols-4 md:divide-x md:divide-line">
        <Stat label="Open chats" value={num(open.length)} hint={`${unassigned} unassigned`} />
        <Stat label="Contacts won" value={num(won)} hint={`of ${num(contacts.length)} contacts`} />
        <Stat label="Broadcast read rate" value={pct(totals.read, totals.sent)} hint={`${num(totals.replied)} replies`} tone="up" />
        <Stat label="Revenue from WhatsApp orders" value={inr(revenue)} hint={`${orders.length} orders`} tone="up" />
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel className="p-5">
          <div className="flex items-baseline justify-between gap-2"><h2 className="text-lg font-bold">Messages this week</h2>{!live && <span className="text-sm text-ink-3">Sample data</span>}</div>
          <div className="mt-4">{live && !stats ? <p role="status">{statsError ? 'Message data is unavailable.' : 'Loading messages…'}</p> : <Lines labels={week.map((d) => d.day)} series={[{ name: 'Sent', color: '#111111', values: week.map((d) => d.sent) }, { name: 'Read', color: '#2e86e8', values: week.map((d) => d.read) }]} />}</div>
        </Panel>
        <Panel>
          <div className="flex items-center justify-between px-5 pt-5"><h2 className="text-lg font-bold">Chats needing a reply</h2><Link to="/app/inbox" className="text-sm font-semibold underline underline-offset-2">Open inbox</Link></div>
          <ul className="mt-2 divide-y divide-line">
            {open.slice(0, 5).map((c) => {
              const ct = byId.get(c.contact_id)
              return (
                <li key={c.id}>
                  <Link to={`/app/inbox/${c.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-mist">
                    <Avatar name={ct?.name ?? '?'} />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-2"><b className="truncate">{ct?.name}</b><span className="shrink-0 text-sm text-ink-3">{timeAgo(c.last_message_at)}</span></div>
                      <div className="truncate text-ink-2">{c.last_message}</div>
                    </div>
                    {c.unread_count > 0 && <span className="rounded-full bg-lime px-2 text-[13px] font-bold text-black">{c.unread_count}</span>}
                  </Link>
                </li>
              )
            })}
            {!open.length && <li className="px-5 py-8 text-center text-ink-3">No open chats. Nice work.</li>}
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Panel className="p-5">
          <h2 className="text-lg font-bold">Meta fees this month</h2>
          <p className="text-sm text-ink-3">{live ? 'Billed by Meta at its rates' : 'Sample data'}</p>
          <div className="mt-4">
            {live && !stats ? <p role="status">{statsError ? 'Fee data is unavailable.' : 'Loading fees…'}</p> : <Meter rows={(['marketing', 'utility', 'authentication', 'service'] as const).map((k, i) => ({ label: k === 'service' ? 'Service (over 1,000 free)' : k[0].toUpperCase() + k.slice(1), value: Number(fees[k] ?? 0), display: inr(Number(fees[k] ?? 0), { decimals: 2 }), color: ['#111111', '#2e86e8', '#f2b233', '#8a8a82'][i] }))} />}
          </div>
        </Panel>
        <Panel className="p-5">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Recent broadcasts</h2><Link to="/app/broadcasts" className="text-sm font-semibold underline underline-offset-2">All broadcasts</Link></div>
          <ul className="mt-3 divide-y divide-line">
            {campaigns.slice(0, 4).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2.5 text-[15px]"><span className="truncate">{c.name}</span><span className="flex shrink-0 items-center gap-3"><span className="text-sm text-ink-3 tabular-nums">{c.stats.sent ? `${pct(c.stats.read, c.stats.sent)} read` : ''}</span><Badge tone={c.status === 'completed' ? 'green' : c.status === 'scheduled' ? 'blue' : 'grey'}>{c.status}</Badge></span></li>
            ))}
            {!campaigns.length && <li className="py-6 text-center text-ink-3">No broadcasts yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  )
}

/** The one thing to do next, with progress through setup. Turns into suggestions once setup is done. */
function NextStep({ steps, next, done }: { steps: { done: boolean; label: string; to: string; why: string; cta: string }[]; next?: { label: string; to: string; why: string; cta: string }; done: number }) {
  const [drawn, setDrawn] = useState(false)
  useEffect(() => { const t = window.setTimeout(() => setDrawn(true), 80); return () => window.clearTimeout(t) }, [])
  const r = 34, c = 2 * Math.PI * r
  const ideas = [
    { label: 'Recover abandoned carts', to: '/app/automations' },
    { label: 'Let customers book slots', to: '/app/bookings' },
    { label: 'Send a festival offer', to: '/app/broadcasts?new=1' },
  ]
  return (
    <section className="anim-sheet relative overflow-hidden rounded-[28px] bg-lime p-6 md:p-8" aria-labelledby="next-step">
      <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[.12em]">{next ? 'Your next step' : 'Setup complete'}</p>
          <h2 id="next-step" className="mt-2 text-[clamp(34px,4vw,54px)] font-[820] uppercase leading-[.88] [font-stretch:62%]">{next ? next.label : 'You’re all set. Here’s what pays next.'}</h2>
          <p className="mt-3 max-w-xl text-[17px] text-black/80">{next ? next.why : 'Your number, templates, contacts, chatbot and first broadcast are ready. Try one of these next.'}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {next
              ? <Link to={next.to} className="inline-flex h-12 items-center gap-2 rounded-full bg-black px-6 font-semibold text-white transition-transform duration-300 hover:-translate-y-0.5">{next.cta}<ArrowRight size={18} /></Link>
              : ideas.map((it) => <Link key={it.label} to={it.to} className="inline-flex h-11 items-center gap-2 rounded-full bg-black px-5 text-[15px] font-semibold text-white transition-transform duration-300 hover:-translate-y-0.5">{it.label}</Link>)}
          </div>
        </div>
        <div className="flex items-center gap-5 md:flex-col md:items-end">
          <div className="relative h-[84px] w-[84px] shrink-0" role="img" aria-label={`${done} of ${steps.length} setup steps done`}>
            <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
              <circle cx="42" cy="42" r={r} fill="none" stroke="rgb(0 0 0 / .14)" strokeWidth="8" />
              <circle cx="42" cy="42" r={r} fill="none" stroke="#000" strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={drawn ? c * (1 - done / steps.length) : c} style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)' }} />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-[22px] font-[820] [font-stretch:66%]">{done}/{steps.length}</span>
          </div>
          <ol className="flex flex-wrap gap-1.5 md:max-w-[300px] md:justify-end" aria-label="Setup steps">
            {steps.map((s, i) => (
              <li key={s.label} className="anim-rise" style={{ animationDelay: `${300 + i * 80}ms` }}>
                <Link to={s.to} title={s.label} className={clsx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold', s.done ? 'bg-black text-white' : s === next ? 'bg-white text-black ring-2 ring-black' : 'bg-white/60 text-black')}>
                  {s.done ? <Check size={13} strokeWidth={3} className="text-lime" /> : <span className="tabular-nums">{i + 1}</span>}
                  <span className="max-w-[150px] truncate">{s.label.replace('Connect your WhatsApp number', 'Connect number').replace('Get a template approved', 'Template').replace('Import your contacts', 'Contacts').replace('Switch on a welcome chatbot', 'Chatbot').replace('Send your first broadcast', 'Broadcast')}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
