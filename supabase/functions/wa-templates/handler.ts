// Template actions: { action: 'submit', template_id } sends it to Meta for review; { action: 'sync' } pulls statuses from Meta.
import { admin, asUser, callerOrg, cors, json } from '../_shared/meta.ts'
import { submitTemplateToMeta, syncTemplates } from '../_shared/templates.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    const { action, template_id } = await req.json()
    if (action === 'sync') return json({ synced: await syncTemplates(admin(), me.orgId) })
    if (action !== 'submit') return json({ error: 'Unknown action' }, 400)
    const { data: t } = await asUser(req).from('templates').select('*').eq('id', template_id).maybeSingle()
    if (!t) return json({ error: 'Template not found' }, 404)
    return json(await submitTemplateToMeta(admin(), me.orgId, t))
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Template request failed' }, 400)
  }
}
