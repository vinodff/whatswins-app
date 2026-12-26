// The ConvoWins engine: sending, chatbot flows, inline automations, AI replies and media.
// Used by wa-webhook (incoming messages), wa-send (agents), cron-tick (scheduled work) and the public API.
import { fill, graph, inBusinessHours, templateComponents, tokenFor, waId, type DB } from './meta.ts'
import { aiProvider, cleanTurns, llm, type Turn } from './ai.ts'
import { agentReply } from './agent.ts'

export type Row = Record<string, any>
const now = () => new Date().toISOString()

// ---------------------------------------------------------------- accounts and conversations
export async function accountFor(db: DB, orgId: string, accountId?: string | null) {
  let q = db.from('wa_accounts').select('id, org_id, phone_number_id, waba_id').eq('org_id', orgId).eq('status', 'connected')
  if (accountId) q = q.eq('id', accountId)
  const { data } = await q.order('created_at').limit(1).maybeSingle()
  if (!data) throw new Error('Connect a WhatsApp number first')
  return data as Row
}

export async function openConversation(db: DB, orgId: string, contactId: string, channel = 'whatsapp', accountId?: string | null): Promise<Row> {
  const { data: existing } = await db.from('conversations').select('*').eq('org_id', orgId).eq('contact_id', contactId).eq('channel', channel)
    .neq('status', 'resolved').order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (existing) return existing
  const { data, error } = await db.from('conversations').insert({ org_id: orgId, contact_id: contactId, wa_account_id: accountId ?? null, channel, status: 'open' }).select('*').single()
  if (error) throw error
  return data
}

export async function upsertContact(db: DB, orgId: string, phone: string, fields: Row = {}): Promise<{ contact: Row; created: boolean }> {
  const { data: c } = await db.from('contacts').select('*').eq('org_id', orgId).eq('phone', phone).maybeSingle()
  if (c) {
    const patch: Row = { last_seen_at: now() }
    for (const [k, v] of Object.entries(fields)) {
      if (v == null) continue
      if (k === 'tags') patch.tags = [...new Set([...(c.tags ?? []), ...(v as string[])])]
      else if (k === 'attributes') patch.attributes = { ...(c.attributes ?? {}), ...(v as Row) }
      else if (c[k] == null || c[k] === '') patch[k] = v
    }
    if (patch.name && c.name && c.name !== c.phone) delete patch.name
    const { data } = await db.from('contacts').update(patch).eq('id', c.id).select('*').single()
    return { contact: data ?? c, created: false }
  }
  const { data, error } = await db.from('contacts').insert({ org_id: orgId, phone, opted_in_at: now(), last_seen_at: now(), ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null)), name: fields.name || phone }).select('*').single()
  if (error) throw new Error(error.message)
  return { contact: data, created: true }
}

export const contactVars = (c: Row) => ({
  name: c.name, first_name: String(c.name ?? '').split(' ')[0], phone: c.phone, email: c.email ?? '',
  stage: c.stage, ...Object.fromEntries(Object.entries(c.attributes ?? {}).map(([k, v]) => [k.toLowerCase().replace(/\s+/g, '_'), v])),
})

// ---------------------------------------------------------------- sending
export type Outgoing =
  | { kind: 'text'; text: string }
  | { kind: 'buttons'; text: string; buttons: { id: string; title: string }[] }
  | { kind: 'template'; templateName?: string; templateId?: string; vars?: Record<string, string> }
  | { kind: 'media'; mediaType: 'image' | 'document' | 'video' | 'audio'; storagePath: string; caption?: string; filename?: string }
  | { kind: 'form'; formId: string; text?: string }
  | { kind: 'image_link'; link: string; caption?: string }

export interface SendResult { wamid: string; messageId: string; body: string }

/**
 * Sends one message to a contact and records it in the inbox.
 * Free-form kinds need the 24-hour window to be open; templates work anytime.
 */
const activeCache = new Map<string, { ok: boolean; at: number }>()
export const INACTIVE = 'Your ConvoWins plan is not active. Your free trial has ended or a payment is due. Choose a plan in Settings to keep sending messages.'
/** True while the trial runs or the paid period has not lapsed. Cached for a minute. */
export async function orgActive(db: DB, orgId: string): Promise<boolean> {
  const hit = activeCache.get(orgId)
  if (hit && Date.now() - hit.at < 60_000) return hit.ok
  const { data, error } = await db.rpc('org_active', { p_org: orgId })
  const ok = error ? true : data !== false
  activeCache.set(orgId, { ok, at: Date.now() })
  return ok
}

/** Count one AI call against the plan's monthly allowance. */
export async function takeAiQuota(db: DB, orgId: string): Promise<{ ok: boolean; used?: number; limit?: number | null }> {
  const { data, error } = await db.rpc('ai_take', { p_org: orgId })
  if (error || !data) return { ok: true }
  return data as { ok: boolean; used: number; limit: number | null }
}
export const AI_LIMIT = 'Your plan\'s AI replies for this month are used up. Upgrade your plan for more.'

export async function sendToContact(db: DB, orgId: string, contactId: string, out: Outgoing, opts: { author?: string; conversation?: Row; skipWindowCheck?: boolean; templateVersion?: string; callWinsPhone?: string } = {}): Promise<SendResult> {
  if (!(await orgActive(db, orgId))) throw new Error(INACTIVE)
  const { data: contact } = await db.from('contacts').select('*').eq('org_id', orgId).eq('id', contactId).single()
  if (!contact) throw new Error('Contact not found')
  // Consent to one requested link must never enroll a caller in broadcasts.
  if (opts.callWinsPhone && (contact.phone !== opts.callWinsPhone || contact.opted_out_at ||
    (!contact.opted_in && contact.source !== 'CallWins'))) throw new Error('Call recipient or permission changed')
  const convo = opts.conversation ?? await openConversation(db, orgId, contactId, String(contact.phone).startsWith('ig:') ? 'instagram' : 'whatsapp')
  if (convo.channel === 'instagram') return sendInstagram(db, orgId, contact, convo, out, opts.author)

  const acct = await accountFor(db, orgId, convo.wa_account_id)
  const token = await tokenFor(db, acct.id)
  const to = waId(contact.phone)
  const windowOpen = !!convo.window_expires_at && new Date(convo.window_expires_at).getTime() > Date.now()
  if (out.kind !== 'template' && !windowOpen && !opts.skipWindowCheck) throw new Error('The 24-hour window is closed. Send an approved template instead.')

  let payload: Row
  let body = ''
  let type = 'text'
  const meta: Row = {}
  if (out.kind === 'text') {
    body = out.text
    payload = { type: 'text', text: { preview_url: true, body: out.text.slice(0, 4096) } }
  } else if (out.kind === 'buttons') {
    body = `${out.text}\n${out.buttons.map((b) => `[${b.title}]`).join(' ')}`
    type = 'interactive'
    payload = { type: 'interactive', interactive: { type: 'button', body: { text: out.text.slice(0, 1024) || 'Choose an option' }, action: { buttons: out.buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) } })) } } }
  } else if (out.kind === 'template') {
    let q = db.from('templates').select('*').eq('org_id', orgId).eq('status', 'approved')
    q = out.templateId ? q.eq('id', out.templateId) : q.eq('name', out.templateName ?? '')
    const { data: t } = await q.limit(1).maybeSingle()
    if (!t) throw new Error(`Template ${out.templateName ?? out.templateId} is not approved`)
    if (opts.templateVersion && t.updated_at !== opts.templateVersion) throw new Error('Template changed. Review your test again.')
    if (t.category === 'marketing' && !contact.opted_in) throw new Error('Contact opted out of marketing messages')
    const vars = out.vars ?? {}
    body = fill(t.body, vars)
    type = 'template'
    meta.template = t.name
    payload = { type: 'template', template: { name: t.name, language: { code: t.language }, components: templateComponents(t.body, vars, t.buttons) } }
  } else if (out.kind === 'image_link') {
    if (!/^https:\/\//.test(out.link)) throw new Error('Image links must start with https://')
    body = out.caption || '[Image]'
    type = 'image'
    meta.image_url = out.link
    payload = { type: 'image', image: { link: out.link, ...(out.caption ? { caption: out.caption.slice(0, 1024) } : {}) } }
  } else if (out.kind === 'media') {
    const { data: file, error } = await db.storage.from('media').download(out.storagePath)
    if (error || !file) throw new Error('Attachment not found')
    const fd = new FormData()
    fd.append('messaging_product', 'whatsapp')
    fd.append('type', file.type || 'application/octet-stream')
    fd.append('file', file, out.filename ?? out.storagePath.split('/').pop())
    const up = await graph<{ id: string }>(`/${acct.phone_number_id}/media`, token, { method: 'POST', body: fd })
    body = out.caption || (out.mediaType === 'image' ? '[Image]' : `[${out.filename ?? 'File'}]`)
    type = out.mediaType
    meta.media_path = out.storagePath
    payload = { type: out.mediaType, [out.mediaType]: { id: up.id, ...(out.caption ? { caption: out.caption } : {}), ...(out.mediaType === 'document' ? { filename: out.filename ?? 'file' } : {}) } }
  } else {
    const { data: form } = await db.from('forms').select('*').eq('id', out.formId).eq('org_id', orgId).single()
    if (!form?.meta_flow_id) throw new Error('Publish this form before sending it')
    body = `${out.text ?? form.description ?? form.name}\n[Open form: ${form.name}]`
    type = 'interactive'
    meta.form_id = form.id
    payload = { type: 'interactive', interactive: { type: 'flow', body: { text: (out.text ?? (form.description || `Please fill in ${form.name}`)).slice(0, 1024) },
      action: { name: 'flow', parameters: { flow_message_version: '3', flow_id: form.meta_flow_id, flow_cta: 'Open form', flow_token: `form:${form.id}:${contactId}`, flow_action: 'navigate', flow_action_payload: { screen: 'FORM' } } } } }
  }

  const res = await graph<{ messages: { id: string }[] }>(`/${acct.phone_number_id}/messages`, token, {
    method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...payload }),
  })
  const wamid = res.messages[0].id
  const { data: msg } = await db.from('messages').insert({ org_id: orgId, conversation_id: convo.id, direction: 'out', type, body, status: 'sent', author: opts.author ?? 'Bot', wa_message_id: wamid, meta }).select('id').single()
  const patch: Row = { last_message: body.split('\n')[0], last_message_at: now() }
  if (out.kind === 'template' && convo.status === 'resolved') patch.status = 'open'
  await db.from('conversations').update(patch).eq('id', convo.id)
  return { wamid, messageId: msg?.id, body }
}

async function sendInstagram(db: DB, orgId: string, contact: Row, convo: Row, out: Outgoing, author?: string): Promise<SendResult> {
  if (out.kind !== 'text' && out.kind !== 'buttons') throw new Error('Instagram supports text replies here')
  const { data: integ } = await db.from('integrations').select('id, settings').eq('org_id', orgId).eq('key', 'instagram').eq('connected', true).maybeSingle()
  if (!integ) throw new Error('Connect Instagram first')
  const { data: secret } = await db.rpc('integration_secret', { p_integration: integ.id })
  const creds = JSON.parse(String(secret ?? '{}'))
  const text = out.kind === 'buttons' ? `${out.text}\n${out.buttons.map((b, i) => `${i + 1}. ${b.title}`).join('\n')}` : out.text
  const res = await graph<{ message_id: string }>(`/${integ.settings.ig_user_id}/messages`, creds.page_token, {
    method: 'POST', body: JSON.stringify({ recipient: { id: String(contact.phone).slice(3) }, message: { text: text.slice(0, 1000) } }),
  })
  const { data: msg } = await db.from('messages').insert({ org_id: orgId, conversation_id: convo.id, direction: 'out', type: 'text', body: text, status: 'sent', author: author ?? 'Bot', wa_message_id: res.message_id }).select('id').single()
  await db.from('conversations').update({ last_message: text.split('\n')[0], last_message_at: now() }).eq('id', convo.id)
  return { wamid: res.message_id, messageId: msg?.id, body: text }
}

/** Internal note or system line in a conversation (not sent to the customer). */
export async function systemNote(db: DB, orgId: string, conversationId: string, body: string) {
  await db.from('messages').insert({ org_id: orgId, conversation_id: conversationId, direction: 'out', type: 'system', body, status: 'sent', author: 'System' })
}

// ---------------------------------------------------------------- media (incoming)
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4' }

/** Meta's media URLs expire after 5 minutes, so copy incoming media to Storage right away. */
export async function saveIncomingMedia(db: DB, orgId: string, accountId: string, conversationId: string, mediaId: string, wamid: string) {
  const token = await tokenFor(db, accountId)
  const info = await graph<{ url: string; mime_type: string }>(`/${mediaId}`, token)
  const res = await fetch(info.url, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`Media download failed: ${res.status}`)
  const blob = await res.blob()
  const path = `${orgId}/${conversationId}/${wamid.replace(/[^\w.-]/g, '_')}.${EXT[info.mime_type] ?? 'bin'}`
  const { error } = await db.storage.from('media').upload(path, blob, { contentType: info.mime_type, upsert: true })
  if (error) throw error
  return { path, mime: info.mime_type }
}

// ---------------------------------------------------------------- inbound handling
export interface Inbound {
  org: Row
  account: Row | null
  contact: Row
  contactCreated: boolean
  convo: Row
  text: string
  buttonId?: string
  referral?: Row | null
  nfm?: { token: string; response: Row } | null
}

/** Decide who answers an incoming message: a waiting flow, a triggered flow, automations, or the AI agent. */
export async function handleInbound(db: DB, ev: Inbound) {
  const settings = ev.org.settings ?? {}
  const text = ev.text.trim()

  // STOP / unsubscribe
  if (/^(stop|unsubscribe)$/i.test(text)) {
    await db.from('contacts').update({ opted_in: false, opted_out_at: now() }).eq('id', ev.contact.id)
    ev.contact.opted_in = false
    await safeSend(db, ev, { kind: 'text', text: 'You will no longer receive offers from us. Reply START to subscribe again.' })
    return 'opt_out'
  }
  if (/^start$/i.test(text) && !ev.contact.opted_in) {
    await db.from('contacts').update({ opted_in: true, opted_in_at: now(), opted_out_at: null }).eq('id', ev.contact.id)
    await safeSend(db, ev, { kind: 'text', text: 'You are subscribed again. Thank you!' })
    return 'opt_in'
  }

  // WhatsApp Form submitted
  if (ev.nfm) {
    await saveFormResponse(db, ev)
    const run = await waitingRun(db, ev.convo.id)
    if (run) { const flow = await loadFlow(db, run.flow_id); if (flow) await continueFlow(db, ev, flow, run, { formDone: true }) }
    return 'form'
  }

  // 1. a flow waiting for this customer's answer
  const run = await waitingRun(db, ev.convo.id)
  if (run) {
    const flow = await loadFlow(db, run.flow_id)
    if (flow?.active) { await continueFlow(db, ev, flow, run, { text, buttonId: ev.buttonId }); return 'flow_resume' }
    await db.from('flow_runs').update({ status: 'cancelled', updated_at: now() }).eq('id', run.id)
  }

  // A person is handling this chat: only the away message may still go out.
  const humanOwned = !!ev.convo.assignee_id && !ev.convo.bot_active
  const outside = !inBusinessHours(ev.org.business_hours)

  if (!humanOwned) {
    // 2. flows triggered by this message
    const { data: flows } = await db.from('flows').select('*').eq('org_id', ev.org.id).eq('active', true).order('created_at')
    const list = (flows ?? []) as Row[]
    const words = (v: string) => v.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean)
    const lower = text.toLowerCase()
    const pick =
      list.find((f) => f.trigger_type === 'button' && words(f.trigger_value).includes(lower)) ??
      list.find((f) => f.trigger_type === 'keyword' && words(f.trigger_value).some((w) => lower === w || new RegExp(`(^|\\W)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\W|$)`, 'i').test(lower))) ??
      (ev.referral ? list.find((f) => f.trigger_type === 'ad_click') : undefined) ??
      (ev.contactCreated ? list.find((f) => f.trigger_type === 'new_contact') : undefined)
    if (pick) { await startFlow(db, ev, pick); return 'flow' }

    // 3. keyword auto-replies
    const { data: autos } = await db.from('automations').select('*').eq('org_id', ev.org.id).eq('active', true)
    const A = (autos ?? []) as Row[]
    const kw = A.find((a) => a.kind === 'keyword' && words(String(a.config.keyword ?? '')).some((w) => lower.includes(w)))
    if (kw) { await runReplyAutomation(db, ev, kw); return 'keyword' }

    // 4. welcome for new contacts
    const welcome = A.find((a) => a.kind === 'welcome')
    if (ev.contactCreated && welcome) {
      const wf = welcome.config.flow ? list.find((f) => f.name === welcome.config.flow || f.id === welcome.config.flow) : null
      if (wf) await startFlow(db, ev, wf); else await runReplyAutomation(db, ev, welcome)
      await db.rpc('bump_counter', { p_table: 'automations', p_id: welcome.id, p_column: 'runs' })
      return 'welcome'
    }

    // 5. after-hours flow
    const anyFlow = list.find((f) => f.trigger_type === 'any_message' && (!/hour/i.test(f.trigger_value) || outside))
    if (anyFlow) { await startFlow(db, ev, anyFlow); return 'flow_any' }
  }

  // 6. away message (at most once every 12 hours per chat)
  if (outside) {
    const away = (await db.from('automations').select('*').eq('org_id', ev.org.id).eq('kind', 'away').eq('active', true).limit(1).maybeSingle()).data
    const last = ev.convo.away_sent_at ? new Date(ev.convo.away_sent_at).getTime() : 0
    if (away && Date.now() - last > 12 * 3600e3) {
      await safeSend(db, ev, { kind: 'text', text: fill(String(away.config.message ?? settings.away_message ?? 'Thanks for writing! We will reply during business hours.'), contactVars(ev.contact)) })
      await db.from('conversations').update({ away_sent_at: now() }).eq('id', ev.convo.id)
      await db.rpc('bump_counter', { p_table: 'automations', p_id: away.id, p_column: 'runs' })
      if (!settings.ai_enabled) return 'away'
    }
  }

  // 7. AI agent for unowned chats
  if (settings.ai_enabled && !humanOwned) {
    const ans = await agentReply(db, ev.org, { contact: ev.contact, convo: ev.convo }, text)
    if (ans.text) await safeSend(db, ev, { kind: 'text', text: ans.text }, 'AI agent')
    if (ans.handoff) await handoff(db, ev, handoffNote(ans))
    return ans.handoff ? 'ai_handoff' : 'ai'
  }
  return 'none'
}

async function safeSend(db: DB, ev: Inbound, out: Outgoing, author = 'Bot') {
  try { return await sendToContact(db, ev.org.id, ev.contact.id, out, { author, conversation: ev.convo }) }
  catch (e) { await systemNote(db, ev.org.id, ev.convo.id, `Automatic reply failed: ${e instanceof Error ? e.message : e}`); return null }
}

async function runReplyAutomation(db: DB, ev: Inbound, a: Row) {
  const vars = contactVars(ev.contact)
  if (a.config.template) await safeSend(db, ev, { kind: 'template', templateName: String(a.config.template), vars: templateVars(a.config.variables, vars) })
  else if (a.config.message) await safeSend(db, ev, { kind: 'text', text: fill(String(a.config.message), vars) })
  if (a.kind !== 'welcome') await db.rpc('bump_counter', { p_table: 'automations', p_id: a.id, p_column: 'runs' })
}

/** Map {"1": "{{first_name}}"} with context into {"1": "Sowmya"}. Default: {{1}} = first name. */
export function templateVars(mapping: unknown, ctx: Row): Record<string, string> {
  const m = (mapping && typeof mapping === 'object' ? mapping : { '1': '{{first_name}}' }) as Record<string, string>
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, fill(String(v), ctx)]))
}

// ---------------------------------------------------------------- flows
async function waitingRun(db: DB, conversationId: string) {
  return (await db.from('flow_runs').select('*').eq('conversation_id', conversationId).eq('status', 'waiting').maybeSingle()).data as Row | null
}
async function loadFlow(db: DB, id: string) {
  return (await db.from('flows').select('*').eq('id', id).maybeSingle()).data as Row | null
}

export async function startFlow(db: DB, ev: Inbound, flow: Row) {
  await db.rpc('bump_counter', { p_table: 'flows', p_id: flow.id, p_column: 'runs' })
  await db.from('conversations').update({ bot_active: true }).eq('id', ev.convo.id)
  ev.convo.bot_active = true
  const start = (flow.nodes as Row[]).find((n) => n.type === 'trigger')
  const { data: run } = await db.from('flow_runs').insert({ org_id: ev.org.id, conversation_id: ev.convo.id, flow_id: flow.id, node_id: start?.id ?? null, vars: {}, status: 'waiting' }).select('*').single()
  await execute(db, ev, flow, run!, start?.next?.[0] ?? (flow.nodes as Row[])[0]?.id)
}

async function continueFlow(db: DB, ev: Inbound, flow: Row, run: Row, input: { text?: string; buttonId?: string; formDone?: boolean }) {
  const node = (flow.nodes as Row[]).find((n) => n.id === run.node_id)
  if (!node) return finish(db, ev, run, 'completed')
  const vars = { ...(run.vars ?? {}) }
  let next: string | undefined
  if (node.type === 'buttons') {
    const opts = (node.options ?? []) as string[]
    let idx = input.buttonId?.startsWith(`${node.id}:`) ? Number(input.buttonId.split(':')[1]) : -1
    if (idx < 0) idx = opts.findIndex((o) => o.toLowerCase() === String(input.text ?? '').trim().toLowerCase())
    if (idx < 0 && /^\d$/.test(String(input.text ?? '').trim())) idx = Number(input.text) - 1
    if (idx < 0 || idx >= opts.length) {
      await sendToContact(db, ev.org.id, ev.contact.id, { kind: 'buttons', text: 'Please choose one of these options:', buttons: opts.map((o, i) => ({ id: `${node.id}:${i}`, title: o })) }, { conversation: ev.convo })
      return
    }
    vars[slug(node.config?.save_to || node.title)] = opts[idx]
    next = node.next?.[idx]
  } else if (node.type === 'question') {
    const answer = String(input.text ?? '').trim()
    vars[slug(node.config?.save_to || node.title)] = answer
    if (node.config?.save_to) {
      const attrs = { ...(ev.contact.attributes ?? {}), [node.config.save_to]: answer }
      await db.from('contacts').update({ attributes: attrs, ...(node.config.save_to.toLowerCase() === 'email' ? { email: answer } : {}) }).eq('id', ev.contact.id)
      ev.contact.attributes = attrs
    }
    next = node.next?.[0]
  } else if (node.type === 'form') {
    if (!input.formDone) return // still waiting for the form
    next = node.next?.[0]
  } else {
    next = node.next?.[0]
  }
  run.vars = vars
  await db.from('flow_runs').update({ vars, updated_at: now() }).eq('id', run.id)
  await execute(db, ev, flow, run, next)
}

export const slug = (s: string) => String(s ?? 'answer').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'answer'

async function execute(db: DB, ev: Inbound, flow: Row, run: Row, nodeId: string | undefined) {
  const nodes = flow.nodes as Row[]
  let id = nodeId
  for (let step = 0; step < 25 && id; step++) {
    const node = nodes.find((n) => n.id === id)
    if (!node) break
    const ctx = { ...contactVars(ev.contact), ...(run.vars ?? {}) }
    const cfg = node.config ?? {}
    switch (node.type) {
      case 'trigger':
        id = node.next?.[0]; continue
      case 'message':
        await sendToContact(db, ev.org.id, ev.contact.id, { kind: 'text', text: fill(node.body || '…', ctx) }, { conversation: ev.convo })
        id = node.next?.[0]; continue
      case 'buttons':
        await sendToContact(db, ev.org.id, ev.contact.id, { kind: 'buttons', text: fill(node.body || 'Choose an option', ctx), buttons: (node.options ?? []).map((o: string, i: number) => ({ id: `${node.id}:${i}`, title: o })) }, { conversation: ev.convo })
        return pause(db, run, node.id)
      case 'question':
        await sendToContact(db, ev.org.id, ev.contact.id, { kind: 'text', text: fill(node.body || 'Please reply', ctx) }, { conversation: ev.convo })
        return pause(db, run, node.id)
      case 'form':
        if (!cfg.form_id) { id = node.next?.[0]; continue }
        await sendToContact(db, ev.org.id, ev.contact.id, { kind: 'form', formId: cfg.form_id, text: node.body || undefined }, { conversation: ev.convo })
        return pause(db, run, node.id)
      case 'condition': {
        const ok = evaluate(cfg, ev.contact, run.vars ?? {})
        id = ok ? node.next?.[0] : node.next?.[1]; continue
      }
      case 'action':
        await applyAction(db, ev, cfg, ctx)
        id = node.next?.[0]; continue
      case 'handoff':
        await handoff(db, ev, fill(node.body || 'Handed to the team', ctx), cfg.assign_to)
        await finish(db, ev, run, 'handed_off'); return
      case 'ai': {
        const ans = await agentReply(db, ev.org, { contact: ev.contact, convo: ev.convo }, ev.text)
        if (ans.text) await sendToContact(db, ev.org.id, ev.contact.id, { kind: 'text', text: ans.text }, { conversation: ev.convo, author: 'AI agent' })
        if (ans.handoff) { await handoff(db, ev, handoffNote(ans)); await finish(db, ev, run, 'handed_off'); return }
        id = node.next?.[0]; continue
      }
      default:
        id = node.next?.[0]
    }
  }
  await finish(db, ev, run, 'completed')
}

async function pause(db: DB, run: Row, nodeId: string) {
  await db.from('flow_runs').update({ node_id: nodeId, status: 'waiting', updated_at: now() }).eq('id', run.id)
}

async function finish(db: DB, ev: Inbound, run: Row, status: 'completed' | 'handed_off') {
  await db.from('flow_runs').update({ status, updated_at: now() }).eq('id', run.id)
  if (status === 'completed') await db.from('conversations').update({ bot_active: false }).eq('id', ev.convo.id)
  // completion rate = completed runs / all runs
  const { count: all } = await db.from('flow_runs').select('id', { count: 'exact', head: true }).eq('flow_id', run.flow_id)
  const { count: done } = await db.from('flow_runs').select('id', { count: 'exact', head: true }).eq('flow_id', run.flow_id).eq('status', 'completed')
  if (all) await db.from('flows').update({ completion_rate: Number(((done ?? 0) / all).toFixed(4)) }).eq('id', run.flow_id)
}

function evaluate(cfg: Row, contact: Row, vars: Row) {
  const value = String(cfg.value ?? '').toLowerCase()
  let subject: string[] = []
  if (cfg.field === 'tag') subject = (contact.tags ?? []).map((t: string) => t.toLowerCase())
  else if (cfg.field === 'stage') subject = [String(contact.stage)]
  else if (cfg.field === 'attribute') subject = [String((contact.attributes ?? {})[cfg.key] ?? '').toLowerCase()]
  else subject = [String((cfg.key ? vars[slug(cfg.key)] : undefined) ?? Object.values(vars).at(-1) ?? '').toLowerCase()]
  if (cfg.op === 'equals') return subject.some((s) => s === value)
  if (cfg.op === 'not_contains') return !subject.some((s) => s.includes(value))
  return subject.some((s) => s.includes(value))
}

async function applyAction(db: DB, ev: Inbound, cfg: Row, ctx: Row) {
  const v = fill(String(cfg.value ?? ''), ctx)
  const c = ev.contact
  if (cfg.action === 'add_tag' && v) { c.tags = [...new Set([...(c.tags ?? []), v])]; await db.from('contacts').update({ tags: c.tags }).eq('id', c.id) }
  else if (cfg.action === 'remove_tag') { c.tags = (c.tags ?? []).filter((t: string) => t !== v); await db.from('contacts').update({ tags: c.tags }).eq('id', c.id) }
  else if (cfg.action === 'set_stage' && ['new', 'contacted', 'qualified', 'won', 'lost'].includes(v)) { c.stage = v; await db.from('contacts').update({ stage: v }).eq('id', c.id) }
  else if (cfg.action === 'set_attribute' && cfg.key) { c.attributes = { ...(c.attributes ?? {}), [cfg.key]: v }; await db.from('contacts').update({ attributes: c.attributes }).eq('id', c.id) }
  else if (cfg.action === 'webhook' && /^https:\/\//.test(v)) {
    await fetch(v, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'flow.action', contact: c, vars: ctx }) }).catch(() => {})
  }
}

/** Assign the chat to a person (named, or round-robin among active agents) and stop the bot. */
const handoffNote = (a: { reason?: string; error?: string }) =>
  a.error ? `The AI agent could not reply (${a.error}), so this chat was handed to the team.` : a.reason ? `The AI agent handed this chat to the team: ${a.reason}.` : 'The AI agent was not sure, so this chat was handed to the team.'

export async function handoff(db: DB, ev: Inbound, note: string, assignTo?: string) {
  let assignee: string | null = null
  const { data: team } = await db.from('team_members').select('id, name').eq('org_id', ev.org.id).eq('status', 'active')
  const members = (team ?? []) as Row[]
  if (assignTo) assignee = members.find((m) => m.id === assignTo || m.name.toLowerCase() === String(assignTo).toLowerCase())?.id ?? null
  if (!assignee && members.length && ev.org.settings?.round_robin !== false) {
    const loads = await Promise.all(members.map(async (m) => ({ id: m.id, n: (await db.from('conversations').select('id', { count: 'exact', head: true }).eq('assignee_id', m.id).eq('status', 'open')).count ?? 0 })))
    assignee = loads.sort((a, b) => a.n - b.n)[0].id
  }
  await db.from('conversations').update({ bot_active: false, assignee_id: assignee, status: 'open' }).eq('id', ev.convo.id)
  ev.convo.bot_active = false
  ev.convo.assignee_id = assignee
  await systemNote(db, ev.org.id, ev.convo.id, `${note}${assignee ? ` Assigned to ${members.find((m) => m.id === assignee)?.name}.` : ''}`)
}

// ---------------------------------------------------------------- WhatsApp Forms
async function saveFormResponse(db: DB, ev: Inbound) {
  const [, formId, contactId] = ev.nfm!.token.split(':')
  const { data: form } = await db.from('forms').select('*').eq('id', formId).eq('org_id', ev.org.id).maybeSingle()
  if (!form) return
  const answers: Row = {}
  for (const f of form.fields as Row[]) {
    const raw = ev.nfm!.response[`f_${f.id}`]
    if (raw == null) continue
    answers[f.label] = f.type === 'select' && Array.isArray(f.options) ? (f.options[Number(String(raw).replace(/^o_/, ''))] ?? String(raw)) : String(raw)
  }
  await db.from('form_responses').insert({ org_id: ev.org.id, form_id: form.id, contact_id: contactId || ev.contact.id, answers })
  await systemNote(db, ev.org.id, ev.convo.id, `Form submitted: ${form.name}`)
}

/** Meta Flow JSON for a ConvoWins form: one screen, one input per field. */
export function formToFlowJson(form: Row, version = Deno.env.get('META_FLOW_JSON_VERSION') ?? '7.3') {
  const children: Row[] = (form.fields as Row[]).map((f) => {
    const name = `f_${f.id}`
    const base = { name, label: String(f.label).slice(0, 30), required: !!f.required }
    if (f.type === 'select') return { type: 'Dropdown', ...base, 'data-source': (f.options ?? []).map((o: string, i: number) => ({ id: `o_${i}`, title: String(o).slice(0, 30) })) }
    if (f.type === 'date') return { type: 'DatePicker', ...base }
    if (f.type === 'textarea') return { type: 'TextArea', ...base }
    return { type: 'TextInput', ...base, 'input-type': ({ phone: 'phone', email: 'email', number: 'number' } as Row)[f.type] ?? 'text' }
  })
  const payload = Object.fromEntries((form.fields as Row[]).map((f) => [`f_${f.id}`, `\${form.f_${f.id}}`]))
  return {
    version,
    screens: [{
      id: 'FORM', title: String(form.name).slice(0, 30), terminal: true, success: true, data: {},
      layout: { type: 'SingleColumnLayout', children: [{ type: 'Form', name: 'form', children: [...children, { type: 'Footer', label: 'Submit', 'on-click-action': { name: 'complete', payload } }] }] },
    }],
  }
}

// ---------------------------------------------------------------- AI agent
export async function knowledgeText(db: DB, orgId: string) {
  const { data: arts } = await db.from('knowledge_articles').select('title, body').eq('org_id', orgId)
  const articles = (arts ?? []) as Row[]
  return { articles, kb: articles.map((a) => `## ${a.title}\n${a.body}`).join('\n\n').slice(0, 24000) }
}

/** The customer conversation as model turns (customer = user, business = assistant). */
export async function chatTurns(db: DB, conversationId: string, limit = 12): Promise<Turn[]> {
  const { data: hist } = await db.from('messages').select('direction, body, type').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(limit)
  return ((hist ?? []) as Row[]).reverse().filter((m) => m.type !== 'system' && m.type !== 'note')
    .map((m) => ({ role: m.direction === 'in' ? 'user' : 'assistant', content: String(m.body || '…') }))
}

export async function aiAnswer(db: DB, org: Row, conversationId: string | null, question: string): Promise<{ text: string; handoff: boolean; error?: string }> {
  const { articles, kb } = await knowledgeText(db, org.id)
  if (aiProvider().provider) {
    if (!(await takeAiQuota(db, org.id)).ok) return { text: '', handoff: true, error: AI_LIMIT }
    const turns = cleanTurns(conversationId ? await chatTurns(db, conversationId) : [{ role: 'user', content: question }], question)
    const system = `You are the WhatsApp assistant for ${org.name}. ${org.settings?.ai_instructions ?? ''}
Answer only from the knowledge below. Reply in the language and script the customer writes in (for example English, Hindi, Telugu, Tamil or Hinglish). Keep replies under 80 words, plain text, no markdown.
If the knowledge does not answer the question, or the customer asks for a person, is upset, or wants to place a complex order, reply with exactly: HANDOFF

Knowledge:
${kb || '(none yet)'}`
    try {
      const text = await llm(system, turns, { maxTokens: 1024 })
      if (/^HANDOFF\b/.test(text)) return { text: '', handoff: true }
      return { text, handoff: false }
    } catch (e) {
      console.error('AI agent failed', e)
      return { text: '', handoff: true, error: e instanceof Error ? e.message : String(e) }
    }
  }
  // No model key: best keyword match from the knowledge base.
  const terms = question.toLowerCase().split(/\W+/).filter((w) => w.length > 2)
  let best: Row | null = null; let score = 0
  for (const a of articles) {
    const hay = `${a.title} ${a.body}`.toLowerCase()
    const s = terms.reduce((n, t) => n + (hay.includes(t) ? (String(a.title).toLowerCase().includes(t) ? 2 : 1) : 0), 0)
    if (s > score) { score = s; best = a }
  }
  return best && score >= 2 ? { text: String(best.body).slice(0, 700), handoff: false } : { text: '', handoff: true }
}
