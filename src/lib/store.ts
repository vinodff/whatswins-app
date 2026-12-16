import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { demoSeed } from './demo-data'
import { isSupabaseConfigured, supabase } from './supabase'
import type { Campaign, Message, TableMap, TableName, Template } from './types'

/*
  One data layer for the whole app.
  - Supabase mode: reads and writes the real tables (scoped to the signed-in user's organization by RLS),
    with Realtime subscriptions so the inbox updates live.
  - Demo mode (no keys): an in-memory copy of the sample workspace, saved to localStorage when the browser allows.
*/

export const uid = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))
const nowIso = () => new Date().toISOString()

let currentOrgId: string | null = null
export function setCurrentOrg(id: string | null) {
  if (id === currentOrgId) return
  currentOrgId = id
  if (supabase) listeners.forEach((_, table) => notify(table))
}
export const getCurrentOrg = () => currentOrgId

// ---------- demo store ----------
const LS_KEY = 'whatswins-demo-v1'
type DemoData = { [K in TableName]: TableMap[K][] }

function loadDemo(): DemoData {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) return { ...structuredClone(demoSeed), ...JSON.parse(raw) }
  } catch { /* storage unavailable */ }
  return structuredClone(demoSeed)
}

let demo: DemoData = loadDemo()
const listeners = new Map<TableName, Set<() => void>>()
const versions = new Map<TableName, number>()

// Realtime only covers some tables. Invalidate every mounted reader after our own writes too.
function notify(table: TableName) {
  versions.set(table, (versions.get(table) ?? 0) + 1)
  listeners.get(table)?.forEach((l) => l())
}

function emit(table: TableName) {
  notify(table)
  try { localStorage.setItem(LS_KEY, JSON.stringify(demo)) } catch { /* ignore */ }
}

export function resetDemo() {
  demo = structuredClone(demoSeed)
  ;(Object.keys(demo) as TableName[]).forEach(emit)
}

function subscribe(table: TableName, cb: () => void) {
  if (!listeners.has(table)) listeners.set(table, new Set())
  listeners.get(table)!.add(cb)
  return () => { listeners.get(table)!.delete(cb) }
}

// ---------- shared CRUD ----------
type Row<T extends TableName> = TableMap[T]

export const db = {
  async insert<T extends TableName>(table: T, row: Partial<Row<T>>): Promise<Row<T>> {
    const full = { id: uid(), created_at: nowIso(), ...row } as Row<T>
    if (supabase) {
      const { data, error } = await supabase.from(table).insert({ ...full, org_id: currentOrgId }).select().single()
      if (error) throw error
      notify(table)
      return data as Row<T>
    }
    ;(demo[table] as Row<T>[]).unshift(full)
    emit(table)
    return full
  },
  async update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from(table).update(patch as never).eq('org_id', currentOrgId).eq('id', id).select('id').single()
      if (error) throw error
      notify(table)
      return
    }
    demo[table] = (demo[table] as Row<T>[]).map((r) => (r.id === id ? { ...r, ...patch } : r)) as DemoData[T]
    emit(table)
  },
  async remove<T extends TableName>(table: T, id: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from(table).delete().eq('org_id', currentOrgId).eq('id', id).select('id').single()
      if (error) throw error
      notify(table)
      return
    }
    demo[table] = (demo[table] as Row<T>[]).filter((r) => r.id !== id) as DemoData[T]
    emit(table)
  },
}

// ---------- hook ----------
export interface UseTable<T extends TableName> {
  rows: Row<T>[]
  loading: boolean
  error: string | null
  refresh: () => void
}

export function useTable<T extends TableName>(table: T, filter?: { column: keyof Row<T> & string; value: string }): UseTable<T> {
  const column = filter?.column
  const value = filter?.value
  const version = useSyncExternalStore(
    useCallback((cb) => subscribe(table, cb), [table]),
    () => versions.get(table) ?? 0,
  )
  const demoRows = useMemo(() => {
    void version
    const all = demo[table] as Row<T>[]
    return column ? all.filter((r) => String(r[column]) === value) : all
  }, [table, column, value, version])

  // supabase branch
  const orgId = currentOrgId
  const key = JSON.stringify([orgId, table, column, value])
  const [remote, setRemote] = useState<{ key: string; version: number; tick: number; rows: Row<T>[]; error: string | null }>()
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!supabase || !orgId) return
    const controller = new AbortController()
    let q = supabase.from(table).select('*').eq('org_id', orgId).order('created_at', { ascending: table === 'messages' }).abortSignal(controller.signal)
    if (column) q = q.eq(column as never, value as never)
    q.then(({ data, error }) => {
      if (controller.signal.aborted) return
      setRemote((previous) => ({
        key, version, tick, error: error?.message ?? null,
        rows: error && previous?.key === key ? previous.rows : (data ?? []) as Row<T>[],
      }))
    })
    return () => controller.abort()
  }, [key, orgId, table, column, value, version, tick])

  // Keep the subscription alive while a refetch is in flight.
  useEffect(() => {
    if (!supabase || !orgId) return
    const channel = supabase
      .channel(`rt-${table}-${uid()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: column ? `${column}=eq.${value}` : `org_id=eq.${orgId}` }, refresh)
      .subscribe()
    return () => { void supabase!.removeChannel(channel) }
  }, [orgId, table, column, value, refresh])

  if (!isSupabaseConfigured) {
    const sorted = table === 'messages'
      ? [...demoRows].sort((a, b) => a.created_at.localeCompare(b.created_at))
      : demoRows
    return { rows: sorted, loading: false, error: null, refresh }
  }
  // Never render another chat/workspace's rows or treat pre-signup data as a confirmed empty account.
  const result = remote?.key === key ? remote : undefined
  const pending = !result || result.version !== version || result.tick !== tick
  const loading = !result || (pending && (table === 'wa_accounts' || !!result.error))
  return { rows: result?.rows ?? [], loading, error: pending ? null : result.error, refresh }
}

// ---------- domain actions ----------
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const changedTables: Record<string, TableName[]> = {
  'wa-onboard': ['wa_accounts'],
  'wa-health': ['wa_accounts'],
  'wa-send': ['messages', 'conversations'],
  'wa-templates': ['templates'],
  'campaign-run': ['campaigns'],
  'forms-publish': ['forms'],
  'integrations-connect': ['integrations'],
  'api-keys': ['api_keys'],
  'team-invite': ['team_members'],
  'webhooks-test': ['webhook_endpoints'],
  payments: ['orders', 'messages', 'conversations'],
}

/** Call a ConvoWins Edge Function and turn its error body into a readable Error. */
export async function invoke<T = any>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(`whatswins/${name}`, { body: body as Record<string, unknown> })
  if (error) {
    let msg = error.message
    try {
      const j = await (error as unknown as { context?: Response }).context?.json()
      msg = (typeof j?.error === 'string' ? j.error : j?.error?.message) ?? msg
    } catch { /* keep the generic message */ }
    throw new Error(msg)
  }
  if (name !== 'integrations-connect' || (body as { action?: string })?.action !== 'info') {
    if (!data?.error || name === 'webhooks-test') changedTables[name]?.forEach(notify)
  }
  if (data?.error) throw new Error(typeof data.error === 'string' ? data.error : data.error.message)
  return data as T
}

const cannedReplies = [
  'Thank you! Can you share the price with GST?',
  'Okay, please send the payment link.',
  'Do you have this in a lighter colour?',
  'Perfect, I will place the order today.',
]

/** Send a message in a conversation. Supabase mode goes through the wa-send Edge Function (Meta Cloud API). */
export async function sendMessage(conversationId: string, body: string, opts: { type?: Message['type']; author?: string; templateId?: string; variables?: Record<string, string> } = {}) {
  const type = opts.type ?? 'text'
  if (supabase) {
    await invoke('wa-send', { conversation_id: conversationId, type, body, template_id: opts.templateId, variables: opts.variables })
    return
  }
  const msg = await db.insert('messages', { conversation_id: conversationId, direction: 'out', type, body, status: type === 'note' ? 'sent' : 'queued', author: opts.author ?? 'You' })
  if (type === 'note') return
  await db.update('conversations', conversationId, { last_message: body, last_message_at: nowIso(), unread_count: 0 })
  if (supabase) return
  // demo: walk the ticks, then the customer sometimes answers
  for (const status of ['sent', 'delivered', 'read'] as const) {
    await wait(status === 'sent' ? 400 : 900)
    await db.update('messages', msg.id, { status })
  }
  if (Math.random() < 0.6) {
    await wait(1600)
    const reply = cannedReplies[Math.floor(Math.random() * cannedReplies.length)]
    await db.insert('messages', { conversation_id: conversationId, direction: 'in', type: 'text', body: reply, status: 'received' })
    await db.update('conversations', conversationId, { last_message: reply, last_message_at: nowIso(), window_expires_at: new Date(Date.now() + 864e5).toISOString() })
  }
}

/** Submit a template to Meta for approval. */
export async function submitTemplate(t: Template): Promise<Template['status']> {
  if (supabase) {
    const data = await invoke<{ status: Template['status'] }>('wa-templates', { action: 'submit', template_id: t.id })
    return data.status ?? 'pending'
  }
  await db.update('templates', t.id, { status: 'pending', updated_at: nowIso(), rejection_reason: null })
  await wait(3500)
  await db.update('templates', t.id, { status: 'approved', updated_at: nowIso() })
  return 'approved'
}

/** Start a broadcast now. Supabase mode queues it for the campaign-run Edge Function. */
export async function launchCampaign(c: Campaign) {
  if (supabase) {
    await invoke('campaign-run', { campaign_id: c.id })
    return
  }
  const total = c.stats.total || 500
  await db.update('campaigns', c.id, { status: 'sending', scheduled_at: nowIso(), stats: { ...c.stats, total } })
  let s = { total, sent: 0, delivered: 0, read: 0, replied: 0, failed: 0 }
  for (let i = 1; i <= 8; i++) {
    await wait(700)
    const f = i / 8
    s = { total, sent: Math.round(total * 0.994 * f), delivered: Math.round(total * 0.976 * f), read: Math.round(total * 0.83 * f), replied: Math.round(total * 0.14 * f), failed: Math.round(total * 0.006 * f) }
    await db.update('campaigns', c.id, { stats: s })
  }
  await db.update('campaigns', c.id, { status: 'completed' })
}

/** Demo-mode helpers (sample workspace only). */
export function demoRows<T extends TableName>(table: T): Row<T>[] {
  return [...(demo[table] as Row<T>[])]
}
export function demoRow<T extends TableName>(table: T, pred: (r: Row<T>) => boolean): Row<T> | undefined {
  return (demo[table] as Row<T>[]).find(pred)
}
