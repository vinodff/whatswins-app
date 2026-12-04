import clsx from 'clsx'
import { CheckCircle2, Circle } from 'lucide-react'
import { Link } from 'react-router-dom'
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
  const { rows: contacts } = useTable('contacts')
  const { rows: campaigns } = useTable('campaigns')
  const { rows: templates } = useTable('templates')
  const { rows: orders } = useTable('orders')
  const { rows: accounts } = useTable('wa_accounts')
  const { rows: flows } = useTable('flows')
  const { data: stats, live } = useAnalytics(30)
  const week = live && stats ? stats.messages_by_day : days.map((d, i) => ({ day: d, sent: sampleSent[i], read: sampleRead[i] }))
  const fees = live ? stats?.fees ?? {} : { marketing: 3460, utility: 214, authentication: 58, service: 0 }

  const open = convos.filter((c) => c.status === 'open')
  const unassigned = open.filter((c) => !c.assignee_id).length
  const revenue = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'pending').reduce((a, o) => a + o.total, 0)
  const won = contacts.filter((c) => c.stage === 'won').length
  const totals = campaigns.reduce((a, c) => ({ sent: a.sent + c.stats.sent, read: a.read + c.stats.read, replied: a.replied + c.stats.replied }), { sent: 0, read: 0, replied: 0 })
  const byId = new Map(contacts.map((c) => [c.id, c]))

  const checklist = [
    { done: accounts.some((a) => a.status === 'connected'), label: 'Connect your WhatsApp number', to: '/app/onboarding' },
    { done: templates.some((t) => t.status === 'approved'), label: 'Get a template approved', to: '/app/templates' },
    { done: contacts.length > 0, label: 'Import your contacts', to: '/app/contacts' },
    { done: flows.some((f) => f.active), label: 'Switch on a welcome chatbot', to: '/app/chatbots' },
    { done: campaigns.some((c) => c.status === 'completed'), label: 'Send your first broadcast', to: '/app/broadcasts' },
  ]
  const doneCount = checklist.filter((c) => c.done).length

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user?.name?.split(' ')[0] ?? ''}`} sub={`${open.length} open chats, ${unassigned} waiting for an owner.`} />

      <Panel className="grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x">
        <Stat label="Open chats" value={num(open.length)} hint={`${unassigned} unassigned`} />
        <Stat label="Contacts won" value={num(won)} hint={`of ${num(contacts.length)} contacts`} />
        <Stat label="Broadcast read rate" value={pct(totals.read, totals.sent)} hint={`${num(totals.replied)} replies`} tone="up" />
        <Stat label="Revenue from WhatsApp orders" value={inr(revenue)} hint={`${orders.length} orders`} tone="up" />
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel className="p-5">
          <div className="flex items-baseline justify-between gap-2"><h2 className="text-lg font-bold">Messages this week</h2>{!live && <span className="text-sm text-ink-3">Sample data</span>}</div>
          <div className="mt-4"><Lines labels={week.map((d) => d.day)} series={[{ name: 'Sent', color: '#1a8f57', values: week.map((d) => d.sent) }, { name: 'Read', color: '#2e86e8', values: week.map((d) => d.read) }]} /></div>
        </Panel>
        <Panel className="p-5">
          <div className="flex items-baseline justify-between"><h2 className="text-lg font-bold">Get set up</h2><span className="text-sm text-ink-3">{doneCount} of {checklist.length}</span></div>
          <div className="mt-3 h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-leaf" style={{ width: `${(doneCount / checklist.length) * 100}%` }} /></div>
          <ul className="mt-4 space-y-1">
            {checklist.map((c) => (
              <li key={c.label}>
                <Link to={c.to} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-mist">
                  {c.done ? <CheckCircle2 size={20} className="text-leaf" /> : <Circle size={20} className="text-ink-3" />}
                  <span className={clsx(c.done && 'text-ink-3 line-through')}>{c.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel>
          <div className="flex items-center justify-between px-5 pt-5"><h2 className="text-lg font-bold">Chats needing a reply</h2><Link to="/app/inbox" className="text-sm font-semibold text-forest underline">Open inbox</Link></div>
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
                    {c.unread_count > 0 && <span className="rounded-full bg-leaf px-2 text-[13px] font-bold text-white">{c.unread_count}</span>}
                  </Link>
                </li>
              )
            })}
            {!open.length && <li className="px-5 py-8 text-center text-ink-3">No open chats. Nice work.</li>}
          </ul>
        </Panel>
        <Panel className="p-5">
          <h2 className="text-lg font-bold">Meta fees this month</h2>
          <p className="text-sm text-ink-3">{live ? 'Billed by Meta at its rates' : 'Sample data'}</p>
          <div className="mt-4">
            <Meter rows={(['marketing', 'utility', 'authentication', 'service'] as const).map((k, i) => ({ label: k === 'service' ? 'Service (over 1,000 free)' : k[0].toUpperCase() + k.slice(1), value: Number(fees[k] ?? 0), display: inr(Number(fees[k] ?? 0), { decimals: 2 }), color: ['#1a8f57', '#2e86e8', '#f2b233', '#6b7772'][i] }))} />
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="font-semibold">Recent broadcasts</h3>
            <ul className="mt-2 space-y-2">
              {campaigns.slice(0, 3).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 text-[15px]"><span className="truncate">{c.name}</span><Badge tone={c.status === 'completed' ? 'green' : c.status === 'scheduled' ? 'blue' : 'grey'}>{c.status}</Badge></li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>
    </div>
  )
}
