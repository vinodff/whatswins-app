import clsx from 'clsx'
import { CheckCircle2, CreditCard, MessageCircle, MousePointerClick, ShoppingBag, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Ticks } from '../ui'

/*
  The hero picture: one customer conversation running through an automation and landing in the CRM.
  Steps play once per loop; with reduced motion the final state shows at once.
*/

type Step = { from: 'cust' | 'biz' | 'sys'; text: string; buttons?: string[]; card?: 'catalog' | 'product' | 'pay'; node: number; stage: number }
const steps: Step[] = [
  { from: 'cust', text: 'Hi! Saw your ad for silk sarees', node: 0, stage: 0 },
  { from: 'biz', text: 'Welcome to Chandni Sarees! What are you shopping for?', buttons: ['Silk', 'Cotton', 'Talk to us'], node: 1, stage: 0 },
  { from: 'cust', text: 'Silk', node: 1, stage: 1 },
  { from: 'biz', text: '24 silk sarees in the new collection. Tap one to see colours.', card: 'catalog', node: 2, stage: 1 },
  { from: 'cust', text: 'This maroon Kanchipuram, please', card: 'product', node: 2, stage: 2 },
  { from: 'biz', text: '₹7,899 with free shipping. Pay here to confirm your order.', card: 'pay', node: 3, stage: 2 },
  { from: 'sys', text: 'Payment received ₹7,899', node: 4, stage: 3 },
]

const nodes = [
  { icon: MousePointerClick, title: 'Click-to-WhatsApp ad', sub: 'Starts the flow' },
  { icon: MessageCircle, title: 'Welcome menu', sub: '3 buttons' },
  { icon: ShoppingBag, title: 'Send catalog', sub: 'Silk collection' },
  { icon: CreditCard, title: 'Payment link', sub: 'Razorpay' },
  { icon: CheckCircle2, title: 'Mark as won', sub: 'Tag VIP, notify team' },
]
const stages = ['New', 'Qualified', 'Negotiating', 'Won']

export function HeroDemo() {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [n, setN] = useState(reduce ? steps.length : 1)

  useEffect(() => {
    if (reduce) return
    const t = setTimeout(() => setN((v) => (v >= steps.length + 3 ? 1 : v + 1)), n >= steps.length ? 1800 : 1500)
    return () => clearTimeout(t)
  }, [n, reduce])

  const shown = steps.slice(0, Math.min(n, steps.length))
  const cur = shown[shown.length - 1]
  const won = cur.stage === 3

  return (
    <div className="grid gap-3 lg:grid-cols-[1.15fr_0.9fr_0.85fr]">
      {/* chat */}
      <div className="overflow-hidden rounded-[22px] bg-white text-ink shadow-[0_30px_60px_-20px_rgb(0_0_0/.45)]">
        <div className="flex items-center gap-3 bg-forest-2 px-4 py-3 text-white">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#7a1f2b] text-sm font-bold">SR</span>
          <div className="leading-tight">
            <div className="font-semibold">Sowmya Reddy</div>
            <div className="text-[13px] text-white/70">Customer, via Instagram ad</div>
          </div>
        </div>
        <div className="chat-wall flex h-[380px] flex-col justify-end gap-2 overflow-hidden p-3 sm:h-[420px]" aria-live="polite">
          {shown.map((s, i) => <Bubble key={i} s={s} last={i === shown.length - 1} read={i < shown.length - 1 || won} />)}
        </div>
      </div>

      {/* flow */}
      <div className="hidden rounded-[22px] bg-forest-2 p-4 text-white sm:block">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-semibold">Chatbot flow</span>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[13px]">Live</span>
        </div>
        <ol className="relative space-y-2.5">
          <span className="absolute left-[19px] top-4 bottom-4 w-px bg-white/15" aria-hidden="true" />
          {nodes.map((nd, i) => {
            const active = i === cur.node
            const done = i < cur.node || (won && i === cur.node)
            const Icon = nd.icon
            return (
              <li key={nd.title} className={clsx('relative flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors duration-500', active && !won && 'bg-white/10')}>
                <span className={clsx('relative z-10 grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full transition-colors duration-500',
                  done ? 'bg-bubble text-forest' : active ? 'bg-tick text-white anim-pulse' : 'bg-forest-3 text-white/75')}>
                  <Icon size={18} />
                </span>
                <span className="leading-tight">
                  <span className={clsx('block font-semibold', !(done || active) && 'text-white/75')}>{nd.title}</span>
                  <span className="block text-[13px] text-white/75">{nd.sub}</span>
                </span>
              </li>
            )
          })}
        </ol>
      </div>

      {/* CRM */}
      <div className="hidden rounded-[22px] bg-white p-4 text-ink lg:block">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-mist text-ink-2"><UserRound size={20} /></span>
          <div className="leading-tight">
            <div className="font-bold">Sowmya Reddy</div>
            <div className="text-sm text-ink-3">Vijayawada</div>
          </div>
        </div>
        <div className="text-sm text-ink-3">Deal stage</div>
        <div className="mt-2 grid grid-cols-4 gap-1">
          {stages.map((s, i) => (
            <div key={s} className={clsx('h-2 rounded-full transition-colors duration-500', i <= cur.stage ? (cur.stage === 3 ? 'bg-tick' : 'bg-leaf') : 'bg-mist')} />
          ))}
        </div>
        <div className={clsx('mt-2 text-lg font-extrabold transition-colors', won ? 'text-tick' : 'text-ink')}>{stages[cur.stage]}</div>
        <dl className="mt-4 space-y-2.5 border-t border-line pt-4 text-[15px]">
          <div className="flex justify-between gap-2"><dt className="text-ink-3">Source</dt><dd className="font-medium">Instagram ad</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-ink-3">Interested in</dt><dd className="font-medium">{cur.stage >= 1 ? 'Silk sarees' : '–'}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-ink-3">Deal value</dt><dd className="font-medium tabular-nums">{cur.stage >= 2 ? '₹7,899' : '–'}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-ink-3">Tags</dt><dd className="font-medium">{won ? 'VIP, Paid' : cur.stage >= 1 ? 'Lead' : 'New'}</dd></div>
        </dl>
        <div className={clsx('mt-4 rounded-xl px-3 py-2.5 text-sm transition-colors duration-500', won ? 'bg-tick-soft text-[#1d5fae]' : 'bg-mist text-ink-3')}>
          {won ? 'Order #1046 created. Priya notified to pack today.' : 'Waiting for the customer'}
        </div>
      </div>
    </div>
  )
}

function Bubble({ s, last, read }: { s: Step; last: boolean; read: boolean }) {
  if (s.from === 'sys') {
    return <div className={clsx('mx-auto rounded-full bg-tick px-3 py-1 text-[13px] font-semibold text-white', last && 'anim-pop')}>{s.text}</div>
  }
  const biz = s.from === 'biz'
  return (
    <div className={clsx('max-w-[82%] rounded-2xl px-3 py-2 text-[14.5px] leading-snug shadow-sm', biz ? 'self-end rounded-tr-sm bg-bubble' : 'self-start rounded-tl-sm bg-white', last && 'anim-rise')}>
      {s.card === 'catalog' && (
        <div className="mb-2 grid grid-cols-3 gap-1">
          {['#7a1f2b', '#13706b', '#1f4fa3'].map((c) => <span key={c} className="aspect-[3/4] rounded-md" style={{ background: `linear-gradient(160deg, ${c}, ${c}cc 60%, #e9c46a)` }} />)}
        </div>
      )}
      {s.card === 'product' && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-mist p-1.5">
          <span className="h-10 w-8 rounded" style={{ background: 'linear-gradient(160deg,#7a1f2b,#a33a3a 60%,#e9c46a)' }} />
          <span className="text-[13px] leading-tight"><b>Kanchipuram Silk</b><br />Maroon Gold</span>
        </div>
      )}
      <span>{s.text}</span>
      {s.card === 'pay' && <span className="mt-2 block rounded-lg border border-leaf/30 bg-white px-3 py-1.5 text-center text-[13px] font-semibold text-leaf">Pay ₹7,899</span>}
      {s.buttons && (
        <span className="mt-2 grid gap-1">
          {s.buttons.map((b) => <span key={b} className="rounded-lg bg-white py-1 text-center text-[13px] font-semibold text-tick">{b}</span>)}
        </span>
      )}
      {biz && <span className="float-right ml-2 mt-1"><Ticks status={read ? 'read' : 'delivered'} /></span>}
    </div>
  )
}
