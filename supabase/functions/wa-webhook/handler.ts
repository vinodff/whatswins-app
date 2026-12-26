// Receives every webhook Meta sends (WhatsApp and Instagram) for all tenants. Public endpoint (verify_jwt = false).
// GET: verification handshake. POST: check X-Hub-Signature-256, answer 200 at once, process in the background.
import { admin, background, hmacHex, safeEqual, type DB } from '../_shared/meta.ts'
import { handleInbound, openConversation, saveIncomingMedia, upsertContact, type Row } from '../_shared/engine.ts'

const rank: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 }

export async function processPayload(payload: Row) {
  const db = admin()
  if (payload.object === 'instagram') return processInstagram(db, payload)
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {}
      try {
        if (change.field === 'message_template_status_update') await templateStatus(db, v)
        else if (change.field === 'phone_number_quality_update') {
          await db.from('wa_accounts').update({ messaging_tier: v.current_limit ? String(v.current_limit).replace('TIER_', '') + ' / day' : undefined }).eq('waba_id', entry.id)
        } else if (change.field === 'user_preferences') await userPreferences(db, entry.id, v)
        else if (change.field === 'messages' || change.field === 'smb_message_echoes') await messages(db, v, change.field === 'smb_message_echoes')
        else if (change.field === 'history') await history(db, v)
        else if (change.field === 'smb_app_state_sync') await contactSync(db, v)
        else if (change.field === 'account_update') await accountUpdate(db, entry.id, v)
      } catch (e) { console.error('webhook change failed', change.field, e) }
    }
  }
}

async function templateStatus(db: DB, v: Row) {
  const map: Record<string, string> = { APPROVED: 'approved', REJECTED: 'rejected', PAUSED: 'paused', DISABLED: 'rejected', PENDING: 'pending', IN_APPEAL: 'pending' }
  const status = map[String(v.event ?? '').toUpperCase()]
  if (!status) return
  await db.from('templates').update({ status, rejection_reason: v.reason && v.reason !== 'NONE' ? String(v.reason) : null, updated_at: new Date().toISOString() }).eq('meta_template_id', String(v.message_template_id))
}

// A number can already be subscribed at Meta while its local signup is still pending.
async function connectedAccount(db: DB, v: Row) {
  const phoneId = v.metadata?.phone_number_id
  if (!phoneId) return null
  const { data } = await db.from('wa_accounts').select('id, org_id').eq('phone_number_id', phoneId).eq('status', 'connected').maybeSingle()
  return data
}

async function userPreferences(db: DB, wabaId: string | undefined, v: Row) {
  const phoneId = v.metadata?.phone_number_id
  if (!phoneId && !wabaId) return
  // Meta can omit the sender phone ID. Only use a WABA when it identifies a single workspace.
  let query = db.from('wa_accounts').select('org_id').eq('status', 'connected')
  if (phoneId) query = query.eq('phone_number_id', phoneId)
  if (wabaId) query = query.eq('waba_id', wabaId)
  const { data: accounts } = await query
  const orgId = accounts?.[0]?.org_id
  if (!orgId || accounts?.some((a) => a.org_id !== orgId)) return
  for (const p of v.user_preferences ?? []) {
    if (p.category !== 'marketing_messages' || !/^\d+$/.test(String(p.wa_id ?? ''))) continue
    if (p.value !== 'stop' && p.value !== 'resume') continue
    const optedIn = p.value === 'resume'
    await db.from('contacts').update({ opted_in: optedIn, opted_out_at: optedIn ? null : new Date().toISOString() })
      .eq('org_id', orgId).eq('phone', '+' + p.wa_id)
  }
}

async function messages(db: DB, v: Row, echo: boolean) {
  const acct = await connectedAccount(db, v)
  if (!acct) return
  const { data: org } = await db.from('organizations').select('*').eq('id', acct.org_id).single()

  for (const m of (echo ? v.message_echoes : v.messages) ?? []) {
    const customer = echo ? m.to : m.from
    const profile = (v.contacts ?? []).find((c: Row) => c.wa_id === customer)?.profile?.name
    const { contact, created } = await upsertContact(db, acct.org_id, '+' + customer, { name: profile, source: m.referral ? 'Click-to-WhatsApp ad' : 'WhatsApp', ...(m.referral?.ctwa_clid ? { attributes: { ctwa_clid: m.referral.ctwa_clid } } : {}) })
    const convo = await openConversation(db, acct.org_id, contact.id, 'whatsapp', acct.id)

    const it = m.interactive ?? {}
    const nfm = it.type === 'nfm_reply' ? (() => { try { const r = JSON.parse(it.nfm_reply.response_json); return { token: String(r.flow_token ?? ''), response: r } } catch { return null } })() : null
    const { text, type, at } = describe(m, nfm ? 'Form submitted' : null)

    const { data: inserted, error: dup } = await db.from('messages').insert({
      org_id: acct.org_id, conversation_id: convo.id, direction: echo ? 'out' : 'in', type, body: text,
      status: echo ? 'sent' : 'received', author: echo ? 'WhatsApp Business app' : null, wa_message_id: m.id,
      meta: { raw_type: m.type, referral: m.referral ?? null, context: m.context ?? null }, created_at: at,
    }).select('id').single()
    if (dup || !inserted) continue // Meta retried a message we already have

    const media = m.image ?? m.document ?? m.audio ?? m.video ?? m.sticker
    if (media?.id) {
      try {
        const saved = await saveIncomingMedia(db, acct.org_id, acct.id, convo.id, media.id, m.id)
        await db.from('messages').update({ meta: { raw_type: m.type, media_path: saved.path, mime: saved.mime } }).eq('id', inserted.id)
      } catch (e) { console.error('media copy failed', e) }
    }
    if (echo) { await db.from('conversations').update({ last_message: text, last_message_at: at }).eq('id', convo.id); continue }

    const patch = { last_message: text, last_message_at: at, last_inbound_at: at, unread_count: (convo.unread_count ?? 0) + 1, window_expires_at: new Date(Date.now() + 24 * 3600e3).toISOString(), status: 'open' }
    await db.from('conversations').update(patch).eq('id', convo.id)
    Object.assign(convo, patch)

    // a reply to a broadcast within 3 days counts once
    const { data: rec } = await db.from('campaign_recipients').select('id, campaign_id').eq('contact_id', contact.id).eq('replied', false).gte('sent_at', new Date(Date.now() - 3 * 864e5).toISOString()).order('sent_at', { ascending: false }).limit(1).maybeSingle()
    if (rec) await db.from('campaign_recipients').update({ replied: true }).eq('id', rec.id)

    await handleInbound(db, { org: org!, account: acct, contact, contactCreated: created, convo, text, buttonId: it.button_reply?.id ?? it.list_reply?.id, referral: m.referral ?? null, nfm })
  }

  for (const s of v.statuses ?? []) {
    // Meta can send a read event before the delivery event. Keep each provider timestamp independently.
    const column = s.status === 'delivered' ? 'wa_delivered_at' : s.status === 'read' ? 'wa_read_at' : null
    if (column && s.id && /^\d{10}$/.test(String(s.timestamp))) {
      const {error} = await db.from('messages').update({[column]:new Date(Number(s.timestamp)*1000).toISOString()})
        .eq('wa_message_id',s.id).eq('org_id',acct.org_id).is(column,null)
      if(error) console.error('WhatsApp receipt timestamp could not be saved')
    }
    const lowerStatuses = Object.keys(rank).filter((key) => rank[key] < rank[s.status])
    const { data: msg } = await db.from('messages').select('id, org_id, status, meta').eq('org_id', acct.org_id).eq('wa_message_id', s.id).maybeSingle()
    if (msg && (rank[s.status] ?? -1) > (rank[msg.status] ?? -1)) {
      await db.from('messages').update({ status: s.status, meta: { ...(msg.meta ?? {}), ...(s.pricing ? { pricing: s.pricing } : {}), ...(s.errors ? { errors: s.errors } : {}) } }).eq('id', msg.id).in('status', lowerStatuses)
    }
    const { data: rec } = await db.from('campaign_recipients').select('id, org_id, status').eq('org_id', acct.org_id).eq('wa_message_id', s.id).maybeSingle()
    if (rec && (rank[s.status] ?? -1) > (rank[rec.status] ?? -1)) {
      await db.from('campaign_recipients').update({ status: s.status, error: s.errors?.[0]?.title ?? null }).eq('id', rec.id).in('status', lowerStatuses)
    }
    const orgId = msg?.org_id ?? rec?.org_id
    if (orgId && s.pricing?.billable && s.pricing.category) {
      const { data: rate } = await db.from('meta_rates').select('rate, currency').eq('category', s.pricing.category).maybeSingle()
      if (rate) await db.from('fee_ledger').upsert({ org_id: orgId, wa_message_id: s.id, category: s.pricing.category, amount: rate.rate, currency: rate.currency }, { onConflict: 'wa_message_id', ignoreDuplicates: true })
    }
  }
}

/** Text, stored type and time of a WhatsApp message object (live, echo or history). */
function describe(m: Row, fallback: string | null = null) {
  const it = m.interactive ?? {}
  const text: string = m.text?.body ?? it.button_reply?.title ?? it.list_reply?.title ?? m.button?.text ?? m.image?.caption ?? m.document?.caption ?? m.video?.caption
    ?? fallback ?? (m.type === 'image' ? '[Image]' : m.type === 'document' ? `[${m.document?.filename ?? 'Document'}]` : m.type === 'audio' ? '[Voice note]' : m.type === 'video' ? '[Video]' : m.type === 'sticker' ? '[Sticker]' : m.type === 'media_placeholder' ? '[Media]' : m.type === 'location' ? `[Location ${m.location?.latitude},${m.location?.longitude}]` : m.type === 'reaction' ? `Reacted ${m.reaction?.emoji ?? ''}` : `[${m.type}]`)
  const at = new Date(Number(m.timestamp ?? Date.now() / 1000) * 1000).toISOString()
  const type = ['interactive', 'button'].includes(m.type) ? 'interactive' : ['text', 'image', 'document', 'audio', 'video'].includes(m.type) ? m.type : 'text'
  return { text, type, at }
}

const historyStatus: Record<string, string> = { PENDING: 'sent', SENT: 'sent', DELIVERED: 'delivered', READ: 'read', PLAYED: 'read', ERROR: 'failed', FAILED: 'failed' }

/** Coexistence: up to 180 days of chats from the WhatsApp Business app, sent once after onboarding, in chunks. */
async function history(db: DB, v: Row) {
  const acct = await connectedAccount(db, v)
  if (!acct) return
  for (const h of v.history ?? []) {
    if (h.errors?.length) { // the business declined to share history (code 2593109) or the sync failed
      const { data: cur } = await db.from('wa_accounts').select('meta_sync').eq('id', acct.id).single()
      await db.from('wa_accounts').update({ meta_sync: { ...(cur?.meta_sync ?? {}), history_result: { errors: h.errors, at: new Date().toISOString() } } }).eq('id', acct.id)
      continue
    }
    for (const t of h.threads ?? []) {
      const customer = String(t.context?.wa_id ?? t.id ?? '').replace(/\D/g, '')
      if (!customer) continue
      const { contact } = await upsertContact(db, acct.org_id, '+' + customer, { name: t.context?.username, source: 'WhatsApp Business app' })
      const convo = await openConversation(db, acct.org_id, contact.id, 'whatsapp', acct.id)
      const rows = (t.messages ?? []).filter((m: Row) => m.id).map((m: Row) => {
        const out = String(m.from ?? '').replace(/\D/g, '') !== customer
        const { text, type, at } = describe(m)
        return {
          org_id: acct.org_id, conversation_id: convo.id, direction: out ? 'out' : 'in', type, body: text,
          status: out ? historyStatus[String(m.history_context?.status ?? '').toUpperCase()] ?? 'sent' : 'received',
          author: out ? 'WhatsApp Business app' : null, wa_message_id: m.id, created_at: at,
          meta: { raw_type: m.type, imported: true },
        }
      })
      if (!rows.length) continue
      await db.from('messages').upsert(rows, { onConflict: 'wa_message_id', ignoreDuplicates: true })
      const newest = rows.reduce((a: Row, b: Row) => (b.created_at > a.created_at ? b : a))
      // a new conversation has no last message yet (its time defaults to now), so the import sets it
      if (!convo.last_message || !convo.last_message_at || newest.created_at > new Date(convo.last_message_at).toISOString()) {
        await db.from('conversations').update({ last_message: newest.body, last_message_at: newest.created_at }).eq('id', convo.id)
      }
    }
  }
}

/** Coexistence: the WhatsApp Business app's contacts, then every later add or edit. Removals keep the CRM contact. */
async function contactSync(db: DB, v: Row) {
  const acct = await connectedAccount(db, v)
  if (!acct) return
  for (const s of v.state_sync ?? []) {
    const phone = String(s.contact?.phone_number ?? '').replace(/\D/g, '')
    if (s.type !== 'contact' || s.action !== 'add' || !phone) continue
    await upsertContact(db, acct.org_id, '+' + phone, { name: s.contact.full_name || s.contact.first_name || null, source: 'WhatsApp Business app' })
  }
}

/** Meta unlinked the number (e.g. the Business app was unused for about 14 days): stop treating it as connected. */
async function accountUpdate(db: DB, wabaId: string, v: Row) {
  if (v.event !== 'PARTNER_REMOVED') return
  await db.from('wa_accounts').update({ status: 'disconnected' }).eq('waba_id', String(v.waba_info?.waba_id ?? wabaId))
}

async function processInstagram(db: DB, payload: Row) {
  for (const entry of payload.entry ?? []) {
    for (const ev of entry.messaging ?? []) {
      if (!ev.message || ev.message.is_echo) continue
      const { data: integ } = await db.from('integrations').select('org_id, settings').eq('key', 'instagram').eq('connected', true).filter('settings->>ig_user_id', 'eq', String(ev.recipient?.id ?? entry.id)).maybeSingle()
      if (!integ) continue
      const { data: org } = await db.from('organizations').select('*').eq('id', integ.org_id).single()
      const { contact, created } = await upsertContact(db, integ.org_id, `ig:${ev.sender.id}`, { name: 'Instagram user', source: 'Instagram DM' })
      const convo = await openConversation(db, integ.org_id, contact.id, 'instagram')
      const text = ev.message.text ?? '[Attachment]'
      const { error } = await db.from('messages').insert({ org_id: integ.org_id, conversation_id: convo.id, direction: 'in', type: 'text', body: text, status: 'received', wa_message_id: ev.message.mid })
      if (error) continue
      const patch = { last_message: text, last_message_at: new Date().toISOString(), unread_count: (convo.unread_count ?? 0) + 1, window_expires_at: new Date(Date.now() + 24 * 3600e3).toISOString(), status: 'open' }
      await db.from('conversations').update(patch).eq('id', convo.id)
      Object.assign(convo, patch)
      await handleInbound(db, { org: org!, account: null, contact, contactCreated: created, convo, text })
    }
  }
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url)
  if (req.method === 'GET') {
    const verifyToken = Deno.env.get('META_VERIFY_TOKEN') ?? ''
    if (verifyToken && url.searchParams.get('hub.mode') === 'subscribe' && safeEqual(url.searchParams.get('hub.verify_token') ?? '', verifyToken)) {
      return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 })
    }
    return new Response('Forbidden', { status: 403 })
  }
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = Deno.env.get('META_APP_SECRET') ?? ''
  if (!secret) return new Response('Not configured', { status: 503 }) // never accept events signed with an empty key
  const raw = await req.text() // must be the raw body for the HMAC check
  const sig = req.headers.get('x-hub-signature-256') ?? ''
  const expected = 'sha256=' + await hmacHex(secret, raw)
  if (!safeEqual(sig, expected)) return new Response('Bad signature', { status: 401 })
  const payload = JSON.parse(raw)
  // Answer fast: Meta retries for up to 7 days if we are slow.
  if ((globalThis as any).EdgeRuntime?.waitUntil) background(processPayload(payload))
  else await processPayload(payload)
  return new Response('ok', { status: 200 })
}
