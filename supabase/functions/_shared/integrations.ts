// Outgoing side effects: customer webhooks, CRM sync, Google Sheets rows, Meta Conversions API, Razorpay.
import { hmacHex, sha256Hex, type DB } from './meta.ts'
type Row = Record<string, any>

export async function integration(db: DB, orgId: string, key: string): Promise<{ row: Row; creds: Row } | null> {
  const { data: row } = await db.from('integrations').select('*').eq('org_id', orgId).eq('key', key).eq('connected', true).maybeSingle()
  if (!row) return null
  const { data: secret } = await db.rpc('integration_secret', { p_integration: row.id })
  let creds: Row = {}
  try { creds = JSON.parse(String(secret ?? '{}')) } catch { /* empty */ }
  return { row, creds }
}

const RZP = () => Deno.env.get('RAZORPAY_API_URL') ?? 'https://api.razorpay.com'

export async function razorpay(keyId: string, keySecret: string, path: string, body?: Row) {
  const res = await fetch(`${RZP()}/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`Razorpay: ${out?.error?.description ?? res.status}`)
  return out
}

/** Deliver one outbox event to every subscribed endpoint and connected app. Throws if any delivery fails. */
export async function dispatchEvent(db: DB, ev: Row) {
  const errors: string[] = []
  const body = JSON.stringify({ id: ev.id, event: ev.event, created_at: ev.created_at, data: ev.payload })

  // customer webhooks
  const { data: hooks } = await db.from('webhook_endpoints').select('*').eq('org_id', ev.org_id).eq('active', true)
  for (const h of (hooks ?? []) as Row[]) {
    if (!h.events.includes(ev.event)) continue
    try {
      const res = await fetch(h.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-ConvoWins-Event': ev.event, 'X-ConvoWins-Signature': 'sha256=' + await hmacHex(h.secret, body) }, body, signal: AbortSignal.timeout(10_000) })
      await db.from('webhook_endpoints').update({ last_status: res.status, last_error: res.ok ? null : `HTTP ${res.status}` }).eq('id', h.id)
      if (!res.ok) errors.push(`${h.url}: ${res.status}`)
    } catch (e) {
      await db.from('webhook_endpoints').update({ last_status: 0, last_error: String(e).slice(0, 200) }).eq('id', h.id)
      errors.push(`${h.url}: ${e}`)
    }
  }

  // CRM sync
  if (ev.event === 'contact.created' || ev.event === 'contact.updated') {
    const c = ev.payload
    if (!String(c.phone).startsWith('ig:')) {
      const hs = await integration(db, ev.org_id, 'hubspot')
      if (hs) await hubspotUpsert(hs.creds.token, c).catch((e) => errors.push(`HubSpot: ${e.message}`))
      const zo = await integration(db, ev.org_id, 'zoho_crm')
      if (zo) await zohoUpsert(zo.creds, zo.row.settings, c).catch((e) => errors.push(`Zoho: ${e.message}`))
    }
  }

  // Google Sheets (Apps Script web app that appends rows)
  if (ev.event === 'form.submitted' || ev.event === 'contact.created') {
    const gs = await integration(db, ev.org_id, 'google_sheets')
    if (gs?.creds.script_url) {
      const row = ev.event === 'form.submitted'
        ? { sheet: 'Form responses', submitted_at: ev.created_at, form_id: ev.payload.form_id, contact_id: ev.payload.contact_id, ...ev.payload.answers }
        : { sheet: 'Contacts', added_at: ev.created_at, name: ev.payload.name, phone: ev.payload.phone, source: ev.payload.source, tags: (ev.payload.tags ?? []).join(', ') }
      const res = await fetch(gs.creds.script_url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: gs.creds.shared_secret ?? '', row }) }).catch((e) => ({ ok: false, status: String(e) }))
      if (!(res as Response).ok) errors.push(`Sheets: ${(res as Response).status}`)
    }
  }

  // Meta Conversions API: purchases from WhatsApp
  if (ev.event === 'order.updated' && ev.payload.status === 'paid') {
    const capi = await integration(db, ev.org_id, 'meta_capi')
    if (capi) await sendPurchase(db, capi, ev.payload).catch((e) => errors.push(`CAPI: ${e.message}`))
  }
  if (errors.length) throw new Error(errors.join('; '))
}

async function hubspotUpsert(token: string, c: Row) {
  const base = Deno.env.get('HUBSPOT_API_URL') ?? 'https://api.hubapi.com'
  const props = { firstname: String(c.name).split(' ')[0], lastname: String(c.name).split(' ').slice(1).join(' '), phone: c.phone, email: c.email ?? undefined, whatsapp_stage: c.stage, hs_lead_status: c.stage === 'won' ? 'CONNECTED' : 'NEW' }
  const search = await fetch(`${base}/crm/v3/objects/contacts/search`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ filterGroups: [{ filters: [{ propertyName: 'phone', operator: 'EQ', value: c.phone }] }], limit: 1 }) })
  const found = (await search.json())?.results?.[0]
  const res = await fetch(`${base}/crm/v3/objects/contacts${found ? `/${found.id}` : ''}`, { method: found ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ properties: Object.fromEntries(Object.entries(props).filter(([k, v]) => v !== undefined && k !== 'whatsapp_stage')) }) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

async function zohoUpsert(creds: Row, settings: Row, c: Row) {
  const dc = settings.dc || 'in'
  const tok = await fetch(`${Deno.env.get('ZOHO_ACCOUNTS_URL') ?? `https://accounts.zoho.${dc}`}/oauth/v2/token?${new URLSearchParams({ refresh_token: creds.refresh_token, client_id: creds.client_id, client_secret: creds.client_secret, grant_type: 'refresh_token' })}`, { method: 'POST' })
  const access = (await tok.json())?.access_token
  if (!access) throw new Error('token refresh failed')
  const res = await fetch(`${Deno.env.get('ZOHO_API_URL') ?? `https://www.zohoapis.${dc}`}/crm/v6/Leads/upsert`, {
    method: 'POST', headers: { Authorization: `Zoho-oauthtoken ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [{ Last_Name: c.name || c.phone, Phone: c.phone, Email: c.email ?? undefined, Lead_Source: c.source, Lead_Status: c.stage }], duplicate_check_fields: ['Phone'] }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

async function sendPurchase(db: DB, capi: { row: Row; creds: Row }, order: Row) {
  const { data: c } = await db.from('contacts').select('phone, attributes').eq('id', order.contact_id).maybeSingle()
  const userData: Row = { ph: [await sha256Hex(String(c?.phone ?? '').replace(/\D/g, ''))] }
  if (c?.attributes?.ctwa_clid) userData.ctwa_clid = c.attributes.ctwa_clid
  const { data: acct } = await db.from('wa_accounts').select('waba_id').eq('org_id', order.org_id).limit(1).maybeSingle()
  if (acct?.waba_id) userData.whatsapp_business_account_id = acct.waba_id
  const base = `${Deno.env.get('META_GRAPH_URL') ?? 'https://graph.facebook.com'}/v27.0`
  const res = await fetch(`${base}/${capi.row.settings.dataset_id}/events?access_token=${encodeURIComponent(capi.creds.token)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [{ event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: `order_${order.id}`, action_source: 'business_messaging', messaging_channel: 'whatsapp', user_data: userData, custom_data: { currency: 'INR', value: Number(order.total) } }] }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}
