// Connect or disconnect an integration: { action: 'connect' | 'disconnect' | 'info', key, credentials?, settings? }.
// Secrets go to Vault; only non-secret settings are stored on the row. Returns webhook URLs to paste into the other app.
import { admin, callerOrg, cors, graph, json } from '../_shared/meta.ts'
import { razorpay } from '../_shared/integrations.ts'

const REQUIRED: Record<string, string[]> = {
  shopify: ['webhook_secret'], woocommerce: ['webhook_secret'], razorpay: ['key_id', 'key_secret', 'webhook_secret'],
  hubspot: ['token'], zoho_crm: ['client_id', 'client_secret', 'refresh_token'], indiamart: ['crm_key'],
  google_sheets: ['script_url'], meta_capi: ['token'], instagram: ['page_token'],
}
const LEAD_SOURCES = ['justdial', 'tradeindia', 'website', 'zapier', 'pabbly']

function urls(orgId: string, key: string, token?: string) {
  const base = `${Deno.env.get('SUPABASE_URL')}/functions/v1/whatswins`
  if (key === 'shopify' || key === 'woocommerce') return { webhook_url: `${base}/store-webhook?org=${orgId}&source=${key}` }
  if (key === 'razorpay') return { webhook_url: `${base}/razorpay-webhook?org=${orgId}` }
  if (LEAD_SOURCES.includes(key) && token) return { webhook_url: `${base}/lead-webhook?org=${orgId}&source=${key}&token=${token}` }
  if (key === 'zapier' || key === 'pabbly' || key === 'make') return { api_url: `${base}/api/v1` }
  return {}
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    if (me.role === 'agent') return json({ error: 'Only owners and admins can manage integrations' }, 403)
    const { action, key, credentials = {}, settings = {} } = await req.json()
    const db = admin()
    let { data: row } = await db.from('integrations').select('*').eq('org_id', me.orgId).eq('key', key).maybeSingle()
    if (!row) row = (await db.from('integrations').insert({ org_id: me.orgId, key, name: key, category: LEAD_SOURCES.includes(key) ? 'marketplace' : 'automation', description: '' }).select('*').single()).data

    if (action === 'disconnect') {
      await db.from('integrations').update({ connected: false }).eq('id', row.id)
      return json({ connected: false })
    }
    if (action === 'info') {
      const { data: secret } = await db.rpc('integration_secret', { p_integration: row.id })
      const token = secret ? JSON.parse(String(secret)).token : undefined
      return json({ connected: row.connected, settings: row.settings, ...urls(me.orgId, key, token) })
    }
    if (action !== 'connect') return json({ error: 'Unknown action' }, 400)

    const missing = (REQUIRED[key] ?? []).filter((f) => !String(credentials[f] ?? '').trim())
    if (missing.length) return json({ error: `Fill in: ${missing.join(', ')}` }, 400)
    const creds = { ...credentials }
    if (LEAD_SOURCES.includes(key)) creds.token = crypto.randomUUID().replace(/-/g, '')

    // quick checks so wrong keys fail now, not at the first order
    if (key === 'razorpay') await razorpay(creds.key_id, creds.key_secret, '/payment_links?count=1')
    if (key === 'instagram') {
      if (!settings.ig_user_id || !settings.page_id) return json({ error: 'Fill in: page_id, ig_user_id' }, 400)
      await graph(`/${settings.page_id}/subscribed_apps?subscribed_fields=messages`, creds.page_token, { method: 'POST' })
    }
    if (key === 'meta_capi' && !settings.dataset_id) return json({ error: 'Fill in: dataset_id' }, 400)
    if (key === 'google_sheets' && !/^https:\/\/script\.google\.com\//.test(creds.script_url) && !Deno.env.get('ALLOW_TEST_URLS')) return json({ error: 'Paste the Apps Script web app URL (starts with https://script.google.com/)' }, 400)

    await db.rpc('store_integration_secret', { p_integration: row.id, p_secret: JSON.stringify(creds) })
    const { error: limitErr } = await db.from('integrations').update({ connected: true, settings: { ...row.settings, ...settings, connected_at: new Date().toISOString() } }).eq('id', row.id)
    if (limitErr) return json({ error: limitErr.message }, 400)
    return json({ connected: true, ...urls(me.orgId, key, creds.token) })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Could not connect' }, 400)
  }
}
