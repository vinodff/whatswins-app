import clsx from 'clsx'
import { Check, X } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { COMPARE_ROWS, FAQS, META_RATES, PLANS, TRIAL_DAYS, type Currency } from '../../content'
import { Tabs } from '../../components/ui'
import { Faq, FinalBand, PageHero, Reveal, usePageTitle } from '../../components/marketing/kit'
import { CHECKOUT_NOTE, CHECKOUT_OPEN, PRELAUNCH, TRIAL_NOTE } from '../../lib/launch'

type Billing = 'monthly' | 'yearly'
type CurOpt = Currency | 'AED' | 'GBP' | 'EUR'

const money = (n: number, cur: Currency, decimals = 0) =>
  new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: cur, maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(n)

export default function Pricing() {
  const [billing, setBilling] = useState<Billing>('yearly')
  const [curOpt, setCurOpt] = useState<CurOpt>('INR')
  const cur: Currency = curOpt === 'USD' ? 'USD' : 'INR'
  usePageTitle('Pricing')
  const salesOnly = curOpt !== 'INR' && curOpt !== 'USD'

  return (
    <>
      <PageHero label="Pricing" title="Simple plans. Meta fees at cost." sub={PRELAUNCH ? `${CHECKOUT_NOTE} Prices are in rupees with no GST added.` : `Every plan includes the official Cloud API setup and a ${TRIAL_DAYS}-day free trial. Prices are in rupees with no GST added.${CHECKOUT_OPEN ? '' : ` ${TRIAL_NOTE}`}`}>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <div className="rounded-full bg-black/[.06] p-1">
            {(['monthly', 'yearly'] as Billing[]).map((b) => (
              <button key={b} onClick={() => setBilling(b)} aria-pressed={billing === b}
                className={clsx('rounded-full px-5 py-2.5 text-[15px] font-semibold transition-colors', billing === b ? 'bg-black text-white' : 'text-black/75 hover:text-black')}>
                {b === 'monthly' ? 'Monthly' : 'Yearly, 2 months free'}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[15px] font-medium">
            Currency
            <select value={curOpt} onChange={(e) => setCurOpt(e.target.value as CurOpt)} className="rounded-full border border-black/20 bg-white px-4 py-2.5 font-semibold">
              {['INR', 'USD', 'AED', 'GBP', 'EUR'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {salesOnly && <p className="mt-5 max-w-2xl rounded-2xl bg-white px-5 py-4 text-[15px]">Plans in {curOpt} are set up by our team. <Link to={PRELAUNCH ? '/contact' : '/demo'} className="font-semibold underline underline-offset-4">{PRELAUNCH ? 'Contact us' : 'Talk to sales'}</Link> and we’ll send a quote within one working day. Prices below are in USD for reference.</p>}
      </PageHero>

      <section className="pb-20">
        <div className="wrap grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((p, i) => {
            const price = billing === 'monthly' ? p.monthly[cur] : p.yearly[cur]
            const perMonth = billing === 'yearly' && price ? price / 12 : null
            return (
              <Reveal key={p.id} delay={i * 80} className={clsx('flex flex-col rounded-[30px] p-7', p.highlight ? 'bg-lime' : 'bg-white')}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[34px] font-[820] uppercase leading-none [font-stretch:66%]">{p.name}</h2>
                  {p.highlight && <span className="rounded-full bg-black px-3 py-1 text-[13px] font-semibold text-white">Most chosen</span>}
                </div>
                <p className="mt-3 min-h-[3em] text-black/75">{p.blurb}</p>
                <div className="mt-5">
                  {price == null ? (
                    <div className="text-[64px] font-[820] uppercase leading-[.85] [font-stretch:62%]">Custom</div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-baseline gap-x-1.5"><span className="text-[64px] font-[820] leading-[.85] tabular-nums [font-stretch:62%]">{money(price, cur)}</span><span className="text-[15px] text-black/75">/{billing === 'monthly' ? 'month' : 'year'}</span></div>
                      {perMonth && <div className="mt-1.5 text-sm text-black/75">{money(perMonth, cur)} a month, billed yearly</div>}
                    </>
                  )}
                </div>
                <div className="mt-2 text-sm font-semibold">{p.seats}</div>
                <Link to={PRELAUNCH ? '/signup' : p.id === 'enterprise' || salesOnly ? '/demo' : `/signup?plan=${p.id}&billing=${billing}`}
                  className={clsx('mk-btn mk-btn-sm mt-6 w-full', p.highlight ? 'mk-btn-dark' : 'mk-btn-line')}>
                  {PRELAUNCH ? 'Explore demo' : salesOnly && p.id !== 'enterprise' ? 'Talk to sales' : p.cta}
                </Link>
                <ul className="mt-7 space-y-2.5 text-[15px]">
                  {p.includes.map((f) => <li key={f} className="flex gap-2"><Check size={18} strokeWidth={2.75} className="mt-0.5 shrink-0" />{f}</li>)}
                </ul>
              </Reveal>
            )
          })}
        </div>
      </section>

      <MetaCalculator cur={cur} billing={billing} />

      <section className="bg-white">
        <div className="wrap py-20">
          <Reveal as="h2" className="mk-h2 max-w-[12ch]">Compare plans in detail</Reveal>
          <div className="scroll-x mt-8">
            <table className="w-full min-w-[720px] border-collapse text-left text-[15px]">
              <thead>
                <tr className="border-b-2 border-black">
                  <th className="py-3 pr-4 font-semibold">Feature</th>
                  {PLANS.map((p) => <th key={p.id} className={clsx('px-3 py-3 font-bold', p.highlight && 'bg-lime')}>{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map((g) => (
                  <Fragment key={g.group}>
                    <tr><td colSpan={5} className="pb-2 pt-9 text-[22px] font-[800] uppercase [font-stretch:70%]">{g.group}</td></tr>
                    {g.rows.map(([label, vals]) => (
                      <tr key={label} className="border-b border-black/10">
                        <td className="py-3 pr-4">{label}</td>
                        {vals.map((v, i) => (
                          <td key={i} className={clsx('px-3 py-3', PLANS[i].highlight && 'bg-lime/25')}>
                            {v === true ? <Check size={18} strokeWidth={2.75} aria-label="Included" /> : v === false ? <X size={18} className="text-grey-2/60" aria-label="Not included" /> : <span>{v}</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section>
        <div className="wrap grid gap-10 py-20 lg:grid-cols-[.8fr_1.2fr]">
          <Reveal as="h2" className="mk-h2">Pricing questions</Reveal>
          <Faq items={[FAQS[3], FAQS[5], FAQS[6], ['Is GST added to plan prices?', 'No. ConvoWins plan prices shown here are the full amounts you pay. Meta bills its per-message fees separately at its published rates, plus any tax Meta applies.'], PRELAUNCH
            ? ['Can I buy a plan now?', 'Not yet. Paid plans will become available when checkout opens. Until then you can explore the whole product in the free sample workspace. Our refund and cancellation policy and shipping and delivery policy are linked below.']
            : ['What happens after the free trial?', 'Your workspace, contacts and flows stay as they are. Pick a plan to keep sending; nothing is deleted for 30 days if you decide to wait.']]} />
          <p className="mt-6 text-[15px] text-grey lg:col-start-2">See our <Link to="/refunds" className="font-semibold text-black underline underline-offset-4">refund and cancellation policy</Link> and <Link to="/delivery" className="font-semibold text-black underline underline-offset-4">shipping and delivery policy</Link>. Every plan and price is also listed under <Link to="/services" className="font-semibold text-black underline underline-offset-4">products and services</Link>.</p>
        </div>
      </section>

      <FinalBand title={PRELAUNCH ? 'Explore the whole product, free.' : `Try it free for ${TRIAL_DAYS} days.`} />
    </>
  )
}

function MetaCalculator({ cur, billing }: { cur: Currency; billing: Billing }) {
  const [vol, setVol] = useState({ marketing: 5000, utility: 2000, authentication: 500, service: 3000 })
  const [plan, setPlan] = useState<'starter' | 'growth' | 'pro'>('growth')
  const r = META_RATES[cur]
  const serviceRate = r.utility
  const paidService = Math.max(0, vol.service - 1000)
  const lines = [
    { key: 'marketing', label: 'Marketing messages', help: 'Offers, launches, festive broadcasts', rate: r.marketing, qty: vol.marketing },
    { key: 'utility', label: 'Utility messages', help: 'Order updates, payment reminders', rate: r.utility, qty: vol.utility },
    { key: 'authentication', label: 'Authentication messages', help: 'One-time passwords', rate: r.authentication, qty: vol.authentication },
    { key: 'service', label: 'Service replies', help: 'Your replies to customers; first 1,000 a month free', rate: serviceRate, qty: paidService },
  ] as const
  const meta = lines.reduce((a, l) => a + l.rate * l.qty, 0)
  const p = PLANS.find((x) => x.id === plan)!
  const planMonthly = billing === 'monthly' ? p.monthly[cur]! : p.yearly[cur]! / 12
  const total = meta + planMonthly

  return (
    <section>
      <div className="wrap pb-20">
        <Reveal as="h2" className="mk-h2 max-w-[12ch]">Estimate your monthly bill</Reveal>
        <p className="mk-lead mt-5">Meta charges per delivered template message by category. These are Meta’s India rates from October 2026; check Meta’s live rate card before you budget.</p>
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            {lines.map((l) => (
              <div key={l.key} className="grid items-center gap-3 sm:grid-cols-[1fr_140px_110px]">
                <label htmlFor={`v-${l.key}`} className="leading-tight">
                  <span className="block font-semibold">{l.label}</span>
                  <span className="text-sm text-grey-2">{l.help}</span>
                </label>
                <input id={`v-${l.key}`} type="number" min={0} step={100} inputMode="numeric" className="field tabular-nums"
                  value={vol[l.key]} onChange={(e) => setVol({ ...vol, [l.key]: Math.max(0, Number(e.target.value) || 0) })} />
                <span className="text-right text-sm text-grey-2 tabular-nums">{money(l.rate, cur, cur === 'INR' ? 3 : 4)} each</span>
              </div>
            ))}
            <Tabs value={plan} onChange={setPlan} items={[{ value: 'starter', label: 'Starter' }, { value: 'growth', label: 'Growth' }, { value: 'pro', label: 'Pro' }]} />
          </div>
          <div className="self-start rounded-[30px] bg-black p-7 text-white">
            <dl className="space-y-3 text-[15px]">
              {lines.map((l) => (
                <div key={l.key} className="flex justify-between gap-3"><dt className="text-white/70">{l.label}</dt><dd className="tabular-nums">{money(l.rate * l.qty, cur)}</dd></div>
              ))}
              <div className="flex justify-between gap-3 border-t border-white/15 pt-3"><dt className="text-white/70">{p.name} plan ({billing})</dt><dd className="tabular-nums">{money(planMonthly, cur)}</dd></div>
            </dl>
            <div className="mt-5 text-sm text-white/70">Estimated per month</div>
            <div className="text-[clamp(56px,6vw,84px)] font-[820] leading-[.9] text-lime tabular-nums [font-stretch:62%]">{money(total, cur)}</div>
            <div className="mt-1 text-sm text-white/70">Meta fees {money(meta, cur)} are billed at cost.</div>
          </div>
        </div>
      </div>
    </section>
  )
}
