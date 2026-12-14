// Marketing copy and plan definitions in one place so pricing and features stay consistent across pages.

export type PlanId = 'starter' | 'growth' | 'pro' | 'enterprise'
export type Currency = 'INR' | 'USD'

export interface Plan {
  id: PlanId
  name: string
  blurb: string
  monthly: Record<Currency, number | null>
  yearly: Record<Currency, number | null>
  seats: string
  highlight?: boolean
  includes: string[]
  cta: string
}

export const PLANS: Plan[] = [
  {
    id: 'starter', name: 'Starter', blurb: 'For shops and solo founders starting on the WhatsApp API.',
    monthly: { INR: 1499, USD: 19 }, yearly: { INR: 14990, USD: 190 }, seats: '5 team members',
    includes: ['Official Cloud API number setup', 'Shared team inbox', 'Broadcasts to tagged contacts', 'Bulk messages from Google Sheets', 'Contact CRM with tags and stages', '3 chatbot flows', 'AI agent: 300 replies a month', '1 integration', 'Email support'],
    cta: 'Start free trial',
  },
  {
    id: 'growth', name: 'Growth', blurb: 'For teams selling and supporting customers every day.', highlight: true,
    monthly: { INR: 2999, USD: 49 }, yearly: { INR: 29990, USD: 490 }, seats: '10 team members',
    includes: ['Everything in Starter', 'Unlimited chatbot flows', 'Auto follow-ups and cart recovery', 'WhatsApp Forms', 'Catalog and payment links', 'Instagram DMs in the same inbox', 'AI agent: 2,000 replies a month', 'Any 3 integrations', 'Priority chat support'],
    cta: 'Start free trial',
  },
  {
    id: 'pro', name: 'Pro', blurb: 'For brands running automation at scale across stores and channels.',
    monthly: { INR: 5999, USD: 99 }, yearly: { INR: 59990, USD: 990 }, seats: '25 team members',
    includes: ['Everything in Growth', 'All integrations', 'AI agent: 10,000 replies a month', 'REST API and webhooks', 'Meta Conversions API events', 'Multiple numbers', 'Dedicated onboarding call'],
    cta: 'Start free trial',
  },
  {
    id: 'enterprise', name: 'Enterprise', blurb: 'Custom setup, security review and SLAs for large teams.',
    monthly: { INR: null, USD: null }, yearly: { INR: null, USD: null }, seats: 'Unlimited team members',
    includes: ['Everything in Pro', 'Unlimited AI replies', 'Custom CRM and ERP integration', 'Custom development', 'Uptime SLA', 'Named account manager'],
    cta: 'Talk to sales',
  },
]

export const TRIAL_DAYS = 14

/** Meta per-message rates for India from 1 Oct 2026 (ex-GST). Check Meta's live rate card before publishing. */
export const META_RATES: Record<Currency, { marketing: number; utility: number; authentication: number }> = {
  INR: { marketing: 0.8631, utility: 0.115, authentication: 0.115 },
  USD: { marketing: 0.0107, utility: 0.0014, authentication: 0.0014 },
}

export const COMPARE_ROWS: { group: string; rows: [string, (boolean | string)[]][] }[] = [
  { group: 'Messaging', rows: [
    ['Official WhatsApp Cloud API', [true, true, true, true]],
    ['Keep your existing WhatsApp Business app number', [true, true, true, true]],
    ['Shared team inbox', [true, true, true, true]],
    ['Broadcasts and scheduling', [true, true, true, true]],
    ['Bulk messages from Google Sheets', [true, true, true, true]],
    ['Instagram DMs in the same inbox', [false, true, true, true]],
    ['Multiple WhatsApp numbers', [false, false, true, true]],
  ] },
  { group: 'Automation', rows: [
    ['Chatbot flows', ['3', 'Unlimited', 'Unlimited', 'Unlimited']],
    ['Auto follow-ups and cart recovery', [false, true, true, true]],
    ['WhatsApp Forms', [false, true, true, true]],
    ['AI replies a month (OpenAI)', ['300', '2,000', '10,000', 'Unlimited']],
    ['AI reply drafts, rewrite and translate', [true, true, true, true]],
  ] },
  { group: 'Sales and commerce', rows: [
    ['Contact CRM, tags and stages', [true, true, true, true]],
    ['Catalog, cart and payment links', [false, true, true, true]],
    ['Meta Conversions API', [false, false, true, true]],
  ] },
  { group: 'Integrations and developers', rows: [
    ['Shopify, WooCommerce, Zoho, IndiaMART and more', ['Any 1', 'Any 3', 'All', 'All + custom']],
    ['REST API and webhooks', [false, false, true, true]],
    ['Custom development', [false, false, false, true]],
  ] },
  { group: 'Team and support', rows: [
    ['Team members', ['5', '10', '25', 'Unlimited']],
    ['Support', ['Email', 'Priority chat', 'Priority chat + onboarding call', 'Account manager + SLA']],
  ] },
]

export interface Module { key: string; name: string; line: string; points: string[] }
export const MODULES: Module[] = [
  { key: 'inbox', name: 'Team inbox', line: 'Every chat from WhatsApp and Instagram in one place, shared by your whole team.',
    points: ['Assign chats or auto-route them round-robin', 'Private notes and quick replies with / shortcuts', 'See the 24-hour reply window on every chat'] },
  { key: 'broadcasts', name: 'Broadcasts', line: 'Send approved templates to thousands of opted-in contacts and track every tick.',
    points: ['Target by tag, stage or a Google Sheet', 'Schedule for later and retry failed sends', 'Sent, delivered, read and replied counts live'] },
  { key: 'chatbots', name: 'Chatbot builder', line: 'Drag-and-drop flows with buttons, questions and handoff to a person.',
    points: ['Start on a keyword, an ad click or a button', 'Save answers to contact fields', 'Hand off to an agent when the bot is unsure'] },
  { key: 'crm', name: 'CRM', line: 'Contacts, tags and deal stages built around the conversation.',
    points: ['Import from CSV or Google Sheets', 'Move leads from New to Won', 'Opt-in status tracked for every contact'] },
  { key: 'forms', name: 'WhatsApp Forms', line: 'Collect bookings and enquiries inside the chat, no website needed.',
    points: ['Text, date, dropdown and number fields', 'Answers saved to the contact and to Sheets', 'Trigger follow-ups when a form is submitted'] },
  { key: 'commerce', name: 'Catalog and payments', line: 'Share products, take orders and collect payment in the chat.',
    points: ['Sync products from Shopify or WooCommerce', 'Send Razorpay payment links', 'Order updates and COD confirmation'] },
  { key: 'automations', name: 'Auto follow-ups', line: 'Messages that go out on their own at the right moment.',
    points: ['Abandoned cart and unpaid order reminders', 'Welcome and away messages', 'Send when a Sheet row or form arrives'] },
  { key: 'analytics', name: 'Analytics', line: 'See which campaigns, flows and agents bring in revenue.',
    points: ['Campaign read and reply rates', 'First response time per agent', 'Meta spend by message category'] },
]

export const INDUSTRIES: { key: string; name: string; uses: string[]; sample: { from: 'biz' | 'cust'; text: string }[] }[] = [
  { key: 'd2c', name: 'D2C and e-commerce', uses: ['COD order confirmation before dispatch', 'Abandoned cart recovery', 'Shipping and delivery updates'],
    sample: [{ from: 'biz', text: 'Hi Meena, please confirm your COD order of ₹3,299. Reply YES to ship today.' }, { from: 'cust', text: 'YES' }] },
  { key: 'realestate', name: 'Real estate', uses: ['Instant replies to property ad leads', 'Site visit booking', 'Brochure and price list on request'],
    sample: [{ from: 'cust', text: 'Is the 2BHK in Benz Circle still available?' }, { from: 'biz', text: 'Yes! Pick a site visit slot: Sat 11 am or Sun 4 pm.' }] },
  { key: 'education', name: 'Coaching and education', uses: ['Admission enquiries answered 24/7', 'Fee reminders with payment links', 'Class and exam schedules'],
    sample: [{ from: 'biz', text: 'Reminder: Term 2 fee of ₹12,500 is due on 10 Dec. Pay here.' }, { from: 'cust', text: 'Paid, thank you' }] },
  { key: 'clinics', name: 'Clinics and healthcare', uses: ['Appointment booking and reminders', 'Reports shared securely', 'Follow-up visit nudges'],
    sample: [{ from: 'biz', text: 'Your appointment with Dr. Rao is tomorrow at 5:30 pm. Reply 1 to confirm.' }, { from: 'cust', text: '1' }] },
  { key: 'retail', name: 'Retail and jewellery', uses: ['Festive offers to past buyers', 'Store visit booking', 'Gold rate updates on request'],
    sample: [{ from: 'cust', text: 'RATE' }, { from: 'biz', text: "Today's 22K gold rate: per gram price is on the card below." }] },
  { key: 'restaurants', name: 'Restaurants and cloud kitchens', uses: ['Menu and direct orders without aggregator fees', 'Table reservations', 'Feedback after delivery'],
    sample: [{ from: 'cust', text: 'Table for 4 tonight at 8?' }, { from: 'biz', text: 'Booked! Table 12 at 8 pm, see you soon.' }] },
]

export const FAQS: [string, string][] = [
  ['What is the WhatsApp Business API?', 'It is the official way for businesses to message customers on WhatsApp at scale. Unlike the WhatsApp Business app, it supports many agents on one number, automation, broadcasts to opted-in contacts and integrations. ConvoWins connects to it through Meta’s Cloud API.'],
  ['Can I keep my current WhatsApp number?', 'Yes. With Coexistence you can connect the number you already use in the WhatsApp Business app and keep using the app on your phone while ConvoWins handles automation and the team inbox. You can also register a fresh number.'],
  ['How long does setup take?', 'Most businesses connect their number in under 30 minutes using Meta’s signup window inside ConvoWins. Display name approval and your first templates are usually reviewed by Meta within a day.'],
  ['What do messages cost?', 'Your ConvoWins plan covers the software. Meta charges a separate fee per delivered template message depending on its category: marketing, utility or authentication. Free-form replies to customers are free for the first 1,000 each month per number. We pass Meta’s fees through at cost with no markup, so you see exactly what Meta charges.'],
  ['Do I need a website or a GST number?', 'No website is required. You need a Facebook Business portfolio and a phone number that can receive an OTP. Business verification with Meta, which can use your GST or other registration documents, unlocks higher messaging limits.'],
  ['Is there a limit on how many messages I can send?', 'Meta sets daily limits on how many unique customers you can start conversations with, starting at 250 a day and rising to 2K, 10K, 100K and unlimited as you verify your business and keep message quality high. Replies to customers who message you have no limit.'],
  ['Can I cancel anytime?', 'Monthly plans can be cancelled anytime and stop at the end of the billing month. Yearly plans are refundable within 14 days of purchase.'],
  ['Do you help with setup?', 'Yes. Every plan includes a guided setup. Growth and above include a call with our team to build your first chatbot flow and broadcast.'],
]

export const INTEGRATIONS: { name: string; category: string; text: string }[] = [
  { name: 'Shopify', category: 'E-commerce', text: 'Order, shipping and cart recovery messages.' },
  { name: 'WooCommerce', category: 'E-commerce', text: 'Order updates for WordPress stores.' },
  { name: 'Razorpay', category: 'Payments', text: 'Payment links inside the chat.' },
  { name: 'Google Sheets', category: 'Productivity', text: 'Send from rows, save answers to rows.' },
  { name: 'Zoho CRM', category: 'CRM', text: 'Sync contacts, leads and stages.' },
  { name: 'HubSpot', category: 'CRM', text: 'Sync contacts and stages.' },
  { name: 'IndiaMART', category: 'Marketplaces', text: 'Reply to buyer enquiries in seconds.' },
  { name: 'TradeIndia', category: 'Marketplaces', text: 'Import leads with source tags.' },
  { name: 'Justdial', category: 'Marketplaces', text: 'Route Justdial leads to the inbox.' },
  { name: 'Zapier', category: 'Automation', text: 'Connect thousands of apps.' },
  { name: 'Pabbly Connect', category: 'Automation', text: 'Low-cost app workflows.' },
  { name: 'Make', category: 'Automation', text: 'Use the ConvoWins API and webhooks.' },
  { name: 'Meta Conversions API', category: 'Ads', text: 'Send purchases and leads back to Meta.' },
  { name: 'Instagram', category: 'Channels', text: 'DMs in the same inbox.' },
  { name: 'Salesforce', category: 'CRM', text: 'Custom sync on Enterprise.' },
  { name: 'Webhooks', category: 'Developers', text: 'Real-time events to your server.' },
]
