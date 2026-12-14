import type {
  Automation, Campaign, Contact, Conversation, Flow, Integration, Message, Order, Organization, Product,
  QuickReply, TableMap, TeamMember, Template, WaAccount, WaForm, ApiKey, WebhookEndpoint, FormResponse, Appointment, Followup, Digest,
} from './types'

// Sample workspace used when Supabase is not configured. Every name and number here is invented.

const now = Date.now()
const ago = (min: number) => new Date(now - min * 60_000).toISOString()
const ahead = (min: number) => new Date(now + min * 60_000).toISOString()

export const demoOrg: Organization = {
  id: 'org_demo',
  name: 'Chandni Sarees',
  plan: 'trial',
  trial_ends_at: ahead(60 * 24 * 12),
  seats: 5,
  business_hours: { start: '10:00', end: '20:00', days: [1, 2, 3, 4, 5, 6], timezone: 'Asia/Kolkata' },
  settings: { away_message: 'Thanks for writing! Our team is back at 10 am and will reply first thing.', ai_enabled: false, ai_instructions: 'Be friendly and brief. Answer in the customer’s language.', round_robin: true },
}

const people: [string, string, string[], Contact['stage'], string, number | null][] = [
  ['Lakshmi Prasanna', '+91 90000 11201', ['VIP', 'Silk buyer'], 'won', 'Instagram ad', 18500],
  ['Ravi Teja', '+91 90000 11202', ['Lead'], 'qualified', 'Click-to-WhatsApp ad', 7200],
  ['Sowmya Reddy', '+91 90000 11203', ['Wedding', 'Lead'], 'contacted', 'Website widget', 42000],
  ['Arjun Varma', '+91 90000 11204', ['Repeat'], 'won', 'QR code at store', 5600],
  ['Meena Kumari', '+91 90000 11205', ['Cart abandoned'], 'new', 'Shopify', 3299],
  ['Harsha Vardhan', '+91 90000 11206', ['Lead'], 'new', 'Google Sheet import', null],
  ['Divya Sree', '+91 90000 11207', ['VIP'], 'won', 'Referral', 26400],
  ['Naveen Kumar', '+91 90000 11208', ['Wholesale'], 'qualified', 'IndiaMART', 88000],
  ['Pooja Sharma', '+91 90000 11209', ['Festival offer'], 'contacted', 'Broadcast reply', 2499],
  ['Kiran Babu', '+91 90000 11210', [], 'lost', 'Website widget', null],
  ['Anusha Devi', '+91 90000 11211', ['Wedding'], 'qualified', 'Instagram DM', 61000],
  ['Suresh Naidu', '+91 90000 11212', ['Wholesale', 'Repeat'], 'won', 'Justdial', 132000],
  ['Bhavana Rao', '+91 90000 11213', ['Lead'], 'new', 'WhatsApp Form', null],
  ['Imran Khan', '+91 90000 11214', ['Festival offer'], 'contacted', 'Broadcast reply', 3999],
  ['Gayathri Iyer', '+91 90000 11215', ['Silk buyer'], 'won', 'Store walk-in', 14999],
  ['Vamsi Krishna', '+91 90000 11216', ['Cart abandoned'], 'new', 'WooCommerce', 1899],
]

export const demoContacts: Contact[] = people.map(([name, phone, tags, stage, source, deal], i) => ({
  id: `c${i + 1}`,
  name, phone, tags, stage, source,
  email: i % 3 === 0 ? `${name.split(' ')[0].toLowerCase()}@example.com` : null,
  opted_in: i !== 9,
  deal_value: deal,
  notes: i === 2 ? 'Wedding on 14 Feb. Wants 6 Kanchipuram sarees in maroon and gold. Prefers a video call.' : null,
  last_seen_at: ago(i * 47 + 3),
  created_at: ago(60 * 24 * (i + 2)),
  attributes: { City: ['Vijayawada', 'Guntur', 'Kakinada', 'Hyderabad', 'Visakhapatnam'][i % 5] },
}))

const convoSeeds: [string, Conversation['status'], number, string, number, string[], Conversation['channel'], boolean][] = [
  ['c3', 'open', 2, 'Can you share maroon Kanchipuram options under ₹8,000?', 4, ['Wedding'], 'whatsapp', false],
  ['c2', 'open', 1, 'Is COD available for Guntur?', 11, ['Lead'], 'whatsapp', false],
  ['c5', 'pending', 0, 'Payment link sent for ₹3,299', 38, ['Cart'], 'whatsapp', true],
  ['c11', 'open', 3, 'Loved the reel! Do you have this in green?', 55, ['Instagram'], 'instagram', false],
  ['c8', 'open', 0, 'Sending the wholesale price list now.', 90, ['Wholesale'], 'whatsapp', false],
  ['c1', 'resolved', 0, 'Thank you, received the parcel 🙏', 60 * 6, [], 'whatsapp', false],
  ['c9', 'open', 1, 'DIWALI20 code is not working', 60 * 9, ['Support'], 'whatsapp', false],
  ['c13', 'pending', 0, 'Form submitted: Store visit booking', 60 * 20, ['Form'], 'whatsapp', true],
  ['c7', 'resolved', 0, 'Order #1042 delivered', 60 * 30, [], 'whatsapp', false],
]

export const demoConversations: Conversation[] = convoSeeds.map(([cid, status, unread, last, min, labels, channel, bot], i) => ({
  id: `v${i + 1}`,
  contact_id: cid,
  status,
  assignee_id: ['u1', null, null, 'u1', 'u2', 'u1', null, 'u2', 'u1'][i],
  unread_count: unread,
  last_message: last,
  last_message_at: ago(min),
  window_expires_at: min < 60 * 24 ? ahead(60 * 24 - min) : null,
  labels, channel, bot_active: bot,
  created_at: ago(min + 600),
}))

const thread = (cid: string, rows: [Message['direction'], string, number, Message['type']?, string?][]): Message[] =>
  rows.map(([direction, body, min, type = 'text', author], i) => ({
    id: `${cid}_m${i}`,
    conversation_id: cid,
    direction, body, type,
    status: direction === 'in' ? 'received' : 'read',
    author: author ?? (direction === 'out' ? 'Bot' : null),
    created_at: ago(min),
  }))

export const demoMessages: Message[] = [
  ...thread('v1', [
    ['out', 'Hi Sowmya! New Kanchipuram silk arrivals are in for the wedding season. Reply SHOW to see the collection.', 180, 'template', 'Broadcast'],
    ['in', 'SHOW', 170],
    ['out', 'Here are 12 picks from the Bridal Silk collection. Tap a saree to see the price and colours.', 169, 'interactive'],
    ['in', 'These are lovely. My wedding is on 14 Feb.', 30],
    ['out', 'Congratulations! I am Priya from Chandni Sarees. I can set up a video call to show the sarees live. What time suits you?', 25, 'text', 'Priya'],
    ['in', 'Can you share maroon Kanchipuram options under ₹8,000?', 4],
  ]),
  ...thread('v2', [
    ['in', 'Hi, I saw your ad for the cotton sarees', 40],
    ['out', 'Welcome to Chandni Sarees! What are you shopping for today?\n1. Silk sarees\n2. Cotton sarees\n3. Talk to our team', 40, 'interactive'],
    ['in', 'Cotton sarees', 39],
    ['out', 'Our cotton range starts at ₹899. Here is the catalog.', 39, 'interactive'],
    ['in', 'Is COD available for Guntur?', 11],
  ]),
  ...thread('v3', [
    ['out', 'Hi Meena, you left 1 item in your cart: Mysore Silk Saree (Teal). Complete your order and get free shipping today.', 120, 'template', 'Automation'],
    ['in', 'Ok I will buy', 60],
    ['out', 'Payment link sent for ₹3,299', 38, 'text', 'Bot'],
  ]),
  ...thread('v4', [
    ['in', 'Loved the reel! Do you have this in green?', 55],
  ]),
  ...thread('v5', [
    ['in', 'Need 200 pieces of printed cotton for my shop in Rajahmundry', 120],
    ['out', 'Sending the wholesale price list now.', 90, 'text', 'Ramesh'],
  ]),
  ...thread('v7', [
    ['in', 'DIWALI20 code is not working', 60 * 9],
  ]),
]

const tpl = (id: string, name: string, category: Template['category'], status: Template['status'], body: string, extra: Partial<Template> = {}): Template => ({
  id, name, category, status, body,
  language: 'en', header_type: 'none', header_text: null, footer: 'Reply STOP to opt out', buttons: [],
  updated_at: ago(60 * 24 * 3), created_at: ago(60 * 24 * 10), ...extra,
})

export const demoTemplates: Template[] = [
  tpl('t1', 'festive_collection_launch', 'marketing', 'approved',
    'Hi {{1}}! Our {{2}} collection just arrived. Get {{3}} off this week only. Tap below to browse.',
    { header_type: 'image', buttons: [{ type: 'url', text: 'Shop now', value: 'https://example.com/festive' }, { type: 'quick_reply', text: 'Not interested' }] }),
  tpl('t2', 'order_confirmation', 'utility', 'approved',
    'Thank you {{1}}! Your order {{2}} for ₹{{3}} is confirmed. We will share tracking details once it ships.',
    { footer: null, buttons: [{ type: 'url', text: 'Track order', value: 'https://example.com/track/{{1}}' }] }),
  tpl('t3', 'login_otp', 'authentication', 'approved',
    '{{1}} is your verification code. For your security, do not share this code.',
    { footer: 'This code expires in 10 minutes.', buttons: [{ type: 'copy_code', text: 'Copy code' }] }),
  tpl('t4', 'cart_reminder', 'marketing', 'approved',
    'Hi {{1}}, you left {{2}} in your cart. Complete your order today and get free shipping.',
    { buttons: [{ type: 'url', text: 'Complete order', value: 'https://example.com/cart' }] }),
  tpl('t5', 'payment_reminder', 'utility', 'pending',
    'Hi {{1}}, your payment of ₹{{2}} for order {{3}} is pending. Pay using the link below.',
    { footer: null, buttons: [{ type: 'url', text: 'Pay now', value: 'https://example.com/pay' }] }),
  tpl('t6', 'mega_sale_blast', 'marketing', 'rejected',
    'BIGGEST SALE EVER!!! 90% OFF EVERYTHING!!! BUY NOW!!!',
    { rejection_reason: 'Promotional content looks misleading. Remove exaggerated claims and resubmit.' }),
  tpl('t7', 'store_visit_reminder', 'utility', 'draft',
    'Hi {{1}}, this is a reminder of your store visit on {{2}} at {{3}}. Reply 1 to confirm or 2 to reschedule.',
    { footer: null, buttons: [{ type: 'quick_reply', text: 'Confirm' }, { type: 'quick_reply', text: 'Reschedule' }] }),
]

export const demoCampaigns: Campaign[] = [
  { id: 'k1', name: 'Diwali silk launch', template_id: 't1', audience_type: 'tags', audience_tags: ['VIP', 'Silk buyer'], variables: { '1': '{{name}}', '2': 'Diwali Silk', '3': '20%' }, status: 'completed', scheduled_at: ago(60 * 24 * 20), stats: { total: 4820, sent: 4791, delivered: 4702, read: 3988, replied: 712, failed: 29 }, est_cost: 4145, retry_failed: true, created_at: ago(60 * 24 * 21) },
  { id: 'k2', name: 'Cart recovery – weekly', template_id: 't4', audience_type: 'tags', audience_tags: ['Cart abandoned'], variables: { '1': '{{name}}', '2': 'your saree' }, status: 'completed', scheduled_at: ago(60 * 24 * 6), stats: { total: 312, sent: 310, delivered: 305, read: 268, replied: 74, failed: 2 }, est_cost: 268, retry_failed: false, created_at: ago(60 * 24 * 6) },
  { id: 'k3', name: 'Wedding season preview', template_id: 't1', audience_type: 'sheet', audience_tags: [], sheet_url: 'https://docs.google.com/spreadsheets/d/sample', variables: { '1': '{{name}}', '2': 'Bridal', '3': '15%' }, status: 'scheduled', scheduled_at: ahead(60 * 26), stats: { total: 1950, sent: 0, delivered: 0, read: 0, replied: 0, failed: 0 }, est_cost: 1677, retry_failed: true, created_at: ago(60 * 5) },
  { id: 'k4', name: 'Sankranti early access', template_id: 't1', audience_type: 'all', audience_tags: [], variables: {}, status: 'draft', scheduled_at: null, stats: { total: 0, sent: 0, delivered: 0, read: 0, replied: 0, failed: 0 }, est_cost: 0, retry_failed: false, created_at: ago(60 * 2) },
]

export const demoFlows: Flow[] = [
  {
    id: 'f1', name: 'Welcome and product finder', trigger_type: 'keyword', trigger_value: 'hi, hello, namaste', active: true, runs: 3812, completion_rate: 0.64,
    updated_at: ago(60 * 24), created_at: ago(60 * 24 * 30),
    nodes: [
      { id: 'n1', type: 'trigger', title: 'Customer says hi', body: 'Keywords: hi, hello, namaste', x: 40, y: 140, next: ['n2'] },
      { id: 'n2', type: 'buttons', title: 'Welcome menu', body: 'Welcome to Chandni Sarees! What are you shopping for?', options: ['Silk sarees', 'Cotton sarees', 'Talk to team'], x: 300, y: 120, next: ['n3', 'n4', 'n5'] },
      { id: 'n3', type: 'message', title: 'Send silk catalog', body: 'Catalog: Silk collection (24 items)', x: 600, y: 20, next: [] },
      { id: 'n4', type: 'message', title: 'Send cotton catalog', body: 'Catalog: Cotton collection (40 items)', x: 600, y: 150, next: [] },
      { id: 'n5', type: 'handoff', title: 'Assign to sales team', body: 'Round-robin among online agents', x: 600, y: 280, next: [] },
    ],
  },
  {
    id: 'f2', name: 'Store visit booking', trigger_type: 'button', trigger_value: 'Book a visit', active: true, runs: 642, completion_rate: 0.71,
    updated_at: ago(60 * 24 * 4), created_at: ago(60 * 24 * 40),
    nodes: [
      { id: 'n1', type: 'trigger', title: 'Button tapped', body: 'Book a visit', x: 40, y: 120, next: ['n2'] },
      { id: 'n2', type: 'question', title: 'Ask preferred date', body: 'Which day would you like to visit our store?', config: { save_to: 'Visit date' }, x: 300, y: 120, next: ['n3'] },
      { id: 'n3', type: 'action', title: 'Tag as store visit', body: '', config: { action: 'add_tag', value: 'Store visit' }, x: 560, y: 120, next: ['n4'] },
      { id: 'n4', type: 'message', title: 'Confirm', body: 'Done! See you on {{visit_date}}. Our address: MG Road, Vijayawada.', x: 820, y: 120, next: [] },
    ],
  },
  {
    id: 'f3', name: 'AI answers (FAQ)', trigger_type: 'any_message', trigger_value: 'Outside business hours', active: false, runs: 0, completion_rate: 0,
    updated_at: ago(60 * 3), created_at: ago(60 * 3),
    nodes: [
      { id: 'n1', type: 'trigger', title: 'Any message after hours', body: 'Mon–Sat after 8 pm, all day Sunday', x: 40, y: 120, next: ['n2'] },
      { id: 'n2', type: 'ai', title: 'AI agent replies', body: 'Answers from your FAQ, shipping and returns policy', x: 320, y: 120, next: ['n3'] },
      { id: 'n3', type: 'handoff', title: 'Hand off if unsure', body: 'Creates a pending chat for the morning team', x: 600, y: 120, next: [] },
    ],
  },
]

export const demoForms: WaForm[] = [
  { id: 'w1', name: 'Store visit booking', description: 'Collects date, time and saree type before a store visit.', status: 'published', responses: 214, sync_to: 'Google Sheets', updated_at: ago(60 * 24 * 5), created_at: ago(60 * 24 * 50),
    fields: [
      { id: 'a', label: 'Full name', type: 'text', required: true },
      { id: 'b', label: 'Preferred date', type: 'date', required: true },
      { id: 'c', label: 'Looking for', type: 'select', required: false, options: ['Silk', 'Cotton', 'Bridal', 'Wholesale'] },
    ] },
  { id: 'w2', name: 'Wholesale enquiry', description: 'Qualifies bulk buyers with quantity and city.', status: 'published', responses: 57, sync_to: 'Zoho CRM', updated_at: ago(60 * 24 * 12), created_at: ago(60 * 24 * 60),
    fields: [
      { id: 'a', label: 'Business name', type: 'text', required: true },
      { id: 'b', label: 'City', type: 'text', required: true },
      { id: 'c', label: 'Monthly quantity', type: 'number', required: true },
      { id: 'd', label: 'GST number', type: 'text', required: false },
    ] },
  { id: 'w3', name: 'Feedback after delivery', description: 'Rates delivery and product quality.', status: 'draft', responses: 0, sync_to: null, updated_at: ago(60 * 6), created_at: ago(60 * 6),
    fields: [
      { id: 'a', label: 'How was the saree quality?', type: 'select', required: true, options: ['Excellent', 'Good', 'Average', 'Poor'] },
      { id: 'b', label: 'Anything we can improve?', type: 'textarea', required: false },
    ] },
]

export const demoFormResponses: FormResponse[] = [
  { id: 'r1', form_id: 'w1', contact_id: 'c13', answers: { 'Full name': 'Bhavana Rao', 'Preferred date': '2026-12-08', 'Looking for': 'Bridal' }, created_at: ago(60 * 20) },
  { id: 'r2', form_id: 'w1', contact_id: 'c3', answers: { 'Full name': 'Sowmya Reddy', 'Preferred date': '2026-12-06', 'Looking for': 'Silk' }, created_at: ago(60 * 30) },
  { id: 'r3', form_id: 'w2', contact_id: 'c8', answers: { 'Business name': 'Naveen Textiles', City: 'Rajahmundry', 'Monthly quantity': '200', 'GST number': '' }, created_at: ago(60 * 48) },
]

const prod = (id: string, name: string, sku: string, price: number, stock: number, category: string, color: string, compare_at: number | null = null): Product =>
  ({ id, name, sku, price, stock, category, color, compare_at, active: stock > 0, created_at: ago(60 * 24 * 30) })

export const demoProducts: Product[] = [
  prod('p1', 'Kanchipuram Silk – Maroon Gold', 'KS-MG-01', 7899, 14, 'Silk', '#7a1f2b', 9499),
  prod('p2', 'Mysore Silk – Teal', 'MS-TL-04', 3299, 22, 'Silk', '#13706b'),
  prod('p3', 'Mangalagiri Cotton – Mustard', 'MC-MU-11', 1299, 60, 'Cotton', '#c99a1c'),
  prod('p4', 'Uppada Pattu – Peacock Blue', 'UP-PB-02', 11499, 5, 'Silk', '#1f4fa3', 12999),
  prod('p5', 'Chirala Cotton – Off White', 'CC-OW-07', 899, 85, 'Cotton', '#e8e1cf'),
  prod('p6', 'Gadwal Silk – Rani Pink', 'GS-RP-03', 6499, 0, 'Silk', '#c2185b'),
]

export const demoOrders: Order[] = [
  { id: 'o1045', contact_id: 'c5', items: [{ product_id: 'p2', name: 'Mysore Silk – Teal', qty: 1, price: 3299 }], total: 3299, status: 'pending', payment_link: 'https://rzp.io/sample', channel: 'payment_link', created_at: ago(38) },
  { id: 'o1044', contact_id: 'c1', items: [{ product_id: 'p1', name: 'Kanchipuram Silk – Maroon Gold', qty: 2, price: 7899 }], total: 15798, status: 'delivered', channel: 'whatsapp_catalog', created_at: ago(60 * 24 * 2) },
  { id: 'o1043', contact_id: 'c12', items: [{ product_id: 'p3', name: 'Mangalagiri Cotton – Mustard', qty: 40, price: 1150 }], total: 46000, status: 'shipped', channel: 'whatsapp_catalog', created_at: ago(60 * 24 * 3) },
  { id: 'o1042', contact_id: 'c7', items: [{ product_id: 'p4', name: 'Uppada Pattu – Peacock Blue', qty: 1, price: 11499 }], total: 11499, status: 'delivered', channel: 'shopify', created_at: ago(60 * 24 * 5) },
  { id: 'o1041', contact_id: 'c15', items: [{ product_id: 'p1', name: 'Kanchipuram Silk – Maroon Gold', qty: 1, price: 7899 }, { product_id: 'p5', name: 'Chirala Cotton – Off White', qty: 3, price: 899 }], total: 10596, status: 'paid', channel: 'whatsapp_catalog', created_at: ago(60 * 24 * 6) },
]

export const demoAutomations: Automation[] = [
  { id: 'a1', name: 'Welcome message', kind: 'welcome', active: true, runs: 2214, description: 'Greets every new contact and shows the main menu.', config: { flow: 'Welcome and product finder' }, created_at: ago(60 * 24 * 40) },
  { id: 'a2', name: 'Away message', kind: 'away', active: true, runs: 640, description: 'Replies outside business hours and promises a reply by 10 am.', config: { message: 'Thanks for writing! Our team is back at 10 am and will reply first thing.' }, created_at: ago(60 * 24 * 40) },
  { id: 'a3', name: 'Follow up unpaid orders', kind: 'follow_up', active: true, runs: 188, description: 'Sends the payment reminder 2 hours, then 24 hours after a payment link if unpaid.', config: { template: 'payment_reminder', delay_hours: 2, repeat: 2 }, created_at: ago(60 * 24 * 20) },
  { id: 'a4', name: 'Abandoned cart (Shopify)', kind: 'abandoned_cart', active: true, runs: 312, description: 'Messages shoppers 1 hour after they leave items in the cart.', config: { template: 'cart_reminder', delay_hours: 1 }, created_at: ago(60 * 24 * 18) },
  { id: 'a5', name: 'New Google Sheet row', kind: 'sheet_row', active: false, runs: 0, description: 'Sends order_confirmation when a row is added to the Orders sheet.', config: { sheet_url: 'https://docs.google.com/spreadsheets/d/sample', template: 'order_confirmation' }, created_at: ago(60 * 24 * 2) },
  { id: 'a7', name: 'Order paid confirmation', kind: 'order_update', active: true, runs: 96, description: 'Sends order_confirmation when an order is marked paid.', config: { template: 'order_confirmation', on_status: 'paid' }, created_at: ago(60 * 24 * 7) },
  { id: 'a8', name: 'Welcome new leads', kind: 'new_lead', active: true, runs: 57, description: 'Greets leads from IndiaMART, Justdial and the website.', config: { template: 'festive_collection_launch' }, created_at: ago(60 * 24 * 7) },
  { id: 'a6', name: 'Keyword: PRICE', kind: 'keyword', active: true, runs: 431, description: 'Sends the latest price list PDF when someone types PRICE.', config: { keyword: 'price, rate, cost' }, created_at: ago(60 * 24 * 9) },
]

export const demoQuickReplies: QuickReply[] = [
  { id: 'q1', shortcut: '/cod', text: 'Yes, cash on delivery is available across Andhra Pradesh and Telangana for orders up to ₹10,000.', created_at: ago(9999) },
  { id: 'q2', shortcut: '/ship', text: 'Orders ship within 24 hours and reach most cities in 3–5 days. You will get tracking on WhatsApp.', created_at: ago(9999) },
  { id: 'q3', shortcut: '/return', text: 'You can return unused sarees within 7 days of delivery. We arrange the pickup.', created_at: ago(9999) },
  { id: 'q4', shortcut: '/address', text: 'Chandni Sarees, MG Road, Vijayawada. Open Monday to Saturday, 10 am to 8 pm.', created_at: ago(9999) },
]

export const demoTeam: TeamMember[] = [
  { id: 'u0', name: 'You', email: 'owner@chandnisarees.example', role: 'owner', status: 'active', open_chats: 1, created_at: ago(99999) },
  { id: 'u1', name: 'Priya', email: 'priya@chandnisarees.example', role: 'agent', status: 'active', open_chats: 3, created_at: ago(99999) },
  { id: 'u2', name: 'Ramesh', email: 'ramesh@chandnisarees.example', role: 'admin', status: 'active', open_chats: 2, created_at: ago(99999) },
  { id: 'u3', name: 'Farah', email: 'farah@chandnisarees.example', role: 'agent', status: 'invited', open_chats: 0, created_at: ago(600) },
]

export const demoApiKeys: ApiKey[] = [
  { id: 'ak1', name: 'Website backend', prefix: 'ww_live_8f2c', scopes: ['messages:send', 'contacts:write'], last_used_at: ago(12), created_at: ago(60 * 24 * 30) },
]

export const demoWebhooks: WebhookEndpoint[] = [
  { id: 'wh1', url: 'https://api.example.com/whatswins/events', events: ['message.received', 'message.status'], active: true, last_status: 200, created_at: ago(60 * 24 * 30) },
]

const integ = (key: string, name: string, category: Integration['category'], connected: boolean, description: string): Integration =>
  ({ id: key, key, name, category, connected, description, created_at: ago(9999) })

export const demoIntegrations: Integration[] = [
  integ('shopify', 'Shopify', 'ecommerce', true, 'Orders, abandoned carts and product sync.'),
  integ('woocommerce', 'WooCommerce', 'ecommerce', false, 'Order and shipping messages for WordPress stores.'),
  integ('google_sheets', 'Google Sheets', 'productivity', true, 'Add contacts and form answers as rows.'),
  integ('razorpay', 'Razorpay', 'payments', true, 'Create payment links in chat and mark orders paid.'),
  integ('zoho_crm', 'Zoho CRM', 'crm', false, 'Send contacts and stage changes to Zoho as Leads.'),
  integ('hubspot', 'HubSpot', 'crm', false, 'Sync contacts and their stages to HubSpot.'),
  integ('indiamart', 'IndiaMART', 'marketplace', false, 'Pull buyer enquiries in and reply on WhatsApp in seconds.'),
  integ('tradeindia', 'TradeIndia', 'marketplace', false, 'Import TradeIndia leads with source tagging.'),
  integ('justdial', 'Justdial', 'marketplace', false, 'Route Justdial leads to the team inbox.'),
  integ('zapier', 'Zapier', 'automation', false, 'Send leads in and messages out with the ConvoWins API.'),
  integ('pabbly', 'Pabbly Connect', 'automation', false, 'Low-cost workflows between your apps.'),
  integ('meta_capi', 'Meta Conversions API', 'ads', false, 'Send purchase and lead events back to Meta to improve ad delivery.'),
  integ('instagram', 'Instagram', 'ads', true, 'Reply to Instagram DMs from the same inbox.'),
]

export const demoWaAccounts: WaAccount[] = [
  { id: 'wa1', display_name: 'Chandni Sarees', phone: '+91 90000 10000', waba_id: '1029384756', phone_number_id: '5647382910', quality: 'green', messaging_tier: '10K / day', verified_name_status: 'approved', status: 'connected', coexistence: true, created_at: ago(60 * 24 * 60) },
]

export const demoKnowledge = [
  { id: 'k1', title: 'Cash on delivery', body: 'Cash on delivery is available across Andhra Pradesh and Telangana for orders up to ₹10,000.', created_at: ago(9999) },
  { id: 'k2', title: 'Returns', body: 'Unused sarees can be returned within 7 days of delivery. We arrange the pickup.', created_at: ago(9999) },
]

const dayAt = (days: number, hh: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hh, 0, 0, 0); return d.toISOString() }
export const demoAppointments: Appointment[] = [
  { id: 'ap1', contact_id: 'c3', conversation_id: 'v3', service: 'Bridal saree trial', starts_at: dayAt(0, 16), ends_at: dayAt(0, 17), status: 'confirmed', notes: 'Wants 6 Kanchipuram sarees', source: 'ai', created_at: ago(26 * 60) },
  { id: 'ap2', contact_id: 'c5', conversation_id: 'v5', service: 'Store visit', starts_at: dayAt(1, 11), ends_at: dayAt(1, 12), status: 'requested', notes: 'Booked by the AI agent on WhatsApp', source: 'ai', created_at: ago(40) },
  { id: 'ap3', contact_id: 'c7', conversation_id: null, service: 'Video call', starts_at: dayAt(2, 15), ends_at: dayAt(2, 16), status: 'requested', notes: '', source: 'team', created_at: ago(120) },
]
export const demoFollowups: Followup[] = [
  { id: 'f1', contact_id: 'c2', conversation_id: 'v2', due_at: dayAt(1, 10), message: 'Hi {{first_name}}, the new Mysore silk stock is in. Shall I send photos?', note: 'Asked to be told when new stock arrives', status: 'pending', source: 'ai', created_by: 'AI agent', created_at: ago(90) },
  { id: 'f2', contact_id: 'c4', conversation_id: 'v4', due_at: ago(60), message: 'Checking in on your order', note: 'Call about the delivery address', status: 'due', source: 'team', created_by: 'Anil', last_error: "WhatsApp's 24-hour window has closed, so send an approved template instead.", created_at: ago(26 * 60) },
]
export const demoDigests: Digest[] = [
  { id: 'd1', day: new Date().toISOString().slice(0, 10), summary: { new_contacts: 14, waiting_chats: 5, bookings_today: 1, bookings_to_confirm: 2, followups_need_you: 1, paid_orders: 9, revenue: 38450, failed_messages: 0 }, text: '', sent: true, created_at: ago(180) },
]

export const demoSeed: { [K in keyof TableMap]: TableMap[K][] } = {
  appointments: demoAppointments,
  followups: demoFollowups,
  digests: demoDigests,
  contacts: demoContacts,
  conversations: demoConversations,
  messages: demoMessages,
  templates: demoTemplates,
  campaigns: demoCampaigns,
  flows: demoFlows,
  forms: demoForms,
  form_responses: demoFormResponses,
  products: demoProducts,
  orders: demoOrders,
  automations: demoAutomations,
  quick_replies: demoQuickReplies,
  team_members: demoTeam,
  api_keys: demoApiKeys,
  webhook_endpoints: demoWebhooks,
  integrations: demoIntegrations,
  wa_accounts: demoWaAccounts,
  knowledge_articles: demoKnowledge,
}
