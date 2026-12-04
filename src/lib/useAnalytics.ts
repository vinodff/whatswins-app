import { useEffect, useState } from 'react'
import { fetchAnalytics, live } from './actions'
import type { Analytics } from './types'

/** Live analytics from Supabase, or null in demo mode (pages then show sample figures). */
export function useAnalytics(days = 30) {
  const [data, setData] = useState<Analytics | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!live()) return
    let off = false
    fetchAnalytics(days).then((d) => !off && setData(d)).catch((e) => !off && setError(e.message))
    const t = setInterval(() => fetchAnalytics(days).then((d) => !off && setData(d)).catch(() => {}), 60_000)
    return () => { off = true; clearInterval(t) }
  }, [days])
  return { data, error, live: live() }
}

export const feeTotal = (fees?: Record<string, number>) => Object.values(fees ?? {}).reduce((a, b) => a + Number(b), 0)
