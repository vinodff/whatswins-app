// Public REST API: /functions/v1/whatswins/api/v1/...  Authorization: Bearer ww_live_...
// Limit: 600 requests a minute per key.
import { admin, cors, json, sha256Hex, type DB } from '../_shared/meta.ts'
import { sendToContact, upsertContact, type Row } from '../_shared/engine.ts'
import { normPhone } from '../_shared/sheets.ts'
import { submitTemplateToMeta } from '../_shared/templates.ts'

const err = (status: number, code: string, message: string) => json({ error: { code, message } }, status)

async function authenticate(db: DB, req: Request): Promise<{ orgId: string; keyId: string; scopes: string[] } | Response> {
  const key = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!key.startsWith('ww_')) return err(401, 'unauthorized', 'Send your API key as: Authorization: Bearer ww_live_...')
  const { data: k } = await db.from('api_keys').select('id, org_id, scopes').eq('key_hash', await sha256Hex(key)).maybeSingle()
  if (!k) return err(401, 'unauthorized', 'This API key is not valid or was revoked')
  const minute = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString()
  const { data: u } = await db.from('api_usage').select('count').eq('key_id', k.id).eq('minute', minute).maybeSingle()
  if ((u?.count ?? 0) >= 600) return err(429, 'rate_limited', 'Limit is 600 requests a minute per key')
  await db.from('api_usage').upsert({ key_id: k.id, minute, count: (u?.count ?? 0) + 1 }, { onConflict: 'key_id,minute' })
  await db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', k.id)
  const { data: o } = await db.from('organizations').select('plan').eq('id', k.org_id).single()
  const { data: lims } = await db.rpc('plan_limits', { p_plan: o?.plan ?? 'trial' })
  if (lims && lims.api === false) return err(403, 'plan_required', 'The ConvoWins API is included in the Pro plan. Upgrade in Settings to use it.')
  return { orgId: k.org_id, keyId: k.id, scopes: k.scopes ?? [] }
}

const asVars = (v: unknown): Record<string, string> =>
  Array.isArray(v) ? Object.fromEntries(v.map((x, i) => [String(i + 1), String(x)])) : Object.fromEntries(Object.entries((v ?? {}) as Row).map(([k, x]) => [k, String(x)]))

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = admin()
  const auth = await authenticate(db, req)
  if (auth instanceof Response) return auth
  const { orgId } = auth
  const url = new URL(req.url)
  const path = url.pathname.replace(/^.*\/v1\//, '').replace(/\/$/, '')
  const body: Row = ['POST', 'PATCH'].includes(req.method) ? await req.json().catch(() => ({})) : {}

  try {
    // ---- messages
    if (path === 'messages' && req.method === 'POST') {
      const phone = normPhone(String(body.to ?? ''))
      if (!phone) return err(400, 'invalid_to', '"to" must be a phone number with country code')
      const { contact } = await upsertContact(db, orgId, phone, { name: body.name, source: 'API' })
      const res = body.template
        ? await sendToContact(db, orgId, contact.id, { kind: 'template', templateName: String(body.template), vars: asVars(body.variables) }, { author: 'API' })
        : await sendToContact(db, orgId, contact.id, { kind: 'text', text: String(body.text ?? '') }, { author: 'API' })
      return json({ id: res.messageId, wa_message_id: res.wamid, status: 'sent', to: phone }, 201)
    }
    const msg = path.match(/^messages\/([\w-]+)$/)
    if (msg && req.method === 'GET') {
      const { data } = await db.from('messages').select('id, direction, type, body, status, wa_message_id, created_at').eq('org_id', orgId).eq('id', msg[1]).maybeSingle()
      return data ? json(data) : err(404, 'not_found', 'Message not found')
    }

    // ---- templates
    if (path === 'templates' && req.method === 'GET') {
      const { data } = await db.from('templates').select('id, name, category, language, status, body, footer, buttons, updated_at').eq('org_id', orgId).order('name')
      return json({ data })
    }
    if (path === 'templates' && req.method === 'POST') {
      if (!/^[a-z0-9_]{1,512}$/.test(String(body.name))) return err(400, 'invalid_name', 'Use lowercase letters, numbers and underscores')
      if (!['marketing', 'utility', 'authentication'].includes(body.category)) return err(400, 'invalid_category', 'category is marketing, utility or authentication')
      const { data: t, error } = await db.from('templates').insert({ org_id: orgId, name: body.name, category: body.category, language: body.language ?? 'en', body: String(body.body ?? ''), footer: body.footer ?? null, buttons: body.buttons ?? [], header_type: 'none', status: 'draft' }).select('*').single()
      if (error) return err(400, 'invalid_template', error.message)
      { const r = await submitTemplateToMeta(db, orgId, t); return json({ id: t.id, meta_template_id: r.id, status: r.status }, 201) }
    }

    // ---- contacts
    if (path === 'contacts' && req.method === 'GET') {
      let q = db.from('contacts').select('id, name, phone, email, tags, stage, source, opted_in, attributes, created_at').eq('org_id', orgId).order('created_at', { ascending: false }).limit(Math.min(Number(url.searchParams.get('limit') ?? 100), 500))
      if (url.searchParams.get('tag')) q = q.contains('tags', [url.searchParams.get('tag')!])
      if (url.searchParams.get('stage')) q = q.eq('stage', url.searchParams.get('stage')!)
      if (url.searchParams.get('phone')) q = q.eq('phone', normPhone(url.searchParams.get('phone')!))
      const { data } = await q
      return json({ data })
    }
    if (path === 'contacts' && req.method === 'POST') {
      const phone = normPhone(String(body.phone ?? ''))
      if (!phone) return err(400, 'invalid_phone', 'phone is required')
      const { contact, created } = await upsertContact(db, orgId, phone, { name: body.name, email: body.email, tags: body.tags, attributes: body.attributes, source: body.source ?? 'API' })
      const patch: Row = {}
      if (body.stage) patch.stage = body.stage
      if (typeof body.opted_in === 'boolean') patch.opted_in = body.opted_in
      if (body.name && contact.name !== body.name) patch.name = body.name
      const final = Object.keys(patch).length ? (await db.from('contacts').update(patch).eq('id', contact.id).select('*').single()).data : contact
      if (created) await db.rpc('queue_new_lead', { p_org: orgId, p_contact: contact.id, p_source: 'API' })
      return json(final, created ? 201 : 200)
    }

    // ---- campaigns
    if (path === 'campaigns' && req.method === 'POST') {
      const { data: t } = await db.from('templates').select('id, category').eq('org_id', orgId).eq('name', body.template).eq('status', 'approved').maybeSingle()
      if (!t) return err(400, 'template_not_approved', 'template must be the name of an approved template')
      const later = body.scheduled_at && new Date(body.scheduled_at).getTime() > Date.now()
      const { data: c, error } = await db.from('campaigns').insert({ org_id: orgId, name: String(body.name ?? 'API broadcast'), template_id: t.id, audience_type: body.tags?.length ? 'tags' : 'all', audience_tags: body.tags ?? [], variables: asVars(body.variables ?? { '1': '{{first_name}}' }), status: 'scheduled', scheduled_at: later ? new Date(body.scheduled_at).toISOString() : new Date().toISOString(), retry_failed: body.retry_failed ?? true }).select('id, status, scheduled_at').single()
      if (error) return err(400, 'invalid_campaign', error.message)
      return json(c, 201)
    }

    // ---- OTP
    if (path === 'otp/send' && req.method === 'POST') {
      const phone = normPhone(String(body.to ?? ''))
      if (!phone) return err(400, 'invalid_to', '"to" is required')
      const { count } = await db.from('otp_codes').select('id', { count: 'exact', head: true }).eq('org_id', orgId).eq('phone', phone).gte('created_at', new Date(Date.now() - 10 * 60e3).toISOString())
      if ((count ?? 0) >= 5) return err(429, 'too_many_codes', 'Wait a few minutes before sending another code')
      const len = Math.min(Math.max(Number(body.length ?? 6), 4), 8)
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** len).padStart(len, '0')
      const tq = db.from('templates').select('name').eq('org_id', orgId).eq('category', 'authentication').eq('status', 'approved')
      const { data: t } = await (body.template ? tq.eq('name', body.template) : tq).limit(1).maybeSingle()
      if (!t) return err(400, 'no_auth_template', 'Create and approve an authentication template first')
      const { contact } = await upsertContact(db, orgId, phone, { source: 'OTP' })
      await sendToContact(db, orgId, contact.id, { kind: 'template', templateName: t.name, vars: { '1': code } }, { author: 'OTP' })
      const expires = new Date(Date.now() + Math.min(Number(body.ttl_minutes ?? 10), 30) * 60e3).toISOString()
      await db.from('otp_codes').insert({ org_id: orgId, phone, code_hash: await sha256Hex(`${orgId}:${phone}:${code}`), expires_at: expires })
      return json({ to: phone, expires_at: expires }, 201)
    }
    if (path === 'otp/verify' && req.method === 'POST') {
      const phone = normPhone(String(body.to ?? ''))
      const { data: o } = await db.from('otp_codes').select('*').eq('org_id', orgId).eq('phone', phone).is('verified_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (!o) return json({ verified: false, reason: 'expired_or_missing' })
      if (o.attempts >= 5) return json({ verified: false, reason: 'too_many_attempts' })
      const ok = o.code_hash === await sha256Hex(`${orgId}:${phone}:${String(body.code ?? '')}`)
      await db.from('otp_codes').update(ok ? { verified_at: new Date().toISOString(), attempts: o.attempts + 1 } : { attempts: o.attempts + 1 }).eq('id', o.id)
      return json({ verified: ok, ...(ok ? {} : { reason: 'wrong_code' }) })
    }
    return err(404, 'not_found', `No route for ${req.method} /v1/${path}`)
  } catch (e) {
    return err(400, 'request_failed', e instanceof Error ? e.message : String(e))
  }
}
