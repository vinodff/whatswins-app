// Business and policy pages. Payment gateways (Razorpay, PayU) review these, so their wording and URLs
// (/about, /contact, /privacy, /terms, /refunds, /delivery) match what was approved on convowins.live.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../../components/marketing/kit'
import { CONTACT } from '../../lib/launch'

const Email = () => <p className="mt-12 border-t border-black/15 pt-6 text-[17px]">Email <a href={`mailto:${CONTACT.email}`} className="font-semibold underline underline-offset-4">{CONTACT.email}</a>.</p>

function PolicyPage({ title, sections, children }: { title: string; sections: [string, ReactNode][]; children?: ReactNode }) {
  return (
    <article className="wrap max-w-3xl pb-20 pt-14 md:pt-20">
      <h1 className="mk-display text-[clamp(48px,6.6vw,100px)]">{title}</h1>
      {sections.map(([h, body]) => (
        <section key={h} className="mt-10">
          <h2 className="text-[26px] font-[800] uppercase leading-none [font-stretch:70%]">{h}</h2>
          <div className="mt-3 text-[17px] leading-relaxed text-grey">{body}</div>
        </section>
      ))}
      <Email />
      {children}
    </article>
  )
}

export function About() {
  usePageTitle('About ConvoWins')
  return (
    <PolicyPage title="About ConvoWins" sections={[
      ['Who we are', 'ConvoWins is an independent software business based in India. It helps businesses manage customer conversations through the official WhatsApp Business Platform.'],
      ['What a plan includes', 'Depending on the plan, businesses can use a shared team inbox, chatbots, customer contact records, and consent-based messaging. Paid plans cover access to the ConvoWins software for the period purchased.'],
      ['Payments', 'ConvoWins plan payments cover access to the software. Businesses that use our payment-link integration connect their own Razorpay account to collect payment for their own sales.'],
    ]} />
  )
}

export function Contact() {
  usePageTitle('Contact ConvoWins')
  return (
    <PolicyPage title="Contact ConvoWins" sections={[
      ['Customer support', 'Contact us for help with your plan, a payment, a refund, access to your workspace, or a privacy request. Include your account email and order or payment reference if your request is about a payment.'],
      ['Business', <>ConvoWins is based in India.</>],
    ]}>
      <p className="mt-3 text-[17px]">Phone <a href={`tel:${CONTACT.phone.replace(/\s/g, '')}`} className="font-semibold underline underline-offset-4">{CONTACT.phone}</a>.</p>
    </PolicyPage>
  )
}

export function Privacy() {
  usePageTitle('Privacy policy')
  return (
    <PolicyPage title="Privacy policy" sections={[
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
      ['Using ConvoWins', 'Use ConvoWins for lawful business communication. Obtain the permissions required to contact recipients and honour requests to stop messages. Spam, unsolicited messaging, purchased contact lists and abuse are prohibited. Follow the WhatsApp Business and Commerce policies when using WhatsApp features.'],
      ['Plans and payments', 'Plan prices and billing periods are published on the pricing page. Before you pay, checkout displays the total in Indian rupees, including any applicable taxes. Each payment buys one selected term. You can renew by purchasing another term. Meta messaging charges are separate from the ConvoWins plan.'],
      ['Digital access', 'Plan access is provided digitally in your ConvoWins workspace after successful payment is verified. WhatsApp features depend on the status of your connected Meta business account.'],
      ['Refunds and questions', <>See our <Link to="/refunds" className="font-semibold text-black underline underline-offset-4">refund and cancellation policy</Link> for eligibility and how to request a refund. Contact support for questions about payment or plan access.</>],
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
  usePageTitle('Digital delivery policy')
  return (
    <PolicyPage title="Digital delivery policy" sections={[
      ['How access is delivered', 'ConvoWins is delivered online. Sign in with the account used to pay and open your workspace. Your paid plan becomes available after the payment is confirmed. There is no physical shipment or delivery fee.'],
      ['If access is delayed', 'If your bank confirms the charge and your plan does not update, contact support with your workspace email and payment reference so we can reconcile the payment.'],
    ]} />
  )
}
