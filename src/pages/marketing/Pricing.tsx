import clsx from 'clsx'
import { Check, X } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { COMPARE_ROWS, FAQS, META_RATES, PLANS, TRIAL_DAYS, type Currency } from '../../content'
import { Tabs } from '../../components/ui'
import { CtaButtons, Faq } from './Home'

type Billing = 'monthly' | 'yearly'
type CurOpt = Currency | 'AED' | 'GBP' | 'EUR'

const money = (n: number, cur: Currency, decimals = 0) =>
  new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: cur, maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(n)

export default function Pricing() {
  const [billing, setBilling] = useState<Billing>('yearly')
  const [curOpt, setCurOpt] = useState<CurOpt>('INR')
  const cur: Currency = curOpt === 'USD' ? 'USD' : 'INR'
  const salesOnly = curOpt !== 'INR' && curOpt !== 'USD'

  return (
    <>
      <section className="bg-forest text-white">
        <div className="wrap pb-10 pt-14">
          <h1 className="max-w-3xl text-[clamp(38px,5.4vw,64px)] font-extrabold leading-[1]">Pay for the software. Meta’s message fees at cost.</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/80">Every plan includes the official Cloud API setup and a {TRIAL_DAYS}-day free trial. Prices exclude 18% GST.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <div className="rounded-full bg-white/10 p-1">
              {(['monthly', 'yearly'] as Billing[]).map((b) => (
                <button key={b} onClick={() => setBilling(b)} aria-pressed={billing === b}
                  className={clsx('rounded-full px-4 py-2 text-[15px] font-semibold', billing === b ? 'bg-white text-forest' : 'text-white/80')}>
                  {b === 'monthly' ? 'Monthly' : 'Yearly, 2 months free'}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-[15px] text-white/80">
              Currency
              <select value={curOpt} onChange={(e) => setCurOpt(e.target.value as CurOpt)} className="rounded-full border border-white/20 bg-forest-2 px-3 py-2 font-semibold text-white">
                {['INR', 'USD', 'AED', 'GBP', 'EUR'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </div>
          {salesOnly && <p className="mt-4 rounded-xl bg-white/10 px-4 py-3 text-[15px]">Plans in {curOpt} are set up by our team. <Link to="/demo" className="font-semibold underline">Talk to sales</Link> and we’ll send a quote within one working day. Prices below are in USD for reference.</p>}
        </div>
      </section>

      <section className="bg-forest pb-16">
        <div className="wrap grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((p) => {
            const price = billing === 'monthly' ? p.monthly[cur] : p.yearly[cur]
            const perMonth = billing === 'yearly' && price ? price / 12 : null
            return (
              <div key={p.id} className={clsx('flex flex-col rounded-3xl p-6', p.highlight ? 'bg-bubble text-forest ring-2 ring-bubble' : 'bg-white')}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-2xl font-extrabold">{p.name}</h2>
                  {p.highlight && <span className="rounded-full bg-forest px-2.5 py-0.5 text-[13px] font-semibold text-white">Most chosen</span>}
                </div>
                <p className="mt-2 min-h-[3em] text-ink-2">{p.blurb}</p>
                <div className="mt-5">
                  {price == null ? (
                    <div className="text-4xl font-extrabold">Custom</div>
                  ) : (
                    <>
                      <div className="text-4xl font-extrabold tabular-nums">{money(price, cur)}<span className="text-base font-medium text-ink-3"> /{billing === 'monthly' ? 'month' : 'year'}</span></div>
                      {perMonth && <div className="mt-1 text-sm text-ink-3">{money(perMonth, cur)} a month, billed yearly</div>}
                    </>
                  )}
                </div>
                <div className="mt-1 text-sm font-semibold">{p.seats}</div>
                <Link to={p.id === 'enterprise' || salesOnly ? '/demo' : `/signup?plan=${p.id}&billing=${billing}`}
                  className={clsx('mt-5 inline-flex h-11 items-center justify-center rounded-full font-semibold', p.highlight ? 'bg-forest text-white hover:bg-forest-2' : 'bg-leaf text-white hover:bg-leaf-2')}>
                  {salesOnly && p.id !== 'enterprise' ? 'Talk to sales' : p.cta}
                </Link>
                <ul className="mt-6 space-y-2.5 text-[15px]">
                  {p.includes.map((f) => <li key={f} className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-leaf" />{f}</li>)}
                </ul>
              </div>
            )
          })}
        </div>
      </section>

      <MetaCalculator cur={cur} billing={billing} />

      <section className="border-t border-line">
        <div className="wrap py-16">
          <h2 className="text-[clamp(28px,3.4vw,40px)] font-extrabold">Compare plans in detail</h2>
          <div className="scroll-x mt-8">
            <table className="w-full min-w-[720px] border-collapse text-left text-[15px]">
              <thead>
                <tr className="border-b-2 border-forest">
                  <th className="py-3 pr-4 font-semibold">Feature</th>
                  {PLANS.map((p) => <th key={p.id} className={clsx('px-3 py-3 font-bold', p.highlight && 'bg-bubble/60')}>{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map((g) => (
                  <Fragment key={g.group}>
                    <tr><td colSpan={5} className="pb-2 pt-7 text-lg font-bold">{g.group}</td></tr>
                    {g.rows.map(([label, vals]) => (
                      <tr key={label} className="border-b border-line">
                        <td className="py-3 pr-4">{label}</td>
                        {vals.map((v, i) => (
                          <td key={i} className={clsx('px-3 py-3', PLANS[i].highlight && 'bg-bubble/30')}>
                            {v === true ? <Check size={18} className="text-leaf" aria-label="Included" /> : v === false ? <X size={18} className="text-ink-3/60" aria-label="Not included" /> : <span>{v}</span>}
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

      <section className="bg-mist">
        <div className="wrap grid gap-8 py-16 lg:grid-cols-[1fr_2fr]">
          <h2 className="text-[clamp(28px,3.4vw,40px)] font-extrabold">Pricing questions</h2>
          <Faq items={[FAQS[3], FAQS[5], FAQS[6], ['Is GST charged?', 'Yes. Plan prices and Meta fees shown here exclude 18% GST, which appears on your invoice with our GSTIN so you can claim input credit.'], ['What happens after the free trial?', 'Your workspace, contacts and flows stay as they are. Pick a plan to keep sending; nothing is deleted for 30 days if you decide to wait.']]} />
        </div>
      </section>

      <section className="bg-forest text-white">
        <div className="wrap flex flex-wrap items-center justify-between gap-8 py-14">
          <h2 className="max-w-xl text-[clamp(28px,3.6vw,44px)] font-extrabold">Try every feature free for {TRIAL_DAYS} days.</h2>
          <CtaButtons />
        </div>
      </section>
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
      <div className="wrap py-16">
        <h2 className="max-w-2xl text-[clamp(28px,3.4vw,40px)] font-extrabold">Estimate your monthly bill</h2>
        <p className="mt-2 max-w-2xl text-ink-2">Meta charges per delivered template message by category. These are Meta’s India rates from October 2026; check Meta’s live rate card before you budget.</p>
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            {lines.map((l) => (
              <div key={l.key} className="grid items-center gap-3 sm:grid-cols-[1fr_140px_110px]">
                <label htmlFor={`v-${l.key}`} className="leading-tight">
                  <span className="block font-semibold">{l.label}</span>
                  <span className="text-sm text-ink-3">{l.help}</span>
                </label>
                <input id={`v-${l.key}`} type="number" min={0} step={100} inputMode="numeric" className="field tabular-nums"
                  value={vol[l.key]} onChange={(e) => setVol({ ...vol, [l.key]: Math.max(0, Number(e.target.value) || 0) })} />
                <span className="text-right text-sm text-ink-3 tabular-nums">{money(l.rate, cur, cur === 'INR' ? 3 : 4)} each</span>
              </div>
            ))}
            <Tabs value={plan} onChange={setPlan} items={[{ value: 'starter', label: 'Starter' }, { value: 'growth', label: 'Growth' }, { value: 'pro', label: 'Pro' }]} />
          </div>
          <div className="self-start rounded-3xl bg-forest p-6 text-white">
            <dl className="space-y-3 text-[15px]">
              {lines.map((l) => (
                <div key={l.key} className="flex justify-between gap-3"><dt className="text-white/70">{l.label}</dt><dd className="tabular-nums">{money(l.rate * l.qty, cur)}</dd></div>
              ))}
              <div className="flex justify-between gap-3 border-t border-white/15 pt-3"><dt className="text-white/70">{p.name} plan ({billing})</dt><dd className="tabular-nums">{money(planMonthly, cur)}</dd></div>
            </dl>
            <div className="mt-5 text-sm text-white/70">Estimated per month, before GST</div>
            <div className="text-[clamp(36px,5vw,52px)] font-extrabold tabular-nums leading-tight">{money(total, cur)}</div>
            <div className="mt-1 text-sm text-white/70">Meta fees {money(meta, cur)} are billed at cost.</div>
          </div>
        </div>
      </div>
    </section>
  )
}
