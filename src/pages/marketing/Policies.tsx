// Business and policy pages. Payment gateways (Razorpay, PayU) review these, so their URLs
// (/about, /contact, /services, /privacy, /terms, /refunds, /delivery) stay stable and every page names the
// legal owner, address and contact details exactly as registered with the gateway (LEGAL in lib/launch).
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../../components/marketing/kit'
import { PLANS } from '../../content'
import { CHECKOUT_NOTE, CHECKOUT_OPEN, CONTACT, LEGAL, PRELAUNCH, TRIAL_NOTE } from '../../lib/launch'

const A = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="font-semibold text-black underline underline-offset-4">{children}</Link>
const tel = CONTACT.phone.replace(/\s/g, '')
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

/** Legal owner, address and contact details, shown at the end of every business and policy page. */
export function BusinessDetails({ heading = 'Business details' }: { heading?: string }) {
  const rows: [string, ReactNode][] = [
    ['Legal name', LEGAL.name],
    ['Business name', LEGAL.brand],
    ['Address', LEGAL.address],
    ['Email', <a href={`mailto:${CONTACT.email}`} className="font-semibold text-black underline underline-offset-4">{CONTACT.email}</a>],
    ['Phone', <a href={`tel:${tel}`} className="font-semibold text-black underline underline-offset-4">{CONTACT.phone}</a>],
  ]
  return (
    <section className="mt-12 border-t border-black/15 pt-6" aria-labelledby="biz-details">
      <h2 id="biz-details" className="text-[26px] font-[800] uppercase leading-none [font-stretch:70%]">{heading}</h2>
      <dl className="mt-4 space-y-3 text-[17px]">
        {rows.map(([k, v]) => (
          <div key={k} className="sm:grid sm:grid-cols-[150px_1fr] sm:gap-x-6">
            <dt className="font-semibold text-black">{k}</dt>
            <dd className="text-grey">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function PolicyPage({ title, sections, children }: { title: string; sections: [string, ReactNode][]; children?: ReactNode }) {
  return (
    <article className="wrap max-w-3xl pb-20 pt-14 md:pt-20">
      <h1 className="mk-display text-[clamp(48px,6.6vw,100px)]">{title}</h1>
      <p className="mt-4 text-[15px] text-grey">Last updated {LEGAL.updated}</p>
      {sections.map(([h, body]) => (
        <section key={h} className="mt-10">
          <h2 className="text-[26px] font-[800] uppercase leading-none [font-stretch:70%]">{h}</h2>
          <div className="mt-3 text-[17px] leading-relaxed text-grey">{body}</div>
        </section>
      ))}
      {children}
      <BusinessDetails />
    </article>
  )
}

const OWNER = `ConvoWins is owned and operated by ${LEGAL.name}, based in Andhra Pradesh, India.`

export function About() {
  usePageTitle('About ConvoWins')
  return (
    <PolicyPage title="About ConvoWins" sections={[
      ['Who we are', `${OWNER} ConvoWins is software that helps businesses manage customer conversations through the official WhatsApp Business Platform.`],
      ['What we sell', <>We sell subscriptions to the ConvoWins software, billed monthly or yearly. Depending on the plan, businesses can use a shared team inbox, chatbots, customer contact records, and consent-based messaging. See <A to="/services">products and services</A> for every plan, its price and what it includes.</>],
      ['Payments', 'ConvoWins plan payments cover access to the software. Businesses that use our payment-link integration connect their own Razorpay account to collect payment for their own sales.'],
    ]} />
  )
}

export function Services() {
  usePageTitle('Products and services')
  return (
    <PolicyPage title="Products and services" sections={[
      ['What ConvoWins offers', <>ConvoWins is online software (software as a service) for businesses that sell and support customers on WhatsApp. Customers buy a subscription plan, billed monthly or yearly, and use the software in their ConvoWins workspace in a web browser. There are no physical goods. {PRELAUNCH ? CHECKOUT_NOTE : !CHECKOUT_OPEN && TRIAL_NOTE}</>],
      ['Prices', 'All prices are in Indian rupees (₹). Plan prices are the full amounts charged; no GST is added. Meta, the owner of WhatsApp, charges its per-message fees separately from the ConvoWins plan.'],
    ]}>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {PLANS.map((p) => (
          <section key={p.id} className="rounded-[22px] border border-black/15 bg-white p-6">
            <h2 className="text-[30px] font-[820] uppercase leading-none [font-stretch:62%]">{p.name} plan</h2>
            <p className="mt-2 text-[15px] text-grey">{p.blurb}</p>
            <p className="mt-4 text-[17px] font-semibold text-black">
              {p.monthly.INR != null && p.yearly.INR != null
                ? <>{inr(p.monthly.INR)} a month, or {inr(p.yearly.INR)} a year</>
                : 'Price on request, quoted in writing before purchase'}
            </p>
            <p className="mt-1 text-[15px] text-grey">{p.seats}</p>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-[15px] text-grey">
              {p.includes.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </section>
        ))}
      </div>
      <section className="mt-10">
        <h2 className="text-[26px] font-[800] uppercase leading-none [font-stretch:70%]">Delivery, renewal and refunds</h2>
        <div className="mt-3 text-[17px] leading-relaxed text-grey">
          Access is delivered online in your ConvoWins workspace once payment is confirmed. Each payment buys one monthly or yearly term, and you renew by buying another term. Read the <A to="/delivery">shipping and delivery policy</A>, the <A to="/refunds">refund and cancellation policy</A> and the <A to="/terms">terms of service</A> before you buy. Compare plans feature by feature on the <A to="/pricing">pricing page</A>.
        </div>
      </section>
    </PolicyPage>
  )
}

export function Contact() {
  usePageTitle('Contact ConvoWins')
  return (
    <PolicyPage title="Contact ConvoWins" sections={[
      ['Customer support', <>Email <a href={`mailto:${CONTACT.email}`} className="font-semibold text-black underline underline-offset-4">{CONTACT.email}</a> or call <a href={`tel:${tel}`} className="font-semibold text-black underline underline-offset-4">{CONTACT.phone}</a> for help with your plan, a payment, a refund, access to your workspace, or a privacy request. Include your account email and order or payment reference if your request is about a payment.</>],
      ['Who you are contacting', OWNER],
    ]} />
  )
}

export function Privacy() {
  usePageTitle('Privacy policy')
  return (
    <PolicyPage title="Privacy policy" sections={[
      ['Who we are', `${OWNER} This policy explains how ConvoWins handles information when you use the website and the ConvoWins software.`],
      ['Information we handle', 'We use the name, email, phone number and business name you provide when using a live workspace. The service processes business contacts and messages, and records payment references and plan status. The sample workspace stores its changes in your browser.'],
      ['How we use information', 'We use this information to provide the service, run the automations and integrations you enable, operate billing, prevent misuse and respond to support requests. When an AI feature is enabled, relevant conversation and knowledge content is processed by the configured AI provider to generate a response.'],
      ['Service providers and payments', 'Connected messages are handled through Meta. When you buy a ConvoWins plan, our payment provider processes the payment instrument details through its checkout. ConvoWins keeps payment references, amounts and status to verify payments and handle billing support. ConvoWins does not store complete card details, CVV, or bank authentication credentials. Businesses using the Razorpay payment-link integration use their own Razorpay account for their sales.'],
      ['Your choices', 'You can export and manage workspace contacts from the dashboard. Contact us to request access, correction or deletion of account information. We may retain payment records as needed for accounting, legal obligations and resolving disputes.'],
    ]} />
  )
}

export function Terms() {
  usePageTitle('Terms of service')
  return (
    <PolicyPage title="Terms of service" sections={[
      ['About these terms', `${OWNER} These terms apply when you use the ConvoWins website or buy and use a ConvoWins plan.`],
      ['Using ConvoWins', 'Use ConvoWins for lawful business communication. Obtain the permissions required to contact recipients and honour requests to stop messages. Spam, unsolicited messaging, purchased contact lists and abuse are prohibited. Follow the WhatsApp Business and Commerce policies when using WhatsApp features.'],
      ['Plans and payments', <>Plans, prices and billing periods are listed on the <A to="/services">products and services</A> page. Before you pay, checkout displays the total in Indian rupees. Each payment buys one selected term. You can renew by purchasing another term. Meta messaging charges are separate from the ConvoWins plan.</>],
      ['Digital access', 'Plan access is provided digitally in your ConvoWins workspace after successful payment is verified. WhatsApp features depend on the status of your connected Meta business account.'],
      ['Refunds and questions', <>See our <A to="/refunds">refund and cancellation policy</A> for eligibility and how to request a refund. Contact support for questions about payment or plan access.</>],
    ]} />
  )
}

export function Refunds() {
  usePageTitle('Refund and cancellation policy')
  return (
    <PolicyPage title="Refund and cancellation policy" sections={[
      ['Monthly plans', 'You can stop renewing at any time. The current paid term continues until its expiry date. Monthly plan charges are generally non-refundable for unused time. You may contact us about a duplicate charge, a charge in error or an issue accessing the paid service.'],
      ['Yearly plans', 'You may request a refund within 14 calendar days of your yearly plan purchase. Email support with the account email and the order or payment reference. Your request date is the date we receive your email.'],
      ['Refund timing', 'We confirm eligibility by email and initiate approved refunds to the original payment method. Standard refunds typically reach that payment method in 5–7 working days after initiation. Your bank or payment provider may take longer.'],
      ['Other payments', 'This policy covers payments for ConvoWins plans. For a payment made to another business using its own payment link, contact the seller for help. Your statutory rights continue to apply.'],
    ]} />
  )
}

export function Delivery() {
  usePageTitle('Shipping and delivery policy')
  return (
    <PolicyPage title="Shipping and delivery policy" sections={[
      ['No physical shipping', 'ConvoWins sells online software only. Nothing is shipped, and there is no shipping or delivery fee.'],
      ['How access is delivered', 'Sign in with the account used to pay and open your workspace. Your paid plan becomes available after the payment is confirmed.'],
      ['If access is delayed', 'If your bank confirms the charge and your plan does not update, contact support with your workspace email and payment reference so we can reconcile the payment.'],
    ]} />
  )
}
