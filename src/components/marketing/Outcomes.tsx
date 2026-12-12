import clsx from 'clsx'
import { BellOff, CheckCheck, FileSpreadsheet, IndianRupee, MessageCircleMore, PhoneMissed, Sparkles, UserCheck, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Ticks } from '../ui'

/*
  Pictures for the home page's "what you get" bands. Each one is a small, honest slice of the real product
  with sample data, so a visitor sees the result instead of reading about it.
*/

function Chat({ name, sub, initials, color, children }: { name: string; sub: string; initials: string; color: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[22px] bg-white text-ink shadow-[0_40px_80px_-30px_rgb(0_0_0/.6)]">
      <div className="flex items-center gap-3 bg-forest-2 px-4 py-3 text-white">
        <span className="grid h-9 w-9 place-items-center rounded-full text-sm font-bold" style={{ background: color }}>{initials}</span>
        <div className="leading-tight"><div className="font-semibold">{name}</div><div className="text-[13px] text-white/70">{sub}</div></div>
      </div>
      <div className="chat-wall flex flex-col gap-2 p-3 sm:p-4">{children}</div>
    </div>
  )
}

function Msg({ from, time, ai, children }: { from: 'cust' | 'biz'; time: string; ai?: boolean; children: ReactNode }) {
  const biz = from === 'biz'
  return (
    <div className={clsx('max-w-[84%] rounded-2xl px-3 py-2 text-[14.5px] leading-snug shadow-sm', biz ? 'self-end rounded-tr-sm bg-bubble' : 'self-start rounded-tl-sm bg-white')}>
      {ai && <span className="mb-1 flex items-center gap-1 text-[12px] font-semibold text-leaf"><Sparkles size={12} />AI agent</span>}
      {children}
      <span className="float-right ml-2 mt-1 flex items-center gap-1 text-[11px] text-ink-3">{time}{biz && <Ticks status="read" />}</span>
    </div>
  )
}

const Pill = ({ children, tone = 'tick' }: { children: ReactNode; tone?: 'tick' | 'mist' }) => (
  <div className={clsx('mx-auto rounded-full px-3 py-1 text-[13px] font-semibold', tone === 'tick' ? 'bg-tick text-white' : 'bg-white/90 text-ink-2')}>{children}</div>
)

export function NightReply() {
  return (
    <Chat name="Ananya K." sub="New lead from your Instagram ad" initials="AK" color="#6b3fa0">
      <Msg from="cust" time="2:14 am">Hi, is the blue cotton kurta there in size M? Is cash on delivery possible?</Msg>
      <Msg from="biz" time="2:14 am" ai>Yes, the blue cotton kurta in M is in stock at ₹1,450. Cash on delivery is available on orders up to ₹3,000. Want me to keep one aside for you?</Msg>
      <Msg from="cust" time="2:15 am">Haan, rakh do please. Kal subah order karungi</Msg>
      <Msg from="biz" time="2:15 am" ai>Done, I have kept one aside. Our team will message you in the morning to confirm.</Msg>
      <Pill tone="mist">Assigned to Priya for 9 am</Pill>
    </Chat>
  )
}

export function CartBack() {
  return (
    <div className="space-y-3">
      <Chat name="Rahul Menon" sub="Left checkout on your Shopify store" initials="RM" color="#1f4fa3">
        <Msg from="biz" time="6:40 pm">
          Hi Rahul, you left these in your cart:
          <span className="mt-2 block space-y-1.5 rounded-xl bg-white/80 p-2">
            {[['Linen shirt, olive', '₹1,899', '#5b6b3a'], ['Canvas belt, tan', '₹600', '#a87444']].map(([n, p, c]) => (
              <span key={n} className="flex items-center gap-2 text-[13.5px]"><span className="h-8 w-7 shrink-0 rounded" style={{ background: c }} /><span className="flex-1">{n}</span><b className="tabular-nums">{p}</b></span>
            ))}
          </span>
          <span className="mt-2 block rounded-lg border border-leaf/30 bg-white py-1.5 text-center text-[13px] font-semibold text-leaf">Complete my order</span>
        </Msg>
        <Msg from="cust" time="6:52 pm">Oh I forgot about this. Paid now!</Msg>
        <Pill>Payment received ₹2,499</Pill>
      </Chat>
      <div className="flex items-center gap-3 rounded-2xl bg-night-2 px-4 py-3 ring-1 ring-white/10">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-bubble text-forest"><CheckCheck size={18} /></span>
        <span className="flex-1 leading-tight"><b className="block">Order #1052 synced from Shopify</b><span className="text-sm text-white/75">Tagged “Recovered cart”</span></span>
        <span className="rounded-full bg-bubble px-2.5 py-0.5 text-[13px] font-semibold text-forest">Paid</span>
      </div>
    </div>
  )
}

export function BroadcastFunnel() {
  const rows: [string, number, string][] = [
    ['Sent', 10000, 'bg-white/35'],
    ['Delivered', 9812, 'bg-white/55'],
    ['Read', 8406, 'bg-tick-glow'],
    ['Tapped “Shop the sale”', 2104, 'bg-bubble'],
    ['Replied', 1231, 'bg-bubble'],
  ]
  return (
    <div className="rounded-[22px] bg-night-2 p-5 ring-1 ring-white/10 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="leading-tight"><b className="block text-lg">Diwali sale, 20% off</b><span className="text-sm text-white/75">To contacts tagged “Repeat buyer”</span></div>
        <span className="rounded-full bg-bubble/15 px-2.5 py-0.5 text-[13px] font-semibold text-bubble">Completed</span>
      </div>
      <ul className="mt-6 space-y-4">
        {rows.map(([label, n, bar]) => (
          <li key={label}>
            <div className="flex justify-between gap-3 text-[15px]"><span className="text-white/80">{label}</span><span className="font-semibold tabular-nums">{n.toLocaleString('en-IN')}<span className="ml-2 inline-block w-10 text-right font-normal text-white/70">{Math.round((n / 10000) * 100)}%</span></span></div>
            <div className="mt-1.5 h-2.5 rounded-full bg-white/8"><div className={clsx('h-full rounded-full', bar)} style={{ width: `${(n / 10000) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function TeamInbox() {
  const rows = [
    { name: 'Meera Iyer', last: 'Can I exchange this for a size L?', who: 'PS', whoColor: '#157a4a', status: 'Open', time: '2m', unread: 2 },
    { name: '+91 98480 41207', last: 'Price for 50 pieces, wholesale?', who: 'AI', whoColor: '#1f6fcf', status: 'AI replying', time: 'now', unread: 0 },
    { name: 'Arjun Rao', last: 'Payment done, please check', who: 'KV', whoColor: '#a35a14', status: 'Open', time: '9m', unread: 1 },
    { name: 'Fatima Shaikh', last: 'Got the parcel, thank you!', who: 'PS', whoColor: '#157a4a', status: 'Resolved', time: '24m', unread: 0 },
  ]
  return (
    <div className="overflow-hidden rounded-[22px] bg-white text-ink shadow-[0_40px_80px_-30px_rgb(0_0_0/.6)]">
      <div className="flex gap-1 border-b border-line px-3 pt-3 text-[14px] font-semibold">
        {[['Mine', '12', true], ['Unassigned', '0', false], ['All open', '47', false]].map(([l, n, on]) => (
          <span key={String(l)} className={clsx('rounded-t-lg px-3 pb-2.5', on ? 'border-b-2 border-forest text-forest' : 'text-ink-3')}>{l} <span className="tabular-nums">{n}</span></span>
        ))}
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-3 px-4 py-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mist text-sm font-bold text-ink-2">{r.name.startsWith('+') ? '#' : r.name.split(' ').map((w) => w[0]).join('')}</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="flex justify-between gap-2"><b className="truncate">{r.name}</b><span className="text-[12px] text-ink-3">{r.time}</span></span>
              <span className="mt-0.5 flex items-center gap-2"><span className="truncate text-[14px] text-ink-2">{r.last}</span>{r.unread > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-leaf px-1 text-[11px] font-bold text-white">{r.unread}</span>}</span>
            </span>
            <span className="hidden flex-col items-end gap-1 sm:flex">
              <span className="grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold text-white" style={{ background: r.whoColor }} title="Assigned to">{r.who}</span>
              <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', r.status === 'Resolved' ? 'bg-mist text-ink-3' : r.status === 'AI replying' ? 'bg-tick-soft text-[#1d5fae]' : 'bg-bubble text-forest')}>{r.status}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function FeeLedger() {
  const rows: [string, string, string][] = [
    ['Marketing', '4,012 messages', '3,460.32'],
    ['Utility', '1,770 messages', '214.17'],
    ['Authentication', '446 messages', '58.88'],
  ]
  return (
    <div className="rounded-[22px] bg-white p-5 text-ink shadow-[0_40px_80px_-30px_rgb(0_0_0/.6)] sm:p-6">
      <div className="flex items-baseline justify-between gap-3"><b className="text-lg">Meta fees, November</b><span className="text-sm text-ink-3">Billed by Meta</span></div>
      <dl className="mt-4 divide-y divide-line text-[15px]">
        {rows.map(([k, n, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 py-2.5"><dt><span className="font-medium">{k}</span><span className="ml-2 text-ink-3">{n}</span></dt><dd className="tabular-nums">₹{v}</dd></div>
        ))}
        <div className="flex justify-between gap-3 py-2.5 font-semibold"><dt>Paid to Meta</dt><dd className="tabular-nums">₹3,733.37</dd></div>
      </dl>
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-bubble px-4 py-3 text-forest">
        <span className="font-bold">WhatsWins markup</span><span className="text-2xl font-extrabold tabular-nums">₹0.00</span>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- the Monday-morning comparison */

export function MondayBefore() {
  const rows: [typeof MessageCircleMore, string, string][] = [
    [MessageCircleMore, 'WhatsApp', '63 new messages from 38 chats'],
    [BellOff, 'WhatsApp', '11 of them came after 10 pm'],
    [PhoneMissed, 'Phone', '2 missed calls'],
    [MessageCircleMore, 'WhatsApp', '“Price?” “Hello??” “Never mind”'],
    [FileSpreadsheet, 'Excel', 'leads_final_v3.xlsx was not updated'],
  ]
  return (
    <div className="rounded-[28px] bg-[#0a1a15] p-4 ring-1 ring-white/10 sm:p-5">
      <div className="mb-4 text-center"><div className="text-[44px] font-extralight leading-none tracking-tight text-white/80 tabular-nums">9:00</div><div className="mt-1 text-sm text-white/70">Monday</div></div>
      <ul className="space-y-2">
        {rows.map(([Icon, app, text], i) => (
          <li key={i} className="flex items-start gap-3 rounded-2xl bg-white/[.06] px-3.5 py-3 text-white/70">
            <Icon size={18} className="mt-0.5 shrink-0 text-white/65" />
            <span className="leading-snug"><span className="block text-[12px] text-white/65">{app}</span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MondayAfter() {
  const rows: [typeof Sparkles, string, string][] = [
    [Sparkles, '41 chats', 'answered overnight by your AI agent'],
    [IndianRupee, '9 orders paid', '₹38,450 collected through payment links'],
    [Users, '13 chats', 'assigned to Priya and Karthik, oldest first'],
    [UserCheck, '0 leads', 'waiting without a reply'],
  ]
  return (
    <div className="rounded-[28px] bg-white p-5 text-ink shadow-[0_40px_80px_-30px_rgb(0_0_0/.6)] sm:p-6">
      <div className="flex items-baseline justify-between gap-3"><b className="text-lg">While you were away</b><span className="text-sm text-ink-3">Monday, 9:00 am</span></div>
      <ul className="mt-4 space-y-3">
        {rows.map(([Icon, big, small]) => (
          <li key={big} className="flex items-center gap-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-bubble text-forest"><Icon size={20} /></span>
            <span className="leading-tight"><b className="block text-xl font-extrabold tracking-tight">{big}</b><span className="text-ink-2">{small}</span></span>
          </li>
        ))}
      </ul>
    </div>
  )
}
