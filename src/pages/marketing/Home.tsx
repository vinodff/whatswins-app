import clsx from 'clsx'
import { ArrowLeft, ArrowRight, Check, MousePointer2 } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { FAQS, PLANS, TRIAL_DAYS } from '../../content'
import { CountUp } from '../../components/marketing/devices'
import { useMagnet, useMedia, useReducedMotion, useTween, useVisible } from '../../components/marketing/motion'
import { Faq, FinalBand, Marquee, PRIMARY_CTA, Reveal, SplitTitle, usePageTitle } from '../../components/marketing/kit'
import { CHECKOUT_NOTE, CHECKOUT_OPEN, PRELAUNCH, PRELAUNCH_NOTE, TRIAL_NOTE, WHATSAPP_LIVE } from '../../lib/launch'
import { TryIt } from '../../components/marketing/TryIt'
import { Bento } from '../../components/marketing/Bento'
import { AgentStory, BookingStory, BroadcastStory, FollowupStory, HeroStory, InboxStory } from '../../components/marketing/stories'

interface Feature { key: string; name: string; title: string; body: string; result: string; device: 'phone' | 'laptop'; Story: ComponentType<{ active?: boolean }> }

const FEATURES: Feature[] = [
  { key: 'agent', name: 'AI agent', title: 'Asked at 9 pm. Sold by 9:13.', device: 'phone', Story: AgentStory,
    body: 'The AI agent reads your catalog and replies in the customer’s own words and language. It sends the photo and price, then a payment link the moment they want to buy.',
    result: 'The sale closes inside the chat, at any hour.' },
  { key: 'bookings', name: 'Bookings', title: 'Slots that fill themselves.', device: 'phone', Story: BookingStory,
    body: 'Customers pick a free time without leaving WhatsApp. ConvoWins checks your working hours, blocks double bookings and sends the reminder the evening before.',
    result: 'A full diary and fewer no-shows, with no calls.' },
  { key: 'followups', name: 'Auto follow-ups', title: 'No cart left behind.', device: 'phone', Story: FollowupStory,
    body: 'When someone stops at checkout, a reminder goes out at the right moment with their items and a one-tap way to pay. Sequences stop the moment they reply.',
    result: 'Money you had already lost comes back.' },
  { key: 'broadcasts', name: 'Broadcasts', title: 'One offer. Four thousand phones.', device: 'laptop', Story: BroadcastStory,
    body: 'Send an approved message to the customers who matter, like repeat buyers, then watch delivered, read and clicked climb while orders arrive.',
    result: 'A festival sale that pays for the year.' },
  { key: 'inbox', name: 'Team inbox', title: 'One number. The whole team.', device: 'laptop', Story: InboxStory,
    body: 'Every chat lands in one shared inbox and is assigned on its own. Private notes keep the team in step, so nobody waits and nobody replies twice.',
    result: 'Zero unanswered chats at closing time.' },
]

const ease = (t: number) => 1 - Math.pow(1 - t, 3)
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export default function Home() {
  usePageTitle()
  return (
    <>
      <Hero />
      <Marquee items={['Boutiques', 'Salons', 'Clinics', 'Coaching centres', 'Restaurants', 'Jewellers', 'Real estate', 'D2C brands', 'Kirana and retail']} />
      <Features />
      <TryIt />
      <Bento />
      <HowItWorks />
      <Numbers />
      <PricingTeaser />
      <section id="faq" className="scroll-mt-20">
        <div className="wrap grid gap-10 py-20 md:py-28 lg:grid-cols-[.8fr_1.2fr]">
          <SplitTitle text="Good questions" className="mk-h2" />
          <Reveal delay={100}><Faq items={FAQS.slice(0, 6)} /></Reveal>
        </div>
      </section>
      <FinalBand />
    </>
  )
}

function Hero() {
  const cta = useMagnet<HTMLAnchorElement>()
  return (
    <section className="relative overflow-hidden">
      <div className="wrap grid items-center gap-14 pb-20 pt-10 md:pt-14 lg:grid-cols-[1.5fr_.5fr] lg:gap-4 lg:pb-16 lg:pt-8">
        <div>
          <p className="mk-label mk-load mb-7 flex items-center gap-2.5" style={{ animationDelay: '0ms' }}>
            <span className="h-2.5 w-2.5 rounded-full bg-lime ring-2 ring-black" />WhatsApp sales assistant for Indian businesses
          </p>
          <h1 className="mk-display text-[clamp(54px,min(7.5vw,13.5vh),126px)]">
            {['Your WhatsApp', 'sells while', 'you sleep.'].map((l, i) => (
              <span key={l} className="block overflow-hidden pb-[.04em]"><span className="mk-line block" style={{ animationDelay: `${120 + i * 110}ms` }}>{l}</span></span>
            ))}
          </h1>
          <p className="mk-lead mk-load mt-7" style={{ animationDelay: '520ms' }}>
            ConvoWins answers every customer in seconds, sends the right product with a payment link and books appointments. You wake up to paid orders, not forty unread chats.
          </p>
          <div className="mk-load mt-9 flex flex-wrap gap-3" style={{ animationDelay: '640ms' }}>
            <Link ref={cta} to="/signup" className="mk-btn">{PRIMARY_CTA}</Link>
            <a href="#try" className="mk-btn mk-btn-line">Try the AI agent</a>
          </div>
          {(PRELAUNCH || !WHATSAPP_LIVE) && <p className="mk-load mt-5 max-w-[34em] text-[15px] text-grey" style={{ animationDelay: '700ms' }}>{PRELAUNCH_NOTE} {PRELAUNCH ? 'Explore the full product in a free sample workspace.' : 'You can sign up and set up your workspace today.'}</p>}
          <ul className="mk-load mt-9 flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-medium" style={{ animationDelay: '760ms' }}>
            {(PRELAUNCH ? ['Official Meta Cloud API', 'Free sample workspace', 'No card needed'] : ['Official Meta Cloud API', 'No card to start', WHATSAPP_LIVE ? 'Live in under 30 minutes' : `${TRIAL_DAYS}-day free trial`]).map((t) => (
              <li key={t} className="flex items-center gap-2"><span className="grid h-5 w-5 place-items-center rounded-full bg-black text-lime"><Check size={13} strokeWidth={3.5} /></span>{t}</li>
            ))}
          </ul>
        </div>
        <div className="relative mx-auto w-full max-w-[282px] sm:max-w-[300px] lg:w-[min(300px,calc((100svh_-_210px)_*_.46))]">
          <div aria-hidden="true" className="mk-disc absolute left-1/2 top-[40%] -z-0 aspect-square w-[128%] rounded-full bg-lime sm:w-[156%]" />
          <div className="mk-load relative" style={{ animationDelay: '300ms' }}><HeroStory /></div>
          <p className="relative mt-1 text-center text-[13px] text-grey">Sample shop and sample data.</p>
        </div>
      </div>
    </section>
  )
}

function Features() {
  const wide = useMedia('(min-width: 1024px) and (min-height: 640px)')
  const reduced = useReducedMotion()
  return (
    <section id="features" className="scroll-mt-16 bg-white">
      <div className="wrap pb-6 pt-20 md:pt-28">
        <Reveal as="p" className="mk-label mb-5">What it does</Reveal>
        <SplitTitle text="Five jobs done while you run the shop" className="mk-h2 max-w-[13ch]" />
        <p className="mk-lead mt-6">Each story below is a real flow in ConvoWins, shown with a sample shop and sample data. Use the bar under a phone to pause it or jump to any step.</p>
      </div>
      {wide && !reduced ? <Rail /> : <Stacked />}
    </section>
  )
}

function FeatureText({ f, i, large }: { f: Feature; i: number; large?: boolean }) {
  return (
    <div>
      <p className="mk-label text-grey-2">{i + 1} of {FEATURES.length} <span className="mx-1.5 inline-block h-1.5 w-1.5 rounded-full bg-black align-middle" /> <span className="text-black">{f.name}</span></p>
      <h3 className={clsx('mt-5 font-[820] uppercase leading-[.86] [font-stretch:62%]', large ? 'text-[clamp(52px,5.6vw,96px)]' : 'text-[clamp(44px,11vw,72px)]')}>{f.title}</h3>
      <p className="mk-body mt-6 max-w-[30em] text-[18px]">{f.body}</p>
      <p className="mt-7 inline-flex items-center gap-3 rounded-full bg-black py-2.5 pl-2.5 pr-5 text-[16px] font-semibold text-white">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-lime text-black"><Check size={16} strokeWidth={3} /></span>{f.result}
      </p>
    </div>
  )
}

const HOLD = 0.5

/** Desktop: the section pins and the five stories glide past sideways as you scroll. */
function Rail() {
  const n = FEATURES.length
  const sec = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const hint = useRef<HTMLDivElement>(null)
  const bars = useRef<(HTMLElement | null)[]>([])
  const [active, setActive] = useState(0)

  useEffect(() => {
    let raf = 0, x = -1, target = 0, p = 0, pt = 0
    const measure = () => {
      const el = sec.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const total = el.offsetHeight - (window.innerHeight - 64)
      pt = clamp((64 - r.top) / total)
      const s = pt * (n - 1)
      const k = Math.min(n - 2, Math.floor(s))
      const f = s - k
      target = pt >= 1 ? n - 1 : k + (f <= HOLD ? 0 : ease((f - HOLD) / (1 - HOLD)))
    }
    const apply = () => {
      if (track.current) track.current.style.transform = `translate3d(${-x * 100}%,0,0)`
      bars.current.forEach((b, i) => b?.style.setProperty('--f', String(clamp(p * n - i))))
      if (hint.current) hint.current.style.opacity = String(clamp(1 - p * 30))
      setActive(Math.round(x))
    }
    const frame = () => {
      x += (target - x) * 0.12
      p += (pt - p) * 0.12
      const done = Math.abs(target - x) < 0.0006 && Math.abs(pt - p) < 0.0006
      if (done) { x = target; p = pt }
      apply()
      raf = done ? 0 : requestAnimationFrame(frame)
    }
    const onScroll = () => { measure(); if (!raf) raf = requestAnimationFrame(frame) }
    measure(); x = target; p = pt; apply()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf) }
  }, [n])

  const go = (i: number) => {
    const el = sec.current
    if (!el || i < 0 || i >= n) return
    const total = el.offsetHeight - (window.innerHeight - 64)
    const top = el.getBoundingClientRect().top + window.scrollY - 64
    window.scrollTo({ top: top + total * Math.min(1, (i + 0.2) / (n - 1)), behavior: 'smooth' })
  }

  return (
    <div ref={sec} className="mk-rail" style={{ height: `${(n - 1) * 100 + 100}vh` }}>
      <div className="mk-rail-stage">
        <div className="wrap w-full pt-5">
          <nav className="grid grid-cols-5 gap-4" aria-label="Features">
            {FEATURES.map((f, i) => (
              <button key={f.key} aria-current={active === i ? 'true' : undefined} onClick={() => go(i)} className="group py-1 text-left">
                <span className="mk-tab-bar block"><i ref={(el) => { bars.current[i] = el }} /></span>
                <span className={clsx('mt-3 block text-[15px] font-semibold transition-colors duration-300', active === i ? 'text-black' : 'text-grey group-hover:text-black')}>
                  <span className="mk-label mr-2 text-[12px]">{i + 1} of {n}</span>{f.name}
                </span>
              </button>
            ))}
          </nav>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div ref={track} className="mk-rail-track h-full">
            {FEATURES.map((f, i) => (
              <div key={f.key} className={clsx('mk-rail-panel', active === i && 'is-active')} inert={active !== i}>
                <div className="wrap grid w-full items-center gap-10 lg:grid-cols-[1fr_1.05fr]">
                  <div className="mk-panel-text"><FeatureText f={f} i={i} large /></div>
                  <div className="flex justify-center">
                    {f.device === 'phone'
                      ? <div style={{ width: 'min(300px, calc((100vh - 300px) * .466))' }}><f.Story active={active === i} /></div>
                      : <div className="w-full max-w-[720px]"><f.Story active={active === i} /></div>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div ref={hint} className="pointer-events-none absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black px-4 py-2 text-[14px] font-semibold text-white" aria-hidden="true">
            <MousePointer2 size={15} className="mk-nudge" /> Scroll to see the next one
          </div>
          <div className="absolute bottom-5 right-[max(5vw,16px)] flex gap-2">
            <button type="button" onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous feature" className="mk-round"><ArrowLeft size={18} /></button>
            <button type="button" onClick={() => go(active + 1)} disabled={active === n - 1} aria-label="Next feature" className="mk-round"><ArrowRight size={18} /></button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Phones and tablets: the stories stack; each plays when it scrolls into view. */
function Stacked() {
  return (
    <div className="wrap pb-10">
      {FEATURES.map((f, i) => (
        <article key={f.key} className="grid items-center gap-10 border-t border-black/15 py-16 md:grid-cols-2 md:gap-12">
          <Reveal><FeatureText f={f} i={i} /></Reveal>
          <div className={clsx('mx-auto w-full', f.device === 'phone' ? 'max-w-[290px]' : 'max-w-[640px]')}><f.Story /></div>
        </article>
      ))}
    </div>
  )
}

const STEPS = [
  ['Connect your number', 'Link your WhatsApp Business number through Meta’s official signup. You can keep using the app on your phone.'],
  ['Add your catalog and answers', 'Upload products, prices, photos and the replies you give every day. The AI agent works from these.'],
  ['Switch on what you need', 'Bookings, follow-ups, welcome messages and broadcasts. Each one is a switch, not a project.'],
  ['Watch orders come in', 'Paid orders, bookings and recovered carts show up on one dashboard, with the chats behind them.'],
]

function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20">
      <div className="wrap py-20 md:py-28">
        <Reveal as="p" className="mk-label mb-5">How it works</Reveal>
        <SplitTitle text="Four steps to go live" className="mk-h2 max-w-[12ch]" />
        <ol className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <Reveal as="li" key={t} delay={i * 90} className="flex flex-col rounded-[28px] bg-white p-7 transition-transform duration-500 hover:-translate-y-1">
              <span className="text-[96px] font-[820] leading-[.8] [font-stretch:62%]" aria-hidden="true">{i + 1}</span>
              <h3 className="mt-10 text-[26px] font-[800] uppercase leading-[.95] [font-stretch:70%]"><span className="sr-only">Step {i + 1}: </span>{t}</h3>
              <p className="mk-body mt-3 text-[16px]">{d}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Stat({ to, prefix = '', suffix = '', label, fixed }: { to: number; prefix?: string; suffix?: string; label: string; fixed?: string }) {
  const [on, setOn] = useState(false)
  const ref = useVisible<HTMLDivElement>((v) => { if (v) setOn(true) }, 0.4, true)
  return (
    <div ref={ref} className="border-t border-white/25 pt-6">
      <div className="text-[clamp(84px,9vw,150px)] font-[820] uppercase leading-[.82] text-lime [font-stretch:62%]">
        {fixed ?? <CountUp to={to} on={on} prefix={prefix} duration={1400} />}{suffix && <span className="text-[.42em]">{suffix}</span>}
      </div>
      <p className="mt-4 max-w-[16em] text-[17px] text-white/75">{label}</p>
    </div>
  )
}

function Numbers() {
  return (
    <section className="bg-black text-white">
      <div className="wrap py-20 md:py-28">
        <SplitTitle text="Numbers we can promise" className="mk-h2 max-w-[14ch]" />
        <div className="mt-14 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {PRELAUNCH ? <>
            <Stat to={100} suffix="%" label="of the product to try in the free sample workspace" />
            <Stat to={1} label="shared inbox for WhatsApp and Instagram chats" />
          </> : <>
            <Stat to={30} suffix=" min" label="or less to connect your number, start to finish" />
            <Stat to={TRIAL_DAYS} suffix=" days" label="free, with every Growth feature switched on" />
          </>}
          <Stat to={0} fixed="₹0" label="markup on Meta’s message fees, billed at cost" />
          <Stat to={24} suffix="×7" label="AI replies, Sundays and festival nights included" />
        </div>
      </div>
    </section>
  )
}

function Price({ value }: { value: number }) {
  const v = useTween(value)
  return <>₹{Math.round(v).toLocaleString('en-IN')}</>
}

function PricingTeaser() {
  const [yearly, setYearly] = useState(false)
  return (
    <section id="pricing" className="scroll-mt-20 bg-white">
      <div className="wrap py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <Reveal as="p" className="mk-label mb-5">Pricing</Reveal>
            <SplitTitle text="Plans that cost less than one lost order" className="mk-h2 max-w-[15ch]" />
            {(PRELAUNCH || !CHECKOUT_OPEN) && <p className="mt-5 max-w-xl rounded-2xl bg-paper px-5 py-4 text-[16px]">{PRELAUNCH ? CHECKOUT_NOTE : TRIAL_NOTE}</p>}
          </div>
          <Reveal className="flex flex-wrap items-center gap-3">
            <div className="relative grid grid-cols-2 rounded-full bg-paper p-1" role="group" aria-label="Billing">
              <span aria-hidden="true" className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-black transition-transform duration-500 [transition-timing-function:var(--spring)]" style={{ transform: yearly ? 'translateX(100%)' : 'none' }} />
              {[['Monthly', false], ['Yearly', true]].map(([l, y]) => (
                <button key={String(l)} type="button" aria-pressed={yearly === y} onClick={() => setYearly(y as boolean)} className={clsx('relative z-10 rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors duration-300', yearly === y ? 'text-white' : 'text-black/75 hover:text-black')}>{l}</button>
              ))}
            </div>
            <span className="rounded-full bg-lime px-3 py-1.5 text-[14px] font-semibold">Yearly: 2 months free</span>
            <Link to="/pricing" className="mk-btn mk-btn-line mk-btn-sm">Compare every plan</Link>
          </Reveal>
        </div>
        <div className="mt-14 grid gap-4 lg:grid-cols-3">
          {PLANS.slice(0, 3).map((p, i) => (
            <Reveal key={p.id} delay={i * 90} className={clsx('flex flex-col rounded-[30px] p-8', p.highlight ? 'bg-lime' : 'bg-paper')}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[34px] font-[820] uppercase leading-none [font-stretch:66%]">{p.name}</h3>
                {p.highlight && <span className="rounded-full bg-black px-3 py-1 text-[13px] font-semibold text-white">Most chosen</span>}
              </div>
              <p className="mt-3 min-h-[3em] text-[16px] text-black/75">{p.blurb}</p>
              <p className="mt-6 flex items-baseline gap-1.5">
                <span className="text-[72px] font-[820] leading-[.85] [font-stretch:62%] tabular-nums"><Price value={yearly ? p.yearly.INR! / 12 : p.monthly.INR!} /></span>
                <span className="text-[15px] text-black/75">a month</span>
              </p>
              <p className="mt-1 text-[14px] text-black/75">{yearly ? `₹${p.yearly.INR!.toLocaleString('en-IN')} billed yearly` : 'Billed monthly'}. {p.seats}.</p>
              <ul className="mt-7 flex-1 space-y-2.5 text-[16px]">
                {p.includes.slice(0, 6).map((t) => <li key={t} className="flex gap-2.5"><Check size={18} strokeWidth={2.75} className="mt-0.5 shrink-0" />{t}</li>)}
              </ul>
              <Link to={PRELAUNCH ? '/signup' : `/signup?plan=${p.id}&billing=${yearly ? 'yearly' : 'monthly'}`} className={clsx('mk-btn mt-8 w-full', p.highlight ? 'mk-btn-dark' : 'mk-btn-line')}>{PRELAUNCH ? 'Explore demo' : 'Start free trial'}</Link>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-[15px] text-grey">{PRELAUNCH ? 'No GST is added to plan prices.' : `Every plan has a ${TRIAL_DAYS}-day free trial.`} Meta’s per-message fees are passed through at cost. Enterprise plans are on the <Link to="/pricing" className="font-semibold text-black underline underline-offset-4">pricing page</Link>. See our <Link to="/refunds" className="font-semibold text-black underline underline-offset-4">refund and cancellation policy</Link> and <Link to="/delivery" className="font-semibold text-black underline underline-offset-4">shipping and delivery policy</Link>. Every plan and price is listed under <Link to="/services" className="font-semibold text-black underline underline-offset-4">products and services</Link>.</p>
      </div>
    </section>
  )
}
