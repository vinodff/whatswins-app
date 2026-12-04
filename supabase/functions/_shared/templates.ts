// Submitting message templates to Meta, shared by wa-templates and the public API.
import { graph, tokenFor, type DB } from './meta.ts'
import { accountFor, type Row } from './engine.ts'

export async function submitTemplateToMeta(db: DB, orgId: string, t: Row) {
  const acct = await accountFor(db, orgId)
  const token = await tokenFor(db, acct.id)
  const nVars = new Set([...String(t.body).matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])).size
  const components: Row[] = []
  if (t.category === 'authentication') {
    components.push({ type: 'BODY', add_security_recommendation: true })
    if (t.footer) components.push({ type: 'FOOTER', code_expiration_minutes: 10 })
    components.push({ type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }] })
  } else {
    if (t.header_type === 'text' && t.header_text) components.push({ type: 'HEADER', format: 'TEXT', text: t.header_text })
    else if (t.header_type && t.header_type !== 'none') components.push({ type: 'HEADER', format: String(t.header_type).toUpperCase() })
    components.push({ type: 'BODY', text: t.body, ...(nVars ? { example: { body_text: [Array.from({ length: nVars }, (_, i) => `sample${i + 1}`)] } } : {}) })
    if (t.footer) components.push({ type: 'FOOTER', text: t.footer })
    if (t.buttons?.length) components.push({ type: 'BUTTONS', buttons: t.buttons.map((b: Row) =>
      b.type === 'url' ? { type: 'URL', text: b.text, url: b.value, ...(String(b.value).includes('{{1}}') ? { example: [String(b.value).replace('{{1}}', 'sample')] } : {}) }
      : b.type === 'phone' ? { type: 'PHONE_NUMBER', text: b.text, phone_number: b.value }
      : { type: 'QUICK_REPLY', text: b.text }) })
  }
  const res = await graph<{ id: string; status: string; category: string }>(`/${acct.waba_id}/message_templates`, token, {
    method: 'POST', body: JSON.stringify({ name: t.name, language: t.language, category: String(t.category).toUpperCase(), components }),
  })
  const s = String(res.status ?? '').toLowerCase()
  const status = s === 'approved' ? 'approved' : s === 'rejected' ? 'rejected' : 'pending'
  await db.from('templates').update({ meta_template_id: res.id, status, category: res.category?.toLowerCase() ?? t.category, rejection_reason: null, updated_at: new Date().toISOString() }).eq('id', t.id)
  return { id: res.id, status }
}

export async function syncTemplates(db: DB, orgId: string) {
  const acct = await accountFor(db, orgId)
  const token = await tokenFor(db, acct.id)
  const res = await graph<{ data: Row[] }>(`/${acct.waba_id}/message_templates?fields=id,name,status,category,language&limit=200`, token)
  let n = 0
  for (const t of res.data ?? []) {
    const st = String(t.status).toLowerCase()
    const { data } = await db.from('templates').update({ meta_template_id: t.id, status: ['approved', 'rejected', 'paused'].includes(st) ? st : 'pending', category: String(t.category).toLowerCase() })
      .eq('org_id', orgId).eq('name', t.name).eq('language', t.language).select('id')
    n += data?.length ?? 0
  }
  return n
}
