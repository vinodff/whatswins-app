// Razorpay payment links for orders: { action: 'create_link', order_id? | contact_id+amount+description, send? }.
// Uses the business's own Razorpay keys (Integrations > Razorpay). Paid links are confirmed by razorpay-webhook.
import { admin, asUser, callerOrg, cors, json } from '../_shared/meta.ts'
import { sendToContact } from '../_shared/engine.ts'
import { integration, razorpay } from '../_shared/integrations.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    const b = await req.json()
    if (b.action !== 'create_link') return json({ error: 'Unknown action' }, 400)
    const db = admin()
    const rzp = await integration(db, me.orgId, 'razorpay')
    if (!rzp) return json({ error: 'Connect Razorpay in Integrations first' }, 400)

    let order = b.order_id ? (await asUser(req).from('orders').select('*').eq('id', b.order_id).maybeSingle()).data : null
    if (!order) {
      const amount = Number(b.amount)
      if (!b.contact_id || !(amount > 0)) return json({ error: 'Choose a customer and an amount' }, 400)
      const { data: ct } = await asUser(req).from('contacts').select('id').eq('id', b.contact_id).maybeSingle()
      if (!ct) return json({ error: 'Customer not found' }, 404)
      order = (await db.from('orders').insert({ org_id: me.orgId, contact_id: ct.id, items: [{ product_id: '', name: b.description || 'Payment', qty: 1, price: amount }], total: amount, status: 'pending', channel: 'payment_link' }).select('*').single()).data
    }
    const { data: contact } = await db.from('contacts').select('name, phone, email').eq('id', order.contact_id).single()
    const link = await razorpay(rzp.creds.key_id, rzp.creds.key_secret, '/payment_links', {
      amount: Math.round(Number(order.total) * 100), currency: 'INR', accept_partial: false,
      description: String(b.description || order.items?.[0]?.name || 'Order payment').slice(0, 2048),
      reference_id: String(order.id).slice(0, 40),
      customer: { name: contact?.name, contact: contact?.phone, ...(contact?.email ? { email: contact.email } : {}) },
      notify: { sms: false, email: false }, reminder_enable: false,
      notes: { org_id: me.orgId, order_id: order.id },
    })
    // Triggers queue any "unpaid order" follow-ups once the link is on the order.
    await db.from('orders').update({ payment_link: link.short_url, razorpay_link_id: link.id }).eq('id', order.id)
    let sent = false
    if (b.send) {
      try {
        await sendToContact(db, me.orgId, order.contact_id, { kind: 'text', text: `${b.message || 'Here is your secure payment link'}: ${link.short_url}` }, { author: me.name })
        sent = true
      } catch (e) { return json({ order_id: order.id, url: link.short_url, sent: false, warning: e instanceof Error ? e.message : String(e) }) }
    }
    return json({ order_id: order.id, url: link.short_url, sent })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Payment link failed' }, 400)
  }
}
