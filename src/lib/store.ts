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
export const setCurrentOrg = (id: string | null) => { currentOrgId = id }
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

function emit(table: TableName) {
  versions.set(table, (versions.get(table) ?? 0) + 1)
  listeners.get(table)?.forEach((l) => l())
  try { localStorage.setItem(LS_KEY, JSON.stringify(demo)) } catch { /* ignore */ }
}

export function resetDemo() {
  demo = structuredClone(demoSeed)
  ;(Object.keys(demo) as TableName[]).forEach(emit)
}

function subscribeDemo(table: TableName, cb: () => void) {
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
      return data as Row<T>
    }
    ;(demo[table] as Row<T>[]).unshift(full)
    emit(table)
    return full
  },
  async update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from(table).update(patch as never).eq('id', id)
      if (error) throw error
      return
    }
    demo[table] = (demo[table] as Row<T>[]).map((r) => (r.id === id ? { ...r, ...patch } : r)) as DemoData[T]
    emit(table)
  },
  async remove<T extends TableName>(table: T, id: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from(table).delete().eq('id', id)
      if (error) throw error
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
  const fKey = filter ? `${filter.column}=${filter.value}` : ''

  // demo branch
  const demoVersion = useSyncExternalStore(
    (cb) => subscribeDemo(table, cb),
    () => versions.get(table) ?? 0,
  )
  const demoRows = useMemo(() => {
    void demoVersion
    const all = demo[table] as Row<T>[]
    return filter ? all.filter((r) => String((r as unknown as Record<string, unknown>)[filter.column]) === filter.value) : all
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, fKey, demoVersion])

  // supabase branch
  const [remote, setRemote] = useState<Row<T>[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!supabase) return
    let cancelled = false
    setLoading(true)
    let q = supabase.from(table).select('*').order('created_at', { ascending: table === 'messages' })
    if (filter) q = q.eq(filter.column as never, filter.value as never)
    q.then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else { setRemote((data ?? []) as Row<T>[]); setError(null) }
      setLoading(false)
    })
    const channel = supabase
      .channel(`rt-${table}-${fKey}-${uid()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter: `${filter.column}=eq.${filter.value}` } : {}) }, () => setTick((t) => t + 1))
      .subscribe()
    return () => { cancelled = true; supabase!.removeChannel(channel) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, fKey, tick])

  if (!isSupabaseConfigured) {
    const sorted = table === 'messages'
      ? [...demoRows].sort((a, b) => a.created_at.localeCompare(b.created_at))
      : demoRows
    return { rows: sorted, loading: false, error: null, refresh }
  }
  return { rows: remote, loading, error, refresh }
}

// ---------- domain actions ----------
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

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
