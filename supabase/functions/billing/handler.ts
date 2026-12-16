// ConvoWins plan payments with Razorpay Checkout (platform account).
// { action: 'create_order', plan, billing } → order for Checkout.js; { action: 'verify', razorpay_order_id, razorpay_payment_id, razorpay_signature }.
import { admin, callerOrg, cors, hmacHex, json, safeEqual, type DB } from '../_shared/meta.ts'
import { razorpay } from '../_shared/integrations.ts'

// Keep in step with src/content.ts (INR). These are the full amounts charged.
const PRICES: Record<string, { monthly: number; yearly: number; seats: number }> = {
  starter: { monthly: 1499, yearly: 14990, seats: 5 },
  growth: { monthly: 2999, yearly: 29990, seats: 10 },
  pro: { monthly: 5999, yearly: 59990, seats: 25 },
}
// ConvoWins is not GST-registered, so no GST is added. After GST registration, set the GST_PERCENT secret (e.g. 18)
// and update the pricing copy and policies at the same time.
const GST = Math.max(0, Number(Deno.env.get('GST_PERCENT') ?? '0')) / 100

export async function activatePlan(db: DB, razorpayOrderId: string, paymentId: string) {
  const { data: p } = await db.from('payments').select('*').eq('razorpay_order_id', razorpayOrderId).maybeSingle()
  if (!p || p.status === 'paid') return p
  await db.from('payments').update({ status: 'paid', razorpay_payment_id: paymentId }).eq('id', p.id)
  const until = new Date(Date.now() + (p.billing === 'yearly' ? 365 : 30) * 864e5).toISOString()
  await db.from('organizations').update({ plan: p.plan, seats: PRICES[p.plan].seats, trial_ends_at: null, paid_until: until }).eq('id', p.org_id)
  return { ...p, status: 'paid' }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    if (me.role === 'agent') return json({ error: 'Only owners and admins can change the plan' }, 403)
    const b = await req.json()
    const keyId = Deno.env.get('RAZORPAY_KEY_ID') ?? '', keySecret = Deno.env.get('RAZORPAY_KEY_SECRET') ?? ''
    if (!keyId || !keySecret) return json({ error: 'Checkout isn’t open yet. Your free trial continues; email support@convowins.live to upgrade.' }, 400)  // set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to open it
    const db = admin()
    if (b.action === 'create_order') {
      const price = PRICES[b.plan]
      if (!price || !['monthly', 'yearly'].includes(b.billing)) return json({ error: 'Pick a plan' }, 400)
      const base = price[b.billing as 'monthly' | 'yearly']
      const amount = Math.round(base * (1 + GST) * 100) / 100
      const order = await razorpay(keyId, keySecret, '/orders', { amount: Math.round(amount * 100), currency: 'INR', receipt: `ww_${Date.now()}`, notes: { org_id: me.orgId, plan: b.plan, billing: b.billing } })
      await db.from('payments').insert({ org_id: me.orgId, kind: 'plan', plan: b.plan, billing: b.billing, amount, razorpay_order_id: order.id })
      return json({ order_id: order.id, amount: Math.round(amount * 100), currency: 'INR', key_id: keyId, base, gst: Math.round(base * GST * 100) / 100 })
    }
    if (b.action === 'verify') {
      const expected = await hmacHex(keySecret, `${b.razorpay_order_id}|${b.razorpay_payment_id}`)
      if (!safeEqual(expected, String(b.razorpay_signature ?? ''))) return json({ error: 'Payment could not be verified' }, 400)
      const { data: p } = await db.from('payments').select('org_id').eq('razorpay_order_id', b.razorpay_order_id).maybeSingle()
      if (p?.org_id !== me.orgId) return json({ error: 'Payment not found' }, 404)
      await activatePlan(db, b.razorpay_order_id, b.razorpay_payment_id)
      return json({ ok: true })
    }
    return json({ error: 'Unknown action' }, 400)
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Billing failed' }, 400)
  }
}
