// Shared helpers for the ConvoWins Edge Functions.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const GRAPH_VERSION = 'v27.0' // Meta's current Graph API version (Nov 2026). Bump yearly.
export const GRAPH = `${Deno.env.get('META_GRAPH_URL') ?? 'https://graph.facebook.com'}/${GRAPH_VERSION}`

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

export type DB = SupabaseClient

/** Service-role client: bypasses RLS. Only use after you have checked who is calling. */
export const admin = (): DB =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })

/** Client acting as the signed-in user, so RLS decides what they can see. */
export const asUser = (req: Request): DB =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

/** The signed-in caller's organization and role, or null. */
export async function callerOrg(req: Request): Promise<{ orgId: string; role: string; userId: string; email: string; name: string } | null> {
  const user = asUser(req)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data: u } = await user.auth.getUser(token)
  if (!u.user) return null
  const { data } = await user.from('org_members').select('org_id, role').eq('user_id', u.user.id).limit(1).maybeSingle()
  if (!data) return null
  const meta = u.user.user_metadata ?? {}
  return { orgId: data.org_id, role: data.role, userId: u.user.id, email: u.user.email ?? '', name: meta.full_name ?? u.user.email ?? 'Agent' }
}

export const isServiceCall = (req: Request) =>
  req.headers.get('Authorization') === `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`

/** The pg_cron job sends x-cron-secret, a value kept in Vault and readable only by the service role. */
export async function isSchedulerCall(req: Request) {
  if (isServiceCall(req)) return true
  const sent = req.headers.get('x-cron-secret') ?? ''
  if (!sent) return false
  const { data } = await admin().rpc('cron_secret')
  return typeof data === 'string' && data.length > 0 && safeEqual(sent, data)
}

export async function graph<T = Record<string, any>>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData
  const res = await fetch(path.startsWith('http') ? path : `${GRAPH}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(init.headers ?? {}) },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = (body as { error?: { message?: string; code?: number } }).error
    throw new MetaError(`Meta API ${res.status}${err?.code ? ` (code ${err.code})` : ''}: ${err?.message ?? 'request failed'}`, err?.code)
  }
  return body as T
}
export class MetaError extends Error { constructor(msg: string, public code?: number) { super(msg) } }

export async function tokenFor(db: DB, accountId: string): Promise<string> {
  const { data, error } = await db.rpc('wa_token', { p_account: accountId })
  if (error || !data) throw new Error('No Meta token stored for this WhatsApp number. Reconnect it in Settings.')
  return data as string
}

/** Digits only, the format Meta expects in "to". */
export const waId = (phone: string) => phone.replace(/\D/g, '')

/** Positional template variables {{1}}, {{2}}… → Meta components. */
export function templateComponents(body: string, vars: Record<string, string>, buttons: { type: string; value?: string }[] = [], headerMediaId?: string, headerType?: string) {
  const keys = [...new Set([...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]))].sort((a, b) => Number(a) - Number(b))
  const components: Record<string, unknown>[] = []
  if (headerMediaId && headerType && headerType !== 'none' && headerType !== 'text') {
    components.push({ type: 'header', parameters: [{ type: headerType, [headerType]: { id: headerMediaId } }] })
  }
  if (keys.length) components.push({ type: 'body', parameters: keys.map((k) => ({ type: 'text', text: vars[k] || '-' })) })
  buttons.forEach((b, i) => {
    if (b.type === 'url' && b.value?.includes('{{1}}')) components.push({ type: 'button', sub_type: 'url', index: String(i), parameters: [{ type: 'text', text: vars.url ?? '' }] })
    if (b.type === 'copy_code') components.push({ type: 'button', sub_type: 'url', index: String(i), parameters: [{ type: 'text', text: vars['1'] ?? '' }] })
  })
  return components
}

/** Replace {{key}} with values; unknown keys become empty. */
export const fill = (text: string, vars: Record<string, unknown>) =>
  text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => {
    const v = k.split('.').reduce((o: any, p: string) => (o == null ? undefined : o[p]), vars)
    return v == null ? '' : String(v)
  })

export async function hmacHex(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('')
}
export async function hmacBase64(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))))
}
export async function sha256Hex(data: string) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('')
}
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

/** Run work after the response is sent (Supabase Edge Runtime), or inline elsewhere. */
export function background(p: Promise<unknown>) {
  const rt = (globalThis as any).EdgeRuntime
  const safe = p.catch((e) => console.error('background task failed', e))
  if (rt?.waitUntil) rt.waitUntil(safe)
}

/** Is `at` inside the organization's business hours? */
export function inBusinessHours(hours: { start: string; end: string; days: number[]; timezone: string } | null, at = new Date()) {
  if (!hours) return true
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: hours.timezone || 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(at)
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')!.value)
  const hm = `${parts.find((p) => p.type === 'hour')!.value}:${parts.find((p) => p.type === 'minute')!.value}`
  return hours.days.includes(wd) && hm >= hours.start && hm < hours.end
}
