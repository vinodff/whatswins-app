// Sends a message from the inbox as the signed-in agent.
// Body: { conversation_id, type: 'text'|'note'|'template'|'media'|'form', body?, template_id?, variables?, storage_path?, media_type?, filename?, form_id? }
import { admin, asUser, callerOrg, cors, json } from '../_shared/meta.ts'
import { sendToContact, type Outgoing } from '../_shared/engine.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    const b = await req.json()
    // RLS check: the caller must be able to read this conversation.
    const { data: convo } = await asUser(req).from('conversations').select('*').eq('id', b.conversation_id).maybeSingle()
    if (!convo) return json({ error: 'Conversation not found' }, 404)
    const db = admin()

    if (b.type === 'note') {
      const { data } = await db.from('messages').insert({ org_id: convo.org_id, conversation_id: convo.id, direction: 'out', type: 'note', body: String(b.body ?? ''), status: 'sent', author: me.name }).select('id').single()
      return json({ id: data?.id })
    }

    const out: Outgoing =
      b.type === 'template' ? { kind: 'template', templateId: b.template_id, vars: b.variables ?? {} }
      : b.type === 'media' ? { kind: 'media', mediaType: b.media_type ?? 'document', storagePath: b.storage_path, caption: b.body, filename: b.filename }
      : b.type === 'image_link'
      ? { kind: 'image_link' as const, link: String(b.link ?? ''), caption: b.body ? String(b.body) : undefined }
      : b.type === 'form' ? { kind: 'form', formId: b.form_id, text: b.body }
      : { kind: 'text', text: String(b.body ?? '') }
    if (out.kind === 'text' && !out.text.trim()) return json({ error: 'Message is empty' }, 400)

    const res = await sendToContact(db, convo.org_id, convo.contact_id, out, { author: me.name, conversation: convo })
    // A person replied: stop any running chatbot and record the first response time.
    await db.from('flow_runs').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('conversation_id', convo.id).eq('status', 'waiting')
    const patch: Record<string, unknown> = { bot_active: false, unread_count: 0 }
    if (!convo.first_response_at) patch.first_response_at = new Date().toISOString()
    if (!convo.assignee_id) {
      const { data: tm } = await db.from('team_members').select('id').eq('org_id', convo.org_id).eq('user_id', me.userId).maybeSingle()
      if (tm) patch.assignee_id = tm.id
    }
    await db.from('conversations').update(patch).eq('id', convo.id)
    return json({ id: res.messageId, wa_message_id: res.wamid })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Send failed' }, 400)
  }
}
