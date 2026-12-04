import clsx from 'clsx'
import { Check, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FAQS, INDUSTRIES, MODULES, PLANS, TRIAL_DAYS } from '../../content'
import { inr } from '../../lib/format'
import { HeroDemo } from '../../components/marketing/HeroDemo'
import { ModulePreview } from '../../components/marketing/ModulePreview'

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

export default function Home() {
  const [mod, setMod] = useState(MODULES[0].key)
  const [ind, setInd] = useState(INDUSTRIES[0].key)
  const m = MODULES.find((x) => x.key === mod)!
  const i = INDUSTRIES.find((x) => x.key === ind)!

  return (
    <>
      {/* hero */}
      <section className="bg-forest text-white">
        <div className="wrap pb-14 pt-12 md:pt-16">
          <div className="grid items-end gap-8 lg:grid-cols-[1.25fr_1fr]">
            <h1 className="text-[clamp(40px,6.4vw,76px)] font-extrabold leading-[0.98] tracking-[-0.035em]">Turn WhatsApp chats into paid orders.</h1>
            <div>
              <p className="text-lg text-white/80">WhatsWins gives your team one inbox, broadcasts, chatbots and payment links on the official WhatsApp Business API. Every lead gets an answer and a follow-up, even after hours.</p>
              <div className="mt-6"><CtaButtons /></div>
            </div>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-white/80">
            {['Official Meta Cloud API', 'Keep your current number', 'Meta fees at cost, no markup', `${TRIAL_DAYS}-day free trial`].map((t) => (
              <li key={t} className="flex items-center gap-2"><Check size={16} className="text-bubble" />{t}</li>
            ))}
          </ul>
          <div className="mt-10"><HeroDemo /></div>
          <p className="mt-3 text-sm text-white/50">Sample conversation for a demo saree shop.</p>
        </div>
      </section>

      {/* setup steps */}
      <section className="border-b border-line">
        <div className="wrap py-14">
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
      <section className="bg-ink text-white">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-2">
          <div className="self-center">
            <h2 className="text-[clamp(28px,3.4vw,40px)] font-extrabold">An API your developers will like</h2>
            <p className="mt-3 text-lg text-white/75">Send messages from your app, sync contacts and get every delivery and reply as a webhook. One API key, clear errors, no Meta token juggling.</p>
            <Link to="/developers" className="mt-6 inline-block font-semibold text-bubble underline underline-offset-4">Read the API reference</Link>
          </div>
          <pre className="overflow-x-auto rounded-2xl bg-white/5 p-5 text-[13.5px] leading-relaxed text-white/90"><code>{`curl https://api.whatswins.in/v1/messages \\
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
      <section className="bg-forest text-white">
        <div className="wrap flex flex-wrap items-center justify-between gap-8 py-16">
          <h2 className="max-w-xl text-[clamp(30px,4vw,48px)] font-extrabold">Your customers are already on WhatsApp. Answer every one of them.</h2>
          <CtaButtons />
        </div>
      </section>
    </>
  )
}
