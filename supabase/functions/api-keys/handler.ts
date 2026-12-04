// Create an API key: { name, scopes? }. The full key is returned once; only its SHA-256 hash is stored.
import { admin, callerOrg, cors, json, sha256Hex } from '../_shared/meta.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const me = await callerOrg(req)
  if (!me) return json({ error: 'Sign in first' }, 401)
  if (me.role === 'agent') return json({ error: 'Only owners and admins can create API keys' }, 403)
  const { name, scopes } = await req.json()
  const raw = 'ww_live_' + Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('')
  const { data, error } = await admin().from('api_keys').insert({ org_id: me.orgId, name: String(name || 'API key').slice(0, 80), prefix: raw.slice(0, 12), key_hash: await sha256Hex(raw), scopes: scopes ?? ['messages:send', 'contacts:write', 'templates:read', 'campaigns:write', 'otp:send'] }).select('id').single()
  if (error) return json({ error: error.message }, 400)
  return json({ id: data.id, key: raw })
}
