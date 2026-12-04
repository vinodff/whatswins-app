// Razorpay webhooks. ?org=<org id> for a business's own Razorpay (order payments),
// ?org=platform for WhatsWins plan payments. Signature: X-Razorpay-Signature = HMAC-SHA256(body, webhook secret).
import { admin, hmacHex, json, safeEqual } from '../_shared/meta.ts'
import { integration } from '../_shared/integrations.ts'
import { activatePlan } from '../billing/handler.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const org = new URL(req.url).searchParams.get('org') ?? ''
  const raw = await req.text()
  const db = admin()
  let secret = ''
  if (org === 'platform') secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? ''
  else secret = (await integration(db, org, 'razorpay'))?.creds.webhook_secret ?? ''
  if (!secret || !safeEqual(req.headers.get('x-razorpay-signature') ?? '', await hmacHex(secret, raw))) return json({ error: 'Bad signature' }, 401)
  const ev = JSON.parse(raw)

  if (org === 'platform') {
    const p = ev.payload?.payment?.entity
    if ((ev.event === 'payment.captured' || ev.event === 'order.paid') && p?.order_id) await activatePlan(db, p.order_id, p.id)
    return json({ ok: true })
  }
  if (ev.event === 'payment_link.paid') {
    const link = ev.payload?.payment_link?.entity ?? {}
    const orderId = link.notes?.order_id ?? link.reference_id
    // status change fires the order_update automation and the Conversions API purchase event
    await db.from('orders').update({ status: 'paid' }).eq('org_id', org).or(`id.eq.${orderId},razorpay_link_id.eq.${link.id}`).eq('status', 'pending')
  } else if (ev.event === 'payment_link.cancelled' || ev.event === 'payment_link.expired') {
    const link = ev.payload?.payment_link?.entity ?? {}
    await db.from('automation_jobs').update({ status: 'cancelled' }).eq('org_id', org).eq('status', 'queued').filter('payload->>order_id', 'eq', link.notes?.order_id ?? '')
  }
  return json({ ok: true })
}
