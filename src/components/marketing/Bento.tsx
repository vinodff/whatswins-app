// "Everything in one place": every module of the product as a card with a small looping picture of what it does.
// Pictures move only while the grid is on screen and stay still for reduced motion.
import clsx from 'clsx'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useVisible } from './motion'
import { SplitTitle } from './kit'

interface Card { title: string; line: string; to: string; span?: string; art: ReactNode }

const CARDS: Card[] = [
  { title: 'Chatbot builder', line: 'Drag boxes to build menus, questions and handoffs. No code.', to: '/features#chatbots', span: 'lg:col-span-2', art: <FlowArt /> },
  { title: 'Contact CRM', line: 'Every lead moves from New to Won right beside the chat.', to: '/features#crm', span: 'lg:col-span-2', art: <CrmArt /> },
  { title: 'WhatsApp Forms', line: 'Collect details and bookings inside the chat.', to: '/features#forms', art: <FormArt /> },
  { title: 'Catalog and payments', line: 'Products, carts and payment links in one tap.', to: '/features#commerce', art: <PayArt /> },
  { title: 'Analytics', line: 'See which messages, flows and people bring in money.', to: '/features#analytics', span: 'lg:col-span-2', art: <ChartArt /> },
  { title: 'Instagram DMs', line: 'Instagram and WhatsApp chats land in the same inbox.', to: '/features#inbox', art: <MergeArt /> },
  { title: 'Send from Google Sheets', line: 'Paste a sheet link; every row gets its own message.', to: '/features#broadcasts', art: <SheetArt /> },
  { title: 'Daily digest', line: 'A summary of the day arrives on your own WhatsApp.', to: '/features#analytics', art: <DigestArt /> },
  { title: 'API and webhooks', line: 'Send messages and get events from your own systems.', to: '/developers', art: <ApiArt /> },
]

export function Bento() {
  const [on, setOn] = useState(false)
  const ref = useVisible<HTMLElement>(setOn, 0.08)
  return (
    <section ref={ref} id="everything" className={clsx('scroll-mt-16', on && 'bx-on')}>
      <div className="wrap py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mk-label mb-5">Everything included</p>
            <SplitTitle text="One app for the whole customer chat" className="mk-h2 max-w-[13ch]" />
          </div>
          <Link to="/features" className="mk-btn mk-btn-line mk-btn-sm">See every feature</Link>
        </div>
        <ul className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {CARDS.map((c, i) => (
            <li key={c.title} className={clsx('bx-card group', c.span)} style={{ '--bx': `${(i % 4) * 0.7}s` } as CSSProperties}>
              <Link to={c.to} className="flex h-full flex-col rounded-[28px] bg-white p-5 transition-transform duration-500 [transition-timing-function:var(--spring)] hover:-translate-y-1.5">
                <div className="bx-art" aria-hidden="true">{c.art}</div>
                <h3 className="mt-5 px-1 text-[26px] font-[800] uppercase leading-[.95] [font-stretch:68%]">{c.title}</h3>
                <p className="mt-2 px-1 pb-1 text-[16px] leading-snug text-grey">{c.line}</p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function FlowArt() {
  return (
    <div className="bx-flow">
      {['Hi! 👋', 'Pick a size', 'Pay ₹1,450'].map((t, i) => <span key={t} className={`bx-node n${i}`}>{t}</span>)}
      <span className="bx-wire" /><span className="bx-dot" />
    </div>
  )
}
function CrmArt() {
  return (
    <div className="bx-crm">
      {['New', 'Talking', 'Won'].map((c) => <div key={c} className="bx-col"><b>{c}</b><i /><i /></div>)}
      <span className="bx-lead">Ananya R.</span>
    </div>
  )
}
function FormArt() {
  return (
    <div className="bx-form">
      {['Name', 'Date', 'Service'].map((f, i) => <div key={f} className="bx-field"><span>{f}</span><i className={`f${i}`} /></div>)}
      <span className="bx-ok">Sent ✓</span>
    </div>
  )
}
function PayArt() {
  return (
    <div className="bx-pay">
      <span className="dv-pic kurta bx-prod" />
      <span className="bx-stamp">Paid ₹1,450</span>
    </div>
  )
}
function ChartArt() {
  return (
    <svg className="bx-chart" viewBox="0 0 300 120" preserveAspectRatio="none">
      <path className="area" d="M0 104 L40 92 L80 96 L120 70 L160 76 L200 48 L240 40 L300 14 L300 120 L0 120Z" />
      <path className="line" d="M0 104 L40 92 L80 96 L120 70 L160 76 L200 48 L240 40 L300 14" />
    </svg>
  )
}
function MergeArt() {
  return (
    <div className="bx-merge">
      <span className="bx-m wa">WhatsApp: Is the saree in stock?</span>
      <span className="bx-m ig">Instagram: Price for the red one?</span>
      <span className="bx-inbox">One inbox</span>
    </div>
  )
}
function SheetArt() {
  return (
    <div className="bx-sheet">
      {['Ananya', 'Rahul', 'Sowmya', 'Karthik'].map((n, i) => <div key={n} className={`bx-r r${i}`}><span>{n}</span><span>98•••••{i}1</span><b>✓</b></div>)}
    </div>
  )
}
function DigestArt() {
  return (
    <div className="bx-digest">
      <span className="bx-bub"><b>Today at your shop</b>23 chats · 9 orders · ₹18,400<em>9:00 pm</em></span>
    </div>
  )
}
function ApiArt() {
  return (
    <div className="bx-api">
      <span>POST /v1/messages</span>
      <span className="bx-200">200 OK</span>
      <span className="bx-ev">message.status: read</span>
    </div>
  )
}
