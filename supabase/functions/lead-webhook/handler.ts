// Leads from Justdial, TradeIndia, website forms or any tool: POST /lead-webhook?org=<org id>&source=<key>&token=<token>
// Body (JSON or form): name, phone|mobile, email, message, product, city
import { admin, json, safeEqual } from '../_shared/meta.ts'
import { upsertContact } from '../_shared/engine.ts'
import { integration } from '../_shared/integrations.ts'
import { normPhone } from '../_shared/sheets.ts'

const NAMES: Record<string, string> = { justdial: 'Justdial', tradeindia: 'TradeIndia', website: 'Website form', zapier: 'Zapier', pabbly: 'Pabbly Connect' }

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const url = new URL(req.url)
  const org = url.searchParams.get('org') ?? '', source = url.searchParams.get('source') ?? 'website'
  const db = admin()
  const it = await integration(db, org, source)
  if (!it?.creds.token || !safeEqual(url.searchParams.get('token') ?? '', it.creds.token)) return json({ error: 'Unknown lead source or token' }, 401)
  const type = req.headers.get('content-type') ?? ''
  const b: Record<string, string> = type.includes('json') ? await req.json() : Object.fromEntries(new URLSearchParams(await req.text()))
  const phone = normPhone(b.phone ?? b.mobile ?? b.mobile_number ?? b.SENDER_MOBILE ?? '')
  if (!phone) return json({ error: 'phone is required' }, 400)
  const label = NAMES[source] ?? source
  const { contact, created } = await upsertContact(db, org, phone, {
    name: b.name ?? b.SENDER_NAME ?? phone, email: b.email || null, source: label, tags: [label, 'Lead'],
    attributes: Object.fromEntries(Object.entries({ Product: b.product, City: b.city, Enquiry: b.message }).filter(([, v]) => v)),
  })
  if (created) await db.rpc('queue_new_lead', { p_org: org, p_contact: contact.id, p_source: label })
  return json({ ok: true, contact_id: contact.id, created })
}
