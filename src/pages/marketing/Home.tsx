import clsx from 'clsx'
import { Check, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FAQS, INDUSTRIES, MODULES, PLANS, TRIAL_DAYS } from '../../content'
import { inr } from '../../lib/format'
import { HeroDemo } from '../../components/marketing/HeroDemo'
import { ModulePreview } from '../../components/marketing/ModulePreview'
import { BroadcastFunnel, CartBack, FeeLedger, MondayAfter, MondayBefore, NightReply, TeamInbox } from '../../components/marketing/Outcomes'

export function CtaButtons({ dark = true }: { dark?: boolean }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Link to="/signup" className={clsx('inline-flex h-12 items-center rounded-full px-6 font-semibold transition-colors', dark ? 'bg-bubble text-forest hover:bg-white' : 'bg-leaf text-white hover:bg-leaf-2')}>Start {TRIAL_DAYS}-day free trial</Link>
      <Link to="/demo" className={clsx('inline-flex h-12 items-center rounded-full border px-6 font-semibold transition-colors', dark ? 'border-white/30 text-white hover:bg-white/10' : 'border-line text-ink hover:border-ink-3')}>Book a demo</Link>
    </div>
  )
}

export function Faq({ items = FAQS }: { items?: [string, string][] }) {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map(([q, a], i) => (
        <div key={q}>
          <button className="flex w-full items-center justify-between gap-4 py-5 text-left text-lg font-semibold" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
            {q}{open === i ? <Minus size={20} className="shrink-0" /> : <Plus size={20} className="shrink-0" />}
          </button>
          {open === i && <p className="max-w-3xl pb-5 text-ink-2">{a}</p>}
        </div>
      ))}
    </div>
  )
}

const steps = [
  ['Create your account', 'Sign up with your email. No card needed for the trial.'],
  ['Connect your number', 'Log in to Facebook in our signup window and pick a new number or the one you already use.'],
  ['Get templates approved', 'Write your first messages with our editor. Meta usually reviews them within a day.'],
  ['Send and automate', 'Import contacts, launch a broadcast and switch on a welcome chatbot.'],
]

/* The headline is the life of a WhatsApp message, ending where a business wants it to end. */
function TickMark({ double, read }: { double?: boolean; read?: boolean }) {
  return (
    <svg viewBox="0 0 18 12" className={clsx('h-[.34em] w-[.52em]', read && 'ladder-read')} aria-hidden="true">
      <path d="M1 6.5l3.2 3.2L11 2.5" fill="none" stroke={read ? 'var(--color-tick-glow)' : '#8a968f'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      {double && <path d="M7 9.2l.6.5L14.4 2.5" fill="none" stroke={read ? 'var(--color-tick-glow)' : '#8a968f'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

function Ladder() {
  const rows: [string, React.ReactNode][] = [
    ['Sent.', <TickMark key="sent" />],
    ['Read.', <TickMark key="read" double read />],
    ['Replied.', <svg key="replied" viewBox="0 0 24 24" className="h-[.36em] w-[.36em]" aria-hidden="true"><path d="M4 5h16v10H9l-5 4z" fill="var(--color-bubble)" /></svg>],
    ['Paid.', <span key="paid" className="ladder-coin grid h-[.44em] w-[.44em] place-items-center rounded-full bg-marigold text-forest"><span className="text-[.3em] font-black leading-none">₹</span></span>],
  ]
  return (
    <h1 className="text-[clamp(56px,11.5vw,136px)] font-black leading-[.92] tracking-[-0.05em]">
      {rows.map(([word, mark], i) => (
        <span key={word} className="ladder-row flex items-center gap-[.14em]" style={{ animationDelay: `${i * 150}ms` }}>
          <span className="flex w-[.6em] shrink-0 justify-center">{mark}</span>{word}
        </span>
      ))}
      <span className="sr-only">WhatsApp chats that turn into paid orders.</span>
    </h1>
  )
}

function Outcome({ title, body, points, note, children }: { title: string; body: string; points: string[]; note: string; children: React.ReactNode }) {
  return (
    <div className="grid items-center gap-10 border-t border-white/10 py-16 lg:grid-cols-[1fr_1.05fr] lg:gap-20 lg:py-24">
      <div>
        <h3 className="max-w-[15ch] text-[clamp(34px,4.4vw,58px)] font-extrabold leading-[1] tracking-[-0.035em]">{title}</h3>
        <p className="mt-5 max-w-[46ch] text-lg text-white/70">{body}</p>
        <ul className="mt-7 flex flex-wrap gap-2">
          {points.map((p) => <li key={p} className="flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-[15px] text-white/85"><Check size={15} className="text-bubble" />{p}</li>)}
        </ul>
      </div>
      <figure>
        {children}
        <figcaption className="mt-3 text-sm text-white/65">{note}</figcaption>
      </figure>
    </div>
  )
}

export default function Home() {
  const [mod, setMod] = useState(MODULES[0].key)
  const [ind, setInd] = useState(INDUSTRIES[0].key)
  const m = MODULES.find((x) => x.key === mod)!
  const i = INDUSTRIES.find((x) => x.key === ind)!

  return (
    <>
      {/* hero */}
      <section className="relative overflow-hidden bg-night text-white">
        <div className="wrap relative pb-16 pt-12 md:pt-20">
          <div className="relative z-10 grid items-end gap-10 lg:grid-cols-[1.15fr_1fr]">
            <Ladder />
            <div className="lg:pb-3">
              <p className="max-w-[44ch] text-xl leading-relaxed text-white/80">WhatsWins turns WhatsApp chats into paid orders. One team inbox, broadcasts, chatbots, an AI agent and payment links, all on Meta’s official API.</p>
              <div className="mt-7"><CtaButtons /></div>
              <ul className="mt-7 grid gap-x-6 gap-y-2.5 text-[15px] text-white/75 sm:grid-cols-2">
                {['Official Meta Cloud API', 'Keep your current number', 'Meta fees at cost, no markup', `${TRIAL_DAYS}-day free trial, no card`].map((t) => (
                  <li key={t} className="flex items-center gap-2"><Check size={16} className="shrink-0 text-bubble" />{t}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="relative mt-16">
            <div className="pointer-events-none absolute inset-x-[-10%] -top-32 h-[85%] bg-[radial-gradient(48%_48%_at_50%_52%,rgb(31_94_72/.7),transparent)]" aria-hidden="true" />
            <div className="relative"><HeroDemo /></div>
          </div>
          <p className="mt-3 text-sm text-white/65">Sample conversation for a demo saree shop, played live.</p>
        </div>
      </section>

      {/* what you get */}
      <section className="bg-night text-white">
        <div className="wrap pb-8">
          <h2 className="max-w-[18ch] pb-4 pt-6 text-[clamp(30px,3.6vw,44px)] font-extrabold tracking-[-0.03em] text-white/90">What changes the day you switch</h2>
          <Outcome title="Every lead answered in seconds. Even at 2 a.m."
            body="Your AI agent learns your FAQs, prices and policies, replies in the customer’s own language, and hands the chat to your team when a person should take over."
            points={['Trained on your FAQs', 'Replies in Hindi, Telugu, Hinglish and more', 'Hands over to your team']}
            note="Sample chat. The AI agent answered from the shop’s FAQs while the team was asleep."><NightReply /></Outcome>
          <Outcome title="Abandoned carts come back as paid orders."
            body="Connect Shopify or WooCommerce. When a shopper leaves at checkout, a reminder with their cart goes out on WhatsApp, and the paid order syncs back into WhatsWins."
            points={['Shopify and WooCommerce', 'Payment links by Razorpay', 'Orders sync automatically']}
            note="Sample reminder. Timing and wording are yours to set."><CartBack /></Outcome>
          <Outcome title="One offer to 10,000 customers. See exactly who read it."
            body="Send approved templates to any tag, list or Google Sheet. Delivery, reads, button taps and replies come back live, so you know which message worked."
            points={['Official API, no risky bulk senders', 'Schedule for the best time', 'Live delivery and read reports']}
            note="Sample broadcast report."><BroadcastFunnel /></Outcome>
          <Outcome title="One number. Your whole team. Nobody replies twice."
            body="Chats are assigned automatically and stay with one person. Internal notes, quick replies and AI drafts help everyone answer the same way."
            points={['Assigned by workload', 'Notes your customer never sees', 'AI rewrite and translate']}
            note="Sample inbox."><TeamInbox /></Outcome>
          <Outcome title="Meta’s fees at cost. Not a paisa more."
            body="Meta bills message fees straight to the card on your WhatsApp account. WhatsWins shows every one of them and adds nothing on top. Your plan price is all you pay us."
            points={['Flat monthly plans', 'Every fee itemised', 'GST invoice for your plan']}
            note="Sample month."><FeeLedger /></Outcome>
        </div>
      </section>

      {/* monday morning */}
      <section className="bg-night text-white">
        <div className="wrap pb-20">
          <div className="rounded-[32px] bg-night-2 p-6 ring-1 ring-white/10 sm:p-10 lg:p-14">
            <h2 className="max-w-[20ch] text-[clamp(30px,3.8vw,48px)] font-extrabold leading-[1.02] tracking-[-0.035em]">Same Monday morning. Two very different phones.</h2>
            <div className="mt-10 grid gap-8 md:grid-cols-2 md:gap-10">
              <div>
                <h3 className="mb-4 text-lg font-semibold text-white/75">Without WhatsWins</h3>
                <MondayBefore />
                <p className="mt-4 text-white/75">Your first hour goes on scrolling, replying “yes, available” and wondering who you missed.</p>
              </div>
              <div>
                <h3 className="mb-4 text-lg font-semibold text-bubble">With WhatsWins</h3>
                <MondayAfter />
                <p className="mt-4 text-white/80">Your first hour goes on packing orders.</p>
              </div>
            </div>
            <p className="mt-8 text-sm text-white/65">An example morning for a shop that gets about 60 chats overnight.</p>
          </div>
        </div>
      </section>

      {/* setup steps */}
      <section className="border-b border-line">
        <div className="wrap py-16">
          <h2 className="max-w-xl text-[clamp(28px,3.4vw,40px)] font-extrabold">Live on the WhatsApp API in an afternoon</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([t, d], n) => (
              <li key={t} className="border-t-2 border-forest pt-4">
                <span className="text-[15px] font-bold text-leaf">Step {n + 1}</span>
                <h3 className="mt-1 text-xl font-bold">{t}</h3>
                <p className="mt-2 text-ink-2">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* modules */}
      <section className="bg-mist">
        <div className="wrap py-16">
          <h2 className="max-w-2xl text-[clamp(28px,3.4vw,40px)] font-extrabold">One workspace for selling, support and marketing on WhatsApp</h2>
          <div className="mt-8 grid gap-6 lg:grid-cols-[300px_1fr]">
            <div role="tablist" aria-label="Product modules" className="no-scrollbar flex gap-1 overflow-x-auto lg:flex-col">
              {MODULES.map((x) => (
                <button key={x.key} role="tab" aria-selected={mod === x.key} onClick={() => setMod(x.key)}
                  className={clsx('shrink-0 rounded-xl px-4 py-3 text-left font-semibold transition-colors', mod === x.key ? 'bg-forest text-white' : 'text-ink-2 hover:bg-white')}>
                  {x.name}
                </button>
              ))}
            </div>
            <div className="grid gap-6 rounded-3xl bg-bubble/60 p-5 md:grid-cols-[1fr_1.1fr] md:p-8">
              <div>
                <h3 className="text-2xl font-extrabold">{m.name}</h3>
                <p className="mt-2 text-lg text-ink-2">{m.line}</p>
                <ul className="mt-5 space-y-3">
                  {m.points.map((p) => <li key={p} className="flex gap-2.5"><Check size={20} className="mt-0.5 shrink-0 text-leaf" />{p}</li>)}
                </ul>
                <Link to={`/features#${m.key}`} className="mt-6 inline-block font-semibold text-forest underline underline-offset-4">More about {m.name.toLowerCase()}</Link>
              </div>
              <div key={m.key} className="anim-rise self-center"><ModulePreview k={m.key} /></div>
            </div>
          </div>
        </div>
      </section>

      {/* industries */}
      <section>
        <div className="wrap py-16">
          <h2 className="max-w-2xl text-[clamp(28px,3.4vw,40px)] font-extrabold">Made for how Indian businesses sell</h2>
          <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto">
            {INDUSTRIES.map((x) => (
              <button key={x.key} onClick={() => setInd(x.key)} aria-pressed={ind === x.key}
                className={clsx('shrink-0 rounded-full border px-4 py-2 font-medium', ind === x.key ? 'border-forest bg-forest text-white' : 'border-line hover:border-ink-3')}>{x.name}</button>
            ))}
          </div>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <ul className="space-y-4 self-center">
              {i.uses.map((u) => <li key={u} className="flex gap-3 text-xl font-semibold"><Check className="mt-1 shrink-0 text-leaf" />{u}</li>)}
            </ul>
            <div className="chat-wall flex flex-col gap-2 rounded-3xl p-6">
              {i.sample.map((s, n) => (
                <div key={n} className={clsx('max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm', s.from === 'biz' ? 'self-end rounded-tr-sm bg-bubble' : 'self-start rounded-tl-sm bg-white')}>{s.text}</div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* pricing teaser */}
      <section className="bg-mist">
        <div className="wrap py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="max-w-xl text-[clamp(28px,3.4vw,40px)] font-extrabold">Plans from {inr(PLANS[0].monthly.INR!)} a month</h2>
            <Link to="/pricing" className="font-semibold text-forest underline underline-offset-4">Compare all plans and Meta fees</Link>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {PLANS.slice(0, 3).map((p) => (
              <div key={p.id} className={clsx('rounded-3xl p-6', p.highlight ? 'bg-forest text-white' : 'bg-white')}>
                <div className="flex items-center justify-between"><h3 className="text-xl font-bold">{p.name}</h3>{p.highlight && <span className="rounded-full bg-bubble px-2.5 py-0.5 text-[13px] font-semibold text-forest">Most chosen</span>}</div>
                <div className="mt-3 text-4xl font-extrabold tabular-nums">{inr(p.monthly.INR!)}<span className={clsx('text-base font-medium', p.highlight ? 'text-white/70' : 'text-ink-3')}> /month</span></div>
                <p className={clsx('mt-2', p.highlight ? 'text-white/80' : 'text-ink-2')}>{p.seats}. {p.blurb}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* developers */}
      <section className="bg-night text-white">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-2">
          <div className="self-center">
            <h2 className="text-[clamp(28px,3.4vw,40px)] font-extrabold">An API your developers will like</h2>
            <p className="mt-3 text-lg text-white/75">Send messages from your app, sync contacts and get every delivery and reply as a webhook. One API key, clear errors, no Meta token juggling.</p>
            <Link to="/developers" className="mt-6 inline-block font-semibold text-bubble underline underline-offset-4">Read the API reference</Link>
          </div>
          <pre tabIndex={0} className="overflow-x-auto rounded-2xl bg-white/5 p-5 text-[13.5px] leading-relaxed text-white/90"><code>{`curl https://api.whatswins.in/v1/messages \\
  -H "Authorization: Bearer ww_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "to": "+919000011203",
    "template": "order_confirmation",
    "variables": ["Sowmya", "#1046", "7,899"]
  }'

# webhook you receive when it is read
{ "event": "message.status", "status": "read",
  "message_id": "msg_8Yt2...", "to": "+919000011203" }`}</code></pre>
        </div>
      </section>

      {/* faq */}
      <section>
        <div className="wrap grid gap-8 py-16 lg:grid-cols-[1fr_2fr]">
          <h2 className="text-[clamp(28px,3.4vw,40px)] font-extrabold">Questions before you switch</h2>
          <Faq items={FAQS.slice(0, 6)} />
        </div>
      </section>

      {/* final */}
      <section className="bg-night text-white">
        <div className="wrap flex flex-wrap items-center justify-between gap-8 py-16">
          <h2 className="max-w-xl text-[clamp(30px,4vw,48px)] font-extrabold">Your customers are already on WhatsApp. Answer every one of them.</h2>
          <CtaButtons />
        </div>
      </section>
    </>
  )
}
