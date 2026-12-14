import clsx from 'clsx'
import { Check, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { INDUSTRIES, INTEGRATIONS, MODULES } from '../../content'
import { supabase } from '../../lib/supabase'
import { ModulePreview } from '../../components/marketing/ModulePreview'
import { Button } from '../../components/ui'
import { FinalBand, PageHero, Reveal } from '../../components/marketing/kit'

const Hero = ({ label, title, sub }: { label: string; title: string; sub: string }) => <PageHero label={label} title={title} sub={sub} />

/** Black dot with a lime tick, used for feature lists. */
const Tick = () => <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-black text-lime"><Check size={14} strokeWidth={3.5} /></span>
const H2 = 'text-[clamp(40px,4.8vw,76px)] font-[820] uppercase leading-[.86] [font-stretch:62%]'

export function Features() {
  return (
    <>
      <Hero label="Product" title="Everything to sell on WhatsApp" sub="Eight modules that share one contact list, one inbox and one set of approved templates." />
      {MODULES.map((m, i) => (
        <section key={m.key} id={m.key} className={clsx('scroll-mt-20', i % 2 ? '' : 'bg-white')}>
          <div className="wrap grid items-center gap-10 py-20 md:grid-cols-2 md:gap-16">
            <Reveal className={clsx(i % 2 && 'md:order-2')}>
              <p className="mk-label text-grey-2">{i + 1} of {MODULES.length}</p>
              <h2 className={clsx(H2, 'mt-4')}>{m.name}</h2>
              <p className="mk-lead mt-5">{m.line}</p>
              <ul className="mt-7 space-y-3 text-[17px]">{m.points.map((p) => <li key={p} className="flex gap-3"><Tick />{p}</li>)}</ul>
            </Reveal>
            <Reveal delay={120} className={clsx('rounded-[30px] p-6 md:p-8', i % 2 ? 'bg-white' : 'bg-paper')}><ModulePreview k={m.key} /></Reveal>
          </div>
        </section>
      ))}
      <FinalBand />
    </>
  )
}

export function Solutions() {
  return (
    <>
      <Hero label="Solutions" title="Playbooks for your business" sub="Start from flows and templates other businesses like yours already use, then make them your own." />
      <div className="wrap divide-y divide-black/15 pb-10">
        {INDUSTRIES.map((ind) => (
          <section key={ind.key} id={ind.key} className="grid scroll-mt-20 items-center gap-8 py-16 md:grid-cols-2 md:gap-16">
            <div>
              <h2 className={H2}>{ind.name}</h2>
              <ul className="mt-6 space-y-3 text-[18px]">{ind.uses.map((u) => <li key={u} className="flex gap-3"><Tick />{u}</li>)}</ul>
            </div>
            <div className="chat-wall flex flex-col gap-2 rounded-[30px] p-6 md:p-8">
              {ind.sample.map((s, n) => (
                <div key={n} className={clsx('max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm', s.from === 'biz' ? 'self-end rounded-tr-sm bg-bubble' : 'self-start rounded-tl-sm bg-white')}>{s.text}</div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <FinalBand />
    </>
  )
}

export function Integrations() {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')
  const cats = ['All', ...new Set(INTEGRATIONS.map((i) => i.category))]
  const list = useMemo(() => INTEGRATIONS.filter((i) => (cat === 'All' || i.category === cat) && (i.name + i.text).toLowerCase().includes(q.toLowerCase())), [q, cat])
  return (
    <>
      <Hero label="Integrations" title="Plug in the tools you use" sub="Orders, leads and payments flow into WhatsApp automatically. Anything else connects through Zapier, Pabbly, Make or our API." />
      <div className="wrap py-12">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative w-full max-w-xs">
            <span className="sr-only">Search integrations</span>
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-grey-2" />
            <input className="field pl-9" placeholder="Search integrations" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={clsx('rounded-full border px-3.5 py-1.5 text-[15px] font-medium', cat === c ? 'border-black bg-black text-white' : 'border-black/20 hover:border-black')}>{c}</button>)}
          </div>
        </div>
        <div className="mt-8 grid gap-x-8 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((i) => (
            <div key={i.name} className="flex items-start gap-4 border-b border-black/10 py-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-lime text-[22px] font-[820] [font-stretch:66%]">{i.name[0]}</span>
              <div>
                <div className="flex flex-wrap items-baseline gap-2"><h2 className="text-lg font-bold">{i.name}</h2><span className="text-sm text-grey-2">{i.category}</span></div>
                <p className="text-grey">{i.text}</p>
              </div>
            </div>
          ))}
          {!list.length && <p className="py-10 text-grey">No integration matches “{q}”. Ask us about a custom one on the demo call.</p>}
        </div>
      </div>
      <FinalBand />
    </>
  )
}

const endpoints: [string, string, string][] = [
  ['POST', '/v1/messages', 'Send a text, media, interactive or template message'],
  ['GET', '/v1/messages/{id}', 'Get a message and its delivery status'],
  ['GET', '/v1/templates', 'List templates and their approval status'],
  ['POST', '/v1/templates', 'Create a template and submit it to Meta'],
  ['GET', '/v1/contacts', 'List contacts with tag and stage filters'],
  ['POST', '/v1/contacts', 'Create or update a contact by phone number'],
  ['POST', '/v1/campaigns', 'Create and schedule a broadcast'],
  ['POST', '/v1/otp/send', 'Send a one-time password with an authentication template'],
  ['POST', '/v1/otp/verify', 'Check a one-time password (5 tries, expires in 10 minutes)'],
]
const events: [string, string][] = [
  ['message.received', 'A customer sent you a message'],
  ['message.status', 'A message you sent was sent, delivered, read or failed'],
  ['contact.created', 'A new contact was added'],
  ['form.submitted', 'A customer submitted a WhatsApp Form'],
  ['order.created', 'An order was placed from the catalog'],
  ['template.status', 'Meta approved or rejected a template'],
  ['contact.updated', 'A contact’s name, stage, tags or opt-in changed'],
  ['order.updated', 'An order was paid, shipped, delivered or cancelled'],
]

export function Developers() {
  return (
    <>
      <Hero label="Developers" title="The ConvoWins API" sub="A REST API over the WhatsApp Cloud API with one key per workspace, signed webhooks and clear error codes." />
      <div className="wrap grid gap-12 py-14 lg:grid-cols-[1fr_1fr]">
        <section>
          <h2 className="text-[34px] font-[820] uppercase leading-none [font-stretch:66%]">Authentication</h2>
          <p className="mt-2 text-grey">Create a key in Settings, then Developers. Send it as a bearer token. Keys are scoped and can be revoked any time. The limit is 600 requests a minute per key.</p>
          <pre tabIndex={0} className="mt-4 overflow-x-auto rounded-[22px] bg-black p-5 text-[13.5px] text-white/90"><code>Authorization: Bearer ww_live_8f2c...</code></pre>
          <h2 className="mt-12 text-[34px] font-[820] uppercase leading-none [font-stretch:66%]">Endpoints</h2>
          <table className="mt-4 w-full text-left text-[15px]">
            <tbody>
              {endpoints.map(([m, p, d]) => (
                <tr key={p + m} className="border-b border-black/10 align-top">
                  <td className="py-3 pr-3"><span className={clsx('rounded-md px-2 py-0.5 text-[13px] font-bold', m === 'GET' ? 'bg-tick-soft text-[#1d5fae]' : 'bg-bubble text-forest')}>{m}</span></td>
                  <td className="py-3 pr-3 font-semibold"><code className="break-all">{p}</code></td>
                  <td className="py-3 text-grey">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2 className="text-[34px] font-[820] uppercase leading-none [font-stretch:66%]">Send a template</h2>
          <pre tabIndex={0} className="mt-4 overflow-x-auto rounded-[22px] bg-black p-5 text-[13.5px] leading-relaxed text-white/90"><code>{`const res = await fetch('https://api.convowins.live/v1/messages', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + process.env.CONVOWINS_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    to: '+919000011203',
    template: 'order_confirmation',
    language: 'en',
    variables: ['Sowmya', '#1046', '7,899'],
  }),
})
const { id, status } = await res.json() // status: "queued"`}</code></pre>
          <h2 id="webhooks" className="mt-12 scroll-mt-20 text-[34px] font-[820] uppercase leading-none [font-stretch:66%]">Webhooks</h2>
          <p className="mt-2 text-grey">Add an HTTPS endpoint and choose events. Each request carries an <code>X-ConvoWins-Signature</code> header: an HMAC-SHA256 of the raw body with your signing secret. Failed deliveries retry with backoff for 24 hours.</p>
          <ul className="mt-4 divide-y divide-line border-y border-black/10">
            {events.map(([e, d]) => <li key={e} className="flex flex-wrap justify-between gap-2 py-3"><code className="font-semibold">{e}</code><span className="text-grey">{d}</span></li>)}
          </ul>
        </section>
      </div>
      <p className="wrap pb-14 text-sm text-grey-2">The API is included in the Pro plan. Each workspace’s exact base URL is shown under API and webhooks in the dashboard.</p>
    </>
  )
}

export function BookDemo() {
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true); setErr('')
    try {
      if (supabase) {
        const { error } = await supabase.from('demo_requests').insert(data as never)
        if (error) throw error
      }
      setDone(true)
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Could not send the request. Check your connection and try again.')
    } finally { setBusy(false) }
  }
  return (
    <section>
      <div className="wrap grid gap-12 pb-20 pt-14 md:pt-20 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <p className="mk-label mb-5">Book a demo</p>
          <h1 className="mk-display text-[clamp(52px,6.6vw,108px)]">See it with your own business</h1>
          <p className="mk-lead mt-6">A 30-minute call with our team. We’ll show the inbox, build a sample flow for your business and answer questions about Meta approval and costs.</p>
          <ul className="mt-6 space-y-3">
            {['Help choosing a plan and estimating Meta fees', 'Moving from another provider without losing your number', 'A setup plan for your first week'].map((t) => <li key={t} className="flex gap-3 text-[17px]"><Tick />{t}</li>)}
          </ul>
        </div>
        <div className="self-start rounded-[30px] bg-white p-6 md:p-9">
          {done ? (
            <div className="grid place-items-center gap-3 py-10 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-full bg-bubble text-forest"><Check size={28} /></div>
              <h2 className="text-[34px] font-[820] uppercase leading-none [font-stretch:66%]">Request received</h2>
              <p className="max-w-sm text-grey">We’ll message you on WhatsApp within one working day to pick a time.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-1"><span className="label">Your name</span><input name="name" required className="field" autoComplete="name" /></label>
              <label><span className="label">Work email</span><input name="email" type="email" required className="field" autoComplete="email" /></label>
              <label><span className="label">WhatsApp number</span><input name="phone" type="tel" required className="field" placeholder="+91" autoComplete="tel" /></label>
              <label><span className="label">Business name</span><input name="company" required className="field" autoComplete="organization" /></label>
              <label className="sm:col-span-2"><span className="label">Business type</span>
                <select name="business_type" className="field">{INDUSTRIES.map((i) => <option key={i.key}>{i.name}</option>)}<option>Other</option></select>
              </label>
              <label className="sm:col-span-2"><span className="label">What would you like to see?</span><textarea name="message" rows={3} className="field" placeholder="For example: COD confirmation for my Shopify store" /></label>
              {err && <p className="text-rose sm:col-span-2">{err}</p>}
              <Button disabled={busy} size="lg" className="sm:col-span-2">{busy ? 'Sending…' : 'Request demo'}</Button>
            </form>
          )}
        </div>
      </div>
    </section>
  )
}

export function Legal({ kind }: { kind: 'privacy' | 'terms' }) {
  const privacy = [
    ['What we collect', 'Account details you give us (name, email, phone, business name), the contacts and messages you store in ConvoWins, and basic usage data to keep the service running.'],
    ['How we use it', 'Only to provide the service: sending and receiving WhatsApp messages through Meta’s Cloud API, running your automations, billing and support. We do not sell data or use your customers’ messages for advertising.'],
    ['Where it is stored', 'In our database provider’s data centre with encryption at rest and in transit. Access tokens for your WhatsApp account are kept in an encrypted vault.'],
    ['Your choices', 'You can export or delete your contacts and messages at any time from Settings. Deleting your workspace removes its data within 30 days.'],
  ]
  const terms = [
    ['Using ConvoWins', 'You must follow WhatsApp’s Business and Commerce policies, message only people who have opted in, and honour opt-out requests.'],
    ['Plans and billing', 'Plans are billed monthly or yearly in advance. Meta’s message fees are charged separately at cost. Prices exclude GST.'],
    ['Cancellation', 'Monthly plans can be cancelled anytime. Yearly plans are refundable within 14 days of purchase.'],
    ['Availability', 'We aim for high availability but depend on Meta’s Cloud API. Planned maintenance is announced in advance.'],
  ]
  return (
    <div className="wrap max-w-3xl py-14">
      <h1 className="mk-display text-[clamp(52px,7vw,104px)]">{kind === 'privacy' ? 'Privacy policy' : 'Terms of service'}</h1>
      <p className="mt-3 rounded-xl bg-[#fdf1d6] px-4 py-3 text-[15px] text-[#8a5a00]">Draft for review by a lawyer before launch.</p>
      {(kind === 'privacy' ? privacy : terms).map(([h, p]) => (
        <section key={h} className="mt-10"><h2 className="text-[26px] font-[800] uppercase leading-none [font-stretch:70%]">{h}</h2><p className="mt-2 text-grey">{p}</p></section>
      ))}
    </div>
  )
}

