import { useEffect, useState, type FormEvent } from 'react'
import { Button, Panel } from '../../components/ui'
import { supabase } from '../../lib/supabase'

type State = {
  status: 'ready' | 'pending' | 'paid' | 'failed'
  email?: string
  txn?: string
  payment?: string
  url?: string
}

async function request(action: 'start' | 'status', fields = {}): Promise<State> {
  if (!supabase) throw new Error('Sign in to the live owner workspace to continue.')
  const { data, error } = await supabase.functions.invoke('payu-pilot', { body: { ...fields, action } })
  if (error) {
    const response = error.context as Response | undefined
    const detail = await response?.json?.().catch(() => null)
    throw new Error(detail?.error || 'Unable to check payment. Check status before trying again.')
  }
  if (data.url) {
    const url = new URL(data.url)
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.payu.in') || url.username || url.password) {
      throw new Error('Invalid PayU destination.')
    }
  }
  return data
}

export default function PayuPilot() {
  const [state, setState] = useState<State>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true
    request('status').then(result => { if (active) setState(result) })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [refresh])

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      const result = await request('start', Object.fromEntries(new FormData(event.currentTarget)))
      if (result.status === 'pending' && result.url) window.location.assign(result.url)
      else setState(result)
    } catch (e) {
      setState(undefined)
      setError(e instanceof Error ? e.message : 'Check payment status.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel className="mx-auto my-6 max-w-lg space-y-5 p-6 sm:p-8">
      <p className="text-sm font-semibold text-forest">ConvoWins · PayU · Owner only</p>
      <h1 className="text-2xl font-bold">₹1 live card test</h1>
      <p className="text-sm">A single real payment of ₹1.00 INR to ConvoWins. Your plan and subscription stay unchanged.</p>
      {busy && <p role="status">{state?.status === 'ready' ? 'Opening PayU…' : 'Checking payment…'}</p>}
      {error && <p role="alert">{error}</p>}
      {state?.status === 'ready' && !error && (
        <form className="space-y-4" onSubmit={start}>
          <label className="block"><span className="label">First name</span>
            <input className="field" name="firstName" autoComplete="given-name" maxLength={60} required /></label>
          <label className="block"><span className="label">Receipt email</span>
            <input className="field" type="email" name="email" defaultValue={state.email} autoComplete="email" maxLength={120} required /></label>
          <label className="block"><span className="label">Indian mobile number (10 digits)</span>
            <input className="field" type="tel" name="phone" autoComplete="tel-national" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} required /></label>
          <label className="block"><span className="label">Billing address</span>
            <input className="field" name="address1" autoComplete="billing street-address" maxLength={150} required /></label>
          <p className="text-sm">These details go to PayU. Choose Cards there and enter your card details only on PayU. Complete OTP verification with your bank.</p>
          <Button type="submit" className="w-full" disabled={busy}>Continue to PayU · ₹1</Button>
        </form>
      )}
      {state?.status === 'paid' && <p role="status" className="font-bold text-forest">₹1 captured by PayU. Payment ID {state.payment}</p>}
      {state?.status === 'failed' && <p role="alert">PayU reported a failed payment. Check the transaction in PayU before retrying.</p>}
      {state?.status === 'pending' && <p role="status">Payment unconfirmed. If you were debited, check status and avoid paying again.</p>}
      {state?.txn && <p className="break-all text-sm">Transaction ID {state.txn}</p>}
      {(error || state?.txn) && state?.status !== 'paid' && (
        <Button disabled={busy} onClick={() => { setBusy(true); setError(''); setRefresh(n => n + 1) }}>Check payment status</Button>
      )}
      {!busy && !error && state?.status === 'pending' && state.url &&
        <a className="block underline" href={state.url}>Resume the same PayU checkout</a>}
    </Panel>
  )
}
