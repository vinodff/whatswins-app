import { useState } from 'react'
import { inr, num, pct } from '../../lib/format'
import { useTable } from '../../lib/store'
import { Download } from 'lucide-react'
import { Button, PageHeader, Panel, Stat, Tabs } from '../../components/ui'
import { Bars, Lines, Meter } from '../../components/app/Charts'
import { useAnalytics } from '../../lib/useAnalytics'

const weeks = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8']

export default function Analytics() {
  const [range, setRange] = useState<'7' | '30' | '90'>('30')
  const { rows: campaigns } = useTable('campaigns')
  const { rows: team } = useTable('team_members')
  const { rows: flows } = useTable('flows')
  const { rows: orders } = useTable('orders')
  const { rows: contacts } = useTable('contacts')
  const { data: st, live, error } = useAnalytics(Number(range))
  const [openedAt] = useState(() => Date.now())
  const since = openedAt - Number(range) * 86400000
  const done = campaigns.filter((c) => c.stats.sent > 0 && (!live || Date.parse(c.created_at) >= since))
  const sent = live ? st?.broadcast?.sent : done.reduce((n, c) => n + c.stats.sent, 0)
  const replied = live ? st?.broadcast?.replied : done.reduce((n, c) => n + c.stats.replied, 0)
  const revenue = live ? st?.revenue : orders.reduce((n, o) => n + (o.status === 'cancelled' || o.status === 'pending' ? 0 : o.total), 0)
  const revWeeks = live ? st?.revenue_by_week ?? [] : weeks.map((w, i) => ({ week: w, orders: [32, 41, 38, 52, 47, 63, 71, 88][i] * 1000, links: [8, 12, 9, 15, 14, 19, 22, 27][i] * 1000 }))
  const teamRows = live ? st?.team ?? [] : team.filter((t) => t.status === 'active').map((t, i) => ({ name: t.name, open: t.open_chats, first_reply_minutes: [3, 4, 6][i % 3], resolved: [48, 121, 87][i % 3] }))
  const sources = Object.entries(contacts.reduce<Record<string, number>>((a, c) => ({ ...a, [c.source]: (a[c.source] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 6)

  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines: unknown[][] = [['ConvoWins analytics', `last ${range} days`, new Date().toLocaleString('en-IN')], [],
      ['Metric', 'Value'],
      ['Median first reply (minutes)', live ? st?.first_reply_minutes ?? '' : 4],
      ['Chats resolved', live ? st?.resolved ?? 0 : 312],
      ['Broadcasts sent', sent],
      ['Broadcast replies', replied],
      ['Order revenue (INR)', revenue], [],
      ['Team member', 'Open chats', 'Resolved', 'Median first reply (min)'], ...teamRows.map((t) => [t.name, t.open, t.resolved, t.first_reply_minutes ?? '']), [],
      ['Contact source', 'Contacts'], ...sources]
    const blob = new Blob([lines.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `convowins-analytics-${range}d.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Analytics" sub="How broadcasts, chatbots and your team turn chats into revenue." actions={<div className="flex flex-wrap items-center gap-2"><Tabs value={range} onChange={setRange} items={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} /><Button variant="outline" disabled={live && !st} onClick={exportCsv}><Download size={16} />Export CSV</Button></div>} />
      {live && !st && <p className="mb-4" role="status">{error ? 'Analytics are unavailable. We’ll retry automatically.' : 'Loading analytics…'}</p>}
      <Panel className="grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x">
        <Stat label="Median first reply" value={live ? (st?.first_reply_minutes != null ? `${st.first_reply_minutes} min` : '–') : '4 min'} hint={live ? `last ${range} days` : 'Sample'} />
        <Stat label="Chats resolved" value={live ? (st ? num(st.resolved) : '–') : '312'} hint={live ? (st ? `${num(st.open)} open now` : '') : 'Sample'} />
        <Stat label="Broadcast reply rate" value={sent == null || replied == null ? '–' : pct(replied, sent)} />
        <Stat label="Order revenue" value={revenue == null ? '–' : inr(revenue)} tone="up" hint={live ? `last ${range} days` : `${orders.length} orders`} />
      </Panel>
      {!live && <p className="mt-2 text-sm text-ink-3">First reply, resolved chats, revenue trend and team figures are sample data in demo mode.</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel className="p-5"><h2 className="text-lg font-bold">Revenue from WhatsApp</h2>{live && <p className="text-sm text-ink-3">Last 8 weeks</p>}
          <div className="mt-4"><Lines labels={revWeeks.map((w) => w.week)} series={[{ name: 'Orders (₹)', color: '#111111', values: revWeeks.map((w) => Number(w.orders)) }, { name: 'Payment links (₹)', color: '#2e86e8', values: revWeeks.map((w) => Number(w.links)) }]} /></div>
        </Panel>
        <Panel className="p-5"><h2 className="text-lg font-bold">Broadcast funnel</h2>
          <div className="mt-4"><Bars data={done.map((c) => ({ label: c.name.split(' ').slice(0, 2).join(' '), values: [c.stats.sent, c.stats.read, c.stats.replied] }))} series={[{ name: 'Sent', color: '#111111' }, { name: 'Read', color: '#2e86e8' }, { name: 'Replied', color: '#f2b233' }]} /></div>
        </Panel>
        <Panel className="p-5"><h2 className="text-lg font-bold">Team performance</h2>
          <div className="scroll-x mt-3"><table className="w-full min-w-[420px] text-left text-[15px]">
            <thead className="border-b border-line text-sm text-ink-2"><tr><th className="py-2 font-medium">Agent</th><th className="py-2 text-right font-medium">Open chats</th><th className="py-2 text-right font-medium">First reply</th><th className="py-2 text-right font-medium">Resolved</th></tr></thead>
            <tbody>{teamRows.map((t) => <tr key={t.name} className="border-b border-line"><td className="py-2.5 font-semibold">{t.name}</td><td className="py-2.5 text-right tabular-nums">{t.open}</td><td className="py-2.5 text-right tabular-nums">{t.first_reply_minutes != null ? `${t.first_reply_minutes} min` : '–'}</td><td className="py-2.5 text-right tabular-nums">{t.resolved}</td></tr>)}</tbody>
          </table></div>
        </Panel>
        <Panel className="p-5"><h2 className="text-lg font-bold">Where contacts come from</h2>
          <div className="mt-4"><Meter rows={sources.map(([l, v]) => ({ label: l, value: v }))} /></div>
        </Panel>
        <Panel className="p-5 lg:col-span-2"><h2 className="text-lg font-bold">Chatbot flows</h2>
          <div className="scroll-x mt-3"><table className="w-full min-w-[520px] text-left text-[15px]">
            <thead className="border-b border-line text-sm text-ink-2"><tr><th className="py-2 font-medium">Flow</th><th className="py-2 text-right font-medium">Runs</th><th className="py-2 text-right font-medium">Completed</th><th className="py-2 text-right font-medium">Status</th></tr></thead>
            <tbody>{flows.map((f) => <tr key={f.id} className="border-b border-line"><td className="py-2.5 font-semibold">{f.name}</td><td className="py-2.5 text-right tabular-nums">{num(f.runs)}</td><td className="py-2.5 text-right tabular-nums">{Math.round(f.completion_rate * 100)}%</td><td className="py-2.5 text-right">{f.active ? 'Live' : 'Paused'}</td></tr>)}</tbody>
          </table></div>
        </Panel>
      </div>
    </div>
  )
}
