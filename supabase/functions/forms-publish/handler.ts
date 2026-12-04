// Publish a WhatsWins form as a WhatsApp Flow: { form_id }. Published Flows can't be edited, so each publish creates a new Flow.
import { admin, asUser, callerOrg, cors, graph, json, tokenFor } from '../_shared/meta.ts'
import { accountFor, formToFlowJson } from '../_shared/engine.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    const { form_id } = await req.json()
    const { data: form } = await asUser(req).from('forms').select('*').eq('id', form_id).maybeSingle()
    if (!form) return json({ error: 'Form not found' }, 404)
    if (!form.fields?.length) return json({ error: 'Add at least one field' }, 400)
    const db = admin()
    const acct = await accountFor(db, me.orgId)
    const token = await tokenFor(db, acct.id)
    const flowJson = formToFlowJson(form)
    const res = await graph<{ id: string; success?: boolean; validation_errors?: { message: string }[] }>(`/${acct.waba_id}/flows`, token, {
      method: 'POST',
      body: JSON.stringify({ name: `${form.name} ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`.slice(0, 200), categories: ['LEAD_GENERATION'], flow_json: JSON.stringify(flowJson), publish: true }),
    })
    if (res.validation_errors?.length) return json({ error: res.validation_errors.map((v) => v.message).join('; ') }, 400)
    await db.from('forms').update({ meta_flow_id: res.id, status: 'published', updated_at: new Date().toISOString() }).eq('id', form.id)
    return json({ flow_id: res.id })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Publish failed' }, 400)
  }
}
