// Send a signed test event to one webhook endpoint: { endpoint_id }.
import { admin, asUser, callerOrg, cors, hmacHex, json } from '../_shared/meta.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const me = await callerOrg(req)
  if (!me) return json({ error: 'Sign in first' }, 401)
  const { endpoint_id } = await req.json()
  const { data: h } = await asUser(req).from('webhook_endpoints').select('*').eq('id', endpoint_id).maybeSingle()
  if (!h) return json({ error: 'Endpoint not found' }, 404)
  const body = JSON.stringify({ id: 0, event: 'test', created_at: new Date().toISOString(), data: { message: 'Test event from WhatsWins' } })
  let status = 0, error: string | null = null
  try {
    const res = await fetch(h.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-WhatsWins-Event': 'test', 'X-WhatsWins-Signature': 'sha256=' + await hmacHex(h.secret, body) }, body, signal: AbortSignal.timeout(10_000) })
    status = res.status
    if (!res.ok) error = `HTTP ${res.status}`
  } catch (e) { error = String(e).slice(0, 200) }
  await admin().from('webhook_endpoints').update({ last_status: status, last_error: error }).eq('id', h.id)
  return json({ status, error })
}
