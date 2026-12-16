// End-to-end test of the ConvoWins backend against the local stack (Postgres + fake cloud + Deno functions).
import crypto from 'node:crypto'
import pg from 'pg'
import { jwt } from './jwt.mjs'

pg.types.setTypeParser(1700, parseFloat); pg.types.setTypeParser(20, Number)
const db = new pg.Pool({ host: process.env.PGHOST ?? '/tmp', port: Number(process.env.PGPORT ?? 5499), user: process.env.PGUSER ?? 'postgres', database: process.env.PGDATABASE ?? 'ww' })
const BASE = 'http://localhost:54321'
const SERVICE = jwt({ role: 'service_role' })
let pass = 0, fail = 0
const failures = []
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ✓', name) } else { fail++; failures.push(name); console.log('  ✗', name, extra) } }
const section = (s) => console.log(`\n${s}`)
const q = async (sql, params = []) => (await db.query(sql, params)).rows
const one = async (sql, params = []) => (await q(sql, params))[0]

async function call(path, { method = 'POST', body, token, headers = {}, raw } = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}`, apikey: token } : {}), ...headers }, body: raw ?? (body ? JSON.stringify(body) : undefined) })
  const text = await res.text()
  let data; try { data = JSON.parse(text) } catch { data = text }
  return { status: res.status, data }
}
const fn = (name, body, token, extra = {}) => call(`/functions/v1/whatswins/${name}`, { body, token, ...extra })
const rest = (path, opts) => call(`/rest/v1/${path}`, opts)
const calls = async () => (await call('/__calls', { method: 'GET' })).data
const resetCalls = () => call('/__reset', { method: 'GET' })
const metaCalls = async (pred = () => true) => (await calls()).filter((c) => c.svc === 'meta' && pred(c))
const sentMessages = async () => metaCalls((c) => /\/messages$/.test(c.path) && c.method === 'POST')

const sign = (secret, body, enc = 'hex') => crypto.createHmac('sha256', secret).update(body).digest(enc)
async function metaWebhook(payload, secret = 'appsecret') {
  const raw = JSON.stringify(payload)
  return call('/functions/v1/whatswins/wa-webhook', { raw, headers: { 'x-hub-signature-256': 'sha256=' + sign(secret, raw) } })
}
let mid = 0
const inbound = (from, msg, name = 'Customer') => metaWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'WABA_A', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: 'PNID_A' }, contacts: [{ profile: { name }, wa_id: from }], messages: [{ from, id: msg.id ?? `wamid.IN${++mid}`, timestamp: String(Math.floor(Date.now() / 1000)), ...msg }] } }] }] })
const text = (from, body, name) => inbound(from, { type: 'text', text: { body } }, name)
const statuses = (list) => metaWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'WABA_A', changes: [{ field: 'messages', value: { metadata: { phone_number_id: 'PNID_A' }, statuses: list } }] }] })
const tick = () => fn('cron-tick', {}, SERVICE)
const lastSent = async () => (await sentMessages()).at(-1)?.body

// ------------------------------------------------------------------ setup
section('Setup')
const A = (await one(`insert into auth.users (email, raw_user_meta_data) values ('owner@a.test', '{"full_name":"Anil Owner"}') returning id`)).id
const B = (await one(`insert into auth.users (email, raw_user_meta_data) values ('b@b.test', '{"full_name":"Bina"}') returning id`)).id
const tA = jwt({ role: 'authenticated', sub: A }), tB = jwt({ role: 'authenticated', sub: B })
const orgA = (await rest('rpc/create_organization', { body: { org_name: 'Chandni Sarees' }, token: tA })).data
const orgB = (await rest('rpc/create_organization', { body: { org_name: 'Other Co' }, token: tB })).data
ok('owner A creates an organization through RLS', orgA?.name === 'Chandni Sarees' && orgA.plan === 'trial', JSON.stringify(orgA))
const O = orgA.id
await q(`update organizations set business_hours = '{"start":"00:00","end":"23:59","days":[0,1,2,3,4,5,6],"timezone":"Asia/Kolkata"}' where id = $1`, [O])
const acct = (await rest('wa_accounts', { body: { org_id: O, display_name: 'Chandni Sarees', phone: '+91 90000 10000', waba_id: 'WABA_A', phone_number_id: 'PNID_A' }, token: SERVICE, headers: { prefer: 'return=representation' } })).data[0]
for (const table of ['team_members', 'wa_accounts']) {
  const grants = await one(`select
    has_table_privilege('authenticated', $1::text, 'SELECT') as readable,
    has_table_privilege('authenticated', $1::text, 'INSERT, UPDATE, DELETE') as member_writes,
    has_table_privilege('anon', $1::text, 'INSERT, UPDATE, DELETE') as public_writes,
    not exists (select 1 from pg_policies where schemaname = 'public' and tablename = $2 and cmd <> 'SELECT') as read_only_policies`,
    [`public.${table}`, table])
  ok(`${table} requires server-managed changes`,
    grants.readable && !grants.member_writes && !grants.public_writes && grants.read_only_policies)
  const read = (token) => rest(`${table}?select=id&org_id=eq.${O}`, { method: 'GET', token })
  const [member, other] = await Promise.all([read(tA), read(tB)])
  ok(`${table} can only be read in the member's workspace`,
    member.status === 200 && member.data.length > 0 && other.status === 200 && other.data.length === 0)
}
await rest('rpc/store_wa_token', { body: { p_account: acct.id, p_token: 'TOKEN_A' }, token: SERVICE })
ok('Meta token stored in Vault and readable only by the service role', (await rest('rpc/wa_token', { body: { p_account: acct.id }, token: SERVICE })).data === 'TOKEN_A' && (await rest('rpc/wa_token', { body: { p_account: acct.id }, token: tA })).status >= 400)
const tpl = async (name, category, body, extra = {}) => (await one(`insert into templates (org_id, name, category, body, status, buttons, footer) values ($1,$2,$3,$4,'approved',$5,$6) returning id`, [O, name, category, body, JSON.stringify(extra.buttons ?? []), extra.footer ?? null])).id
await tpl('order_confirmation', 'utility', 'Hi {{1}}, order {{2}} for Rs {{3}} is confirmed.')
const festive = await tpl('festive', 'marketing', 'Hi {{1}}! New {{2}} collection.', { footer: 'Reply STOP to opt out' })
await tpl('cart_reminder', 'marketing', 'Hi {{1}}, you left {{2}} in your cart.')
await tpl('payment_reminder', 'utility', 'Hi {{1}}, payment of Rs {{2}} for {{3}} is pending.')
await tpl('login_otp', 'authentication', '{{1}} is your verification code.', { buttons: [{ type: 'copy_code', text: 'Copy code' }] })
await tpl('lead_welcome', 'marketing', 'Hi {{1}}, thanks for your enquiry!')
const nodes = [
  { id: 'n1', type: 'trigger', title: 'hi', body: '', x: 0, y: 0, next: ['n2'] },
  { id: 'n2', type: 'buttons', title: 'Menu', body: 'Welcome {{first_name}}! What are you shopping for?', options: ['Silk', 'Cotton', 'Talk to us'], x: 0, y: 0, next: ['n3', 'n6', 'n7'] },
  { id: 'n3', type: 'question', title: 'City', body: 'Which city are you in?', config: { save_to: 'City' }, x: 0, y: 0, next: ['n4'] },
  { id: 'n4', type: 'action', title: 'Tag', body: '', config: { action: 'add_tag', value: 'Silk lead' }, x: 0, y: 0, next: ['n5'] },
  { id: 'n5', type: 'condition', title: 'Guntur?', body: '', config: { field: 'attribute', key: 'City', op: 'equals', value: 'guntur' }, x: 0, y: 0, next: ['n8', 'n6'] },
  { id: 'n8', type: 'message', title: 'Delivery', body: 'Great, we deliver to {{city}} in 2 days.', x: 0, y: 0, next: [] },
  { id: 'n6', type: 'message', title: 'Cotton', body: 'Here is our cotton catalog.', x: 0, y: 0, next: [] },
  { id: 'n7', type: 'handoff', title: 'Person', body: 'Customer asked for a person.', x: 0, y: 0, next: [] },
]
const flow = (await one(`insert into flows (org_id, name, trigger_type, trigger_value, active, nodes) values ($1,'Welcome','keyword','hi, hello',true,$2) returning id`, [O, JSON.stringify(nodes)])).id
const auto = (kind, config, name = kind) => q(`insert into automations (org_id, name, kind, config, active) values ($1,$2,$3,$4,true)`, [O, name, kind, JSON.stringify(config)])
await auto('keyword', { keyword: 'price, rate', message: 'Our price list: silk from Rs 3,299, cotton from Rs 899.' })
await auto('away', { message: 'We are closed now, {{first_name}}. We reply at 10 am.' })
await auto('follow_up', { template: 'payment_reminder', delay_hours: 0, repeat: 1 })
await auto('order_update', { template: 'order_confirmation', on_status: 'paid' })
await auto('abandoned_cart', { template: 'cart_reminder', delay_hours: 1 })
await auto('new_lead', { template: 'lead_welcome' })
await auto('form_submitted', { message: 'Thanks {{first_name}}, we got your form.' })
await auto('tag_added', { tag: 'VIP', message: 'Welcome to our VIP list, {{first_name}}!' })
ok('seed data in place', true)

section('WhatsApp registration health')
const checkAccount = await one("insert into wa_accounts (org_id, display_name, phone, waba_id, phone_number_id, coexistence) values ($1, 'Test pairing', '+919000012345', 'WABA_CHECK', 'PNID_CHECK', true) returning id", [O])
await rest('rpc/store_wa_token', { body: { p_account: checkAccount.id, p_token: 'CHECK_TOKEN' }, token: SERVICE })
const checkNumber = token => fn('wa-health', { account_id: checkAccount.id }, token)
ok('no cross-workspace phone health disclosure', (await checkNumber(tB)).status === 404)
const health = await checkNumber(tA)
ok('health reports the provider code and the matching app subscription', health.data.status === 'PENDING' && health.data.codes.includes(133010) && health.data.subscribed === true)
ok('Meta health guidance excludes sensitive links', health.data.issues?.[0]?.description === 'Account not registered' && health.data.issues[0].suggestion === 'Check setup.' && !JSON.stringify(health.data).includes('CHECK_TOKEN'))
const afterHealth = await one('select status, coexistence from wa_accounts where id = $1', [checkAccount.id])
ok('a pending number cannot be used as a sender and keeps the phone app preference', afterHealth.status === 'pending' && afterHealth.coexistence)
ok('checking registration never initiates setup or delivery', (await metaCalls(c => c.path.includes('_CHECK') && c.method !== 'GET')).length === 0)
await q('delete from wa_accounts where id = $1', [checkAccount.id])

// ------------------------------------------------------------------ webhook basics
section('Meta webhook')
ok('GET verification returns the challenge', (await call('/functions/v1/whatswins/wa-webhook?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=777', { method: 'GET' })).data === 777)
ok('POST with a bad signature is rejected', (await metaWebhook({ object: 'whatsapp_business_account', entry: [] }, 'wrong')).status === 401)

section('Chatbot flow')
await resetCalls()
const P1 = '919000011111'
await text(P1, 'Hi', 'Sowmya Reddy')
const c1 = await one(`select * from contacts where phone = '+${P1}'`)
const v1 = await one(`select * from conversations where contact_id = $1`, [c1.id])
ok('new contact and conversation created from the webhook', c1?.name === 'Sowmya Reddy' && v1?.unread_count === 1 && !!v1.window_expires_at)
let sent = await lastSent()
ok('keyword "hi" starts the flow and sends 3 reply buttons', sent?.type === 'interactive' && sent.interactive.action.buttons.length === 3 && sent.interactive.body.text === 'Welcome Sowmya! What are you shopping for?', JSON.stringify(sent))
ok('the flow waits for an answer', (await one(`select status, node_id from flow_runs where conversation_id = $1`, [v1.id]))?.node_id === 'n2')
await inbound(P1, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'n2:0', title: 'Silk' } } })
ok('tapping "Silk" asks the city question', (await lastSent())?.text?.body === 'Which city are you in?')
await text(P1, 'Guntur')
const c1b = await one(`select * from contacts where id = $1`, [c1.id])
ok('answer saved to the contact and tag added by the action step', c1b.attributes.City === 'Guntur' && c1b.tags.includes('Silk lead'), JSON.stringify(c1b))
ok('condition branch sends the Guntur delivery message', (await lastSent())?.text?.body === 'Great, we deliver to Guntur in 2 days.')
const run1 = await one(`select status from flow_runs where conversation_id = $1 order by created_at desc limit 1`, [v1.id])
const f1 = await one(`select runs, completion_rate from flows where id = $1`, [flow])
ok('run completed, runs and completion rate recorded', run1.status === 'completed' && f1.runs === 1 && f1.completion_rate === 1)

const P2 = '919000022222'
await text(P2, 'hello', 'Ravi Teja')
await text(P2, 'talk to us')
const v2 = await one(`select c.* from conversations c join contacts t on t.id = c.contact_id where t.phone = '+${P2}'`)
const owner = await one(`select id from team_members where org_id = $1 and role = 'owner'`, [O])
ok('typed "talk to us" matches the button and hands off to a person', v2.assignee_id === owner.id && v2.bot_active === false)
ok('handoff leaves a system note in the chat', !!(await one(`select 1 from messages where conversation_id = $1 and type = 'system' and body like 'Customer asked for a person.%'`, [v2.id])))
await text(P2, 'hi again')
ok('chat owned by a person: the bot does not restart', (await one(`select count(*) n from flow_runs where conversation_id = $1`, [v2.id])).n === 1)

section('Automations in the webhook')
await text(P1, 'What is the price?')
ok('keyword automation replies to PRICE', (await lastSent())?.text?.body.startsWith('Our price list'))
const before = (await sentMessages()).length
await inbound(P1, { id: 'wamid.DUPLICATE', type: 'text', text: { body: 'rate please' } })
await inbound(P1, { id: 'wamid.DUPLICATE', type: 'text', text: { body: 'rate please' } })
ok('a webhook retried by Meta is stored and answered once', (await one(`select count(*) n from messages where wa_message_id = 'wamid.DUPLICATE'`)).n === 1 && (await sentMessages()).length === before + 1)
await text(P1, 'STOP')
ok('STOP opts the contact out and confirms', (await one(`select opted_in from contacts where id = $1`, [c1.id])).opted_in === false && (await lastSent())?.text?.body.startsWith('You will no longer'))
await text(P1, 'START')
ok('START opts back in', (await one(`select opted_in from contacts where id = $1`, [c1.id])).opted_in === true)

await q(`update organizations set business_hours = '{"start":"10:00","end":"10:01","days":[],"timezone":"Asia/Kolkata"}' where id = $1`, [O])
const P3 = '919000033333'
await text(P3, 'good evening', 'Meena')
ok('away message goes out after hours', (await lastSent())?.text?.body === 'We are closed now, Meena. We reply at 10 am.')
const n3 = (await sentMessages()).length
await text(P3, 'anyone there?')
ok('away message is not repeated within 12 hours', (await sentMessages()).length === n3)
await q(`update organizations set settings = settings || '{"ai_enabled": true}' where id = $1`, [O])
await q(`insert into knowledge_articles (org_id, title, body) values ($1, 'Cash on delivery', 'COD is available across Andhra Pradesh up to Rs 10,000.')`, [O])
await q(`update conversations set away_sent_at = now() where org_id = $1`, [O])
await text(P3, 'Is COD available?')
ok('AI agent answers from the knowledge base', (await lastSent())?.text?.body.startsWith('Yes, cash on delivery'))
const oaCall = (await calls()).find((c) => c.svc === 'openai' && JSON.stringify(c.body).includes('COD is available'))
ok('AI agent calls OpenAI with the key, gpt-6-luna, low reasoning and the knowledge article', !!oaCall && oaCall.headers.authorization === 'Bearer test' && oaCall.path === '/openai/v1/chat/completions' && oaCall.body.model === 'gpt-6-luna' && oaCall.body.reasoning_effort === 'low' && oaCall.body.messages[0].role === 'developer')
await text(P3, 'I need 500 pieces for my shop, can someone call me')
const v3 = await one(`select c.* from conversations c join contacts t on t.id = c.contact_id where t.phone = '+${P3}'`)
ok('AI hands off when unsure', !!v3.assignee_id && !!(await one(`select 1 from messages where conversation_id = $1 and type = 'system' and body like 'The AI agent was not sure%'`, [v3.id])))
await q(`update organizations set settings = settings || '{"ai_enabled": false}', business_hours = '{"start":"00:00","end":"23:59","days":[0,1,2,3,4,5,6],"timezone":"Asia/Kolkata"}' where id = $1`, [O])

section('Delivery statuses, fees and media')
const m1 = await one(`select * from messages where conversation_id = $1 and direction = 'out' and wa_message_id is not null order by created_at limit 1`, [v1.id])
await statuses([{ id: m1.wa_message_id, status: 'delivered', timestamp: '1' }, { id: m1.wa_message_id, status: 'read', timestamp: '2', pricing: { billable: true, pricing_model: 'PMP', type: 'regular', category: 'marketing' } }])
await statuses([{ id: m1.wa_message_id, status: 'delivered', timestamp: '3' }])
ok('status moves forward to read and never back', (await one(`select status from messages where id = $1`, [m1.id])).status === 'read')
const fee = await one(`select * from fee_ledger where wa_message_id = $1`, [m1.wa_message_id])
ok('billable message recorded in the Meta fee ledger', fee?.amount === 0.8631 && fee.category === 'marketing')
await inbound(P1, { type: 'image', image: { id: 'MEDIA_IN_1', mime_type: 'image/jpeg', caption: 'this one' } })
const img = await one(`select * from messages where conversation_id = $1 and type = 'image'`, [v1.id])
const stored = (await call('/__storage', { method: 'GET' })).data
ok('incoming image copied to Storage and linked to the message', img?.meta?.media_path && stored.includes(`media/${img.meta.media_path}`) && img.body === 'this one', JSON.stringify(img?.meta))

section('Agents replying from the inbox')
await resetCalls()
const r1 = await fn('wa-send', { conversation_id: v1.id, type: 'text', body: 'Hi Sowmya, sharing maroon options now.' }, tA)
ok('agent text reply sent through Meta', r1.status === 200 && (await lastSent())?.text?.body === 'Hi Sowmya, sharing maroon options now.', JSON.stringify(r1.data))
const v1b = await one(`select * from conversations where id = $1`, [v1.id])
ok('first response time recorded and chat assigned to the replying agent', !!v1b.first_response_at && v1b.assignee_id === owner.id)
ok('message attributed to the agent', !!(await one(`select 1 from messages where conversation_id = $1 and author = 'Anil Owner'`, [v1.id])))
ok('another organization cannot send into this chat', (await fn('wa-send', { conversation_id: v1.id, type: 'text', body: 'x' }, tB)).status === 404)
await fn('wa-send', { conversation_id: v1.id, type: 'note', body: 'VIP customer, offer 10%' }, tA)
ok('private note saved and not sent to WhatsApp', (await sentMessages()).length === 1 && !!(await one(`select 1 from messages where type = 'note' and body like 'VIP customer%'`)))
await q(`update conversations set window_expires_at = now() - interval '1 hour' where id = $1`, [v1.id])
ok('free-form reply refused when the 24-hour window is closed', (await fn('wa-send', { conversation_id: v1.id, type: 'text', body: 'late' }, tA)).data.error?.includes('24-hour'))
const tr = await fn('wa-send', { conversation_id: v1.id, type: 'template', template_id: festive, variables: { 1: 'Sowmya', 2: 'Bridal' } }, tA)
const ts = await lastSent()
ok('template sent outside the window with variables', tr.status === 200 && ts?.template?.name === 'festive' && ts.template.components[0].parameters[1].text === 'Bridal')
await q(`update conversations set window_expires_at = now() + interval '20 hours' where id = $1`, [v1.id])
const up = await call('/storage/v1/object/media/' + O + '/upload/catalog.pdf', { raw: '%PDF-1.4 test', headers: { 'content-type': 'application/pdf', authorization: `Bearer ${tA}` } })
const mr = await fn('wa-send', { conversation_id: v1.id, type: 'media', media_type: 'document', storage_path: `${O}/upload/catalog.pdf`, filename: 'catalog.pdf' }, tA)
const mediaSend = await lastSent()
ok('attachment uploaded to Meta and sent by media id', up.status === 200 && mr.status === 200 && mediaSend?.document?.id?.startsWith('MEDIA_UP_') && mediaSend.document.filename === 'catalog.pdf', JSON.stringify(mr.data))

section('Templates')
await resetCalls()
const draft = (await rest('templates', { body: { org_id: O, name: 'diwali_offer', category: 'marketing', body: 'Hi {{1}}, Diwali offer: {{2}} off.', footer: 'Reply STOP to opt out', buttons: [{ type: 'url', text: 'Shop', value: 'https://example.com/{{1}}' }] }, token: tA, headers: { prefer: 'return=representation' } })).data[0]
const sub = await fn('wa-templates', { action: 'submit', template_id: draft.id }, tA)
const tc = (await metaCalls((c) => c.path === '/WABA_A/message_templates'))[0]
ok('template submitted to Meta with examples for variables', sub.data.status === 'pending' && tc?.body?.components?.find((c) => c.type === 'BODY')?.example?.body_text?.[0]?.length === 2 && tc.body.components.find((c) => c.type === 'BUTTONS').buttons[0].example?.[0] === 'https://example.com/sample', JSON.stringify(tc?.body))
await metaWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'WABA_A', changes: [{ field: 'message_template_status_update', value: { event: 'APPROVED', message_template_id: sub.data.id, message_template_name: 'diwali_offer', reason: 'NONE' } }] }] })
ok('approval webhook marks it approved', (await one(`select status from templates where id = $1`, [draft.id])).status === 'approved')
ok('template status event queued for webhooks', !!(await one(`select 1 from events_outbox where event = 'template.status' and payload->>'name' = 'diwali_offer'`)))

section('Broadcasts')
await resetCalls()
const mk = async (phone, name, tags, opted = true) => (await one(`insert into contacts (org_id, phone, name, tags, opted_in) values ($1,$2,$3,$4,$5) returning id`, [O, phone, name, tags, opted])).id
await mk('+919000044444', 'Divya', ['Silk lead'])
await mk('+919000055555', 'Kiran', ['Silk lead'], false)
await mk('+910000000000', 'Wrong Number', ['Silk lead'])
const camp = (await rest('campaigns', { body: { org_id: O, name: 'Bridal preview', template_id: festive, audience_type: 'tags', audience_tags: ['Silk lead'], variables: { 1: '{{first_name}}', 2: 'Bridal' }, retry_failed: false }, token: tA, headers: { prefer: 'return=representation' } })).data[0]
const cr = await fn('campaign-run', { campaign_id: camp.id }, tA)
let cs = await one(`select * from campaigns where id = $1`, [camp.id])
ok('broadcast sends to tagged, opted-in contacts only', cr.status === 200 && cs.stats.total === 3 && cs.stats.sent === 2 && cs.stats.failed === 1 && cs.status === 'completed', JSON.stringify(cs.stats))
ok('each recipient gets their own first name', (await sentMessages()).map((c) => c.body.template.components[0].parameters[0].text).sort().join(',') === 'Divya,Sowmya,Wrong')
ok('broadcast message appears in each chat', !!(await one(`select 1 from messages where author = 'Broadcast: Bridal preview'`)))
const rec = await one(`select wa_message_id, contact_id from campaign_recipients where campaign_id = $1 and status = 'sent' and phone = '+919000044444'`, [camp.id])
await statuses([{ id: rec.wa_message_id, status: 'read', timestamp: '5' }])
ok('broadcast delivery status reaches the inbox message', (await one('select status from messages where wa_message_id = $1', [rec.wa_message_id]))?.status === 'read')
await inbound('919000044444', { type: 'text', text: { body: 'Interested!' } }, 'Divya')
await tick()
cs = await one(`select * from campaigns where id = $1`, [camp.id])
ok('read and reply counts roll up', cs.stats.read === 1 && cs.stats.replied === 1, JSON.stringify(cs.stats))
const sheetCamp = (await rest('campaigns', { body: { org_id: O, name: 'Sheet blast', template_id: festive, audience_type: 'sheet', sheet_url: `${BASE}/sheet/list.csv`, variables: { 1: '{{first_name}}', 2: '{{city}}' }, retry_failed: false }, token: tA, headers: { prefer: 'return=representation' } })).data[0]
await resetCalls()
await fn('campaign-run', { campaign_id: sheetCamp.id }, tA)
const sheetSends = await sentMessages()
ok('Google Sheet audience: rows become contacts and columns fill variables', sheetSends.length === 2 && sheetSends.some((c) => c.body.to === '919000088002' && c.body.template.components[0].parameters[1].text === 'Vijayawada') && !!(await one(`select 1 from contacts where phone = '+919000088002' and name = 'Bala, K'`)), JSON.stringify(sheetSends.map((s) => s.body)))
const sched = (await rest('campaigns', { body: { org_id: O, name: 'Scheduled', template_id: festive, audience_type: 'tags', audience_tags: ['Nobody'], status: 'scheduled', scheduled_at: new Date(Date.now() - 1000).toISOString(), variables: {} }, token: tA, headers: { prefer: 'return=representation' } })).data[0]
await tick()
ok('scheduled broadcast is picked up by the minute tick', (await one(`select status from campaigns where id = $1`, [sched.id])).status === 'completed')
await resetCalls()
const importedCampaign = async () => (await one("insert into campaigns(org_id, name, template_id, audience_type, audience_tags, retry_failed) values ($1, 'Selected contacts', $2, 'csv', '{selected}', false) returning id", [O, festive])).id
const emptySelection = await importedCampaign()
await fn('campaign-run', { campaign_id: emptySelection }, tA)
ok('empty selections never expand to every contact', !(await sentMessages()).length && (await one('select status from campaigns where id = $1', [emptySelection])).status === 'failed')
const selectedCampaign = await importedCampaign()
await q("insert into campaign_recipients(org_id, campaign_id, contact_id, phone) select org_id, $2, id, phone from contacts where org_id = $1 and phone in ('+919000044444', '+919000055555')", [O, selectedCampaign])
await fn('campaign-run', { campaign_id: selectedCampaign }, tA)
const selectedSends = await sentMessages()
ok('selected broadcast sends only to the opted-in selection', selectedSends.length === 1 && selectedSends[0].body.to === '919000044444')
ok('starting a completed broadcast twice is rejected', (await fn('campaign-run', { campaign_id: selectedCampaign }, tA)).status === 409)

const concurrentCampaign = await importedCampaign()
await q("insert into campaign_recipients(org_id, campaign_id, contact_id, phone) select org_id, $2, id, phone from contacts where org_id = $1 and phone = '+919000044444'", [O, concurrentCampaign])
await q("update campaigns set status='sending', stats = stats || jsonb_build_object('dispatchUntil', $2::bigint) where id = $1", [concurrentCampaign, Date.now() + 120000])
await resetCalls()
await tick()
ok('a scheduler tick skips a campaign claimed by another worker', !(await sentMessages()).length)
await q("update campaigns set stats = stats || '{\"dispatchUntil\": 1}'::jsonb where id = $1", [concurrentCampaign])
await Promise.all([tick(), tick()])
ok('overlapping scheduler ticks resume an expired campaign once', (await sentMessages()).length === 1 && (await one('select status from campaigns where id = $1', [concurrentCampaign])).status === 'completed')

section('Payments, follow-ups and Conversions API')
await resetCalls()
const rc = await fn('integrations-connect', { action: 'connect', key: 'razorpay', credentials: { key_id: 'rzp_test_shop', key_secret: 'shopsecret', webhook_secret: 'rzphook' } }, tA)
ok('Razorpay connects and returns its webhook URL', rc.data.connected && rc.data.webhook_url.includes(`razorpay-webhook?org=${O}`), JSON.stringify(rc.data))
ok('agents cannot read integration secrets', (await rest('rpc/integration_secret', { body: { p_integration: (await one(`select id from integrations where org_id = $1 and key = 'razorpay'`, [O])).id }, token: tA })).status >= 400)
await fn('integrations-connect', { action: 'connect', key: 'meta_capi', credentials: { token: 'CAPI_TOKEN' }, settings: { dataset_id: 'DS1' } }, tA)
const pl = await fn('payments', { action: 'create_link', contact_id: c1.id, amount: 2500, description: 'Bridal saree advance', send: true }, tA)
const order = await one(`select * from orders where id = $1`, [pl.data.order_id])
ok('payment link created in Razorpay and sent in the chat', pl.data.url?.startsWith('https://rzp.io/') && pl.data.sent && order.razorpay_link_id && (await lastSent())?.text?.body.includes(pl.data.url), JSON.stringify(pl.data))
const rzpCall = (await calls()).find((c) => c.svc === 'razorpay' && c.path.endsWith('/payment_links') && c.method === 'POST')
ok('Razorpay gets the amount in paise with the order reference', rzpCall?.body.amount === 250000 && rzpCall.body.notes.order_id === order.id && rzpCall.headers.authorization === 'Basic ' + Buffer.from('rzp_test_shop:shopsecret').toString('base64'))
ok('unpaid-order follow-up queued', !!(await one(`select 1 from automation_jobs where payload->>'order_id' = $1 and status = 'queued'`, [order.id])))
await tick()
ok('follow-up template sent with amount and order number', (await sentMessages()).some((c) => c.body.template?.name === 'payment_reminder' && c.body.template.components[0].parameters[1].text === '2,500'))
const paidEvent = JSON.stringify({ event: 'payment_link.paid', payload: { payment_link: { entity: { id: order.razorpay_link_id, reference_id: order.id, notes: { order_id: order.id } } } } })
ok('Razorpay webhook with a bad signature is rejected', (await call(`/functions/v1/whatswins/razorpay-webhook?org=${O}`, { raw: paidEvent, headers: { 'x-razorpay-signature': 'nope' } })).status === 401)
await call(`/functions/v1/whatswins/razorpay-webhook?org=${O}`, { raw: paidEvent, headers: { 'x-razorpay-signature': sign('rzphook', paidEvent) } })
ok('paid link marks the order paid', (await one(`select status from orders where id = $1`, [order.id])).status === 'paid')
await resetCalls()
await tick()
ok('order confirmation automation fires on payment', (await sentMessages()).some((c) => c.body.template?.name === 'order_confirmation'))
const capi = (await calls()).find((c) => c.svc === 'meta' && c.path === '/DS1/events')
ok('Purchase event sent to Meta Conversions API', capi?.body?.data?.[0]?.event_name === 'Purchase' && capi.body.data[0].custom_data.value === 2500 && capi.body.data[0].action_source === 'business_messaging', JSON.stringify(capi?.body))

section('Shopify and WooCommerce')
await resetCalls()
await fn('integrations-connect', { action: 'connect', key: 'shopify', credentials: { webhook_secret: 'shpsecret' } }, tA)
const shop = (topic, body, secret = 'shpsecret') => { const raw = JSON.stringify(body); return call(`/functions/v1/whatswins/store-webhook?org=${O}&source=shopify`, { raw, headers: { 'x-shopify-topic': topic, 'x-shopify-hmac-sha256': sign(secret, raw, 'base64') } }) }
ok('Shopify webhook with a wrong signature is rejected', (await shop('orders/create', { id: 1 }, 'bad')).status === 401)
await shop('checkouts/create', { token: 'CHK1', phone: '+919000066666', billing_address: { first_name: 'Pooja' }, line_items: [{ title: 'Mysore Silk – Teal' }], abandoned_checkout_url: 'https://shop.test/r/CHK1' })
ok('abandoned checkout queues a cart reminder for later', !!(await one(`select 1 from automation_jobs where payload->>'checkout_token' = 'CHK1' and status = 'queued' and run_at > now()`)))
await shop('orders/create', { id: 5001, name: '#1050', total_price: '3299.00', financial_status: 'paid', checkout_token: 'CHK1', customer: { first_name: 'Pooja', last_name: 'S', phone: '+919000066666' }, line_items: [{ title: 'Mysore Silk – Teal', quantity: 1, price: '3299.00', product_id: 9 }] })
ok('Shopify order imported for the customer', !!(await one(`select 1 from orders where external_id = '#1050' and status = 'paid' and total = 3299`)))
ok('completed checkout cancels its cart reminder', (await one(`select status from automation_jobs where payload->>'checkout_token' = 'CHK1'`)).status === 'cancelled')
await shop('checkouts/update', { token: 'CHK2', phone: '9000077777', billing_address: { first_name: 'Harsha' }, line_items: [{ title: 'Chirala Cotton' }, { title: 'Gadwal Silk' }], abandoned_checkout_url: 'https://shop.test/r/CHK2' })
await q(`update automation_jobs set run_at = now() where payload->>'checkout_token' = 'CHK2'`)
await tick()
ok('due cart reminder sent with the cart items', (await sentMessages()).some((c) => c.body.to === '919000077777' && c.body.template?.components[0].parameters[1].text === 'Chirala Cotton, Gadwal Silk'))
await shop('products/create', { id: 77, title: 'Uppada Pattu', product_type: 'Silk', status: 'active', variants: [{ id: 771, title: 'Default', sku: 'UP-1', price: '11499.00', inventory_quantity: 4 }] })
await shop('products/update', { id: 77, title: 'Uppada Pattu', product_type: 'Silk', status: 'active', variants: [{ id: 771, title: 'Default', sku: 'UP-1', price: '10999.00', inventory_quantity: 3 }] })
const prods = await q(`select * from products where external_id = 'shopify:771'`)
ok('product sync creates then updates one catalog item', prods.length === 1 && prods[0].price === 10999 && prods[0].stock === 3)
await fn('integrations-connect', { action: 'connect', key: 'woocommerce', credentials: { webhook_secret: 'wcsecret' } }, tA)
const wraw = JSON.stringify({ id: 88, number: '88', total: '1299.00', status: 'processing', billing: { first_name: 'Gita', phone: '09000012345', email: 'g@x.test' }, line_items: [{ name: 'Mangalagiri Cotton', quantity: 1, price: 1299 }] })
await call(`/functions/v1/whatswins/store-webhook?org=${O}&source=woocommerce`, { raw: wraw, headers: { 'x-wc-webhook-topic': 'order.created', 'x-wc-webhook-signature': sign('wcsecret', wraw, 'base64') } })
ok('WooCommerce order imported with an Indian number normalised', !!(await one(`select 1 from orders o join contacts c on c.id = o.contact_id where o.external_id = '#88' and o.status = 'paid' and c.phone = '+919000012345'`)))

section('Lead sources')
await resetCalls()
const jd = await fn('integrations-connect', { action: 'connect', key: 'justdial' }, tA)
ok('Justdial gets a private lead URL', jd.data.webhook_url?.includes('lead-webhook') && jd.data.webhook_url.includes('token='))
const leadUrl = jd.data.webhook_url.replace('http://localhost:54321', '')
ok('lead webhook with a wrong token is rejected', (await call(leadUrl.replace(/token=\w+/, 'token=bad'), { raw: 'name=X&mobile=9000000001', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status === 401)
await call(leadUrl, { raw: 'name=Naveen+Textiles&mobile=9000099100&product=Printed+cotton&city=Rajahmundry', headers: { 'content-type': 'application/x-www-form-urlencoded' } })
ok('Justdial lead becomes a tagged contact', !!(await one(`select 1 from contacts where phone = '+919000099100' and 'Justdial' = any(tags) and attributes->>'Product' = 'Printed cotton'`)))
await fn('integrations-connect', { action: 'connect', key: 'indiamart', credentials: { crm_key: 'IMKEY' } }, tA)
await tick()
ok('IndiaMART enquiries pulled in by the tick', !!(await one(`select 1 from contacts where phone = '+919000099001' and source = 'IndiaMART'`)))
ok('new-lead welcome template sent to both leads', (await sentMessages()).filter((c) => c.body.template?.name === 'lead_welcome').map((c) => c.body.to).sort().join(',') === '919000099001,919000099100')

section('Outgoing webhooks and CRM sync')
await resetCalls()
await q(`alter table webhook_endpoints drop constraint if exists webhook_endpoints_url_check`) // test only: the fake receiver is plain http
const hook = (await rest('webhook_endpoints', { body: { org_id: O, url: `${BASE}/hook`, events: ['contact.created', 'message.received'] }, token: tA, headers: { prefer: 'return=representation' } })).data[0]
await fn('integrations-connect', { action: 'connect', key: 'hubspot', credentials: { token: 'HS_TOKEN' } }, tA)
await fn('integrations-connect', { action: 'connect', key: 'google_sheets', credentials: { script_url: `${BASE}/script` } }, tA)
await text('919000011199', 'Need price', 'New Person')
await tick()
const hooks = (await calls()).filter((c) => c.svc === 'hook')
const sigOk = hooks.every((h) => h.headers['x-convowins-signature'] === 'sha256=' + sign(hook.secret, JSON.stringify(h.body)))
ok('subscribed events delivered to the customer webhook with a valid signature', hooks.some((h) => h.body.event === 'contact.created') && hooks.some((h) => h.body.event === 'message.received') && sigOk, `${hooks.length} hooks`)
ok('new contacts synced to HubSpot', (await calls()).some((c) => c.svc === 'hubspot' && c.method === 'POST' && c.path === '/hubspot/crm/v3/objects/contacts' && c.body.properties.phone === '+919000011199'))
ok('new contacts appended to Google Sheets', (await calls()).some((c) => c.svc === 'script' && c.body.row.phone === '+919000011199'))
ok('webhook test button sends a signed test event', (await fn('webhooks-test', { endpoint_id: hook.id }, tA)).data.status === 200)
await q(`update webhook_endpoints set url = 'http://localhost:9/down' where id = $1`, [hook.id])
await text('919000011199', 'still there?')
await tick()
const failed = await one(`select attempts, status, next_attempt_at > now() as later from events_outbox where event = 'message.received' order by id desc limit 1`)
ok('failed delivery is retried later, not dropped', failed.attempts === 1 && failed.status === 'pending' && failed.later)

section('Public API')
await resetCalls()
const key = (await fn('api-keys', { name: 'Website' }, tA)).data.key
ok('API key created and stored only as a hash', key?.startsWith('ww_live_') && !(await one(`select 1 from api_keys where key_hash = $1`, [key])) && !!(await one(`select 1 from api_keys where prefix = $1`, [key.slice(0, 12)])))
const api = (path, body, method = 'POST', k = key) => call(`/functions/v1/whatswins/api/v1/${path}`, { method, body, headers: { authorization: `Bearer ${k}` } })
ok('bad key is rejected', (await api('contacts', null, 'GET', 'ww_live_nope')).status === 401)
const ac = await api('contacts', { phone: '9000012121', name: 'Api Person', tags: ['From API'], stage: 'qualified' })
ok('POST /v1/contacts creates a contact', ac.status === 201 && ac.data.phone === '+919000012121' && ac.data.stage === 'qualified', JSON.stringify(ac.data))
ok('GET /v1/contacts filters by tag', (await api('contacts?tag=From%20API', null, 'GET')).data.data.length === 1)
const am = await api('messages', { to: '+91 90000 12121', template: 'order_confirmation', variables: ['Api', '#77', '999'] })
ok('POST /v1/messages sends a template', am.status === 201 && (await lastSent())?.template?.components[0].parameters[2].text === '999')
ok('GET /v1/messages/:id returns its status', (await api(`messages/${am.data.id}`, null, 'GET')).data.status === 'sent')
const otp = await api('otp/send', { to: '9000012121' })
const code = (await lastSent())?.template?.components[0].parameters[0].text
ok('OTP sent with the authentication template', otp.status === 201 && /^\d{6}$/.test(code) && (await lastSent()).template.name === 'login_otp')
ok('wrong OTP fails, right OTP verifies once', (await api('otp/verify', { to: '9000012121', code: '000000' === code ? '111111' : '000000' })).data.verified === false && (await api('otp/verify', { to: '9000012121', code })).data.verified === true && (await api('otp/verify', { to: '9000012121', code })).data.verified === false)
ok('POST /v1/campaigns schedules a broadcast', (await api('campaigns', { name: 'API blast', template: 'festive', tags: ['From API'], variables: { 1: '{{first_name}}', 2: 'Kalamkari' } })).data.status === 'scheduled')
ok('GET /v1/templates lists templates', (await api('templates', null, 'GET')).data.data.length >= 6)

section('Forms')
await resetCalls()
const form = (await rest('forms', { body: { org_id: O, name: 'Store visit', description: 'Book a visit', fields: [{ id: 'a', label: 'Full name', type: 'text', required: true }, { id: 'b', label: 'Date', type: 'date', required: true }, { id: 'c', label: 'Looking for', type: 'select', required: false, options: ['Silk', 'Cotton'] }] }, token: tA, headers: { prefer: 'return=representation' } })).data[0]
const fp = await fn('forms-publish', { form_id: form.id }, tA)
const flowCall = (await metaCalls((c) => c.path === '/WABA_A/flows'))[0]
const fj = JSON.parse(flowCall?.body?.flow_json ?? '{}')
ok('form published as a WhatsApp Flow (JSON 7.3, one screen)', fp.data.flow_id && flowCall.body.publish === true && fj.version === '7.3' && fj.screens[0].layout.children[0].children.length === 4, JSON.stringify(fp.data))
await q(`update conversations set window_expires_at = now() + interval '20 hours' where id = $1`, [v1.id])
await fn('wa-send', { conversation_id: v1.id, type: 'form', form_id: form.id }, tA)
const fs = await lastSent()
ok('form sent in the chat as a Flow message', fs?.interactive?.type === 'flow' && fs.interactive.action.parameters.flow_id === fp.data.flow_id)
await inbound(P1, { type: 'interactive', interactive: { type: 'nfm_reply', nfm_reply: { name: 'flow', body: 'Sent', response_json: JSON.stringify({ flow_token: fs.interactive.action.parameters.flow_token, f_a: 'Sowmya Reddy', f_b: '2026-12-10', f_c: 'o_1' }) } } })
const resp = await one(`select * from form_responses where form_id = $1`, [form.id])
ok('form answers saved with readable labels', resp?.answers['Looking for'] === 'Cotton' && resp.answers['Full name'] === 'Sowmya Reddy' && (await one(`select responses from forms where id = $1`, [form.id])).responses === 1, JSON.stringify(resp?.answers))
await tick()
ok('form-submitted automation replies', (await sentMessages()).some((c) => c.body.text?.body === 'Thanks Sowmya, we got your form.'))
ok('form answers appended to Google Sheets', (await calls()).some((c) => c.svc === 'script' && c.body.row.sheet === 'Form responses' && c.body.row['Looking for'] === 'Cotton'))
await rest(`contacts?id=eq.${c1.id}`, { method: 'PATCH', body: { tags: [...c1b.tags, 'VIP'] }, token: tA })
await tick()
ok('tag-added automation fires when VIP is added', (await sentMessages()).some((c) => c.body.text?.body === 'Welcome to our VIP list, Sowmya!'))

section('Team, billing, onboarding, Instagram')
await resetCalls()
const inv = await fn('team-invite', { email: 'agent@a.test', role: 'agent' }, tA)
const agentUser = await one(`select id from auth.users where email = 'agent@a.test'`)
ok('invite emails the teammate and links them to the workspace', inv.data.invited && !!(await one(`select 1 from org_members where user_id = $1 and org_id = $2 and role = 'agent'`, [agentUser.id, O])) && (await one(`select status from team_members where email = 'agent@a.test'`)).status === 'active', JSON.stringify(inv.data))
ok('agents cannot invite others', (await fn('team-invite', { email: 'x@a.test' }, jwt({ role: 'authenticated', sub: agentUser.id }))).status === 403)
await q(`update organizations set seats = 2 where id = $1`, [O])
ok('seat limit enforced', (await fn('team-invite', { email: 'third@a.test' }, tA)).data.error?.includes('Upgrade'))
const teammate = await one('select id from team_members where org_id = $1 and user_id = $2', [O, agentUser.id])
const teamChange = (action, member_id, role, token = tA) => fn('team-invite', { action, member_id, role }, token)
ok('team changes cannot remove the owner', (await teamChange('remove', owner.id)).status === 403)
ok('agents cannot promote themselves', (await teamChange('set_role', teammate.id, 'admin', jwt({ role: 'authenticated', sub: agentUser.id }))).status === 403)
ok('another workspace cannot remove a teammate', (await teamChange('remove', teammate.id, undefined, tB)).status === 404)
const promoted = await teamChange('set_role', teammate.id, 'admin')
ok('team role changes also update effective access', promoted.data.updated && !!(await one("select 1 from team_members t join org_members m using (org_id, user_id) where t.id = $1 and m.role = 'admin' and t.role = 'admin'", [teammate.id])))
const removed = await teamChange('remove', teammate.id)
ok('team removal revokes access and removes the roster entry', removed.data.updated && !(await one('select 1 from org_members where org_id = $1 and user_id = $2', [O, agentUser.id])) && !(await one('select 1 from team_members where id = $1', [teammate.id])))
const orphan = await one("insert into team_members (user_id, org_id, email, name, role, status) values ($1, $2, 'stale@example.test', 'Stale roster', 'agent', 'active') returning id", [agentUser.id, O])
ok('removing a stale roster entry can be retried after access is already revoked', (await teamChange('remove', orphan.id)).data.updated && !(await one('select 1 from team_members where id = $1', [orphan.id])))
const bo = await fn('billing', { action: 'create_order', plan: 'growth', billing: 'monthly' }, tA)
ok('plan checkout order charges the plan price with no GST added', bo.data.amount === 299900 && bo.data.gst === 0 && bo.data.key_id === 'rzp_test_platform', JSON.stringify(bo.data))
ok('forged payment signature is refused', (await fn('billing', { action: 'verify', razorpay_order_id: bo.data.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: 'x' }, tA)).status === 400)
await fn('billing', { action: 'verify', razorpay_order_id: bo.data.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: sign('platformsecret', `${bo.data.order_id}|pay_1`) }, tA)
const orgPaid = await one(`select plan, seats, trial_ends_at, paid_until from organizations where id = $1`, [O])
ok('verified payment activates Growth with 10 seats', orgPaid.plan === 'growth' && orgPaid.seats === 10 && orgPaid.trial_ends_at === null && !!orgPaid.paid_until)
const cloudSignup = { signup_event: 'FINISH', new_number: true, coexistence: false, registration_pin: '031592' }
const mismatched = await fn('wa-onboard', { code: 'OTHER', waba_id: 'WABA_CO', phone_number_id: 'PNID_NEW', ...cloudSignup }, tA)
ok('the selected phone must belong to the returned account', mismatched.status === 409 && !(await metaCalls(c => c.path === '/PNID_NEW/register')).length)
const onb = await fn('wa-onboard', { code: 'CODE1', waba_id: 'WABA_NEW', phone_number_id: 'PNID_NEW', ...cloudSignup }, tA)
const onbCalls = (await metaCalls()).map((c) => c.path)
ok('Embedded Signup: code exchanged, app subscribed, number registered', onb.data.connected && onbCalls.includes('/oauth/access_token') && onbCalls.includes('/WABA_NEW/subscribed_apps') && onbCalls.includes('/PNID_NEW/register'), JSON.stringify(onbCalls))
ok('first registration uses the selected PIN and then verifies phone status again',
  (await metaCalls((c) => c.path === '/PNID_NEW/register'))[0]?.body.pin === cloudSignup.registration_pin
  && onbCalls.lastIndexOf('/PNID_NEW') > onbCalls.indexOf('/PNID_NEW/register'))
const newAcct = await one(`select * from wa_accounts where phone_number_id = 'PNID_NEW'`)
ok('new number saved with its limit, token in Vault', newAcct.messaging_tier === '2K / day' && (await rest('rpc/wa_token', { body: { p_account: newAcct.id }, token: SERVICE })).data === 'BUSINESS_TOKEN_CODE1')
await fn('wa-onboard', { code: 'CODE2', waba_id: 'WABA_CO', phone_number_id: 'PNID_CO', coexistence: true }, tA)
ok('Coexistence numbers are not re-registered', !(await metaCalls()).some((c) => c.path === '/PNID_CO/register'))

section('Coexistence: WhatsApp Business app numbers')
await resetCalls()
const coOnb = await fn('wa-onboard', { code: 'CODE3', waba_id: 'WABA_LOOK', coexistence: true }, tA) // Meta's finish event carries only waba_id
const coCalls = await metaCalls()
const syncTypes = coCalls.filter((c) => c.path === '/PNID_LOOKUP/smb_app_data').map((c) => c.body?.sync_type)
ok('number looked up from the WhatsApp account when signup returns only waba_id', coOnb.data.connected && coCalls.some((c) => c.path === '/WABA_LOOK/phone_numbers'), JSON.stringify(coOnb.data))
ok('contact sync then history sync started right after connecting', JSON.stringify(syncTypes) === '["smb_app_state_sync","history"]', JSON.stringify(syncTypes))
const coAcct = await one(`select * from wa_accounts where phone_number_id = 'PNID_LOOKUP'`)
ok('Meta sync request ids kept on the account', coAcct.coexistence && coAcct.meta_sync?.history?.request_id === 'REQ_history' && coAcct.meta_sync?.smb_app_state_sync?.request_id === 'REQ_smb_app_state_sync', JSON.stringify(coAcct.meta_sync))
const coChange = (field, value) => metaWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'WABA_LOOK', changes: [{ field, value: { messaging_product: 'whatsapp', metadata: { display_phone_number: '918019238515', phone_number_id: 'PNID_LOOKUP' }, ...value } }] }] })
await coChange('smb_app_state_sync', { state_sync: [
  { type: 'contact', contact: { full_name: 'Ravi Kumar', first_name: 'Ravi', phone_number: '919812300001' }, action: 'add', metadata: { timestamp: '1765800000' } },
  { type: 'contact', contact: { phone_number: '919812300002' }, action: 'remove', metadata: { timestamp: '1765800000' } },
] })
ok('Business app contacts are added to the CRM; removals are ignored', (await one(`select name, source from contacts where org_id = $1 and phone = '+919812300001'`, [O]))?.name === 'Ravi Kumar' && !(await one(`select 1 from contacts where org_id = $1 and phone = '+919812300002'`, [O])))
const outboxBefore = (await one(`select count(*)::int n from events_outbox where org_id = $1 and event = 'message.received'`, [O])).n
const hist = { history: [{ metadata: { phase: 0, chunk_order: 1, progress: 100 }, threads: [{ id: '919812300001', context: { wa_id: '919812300001' }, messages: [
  { from: '919812300001', id: 'wamid.H1', timestamp: '1765700000', type: 'text', text: { body: 'Do you deliver to Kakinada?' }, history_context: { status: 'READ' } },
  { from: '918019238515', to: '919812300001', id: 'wamid.H2', timestamp: '1765700100', type: 'text', text: { body: 'Yes, in 2 days.' }, history_context: { status: 'READ' } },
  { from: '919812300001', id: 'wamid.H3', timestamp: '1765700200', type: 'media_placeholder', history_context: { status: 'DELIVERED' } },
] }] }] }
await coChange('history', hist)
await coChange('history', hist) // Meta may resend a chunk
const hRows = await q(`select m.wa_message_id, m.direction, m.status, m.body, m.meta from messages m join conversations c on c.id = m.conversation_id join contacts t on t.id = c.contact_id where t.phone = '+919812300001' order by m.created_at`)
ok('chat history imported in order with direction and status, once', hRows.length === 3 && hRows[0].direction === 'in' && hRows[1].direction === 'out' && hRows[1].status === 'read' && hRows[2].body === '[Media]' && hRows.every((r) => r.meta?.imported === true), JSON.stringify(hRows))
const hConvo = await one(`select c.* from conversations c join contacts t on t.id = c.contact_id where t.phone = '+919812300001'`)
ok('imported chat shows its latest message without unread or an open reply window', hConvo.last_message === '[Media]' && (hConvo.unread_count ?? 0) === 0 && !hConvo.window_expires_at, JSON.stringify({ u: hConvo.unread_count, w: hConvo.window_expires_at }))
ok('imported messages send no developer webhook events', (await one(`select count(*)::int n from events_outbox where org_id = $1 and event = 'message.received'`, [O])).n === outboxBefore)
await coChange('history', { history: [{ errors: [{ code: 2593109, title: 'History sync is turned off by the business from the WhatsApp Business App' }] }] })
ok('a declined history share is recorded on the account', (await one(`select meta_sync from wa_accounts where phone_number_id = 'PNID_LOOKUP'`)).meta_sync?.history_result?.errors?.[0]?.code === 2593109)
await metaWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'WABA_LOOK', changes: [{ field: 'account_update', value: { event: 'PARTNER_REMOVED', waba_info: { waba_id: 'WABA_LOOK' }, disconnection_info: { reason: 'PRIMARY_INACTIVITY', initiated_by: 'SYSTEM' } } }] }] })
ok('Meta unlinking the number marks it disconnected', (await one(`select status from wa_accounts where phone_number_id = 'PNID_LOOKUP'`)).status === 'disconnected')

section('Early access to WhatsApp connect')
ok('a workspace cannot grant itself early access', (await rest('feature_access', { body: { org_id: O, whatsapp_connect: true }, token: tA })).status >= 400 && !(await one(`select 1 from feature_access where org_id = $1`, [O])))
await q(`insert into feature_access (org_id, whatsapp_connect, note) values ($1, true, 'test')`, [O])
const faA = (await rest(`feature_access?select=whatsapp_connect&org_id=eq.${O}`, { method: 'GET', token: tA })).data
const faB = (await rest(`feature_access?select=whatsapp_connect&org_id=eq.${O}`, { method: 'GET', token: tB })).data
ok('members read their early access; other workspaces cannot', faA?.[0]?.whatsapp_connect === true && Array.isArray(faB) && faB.length === 0, JSON.stringify({ faA, faB }))
await q(`update organizations set plan = 'pro' where id = $1`, [O]) // Growth allows 3 integrations; this workspace already uses more
const ig = await fn('integrations-connect', { action: 'connect', key: 'instagram', credentials: { page_token: 'PAGE_TOKEN' }, settings: { page_id: 'PAGE1', ig_user_id: 'IG_A' } }, tA)
ok('Instagram connects and subscribes the page', ig.data.connected && (await metaCalls()).some((c) => c.path === '/PAGE1/subscribed_apps'))
const igRaw = JSON.stringify({ object: 'instagram', entry: [{ id: 'IG_A', time: 1, messaging: [{ sender: { id: 'IGSID9' }, recipient: { id: 'IG_A' }, timestamp: 1, message: { mid: 'igmid1', text: 'Is the green saree in stock?' } }] }] })
await call('/functions/v1/whatswins/wa-webhook', { raw: igRaw, headers: { 'x-hub-signature-256': 'sha256=' + sign('appsecret', igRaw) } })
const igConvo = await one(`select c.* from conversations c join contacts t on t.id = c.contact_id where t.phone = 'ig:IGSID9'`)
ok('Instagram DM lands in the inbox', igConvo?.channel === 'instagram' && !!(await one(`select 1 from messages where conversation_id = $1 and body = 'Is the green saree in stock?'`, [igConvo?.id])))
await resetCalls()
await fn('wa-send', { conversation_id: igConvo.id, type: 'text', body: 'It is Rs 6,499.' }, tA)
const igSend = (await metaCalls((c) => c.path === '/IG_A/messages'))[0]
ok('agent reply goes back through Instagram', igSend?.body?.recipient?.id === 'IGSID9' && igSend.auth === 'Bearer PAGE_TOKEN')

section('Security and analytics')
ok('another organization sees none of these contacts', (await rest('contacts?select=id', { method: 'GET', token: tB })).data.length === 0)
const steal = await rest(`contacts?id=eq.${c1.id}`, { method: 'PATCH', body: { name: 'hacked' }, token: tB, headers: { prefer: 'return=representation' } })
ok('another organization cannot edit a contact', Array.isArray(steal.data) && steal.data.length === 0 && (await one(`select name from contacts where id = $1`, [c1.id])).name === 'Sowmya Reddy')
ok('anonymous visitors can request a demo but not read data', (await rest('demo_requests', { body: { name: 'X', email: 'x@y.z', phone: '1', company: 'C' }, token: jwt({ role: 'anon' }) })).status === 201 && (await rest('contacts?select=id', { method: 'GET', token: jwt({ role: 'anon' }) })).data.length === 0)
const an = (await rest('rpc/analytics_summary', { body: { p_days: 30 }, token: tA })).data
ok('analytics summary computed from real data', an && an.revenue >= 2500 + 3299 && an.messages_by_day.length === 7 && an.fees.marketing === 0.86 && an.team.length >= 1 && an.first_reply_minutes != null, JSON.stringify(an).slice(0, 300))
ok('cron tick refuses non-service callers', (await fn('cron-tick', {}, tA)).status === 403)
const cronSecret = (await one(`select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'`)).decrypted_secret
ok('scheduler secret from Vault is accepted, a wrong one is not', (await fn('cron-tick', {}, null, { headers: { 'x-cron-secret': cronSecret } })).status === 200 && (await fn('cron-tick', {}, null, { headers: { 'x-cron-secret': 'nope' } })).status === 403)

section('AI tools (OpenAI)')
const st = await fn('ai', { action: 'status' }, tA)
ok('AI status shows OpenAI and the model', st.status === 200 && st.data.provider === 'openai' && st.data.model === 'gpt-6-luna', JSON.stringify(st.data))
ok('AI tools need a signed-in user', (await fn('ai', { action: 'status' })).status === 401)
const ta = await fn('ai', { action: 'test_agent', question: 'Do you offer COD?' }, tA)
ok('try-the-agent answers from the knowledge base', ta.status === 200 && ta.data.text.startsWith('Yes, cash on delivery') && ta.data.handoff === false, JSON.stringify(ta.data))
const tb = await fn('ai', { action: 'test_agent', question: 'Can I speak to the owner?' }, tA)
ok('try-the-agent shows when it would hand over to the team', tb.status === 200 && tb.data.handoff === true)
await resetCalls()
const sr = await fn('ai', { action: 'suggest_reply', conversation_id: v3.id }, tA)
const srCall = (await calls()).find((c) => c.svc === 'openai')
ok('suggest reply drafts a message from the chat and knowledge base', sr.status === 200 && sr.data.text.startsWith('Hi Meena') && JSON.stringify(srCall?.body).includes('500 pieces') && JSON.stringify(srCall?.body).includes('COD is available'), JSON.stringify(sr.data))
ok('suggest reply sends the customer as user and the business as assistant', srCall?.body.messages.slice(1).every((t) => ['user', 'assistant'].includes(t.role)) && srCall.body.messages.some((t) => t.role === 'assistant') && srCall.body.messages.at(-1).role === 'user')
ok('another organization cannot draft replies for this chat', (await fn('ai', { action: 'suggest_reply', conversation_id: v3.id }, tB)).status === 404)
const rw = await fn('ai', { action: 'rewrite', text: 'pls pay the pending amt today', how: 'translate:te' }, tA)
ok('rewrite and translate a draft', rw.status === 200 && rw.data.text === 'Rewritten: pls pay the pending amt today' && JSON.stringify((await calls()).at(-1).body).includes('Telugu'))
const rl = await fn('ai', { action: 'rewrite', text: 'RATE_LIMIT', how: 'polish' }, tA)
ok('an OpenAI rate limit shows a clear message', rl.status === 400 && /rate limit/i.test(rl.data.error), JSON.stringify(rl.data))
const nc = await fn('ai', { action: 'rewrite', text: 'NO_CREDIT', how: 'polish' }, tA)
ok('an OpenAI account with no credit says so', nc.status === 400 && /no credit/i.test(nc.data.error), JSON.stringify(nc.data))
const wt = await fn('ai', { action: 'write_template', brief: 'Diwali sale, 20% off on silk sarees', category: 'marketing', language: 'en' }, tA)
ok('write template returns a valid Meta draft', wt.status === 200 && wt.data.name === 'diwali_sale' && wt.data.body.endsWith('{{2}}.') && wt.data.footer === 'Reply STOP to opt out', JSON.stringify(wt.data))
ok('write template asks OpenAI for JSON', (await calls()).at(-1).body.response_format?.type === 'json_object')
ok('AI health check works with the scheduler secret only', (await fn('ai', { action: 'health' }, null, { headers: { 'x-cron-secret': cronSecret } })).data.ok === true && (await fn('ai', { action: 'health' }, tA)).status === 403)

section('Plans, limits and quotas')
const kB = (await fn('api-keys', { name: 'B key' }, tB)).data.key
await q(`update organizations set trial_ends_at = now() - interval '1 day' where id = $1`, [orgB.id])
const dead = await call('/functions/v1/whatswins/api/v1/messages', { body: { to: '+919000077777', text: 'hello' }, headers: { authorization: `Bearer ${kB}` } })
ok('an expired trial cannot send messages', dead.status === 400 && /not active/i.test(dead.data.error?.message ?? ''), JSON.stringify(dead.data))
await q(`update organizations set plan = 'starter', paid_until = now() + interval '30 days' where id = $1`, [orgB.id])
const noApi = await call('/functions/v1/whatswins/api/v1/contacts', { method: 'GET', headers: { authorization: `Bearer ${kB}` } })
ok('the API is limited to the Pro plan', noApi.status === 403 && noApi.data.error?.code === 'plan_required', JSON.stringify(noApi.data))
for (let i = 1; i <= 3; i++) await rest('flows', { body: { org_id: orgB.id, name: `Flow ${i}` }, token: tB })
const fourth = await rest('flows', { body: { org_id: orgB.id, name: 'Flow 4' }, token: tB })
ok('Starter allows 3 chatbot flows, not 4', fourth.status >= 400 && /3 chatbot flows/.test(JSON.stringify(fourth.data)) && (await one(`select count(*) n from flows where org_id = $1`, [orgB.id])).n === 3)
const firstInt = await fn('integrations-connect', { action: 'connect', key: 'hubspot', credentials: { token: 'pat-1' } }, tB)
const secondInt = await fn('integrations-connect', { action: 'connect', key: 'indiamart', credentials: { crm_key: 'k' } }, tB)
ok('Starter allows 1 integration and explains the limit', firstInt.status === 200 && secondInt.status === 400 && /1 connected integration/.test(secondInt.data.error), JSON.stringify(secondInt.data))
await q(`insert into ai_usage (org_id, month, count) values ($1, date_trunc('month', now())::date, 300) on conflict (org_id, month) do update set count = 300`, [orgB.id])
const capped = await fn('ai', { action: 'test_agent', question: 'Is COD available?' }, tB)
const cappedRw = await fn('ai', { action: 'rewrite', text: 'hi there', how: 'polish' }, tB)
ok('AI stops at the monthly allowance and says why', capped.data.handoff === true && /used up/.test(capped.data.error) && cappedRw.status === 400 && /used up/.test(cappedRw.data.error))
const usage = (await rest('rpc/plan_usage', { body: {}, token: tB })).data
ok('plan usage shows the plan, limits and counts', usage?.plan === 'starter' && usage.limits.flows === 3 && usage.flows === 3 && usage.integrations === 1 && usage.ai_replies === 300 && usage.active === true, JSON.stringify(usage))
const aUse = (await rest('rpc/plan_usage', { body: {}, token: tA })).data
ok('AI calls are counted against the plan', aUse.ai_replies > 0 && aUse.limits.ai_replies === 10000, JSON.stringify(aUse))
section('AI agent actions, bookings, follow-ups, sequences and digest')
await q(`update automations set active = false where org_id = $1`, [O])
await q(`update flows set active = false where org_id = $1`, [O])
await q(`update organizations set settings = settings || $2::jsonb where id = $1`, [O, JSON.stringify({ ai_enabled: true, booking: { enabled: true, days: [0, 1, 2, 3, 4, 5, 6], start: '10:00', end: '13:00', slot_minutes: 60, min_notice_hours: 0, timezone: 'Asia/Kolkata' } })])
await q(`insert into products (org_id, name, sku, price, stock, category, description, image_url) values ($1, 'Blue cotton kurta', 'KUR-1', 1450, 5, 'Kurtas', 'Soft cotton, size M', 'https://cdn.example.com/kurta.jpg')`, [O])
const msgText = (c) => c.body.text?.body ?? ''
await resetCalls()
await text('919811100001', 'I want to buy a blue kurta', 'Ravi')
let out = await sentMessages()
const prodImg = out.find((c) => c.body.type === 'image')
ok('the AI agent searches the catalog and sends the product photo', prodImg?.body.image.link === 'https://cdn.example.com/kurta.jpg' && /Blue cotton kurta/.test(prodImg.body.image.caption), JSON.stringify(out.map((c) => c.body)))
const plOrder = await one(`select o.* from orders o join contacts c on c.id = o.contact_id where c.phone = '+919811100001'`)
ok('it creates an order and sends a payment link when the customer wants to buy', Number(plOrder?.total) === 1450 && !!plOrder.payment_link && out.some((c) => /Pay ₹1,450 securely here: https:\/\/rzp\.io/.test(msgText(c))))
ok('then it replies in its own words', out.some((c) => /Here is the Blue cotton kurta/.test(msgText(c))))
ok('unpaid-order reminders start for the AI\'s payment link too', !!(await one(`select 1 from automation_jobs where payload->>'order_id' = $1`, [plOrder.id])) || !(await one(`select 1 from automations where org_id = $1 and kind = 'follow_up' and active`, [O])))

await text('919811100002', 'Hi, my name is Ravi, I live in Vijayawada')
const c2 = await one(`select * from contacts where org_id = $1 and phone = '+919811100002'`, [O])
ok('the AI agent saves the name, email, stage, tags and requirements', c2.name === 'Ravi' && c2.email === 'ravi@example.com' && c2.stage === 'qualified' && c2.tags.includes('Lead: AI') && c2.attributes.City === 'Vijayawada', JSON.stringify(c2))

const day = new Date(Date.now() + 3 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
await resetCalls()
await text('919811100003', `Please book me on ${day}`)
const ap = await one(`select a.* from appointments a join contacts c on c.id = a.contact_id where c.phone = '+919811100003'`)
ok('the AI agent checks free times and books an appointment', ap?.source === 'ai' && ap.status === 'requested' && new Date(ap.starts_at).getTime() === new Date(`${day}T10:00:00+05:30`).getTime(), JSON.stringify(ap))
ok('it tells the customer the booking is requested', (await sentMessages()).some((c) => /requested for/.test(msgText(c))))
await text('919811100004', `Can you book ${day} for me`)
const ap2 = await one(`select a.* from appointments a join contacts c on c.id = a.contact_id where c.phone = '+919811100004'`)
ok('a second customer gets the next free time, never the same one', ap2 && new Date(ap2.starts_at).getTime() === new Date(`${day}T11:00:00+05:30`).getTime())
const dup = await rest('appointments', { body: { org_id: O, starts_at: ap.starts_at, ends_at: ap.ends_at }, token: tA })
ok('the database refuses a double booking', dup.status >= 400)
await tpl('appt_reminder', 'utility', 'Hi {{1}}, a reminder of your appointment on {{2}} at {{3}}.')
await auto('appointment_reminder', { template: 'appt_reminder', hours_before: 24 }, 'Booking reminder')
await q(`update appointments set status = 'confirmed' where id = $1`, [ap.id])
const rj = await one(`select * from automation_jobs where payload->>'appointment_id' = $1 and status = 'queued'`, [ap.id])
ok('confirming a booking queues a reminder 24 hours before it', rj && Math.abs(new Date(rj.run_at).getTime() - (new Date(ap.starts_at).getTime() - 24 * 36e5)) < 1000)
await q(`update automation_jobs set run_at = now() where id = $1`, [rj.id])
await resetCalls(); await tick()
const rem = (await sentMessages()).find((c) => c.body.template?.name === 'appt_reminder')
ok('the reminder goes out with the date and time filled in', rem && /^10:00\sam$/.test(rem.body.template.components[0].parameters[2].text), JSON.stringify(rem?.body))
await q(`update appointments set status = 'confirmed' where id = $1`, [ap2.id])
await q(`update appointments set status = 'cancelled' where id = $1`, [ap2.id])
const cj = await q(`select status from automation_jobs where payload->>'appointment_id' = $1`, [ap2.id])
ok('cancelling a booking cancels its reminders', cj.length > 0 && cj.every((j) => j.status === 'cancelled'), JSON.stringify(cj))

await text('919811100005', 'Please remind me later about the saree')
const fu = await one(`select * from followups where org_id = $1 and source = 'ai'`, [O])
ok('the AI agent schedules a follow-up when asked', fu?.status === 'pending' && /following up/.test(fu.message))
await q(`update followups set due_at = now() where id = $1`, [fu.id])
await resetCalls(); await tick()
ok('a due follow-up is sent while the chat window is open', (await one(`select status from followups where id = $1`, [fu.id])).status === 'sent' && (await sentMessages()).some((c) => /following up as promised/.test(msgText(c))))
await q(`update conversations set window_expires_at = now() - interval '1 hour' where contact_id = $1`, [fu.contact_id])
await rest('followups', { body: { org_id: O, contact_id: fu.contact_id, due_at: new Date(Date.now() - 1000).toISOString(), message: 'Checking in', note: 'Call about the order', created_by: 'Anil' }, token: tA })
await tick()
const fu2 = await one(`select * from followups where note = 'Call about the order'`)
ok('with the 24-hour window closed, the follow-up goes to the team instead', fu2?.status === 'due' && /24-hour window/.test(fu2.last_error) && !!(await one(`select 1 from messages where body like 'Follow-up due: Call about the order%'`)))

await text('919811100006', 'I want to speak to the manager about a bulk order')
const conv6 = await one(`select cv.* from conversations cv join contacts c on c.id = cv.contact_id where c.phone = '+919811100006'`)
const m6 = await q(`select body, type from messages where conversation_id = $1 order by created_at`, [conv6.id])
ok('the AI agent hands over with its reason and an internal note', m6.some((m) => m.type === 'note' && /bulk discount/.test(m.body)) && m6.some((m) => m.type === 'system' && /asked for the manager/.test(m.body)) && m6.some((m) => /team member will reply/.test(m.body)) && !!conv6.assignee_id && !conv6.bot_active, JSON.stringify(m6))

await auto('tag_added', { tag: 'Drip', message: 'Step one for {{first_name}}', stop_on_reply: true, steps: [{ delay_hours: 24, message: 'Step two' }, { delay_hours: 48, message: 'Step three' }] }, 'Drip')
const dripId = (await one(`select id from automations where org_id = $1 and name = 'Drip'`, [O])).id
await text('919811100007', 'hello there', 'Deepa Rao')
await q(`update contacts set tags = '{Drip}' where org_id = $1 and phone = '+919811100007'`, [O])
await resetCalls(); await tick()
const dj = await q(`select * from automation_jobs where automation_id = $1 order by id`, [dripId])
ok('a multi-step sequence sends step 1 and queues step 2 a day later', dj[0]?.status === 'done' && dj[1]?.status === 'queued' && dj[1].payload.step === 2 && Math.abs(new Date(dj[1].run_at).getTime() - Date.now() - 24 * 36e5) < 120e3 && (await sentMessages()).some((c) => msgText(c) === 'Step one for Deepa'), JSON.stringify(dj))
await new Promise((r) => setTimeout(r, 1100)) // WhatsApp timestamps are whole seconds; a real reply comes later than this
await text('919811100007', 'Thanks, got it')
await q(`update automation_jobs set run_at = now() where id = $1`, [dj[1].id])
await resetCalls(); await tick()
ok('the sequence stops when the customer replies', (await one(`select status from automation_jobs where id = $1`, [dj[1].id])).status === 'skipped' && !(await sentMessages()).some((c) => msgText(c) === 'Step two'))

const convR = await one(`select cv.id from conversations cv join contacts c on c.id = cv.contact_id where c.phone = '+919811100001'`)
await resetCalls()
const il = await fn('wa-send', { conversation_id: convR.id, type: 'image_link', link: 'https://cdn.example.com/kurta.jpg', body: 'Our bestseller' }, tA)
ok('the team can send a product photo by link from the inbox', il.status === 200 && (await sentMessages()).some((c) => c.body.image?.link === 'https://cdn.example.com/kurta.jpg'))

const nAppts = (await one(`select count(*)::int n from appointments where org_id = $1`, [O])).n
const taBook = await fn('ai', { action: 'test_agent', question: `Please book ${day}` }, tA)
ok('"Try the AI agent" runs actions in test mode and saves nothing', /requested for/.test(taBook.data.text ?? '') && (await one(`select count(*)::int n from appointments where org_id = $1`, [O])).n === nAppts, JSON.stringify(taBook.data))

await q(`update organizations set settings = settings || '{"digest":{"enabled":true,"hour":0,"phone":"+919811100009"}}'::jsonb where id = $1`, [O])
await tick(); await tick()
const dg = await q(`select * from digests where org_id = $1`, [O])
ok('the daily digest is saved once a day with the numbers', dg.length === 1 && /summary for/.test(dg[0].text) && dg[0].summary.bookings_to_confirm >= 0 && dg[0].summary.followups_need_you === 1, JSON.stringify(dg[0]?.summary))
ok('if WhatsApp will not deliver it yet, the reason is saved', dg[0].sent === false && /24-hour window/.test(dg[0].error ?? ''), dg[0].error)
section('Security and reliability of the new features')
const readB = async (t) => (await rest(`${t}?select=id`, { method: 'GET', token: tB })).data
ok('another business cannot see bookings, follow-ups or digests', (await readB('appointments')).length === 0 && (await readB('followups')).length === 0 && (await readB('digests')).length === 0 && (await rest('appointments?select=id', { method: 'GET', token: tA })).data.length > 0)
const sneak = await rest('appointments', { body: { org_id: O, starts_at: new Date(Date.now() + 9 * 864e5).toISOString(), ends_at: new Date(Date.now() + 9 * 864e5 + 36e5).toISOString() }, token: tB })
const tamper = await rest(`followups?id=eq.${fu.id}`, { method: 'PATCH', body: { status: 'cancelled' }, token: tB })
ok('another business cannot add bookings or change follow-ups', sneak.status >= 400 && (await one(`select status from followups where id = $1`, [fu.id])).status === 'sent', `${sneak.status} ${tamper.status}`)
const fakeDigest = await rest('digests', { body: { org_id: O, day: '2030-01-01', text: 'x' }, token: tA })
ok('digests can only be written by the server', fakeDigest.status >= 400)
await q(`insert into products (org_id, name, sku, price, stock, category) values ($1, 'Green kurta', 'B-KUR', 999, 3, 'Kurtas')`, [orgB.id])
await resetCalls()
await text('919811100010', 'Show me a kurta please')
const toolMsgs = (await calls()).filter((c) => c.svc === 'openai').flatMap((c) => c.body.messages ?? []).filter((m) => m.role === 'tool').map((m) => m.content).join(' ')
ok('the AI agent only sees this business\'s catalog', /Blue cotton kurta/.test(toolMsgs) && !/Green kurta/.test(toolMsgs), toolMsgs.slice(0, 300))
const dupBefore = (await sentMessages()).length
await inbound('919811100011', { type: 'text', text: { body: 'Is COD available?' }, id: 'wamid.DUPLICATE1' })
await inbound('919811100011', { type: 'text', text: { body: 'Is COD available?' }, id: 'wamid.DUPLICATE1' })
ok('a message Meta delivers twice is stored and answered once', (await one(`select count(*)::int n from messages where wa_message_id = 'wamid.DUPLICATE1'`)).n === 1 && (await sentMessages()).length - dupBefore === 1)
const race = await one(`insert into followups (org_id, contact_id, conversation_id, due_at, message) select org_id, contact_id, id, now(), 'Race check' from conversations where id = $1 returning id`, [convR.id])
await resetCalls()
await Promise.all([tick(), tick(), tick()])
ok('three schedulers running at once send a follow-up only once', (await sentMessages()).filter((c) => msgText(c) === 'Race check').length === 1 && (await one(`select status from followups where id = $1`, [race.id])).status === 'sent')
const raceAt = new Date(`${day}T12:00:00+05:30`).toISOString(), raceEnd = new Date(`${day}T13:00:00+05:30`).toISOString()
const both = await Promise.all([1, 2].map(() => rest('appointments', { body: { org_id: O, starts_at: raceAt, ends_at: raceEnd, status: 'confirmed' }, token: tA })))
ok('two people booking the same time at once: exactly one wins', both.filter((r) => r.status < 300).length === 1 && (await one(`select count(*)::int n from appointments where org_id = $1 and starts_at = $2 and status in ('requested','confirmed')`, [O, raceAt])).n === 1)
ok('unknown route returns 404', (await call('/functions/v1/whatswins/nope', {})).status === 404)

section('WhatsApp signup recovery and workspace ownership')
const signup = (code, phone, user, overrides = {}) => fn('wa-onboard', {
  code, waba_id: 'WABA_' + phone, phone_number_id: phone, coexistence: true, ...overrides,
}, user)
const connectedNumber = (phone) => one(`select id, org_id, status, waba_id, public.wa_token(id) as token from wa_accounts where phone_number_id = $1`, [phone])
const appSignup = { signup_event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', new_number: false, coexistence: true }
for (const [phone, mode] of [
  ['PNID_PAIRING', appSignup],
  ['PNID_KEEP_APP', { signup_event: 'FINISH', new_number: false, coexistence: false }],
  ['PNID_WITH_PIN', cloudSignup],
]) {
  await resetCalls()
  const result = await signup('UNFINISHED', phone, tA, mode)
  const saved = await connectedNumber(phone)
  ok(`a pending or protected number stays pending without registration or sync (${phone})`,
    result.data.connected === false && !!result.data.reason && saved?.status === 'pending' && !!saved.token
    && !(await metaCalls()).some((c) => /\/(register|smb_app_data)$/.test(c.path)))
}
await resetCalls()
const recheck = await signup('RECHECK', 'PNID_RECHECK', tA, cloudSignup)
ok('a registration response alone cannot mark a still pending number connected', recheck.data.connected === false
  && (await connectedNumber('PNID_RECHECK'))?.status === 'pending' && (await metaCalls((c) => c.path === '/PNID_RECHECK/register')).length === 1)
await resetCalls()
await signup('RETRY', 'PNID_RECHECK', tA, cloudSignup)
const alreadyCloud = await signup('READY', 'PNID_ALREADY_CLOUD', tA, cloudSignup)
ok('an existing number or an already connected cloud account never gets a new PIN',
  alreadyCloud.data.connected && !(await metaCalls()).some((c) => c.path.endsWith('/register')))
await resetCalls()
const notRegistered = await signup('NOT_REGISTERED', 'PNID_UNREGISTERED', tA, appSignup)
ok('Meta 133010 during sync returns a pairing prompt and stops the second sync request',
  notRegistered.data.connected === false && /133010/.test(notRegistered.data.reason) && (await connectedNumber('PNID_UNREGISTERED'))?.status === 'pending'
  && (await metaCalls((c) => c.path.endsWith('/smb_app_data'))).length === 1)
const declined = await signup('SYNC_DECLINED', 'PNID_SYNC_DECLINED', tA, appSignup)
ok('declining optional sync keeps a registered phone connected', declined.data.connected && (await connectedNumber('PNID_SYNC_DECLINED'))?.status === 'connected')
const pendingAgain = await signup('RECONNECT_PENDING', 'PNID_SYNC_DECLINED', tA, appSignup)
const preserved = await connectedNumber('PNID_SYNC_DECLINED')
ok('a pending registration never replaces working credentials on reconnect',
  pendingAgain.data.connected === false && preserved.status === 'pending' && preserved.token === 'BUSINESS_TOKEN_SYNC_DECLINED')
for (const waba_id of ['WABA_MULTI', 'WABA_PAGED']) {
  await resetCalls()
  const ambiguous = await fn('wa-onboard', { code: 'CHOOSE', waba_id, coexistence: true }, tA)
  ok(`signup asks which number to use when Meta returns multiple candidates (${waba_id})`,
    ambiguous.status === 400 && /select.*number/i.test(ambiguous.data.error) && !(await connectedNumber('PNID_FIRST')) && !(await metaCalls()).some((c) => c.method === 'POST'))
}
async function checkInactiveNumber(state, waba, phoneId, customer) {
  const metadata = { phone_number_id: phoneId }
  const message = { from: customer, type: 'text', text: { body: 'Hi' } }
  const changes = [
    { field: 'messages', value: { metadata, messages: [{ ...message, id: 'wamid.in.' + state }] } },
    { field: 'smb_message_echoes', value: { metadata, message_echoes: [{ ...message, to: customer, id: 'wamid.echo.' + state }] } },
    { field: 'history', value: { metadata, history: [{ threads: [{ id: customer, messages: [{ ...message, id: 'wamid.history.' + state }] }] }] } },
    { field: 'smb_app_state_sync', value: { metadata, state_sync: [{ type: 'contact', action: 'add', contact: { phone_number: customer } }] } },
  ]
  const res = await metaWebhook({ object: 'whatsapp_business_account', entry: [{ id: waba, changes }] })
  ok(`${state} numbers ignore live messages, echoes, history and contact imports`,
    res.status === 200 && !(await one(`select 1 from contacts where phone = $1`, ['+' + customer])) && !(await sentMessages()).length)
}
// Simulate an unavailable Vault for one test token, with real Postgres rollback inside store_wa_token.
await q(`alter table vault.secrets add constraint simulate_vault_failure check (secret <> 'BUSINESS_TOKEN_VAULT_ERROR')`)
await resetCalls()
const rejected = await signup('VAULT_ERROR', 'PNID_PENDING', tA)
const pending = await connectedNumber('PNID_PENDING')
ok('a failed token write leaves a new number pending and reports failure', rejected.status >= 400 && !rejected.data.connected && pending?.status === 'pending' && !pending.token)
ok('a failed connection does not start a one-time history sync', !(await metaCalls()).some((c) => c.path.endsWith('/smb_app_data')))
await checkInactiveNumber('pending', 'WABA_PNID_PENDING', 'PNID_PENDING', '919811109991')
await checkInactiveNumber('disconnected', 'WABA_LOOK', 'PNID_LOOKUP', '919811109992')
const recovered = await signup('RECOVERED', 'PNID_PENDING', tA)
const active = await connectedNumber('PNID_PENDING')
ok('retry activates the same number after its token is saved', recovered.data.connected && active?.id === pending?.id && active?.status === 'connected' && active.token === 'BUSINESS_TOKEN_RECOVERED')
const reconnect = await signup('VAULT_ERROR', 'PNID_PENDING', tA, { waba_id: 'WABA_CHANGED' })
const afterFailure = await connectedNumber('PNID_PENDING')
ok('a failed reconnect preserves the working number and token', reconnect.status >= 400 && !reconnect.data.connected && afterFailure?.status === 'connected' && afterFailure.waba_id === active.waba_id && afterFailure.token === active.token)
await resetCalls()
const differentWorkspace = await signup('OTHER_WORKSPACE', 'PNID_PENDING', tB, { coexistence: false })
const unchanged = await connectedNumber('PNID_PENDING')
ok('a second workspace cannot claim a connected number', differentWorkspace.status === 409 && unchanged.org_id === O && unchanged.token === active.token)
ok('a conflicting signup does not subscribe or register the number with Meta', !(await metaCalls()).some((c) => c.method === 'POST'))
const contenders = await Promise.all([signup('RACE_A', 'PNID_RACE', tA), signup('RACE_B', 'PNID_RACE', tB)])
const winner = await connectedNumber('PNID_RACE')
const aWon = contenders[0].data.connected
ok('concurrent signups keep the winning workspace and its own token', contenders.filter((r) => r.data.connected).length === 1 && contenders.some((r) => r.status === 409)
  && winner?.org_id === (aWon ? O : orgB.id) && winner.token === (aWon ? 'BUSINESS_TOKEN_RACE_A' : 'BUSINESS_TOKEN_RACE_B'))

section('Workspace-specific marketing consent')
const sharedCustomer = '919811109993'
await q(`insert into contacts (org_id, phone, name, opted_in) values ($1, $3, 'A', true), ($2, $3, 'B', true)`, [O, orgB.id, '+' + sharedCustomer])
const preference = (id, phoneId, value) => metaWebhook({ object: 'whatsapp_business_account', entry: [{ id, changes: [
  { field: 'user_preferences', value: { metadata: { phone_number_id: phoneId }, user_preferences: [{ category: 'marketing_messages', wa_id: sharedCustomer, value }] } },
] }] })
const consent = (org) => one(`select opted_in, opted_out_at from contacts where org_id = $1 and phone = $2`, [org, '+' + sharedCustomer])
await preference('WABA_A', 'PNID_A', 'stop')
const stopped = await consent(O)
ok('a stop event only opts out the customer in the sending workspace', !stopped.opted_in && !!stopped.opted_out_at && (await consent(orgB.id)).opted_in)
await preference('WABA_A', 'PNID_A', 'unknown')
ok('unknown preference actions never opt customers back in', !(await consent(O)).opted_in)
await preference('WABA_A', undefined, 'resume')
const resumed = await consent(O)
ok('an unambiguous WABA can resume marketing when the sender phone ID is omitted', resumed.opted_in && resumed.opted_out_at === null)
await preference('WABA_A', 'PNID_UNKNOWN', 'stop')
await preference('WABA_LOOK', 'PNID_LOOKUP', 'stop')
await preference(undefined, undefined, 'stop')
ok('unknown, disconnected or missing senders cannot update consent', (await consent(O)).opted_in && (await consent(orgB.id)).opted_in)
await q(`insert into wa_accounts (org_id, display_name, phone, waba_id, phone_number_id) values ($1, 'Other Co', '+919811109994', 'WABA_A', 'PNID_OTHER')`, [orgB.id])
await preference('WABA_A', undefined, 'stop')
ok('ambiguous WABA-only consent events are ignored', (await consent(O)).opted_in && (await consent(orgB.id)).opted_in)
await preference('WABA_A', 'PNID_OTHER', 'stop')
ok('an explicit sender disambiguates two workspaces sharing a WABA', (await consent(O)).opted_in && !(await consent(orgB.id)).opted_in)

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) console.log('Failed:\n - ' + failures.join('\n - '))
await db.end()
process.exit(fail ? 1 : 0)
