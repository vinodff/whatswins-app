import { useEffect, useState } from 'react'
import { fetchAnalytics, live } from './actions'
import type { Analytics } from './types'

/** Live analytics from Supabase, or null in demo mode (pages then show sample figures). */
export function useAnalytics(days = 30) {
  const [result, setResult] = useState<{ days: number; data: Analytics | null; error: string | null }>()
  useEffect(() => {
    if (!live()) return
    let off = false
    async function load() {
      try {
        const data = await fetchAnalytics(days)
        if (!off) setResult({ days, data, error: null })
      } catch (e) {
        if (!off) setResult({ days, data: null, error: e instanceof Error ? e.message : 'Analytics unavailable' })
      }
    }
    void load()
    const t = setInterval(load, 60_000)
    return () => { off = true; clearInterval(t) }
  }, [days])
  const current = result?.days === days ? result : undefined
  return { data: current?.data ?? null, error: current?.error ?? null, live: live() }
}

export const feeTotal = (fees?: Record<string, number>) => Object.values(fees ?? {}).reduce((a, b) => a + Number(b), 0)
