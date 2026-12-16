// Server actions used by the dashboard. Each calls a ConvoWins Edge Function when Supabase is connected,
// and simulates the result on the sample workspace in demo mode.
import { db, demoRows, getCurrentOrg, invoke, uid } from './store'
import { supabase } from './supabase'
import type { Analytics } from './types'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
export const live = () => !!supabase

export async function sendMedia(conversationId: string, file: File, caption?: string) {
  const isImage = file.type.startsWith('image/')
  if (supabase) {
    const path = `${getCurrentOrg()}/${conversationId}/${uid()}-${file.name.replace(/[^\w.-]/g, '_')}`
    const { error } = await supabase.storage.from('media').upload(path, file, { contentType: file.type || 'application/octet-stream' })
    if (error) throw new Error(error.message)
    return invoke('wa-send', { conversation_id: conversationId, type: 'media', media_type: isImage ? 'image' : file.type.startsWith('video/') ? 'video' : 'document', storage_path: path, filename: file.name, body: caption })
  }
  await db.insert('messages', { conversation_id: conversationId, direction: 'out', type: isImage ? 'image' : 'document', body: caption || (isImage ? '[Image]' : `[${file.name}]`), status: 'sent', author: 'You', meta: { local_name: file.name } })
}

export async function mediaUrl(path: string) {
  if (!supabase) return null
  const { data } = await supabase.storage.from('media').createSignedUrl(path, 3600)
  return data?.signedUrl ?? null
}

export async function sendForm(conversationId: string, formId: string, name: string) {
  if (supabase) return invoke('wa-send', { conversation_id: conversationId, type: 'form', form_id: formId })
  await db.insert('messages', { conversation_id: conversationId, direction: 'out', type: 'interactive', body: `[Open form: ${name}]`, status: 'sent', author: 'You' })
}

export async function publishForm(formId: string) {
  if (supabase) return invoke<{ flow_id: string }>('forms-publish', { form_id: formId })
  await wait(800)
  await db.update('forms', formId, { status: 'published', meta_flow_id: `FLOW_${Date.now()}`, updated_at: new Date().toISOString() })
  return { flow_id: 'demo' }
}

export async function syncTemplates() {
  if (supabase) return invoke<{ synced: number }>('wa-templates', { action: 'sync' })
  await wait(600)
  return { synced: 0 }
}

export async function createPaymentLink(input: { contact_id?: string; order_id?: string; amount?: number; description?: string; send?: boolean }) {
  if (supabase) return invoke<{ order_id: string; url: string; sent: boolean; warning?: string }>('payments', { action: 'create_link', ...input })
  const url = `https://rzp.io/i/demo${Math.random().toString(36).slice(2, 8)}`
  let orderId = input.order_id
  if (!orderId) {
    const o = await db.insert('orders', { contact_id: input.contact_id!, items: [{ product_id: '', name: input.description || 'Payment', qty: 1, price: input.amount! }], total: input.amount!, status: 'pending', payment_link: url, channel: 'payment_link' })
    orderId = o.id
  } else await db.update('orders', orderId, { payment_link: url })
  return { order_id: orderId, url, sent: !!input.send }
}

export interface ConnectResult { connected: boolean; webhook_url?: string; api_url?: string; settings?: Record<string, any> }
export async function connectIntegration(key: string, credentials: Record<string, string>, settings: Record<string, string> = {}): Promise<ConnectResult> {
  if (supabase) return invoke<ConnectResult>('integrations-connect', { action: 'connect', key, credentials, settings })
  await wait(500)
  const row = (await import('./store')).demoRow('integrations', (r) => r.key === key)
  if (row) await db.update('integrations', row.id, { connected: true, settings })
  return { connected: true, webhook_url: ['shopify', 'woocommerce', 'razorpay', 'justdial', 'tradeindia', 'website'].includes(key) ? `https://<your-project>.supabase.co/functions/v1/whatswins/${key === 'razorpay' ? 'razorpay-webhook' : ['shopify', 'woocommerce'].includes(key) ? 'store-webhook' : 'lead-webhook'}?org=demo` : undefined }
}
export async function integrationInfo(key: string): Promise<ConnectResult> {
  if (supabase) return invoke<ConnectResult>('integrations-connect', { action: 'info', key })
  return { connected: true }
}
export async function disconnectIntegration(key: string, id: string) {
  if (supabase) return invoke('integrations-connect', { action: 'disconnect', key })
  await db.update('integrations', id, { connected: false })
}

export async function createApiKey(name: string): Promise<string> {
  if (supabase) return (await invoke<{ key: string }>('api-keys', { name })).key
  const raw = 'ww_live_' + Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('')
  await db.insert('api_keys', { name, prefix: raw.slice(0, 12), scopes: ['messages:send', 'contacts:write', 'templates:read'], last_used_at: null })
  return raw
}

export async function inviteTeammate(email: string, role: 'admin' | 'agent') {
  if (supabase) return invoke('team-invite', { email, role })
  await db.insert('team_members', { name: email.split('@')[0], email, role, status: 'invited', open_chats: 0 })
}

export async function testWebhook(endpointId: string) {
  if (supabase) return invoke<{ status: number; error: string | null }>('webhooks-test', { endpoint_id: endpointId })
  await wait(400)
  await db.update('webhook_endpoints', endpointId, { last_status: 200 })
  return { status: 200, error: null }
}

export async function fetchAnalytics(days = 30): Promise<Analytics | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('analytics_summary', { p_days: days })
  if (error) throw new Error(error.message)
  return data as Analytics
}

export async function addCsvRecipients(campaignId: string, phones: { phone: string; contact_id?: string; vars: Record<string, string> }[]) {
  if (!supabase) return
  const org = getCurrentOrg()
  for (let i = 0; i < phones.length; i += 500) {
    const { error } = await supabase.from('campaign_recipients').upsert(phones.slice(i, i + 500).map((p) => ({ org_id: org, campaign_id: campaignId, contact_id: p.contact_id ?? null, phone: p.phone, vars: p.vars })), { onConflict: 'campaign_id,phone', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  }
}

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void } } }
function loadCheckout(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve()
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load Razorpay Checkout'))
    document.body.appendChild(s)
  })
}

/** Pay for a plan with Razorpay Checkout, then verify on the server. */
export async function buyPlan(plan: string, billing: 'monthly' | 'yearly', who: { name: string; email: string }): Promise<boolean> {
  if (!supabase) { await wait(900); return true }
  const order = await invoke<{ order_id: string; amount: number; key_id: string }>('billing', { action: 'create_order', plan, billing })
  await loadCheckout()
  return new Promise((resolve, reject) => {
    const rz = new window.Razorpay!({
      key: order.key_id, amount: order.amount, currency: 'INR', order_id: order.order_id, name: 'ConvoWins', description: `${plan} plan, ${billing}`,
      prefill: { name: who.name, email: who.email }, theme: { color: '#0f3d2e' },
      handler: async (r: Record<string, string>) => {
        try { await invoke('billing', { action: 'verify', ...r }); resolve(true) } catch (e) { reject(e) }
      },
      modal: { ondismiss: () => resolve(false) },
    })
    rz.open()
  })
}

// ---------------------------------------------------------------- AI (OpenAI on the server)
export interface AiStatus { provider: 'openai' | 'gemini' | 'anthropic' | null; model: string | null }
export async function aiStatus(): Promise<AiStatus> {
  if (supabase) return invoke<AiStatus>('ai', { action: 'status' })
  return { provider: null, model: null }
}

/** What the AI agent would answer a customer, using the knowledge base. */
export async function aiTestAgent(question: string): Promise<{ text: string; handoff: boolean; error?: string }> {
  if (supabase) return invoke('ai', { action: 'test_agent', question })
  await wait(500)
  const terms = question.toLowerCase().split(/\W+/).filter((w) => w.length > 2)
  let best: { body: string } | null = null; let score = 0
  for (const a of demoRows('knowledge_articles')) {
    const hay = `${a.title} ${a.body}`.toLowerCase()
    const s = terms.reduce((n, t) => n + (hay.includes(t) ? 1 : 0), 0)
    if (s > score) { score = s; best = a }
  }
  return best && score >= 1 ? { text: best.body, handoff: false } : { text: '', handoff: true }
}

/** A draft reply for the agent to check and send. */
export async function aiSuggestReply(conversationId: string): Promise<string> {
  if (supabase) return (await invoke<{ text: string }>('ai', { action: 'suggest_reply', conversation_id: conversationId })).text
  await wait(600)
  return 'Thanks for your message! Let me check that for you and get back in a few minutes.'
}

export type RewriteHow = 'polish' | 'shorter' | 'friendlier' | 'formal' | `translate:${string}`
export async function aiRewrite(text: string, how: RewriteHow): Promise<string> {
  if (supabase) return (await invoke<{ text: string }>('ai', { action: 'rewrite', text, how })).text
  await wait(500)
  return text.trim().replace(/\s+/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

export async function aiWriteTemplate(brief: string, category: string, language: string): Promise<{ name: string; body: string; footer: string }> {
  if (supabase) return invoke('ai', { action: 'write_template', brief, category, language })
  await wait(700)
  if (category === 'authentication') return { name: 'login_code', body: '{{1}} is your verification code.', footer: '' }
  return { name: brief.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'new_message', body: `Hi {{1}}, ${brief.trim().replace(/\.$/, '')}. Reply to this message to know more.`, footer: category === 'marketing' ? 'Reply STOP to opt out' : '' }
}

// ---------------------------------------------------------------- plan limits and usage
export interface PlanUsage {
  plan: string; active: boolean
  limits: { ai_replies: number | null; flows: number | null; integrations: number | null; api: boolean; instagram: boolean }
  ai_replies: number; flows: number; integrations: number; seats: number; seat_limit: number
}
export async function planUsage(): Promise<PlanUsage> {
  if (supabase) {
    const { data, error } = await supabase.rpc('plan_usage')
    if (error) throw new Error(error.message)
    return data as PlanUsage
  }
  return { plan: 'trial', active: true, limits: { ai_replies: 300, flows: null, integrations: null, api: true, instagram: true }, ai_replies: 42, flows: demoRows('flows').length, integrations: demoRows('integrations').filter((i) => i.connected).length, seats: demoRows('team_members').length, seat_limit: 10 }
}
/** Readable message from a Supabase or JS error. */
export const errorText = (e: unknown, fallback = 'Something went wrong') => (e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : fallback)

// ---------------------------------------------------------------- product photos by link
export async function sendImageLink(conversationId: string, link: string, caption?: string) {
  if (!/^https:\/\//.test(link)) throw new Error('The photo link must start with https://')
  if (supabase) return invoke('wa-send', { conversation_id: conversationId, type: 'image_link', link, body: caption })
  await db.insert('messages', { conversation_id: conversationId, direction: 'out', type: 'image', body: caption || '[Image]', status: 'sent', author: 'You', meta: { image_url: link } })
}
