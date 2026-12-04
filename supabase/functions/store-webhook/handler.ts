// Shopify and WooCommerce webhooks: /store-webhook?org=<org id>&source=shopify|woocommerce
// Shopify signs with X-Shopify-Hmac-Sha256, WooCommerce with X-WC-Webhook-Signature (both base64 HMAC-SHA256 of the body).
import { admin, hmacBase64, json, safeEqual, type DB } from '../_shared/meta.ts'
import { upsertContact, type Row } from '../_shared/engine.ts'
import { integration } from '../_shared/integrations.ts'
import { normPhone } from '../_shared/sheets.ts'

const shopifyStatus = (o: Row) => o.cancelled_at ? 'cancelled' : o.fulfillment_status === 'fulfilled' ? 'shipped' : o.financial_status === 'paid' ? 'paid' : 'pending'
const wooStatus = (s: string) => ({ processing: 'paid', completed: 'delivered', cancelled: 'cancelled', refunded: 'cancelled', failed: 'cancelled' } as Record<string, string>)[s] ?? 'pending'

async function upsertOrder(db: DB, orgId: string, source: string, ext: string, contactId: string, items: Row[], total: number, status: string, checkoutToken?: string) {
  const { data: existing } = await db.from('orders').select('id, status').eq('org_id', orgId).eq('external_id', ext).maybeSingle()
  if (existing) { if (existing.status !== status) await db.from('orders').update({ status }).eq('id', existing.id); return existing.id }
  const { data } = await db.from('orders').insert({ org_id: orgId, contact_id: contactId, items, total, status, channel: source, external_id: ext, checkout_token: checkoutToken ?? null }).select('id').single()
  return data?.id
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const url = new URL(req.url)
  const org = url.searchParams.get('org') ?? '', source = url.searchParams.get('source') ?? ''
  if (!['shopify', 'woocommerce'].includes(source)) return json({ error: 'Unknown source' }, 400)
  const raw = await req.text()
  const db = admin()
  const it = await integration(db, org, source)
  if (!it) return json({ error: 'Integration not connected' }, 404)
  const sig = req.headers.get(source === 'shopify' ? 'x-shopify-hmac-sha256' : 'x-wc-webhook-signature') ?? ''
  if (source === 'woocommerce' && !sig && raw.startsWith('webhook_id=')) return json({ ok: true }) // WooCommerce ping when the webhook is saved
  if (!it.creds.webhook_secret || !safeEqual(sig, await hmacBase64(it.creds.webhook_secret, raw))) return json({ error: 'Bad signature' }, 401)
  const topic = req.headers.get(source === 'shopify' ? 'x-shopify-topic' : 'x-wc-webhook-topic') ?? ''
  const b = JSON.parse(raw)

  if (source === 'shopify') {
    if (topic.startsWith('orders/')) {
      const phone = normPhone(b.customer?.phone ?? b.billing_address?.phone ?? b.shipping_address?.phone ?? b.phone ?? '')
      if (!phone) return json({ ok: true, skipped: 'no phone' })
      const name = [b.customer?.first_name ?? b.billing_address?.first_name, b.customer?.last_name ?? b.billing_address?.last_name].filter(Boolean).join(' ')
      const { contact } = await upsertContact(db, org, phone, { name: name || phone, email: b.email ?? null, source: 'Shopify', tags: ['Shopify customer'] })
      const items = (b.line_items ?? []).map((l: Row) => ({ product_id: String(l.product_id ?? ''), name: l.title, qty: l.quantity, price: Number(l.price) }))
      const status = topic === 'orders/cancelled' ? 'cancelled' : shopifyStatus(b)
      const id = await upsertOrder(db, org, 'shopify', String(b.name ?? b.id), contact.id, items, Number(b.total_price ?? 0), status, b.checkout_token)
      if (b.order_status_url && id) await db.from('orders').update({ payment_link: (b.financial_status === 'pending' && !/cod|cash/i.test((b.payment_gateway_names ?? []).join(' '))) ? b.order_status_url : null }).eq('id', id).is('payment_link', null)
    } else if (topic.startsWith('checkouts/')) {
      const phone = normPhone(b.phone ?? b.billing_address?.phone ?? b.shipping_address?.phone ?? b.customer?.phone ?? '')
      if (phone && !b.completed_at) {
        const { contact } = await upsertContact(db, org, phone, { name: [b.billing_address?.first_name, b.billing_address?.last_name].filter(Boolean).join(' ') || phone, source: 'Shopify', tags: ['Cart abandoned'] })
        await db.rpc('queue_cart', { p_org: org, p_contact: contact.id, p_payload: { checkout_token: String(b.token), cart_items: (b.line_items ?? []).map((l: Row) => l.title).join(', ').slice(0, 200), cart_url: b.abandoned_checkout_url ?? '' } })
      }
    } else if (topic.startsWith('products/')) {
      for (const v of (b.variants ?? []).slice(0, 50)) {
        await db.from('products').upsert({ org_id: org, external_id: `shopify:${v.id}`, name: b.variants.length > 1 ? `${b.title} – ${v.title}` : b.title, sku: v.sku || String(v.id), price: Number(v.price), compare_at: v.compare_at_price ? Number(v.compare_at_price) : null, stock: Number(v.inventory_quantity ?? 0), category: b.product_type ?? '', active: b.status === 'active', description: String(b.body_html ?? '').replace(/<[^>]+>/g, '').slice(0, 500) }, { onConflict: 'org_id,external_id' })
      }
    }
  } else {
    if (topic.startsWith('order.')) {
      const phone = normPhone(b.billing?.phone ?? b.shipping?.phone ?? '')
      if (!phone) return json({ ok: true, skipped: 'no phone' })
      const { contact } = await upsertContact(db, org, phone, { name: [b.billing?.first_name, b.billing?.last_name].filter(Boolean).join(' ') || phone, email: b.billing?.email || null, source: 'WooCommerce', tags: ['WooCommerce customer'] })
      const items = (b.line_items ?? []).map((l: Row) => ({ product_id: String(l.product_id ?? ''), name: l.name, qty: l.quantity, price: Number(l.price) }))
      await upsertOrder(db, org, 'woocommerce', `#${b.number ?? b.id}`, contact.id, items, Number(b.total ?? 0), wooStatus(b.status))
    } else if (topic.startsWith('product.')) {
      await db.from('products').upsert({ org_id: org, external_id: `woo:${b.id}`, name: b.name, sku: b.sku || String(b.id), price: Number(b.price || 0), compare_at: b.regular_price && b.sale_price ? Number(b.regular_price) : null, stock: Number(b.stock_quantity ?? 0), category: b.categories?.[0]?.name ?? '', active: b.status === 'publish', description: String(b.short_description ?? '').replace(/<[^>]+>/g, '').slice(0, 500) }, { onConflict: 'org_id,external_id' })
    }
  }
  return json({ ok: true })
}
