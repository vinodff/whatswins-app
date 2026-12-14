// Shared pieces for the marketing pages: logo, buttons, reveal-on-scroll, page heroes and the FAQ list.
import clsx from 'clsx'
import { Plus } from 'lucide-react'
import { Fragment, useEffect, useId, useState, type CSSProperties, type ElementType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FAQS, TRIAL_DAYS } from '../../content'
import { PRELAUNCH } from '../../lib/launch'
import { useVisible } from './motion'

export function MkLogo({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 text-[21px] font-[820] uppercase tracking-[.01em] [font-stretch:72%]', light ? 'text-white' : 'text-black', className)}>
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill={light ? '#b8f000' : '#000'} />
        <path d="M14 34l8 8 14-16" fill="none" stroke={light ? '#000' : '#b8f000'} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M30 42l20-22" fill="none" stroke={light ? '#000' : '#fff'} strokeWidth="6.5" strokeLinecap="round" />
      </svg>
      ConvoWins
    </span>
  )
}

/** Fades its content up the first time it scrolls into view. */
export function Reveal({ as: Tag = 'div', delay = 0, className, children, ...rest }: { as?: ElementType; delay?: number; className?: string; children: ReactNode } & Record<string, unknown>) {
  const [shown, setShown] = useState(false)
  const ref = useVisible<HTMLElement>((v) => { if (v) setShown(true) }, 0.15, true)
  return <Tag ref={ref} className={clsx('mk-reveal', shown && 'in', className)} style={{ '--d': `${delay}ms` } as CSSProperties} {...rest}>{children}</Tag>
}

/** Sets the tab title: "Pricing | ConvoWins". The home page is just "ConvoWins". */
export function usePageTitle(title?: string) {
  useEffect(() => { document.title = title ? `${title} | ConvoWins` : 'ConvoWins' }, [title])
}

/** The main call to action. Before launch it opens the sample workspace; after launch it starts a trial. */
export const PRIMARY_CTA = PRELAUNCH ? 'Explore demo' : `Start ${TRIAL_DAYS}-day free trial`

export function CtaButtons({ dark = false, className }: { dark?: boolean; className?: string }) {
  return (
    <div className={clsx('flex flex-wrap gap-3', className)}>
      <Link to="/signup" className={clsx('mk-btn', dark && 'mk-btn-dark')}>{PRIMARY_CTA}</Link>
      {PRELAUNCH ? <Link to="/contact" className="mk-btn mk-btn-line">Contact us</Link> : <Link to="/demo" className="mk-btn mk-btn-line">Book a demo</Link>}
    </div>
  )
}

/** Page hero for the inner marketing pages. */
export function PageHero({ label, title, sub, children }: { label?: string; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <section>
      <div className="wrap pb-12 pt-14 md:pb-16 md:pt-20">
        {label && <p className="mk-label mb-5">{label}</p>}
        <h1 className="mk-display max-w-[14ch]">{title}</h1>
        {sub && <p className="mk-lead mt-6">{sub}</p>}
        {children}
      </div>
    </section>
  )
}

/** Headline whose words rise out of a mask one after another when it scrolls into view. */
export function SplitTitle({ as: Tag = 'h2', text, className, delay = 0 }: { as?: ElementType; text: string; className?: string; delay?: number }) {
  const [shown, setShown] = useState(false)
  const ref = useVisible<HTMLElement>((v) => { if (v) setShown(true) }, 0.3, true)
  const words = text.split(' ')
  return (
    <Tag ref={ref} className={clsx('mk-split', shown && 'in', className)}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="mk-w"><span style={{ '--i': i, '--d': `${delay}ms` } as CSSProperties}>{w}</span></span>{i < words.length - 1 ? ' ' : ''}
        </Fragment>
      ))}
    </Tag>
  )
}

/** Accordion that opens smoothly; one question open at a time. */
export function Faq({ items = FAQS }: { items?: [string, string][] }) {
  const [open, setOpen] = useState<number | null>(0)
  const id = useId()
  return (
    <div className="mk-faq border-t-2 border-black">
      {items.map(([q, a], i) => {
        const on = open === i
        return (
          <div key={q} className={clsx('mk-faq-item border-b border-black/15', on && 'open')}>
            <h3>
              <button type="button" id={`${id}-q${i}`} aria-expanded={on} aria-controls={`${id}-a${i}`} onClick={() => setOpen(on ? null : i)}
                className="flex w-full items-center justify-between gap-6 py-6 text-left text-[clamp(19px,1.6vw,23px)] font-semibold leading-snug">
                {q}
                <span className="plus grid h-10 w-10 shrink-0 place-items-center rounded-full"><Plus size={20} strokeWidth={2.5} /></span>
              </button>
            </h3>
            <div id={`${id}-a${i}`} role="region" aria-labelledby={`${id}-q${i}`} className="mk-faq-a">
              <div><p className="mk-body max-w-3xl pb-7 pr-14">{a}</p></div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** A slow, endless strip of words. Pauses on hover; still for reduced motion. */
export function Marquee({ items }: { items: string[] }) {
  const row = (hidden: boolean) => (
    <div className="mk-marquee-row" aria-hidden={hidden || undefined}>
      {items.map((t) => (
        <span key={t} className="flex items-center gap-[clamp(18px,2.4vw,36px)] pr-[clamp(18px,2.4vw,36px)]">
          {t}<svg viewBox="0 0 24 24" className="h-[.5em] w-[.5em] shrink-0" aria-hidden="true"><path d="M12 0l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#b8f000" /></svg>
        </span>
      ))}
    </div>
  )
  return (
    <div className="mk-marquee bg-black py-5 text-[clamp(30px,4vw,56px)] font-[820] uppercase leading-none text-white [font-stretch:62%]">
      <div className="mk-marquee-track">{row(false)}{row(true)}</div>
    </div>
  )
}

/** The loud closing band: lime ground, black headline. */
export function FinalBand({ title = 'Let WhatsApp work the night shift.' }: { title?: string }) {
  return (
    <section className="bg-lime">
      <div className="wrap flex flex-col gap-10 py-20 md:py-28 lg:flex-row lg:items-end lg:justify-between">
        <SplitTitle text={title} className="mk-h2 max-w-[12ch]" />
        <Reveal delay={120}><CtaButtons dark /></Reveal>
      </div>
    </section>
  )
}
