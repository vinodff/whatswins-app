import clsx from 'clsx'
import { Check, Laptop, Smartphone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { db, invoke } from '../../lib/store'
import { embeddedSignup } from '../../lib/embeddedSignup'
import { useWhatsApp } from '../../lib/whatsapp'
import { ConnectionNotice } from '../../components/app/ConnectionNotice'
import { supabase } from '../../lib/supabase'
import { Button, PageHeader, Panel, useToast } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { META_READY, WHATSAPP_LIVE, WHATSAPP_PENDING_NOTE } from '../../lib/launch'

/*
  Connects a WhatsApp number with Meta Embedded Signup (v4).
  Real mode needs VITE_META_APP_ID and VITE_META_CONFIG_ID, plus the wa-onboard Edge Function,
  which exchanges the short-lived code for a business token within 30 seconds.
*/

const APP_ID = import.meta.env.VITE_META_APP_ID as string | undefined
const CONFIG_ID = import.meta.env.VITE_META_CONFIG_ID as string | undefined

declare global { interface Window { FB?: { init: (o: object) => void; login: (cb: (r: { authResponse?: { code?: string } }) => void, o: object) => void }; fbAsyncInit?: () => void } }

function loadFbSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.FB) return resolve()
    window.fbAsyncInit = () => { window.FB!.init({ appId: APP_ID, autoLogAppEvents: true, xfbml: false, version: 'v27.0' }); resolve() }
    const s = document.createElement('script')
    s.src = 'https://connect.facebook.net/en_US/sdk.js'; s.async = true; s.crossOrigin = 'anonymous'; s.onerror = () => reject(new Error('Could not load the Facebook SDK'))
    document.body.appendChild(s)
  })
}

export default function Onboarding() {
  const toast = useToast()
  const nav = useNavigate()
  const { rows, primary, loading, error } = useWhatsApp()
  const [params] = useSearchParams()
  const adding = !!primary && params.get('add') === '1'
  const attempt = useRef<AbortController | null>(null)
  useEffect(() => () => attempt.current?.abort(), [])
  const [path, setPath] = useState<'coexist' | 'new'>('coexist')
  const [notice, setNotice] = useState('')
  const pinInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const { org } = useAuth()
  // Until Meta approves App Review, only workspaces with early access can connect (others would hit Meta's error).
  const [access, setAccess] = useState<'loading' | 'allowed' | 'pending' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  const gated = !!supabase && META_READY && !WHATSAPP_LIVE
  useEffect(() => {
    if (!supabase || !gated || !org || (primary && !adding)) return
    let cancelled = false
    supabase.from('feature_access').select('whatsapp_connect').eq('org_id', org.id).maybeSingle()
      .then(({ data, error }) => {
        if (!cancelled) setAccess(error ? 'error' : data?.whatsapp_connect ? 'allowed' : 'pending')
      })
    return () => { cancelled = true }
  }, [org, gated, primary, adding, retry])
  const checking = gated && access === 'loading'
  const pending = !!supabase && (!META_READY || (gated && access !== 'allowed'))

  if (loading || error) return <ConnectionNotice />
  if (primary && !adding) return <Navigate to="/app/settings" replace />

  async function start() {
    if (pending || attempt.current) return
    if (pinInput.current && !pinInput.current.reportValidity()) return
    // Returning from Facebook can remount the input while the workspace refreshes.
    const registrationPin = path === 'new' ? pinInput.current?.value : undefined
    if (pinInput.current) pinInput.current.value = ''
    const controller = new AbortController()
    attempt.current = controller
    setNotice('')
    setBusy(true)
    try {
      if (supabase) {
        await loadFbSdk()
        const signup = await embeddedSignup((callback) => window.FB!.login(callback, {
          config_id: CONFIG_ID, response_type: 'code', override_default_response_type: true,
          extras: { setup: {}, sessionInfoVersion: '3', ...(path === 'coexist' ? { featureType: 'whatsapp_business_app_onboarding' } : {}) },
        }), window, controller.signal)
        const coexistence = signup.signup_event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
        const result = await invoke<{ connected: boolean; reason?: string }>('wa-onboard', {
          ...signup, coexistence, new_number: path === 'new',
          ...(path === 'new' && !coexistence ? { registration_pin: registrationPin } : {}),
        })
        if (!result?.connected) {
          if (!controller.signal.aborted) setNotice(result?.reason || 'Connection was not confirmed. Check WhatsApp in Settings.')
          return
        }
      } else {
        const n = rows.length + 1
        await db.insert('wa_accounts', { display_name: 'My Business', phone: '+91 90000 ' + (10000 + n), waba_id: 'demo-' + n, phone_number_id: 'sample-' + n, quality: 'green', messaging_tier: '250 / day', verified_name_status: 'pending', status: 'connected', coexistence: path === 'coexist' })
      }
      if (!controller.signal.aborted) {
        toast(supabase ? 'Number connected' : 'Number connected (demo)')
        nav(adding ? '/app/settings' : '/app', { replace: true })
      }
    } catch (e) {
      if (!controller.signal.aborted) toast(e instanceof Error ? e.message : 'Signup failed', 'error')
    } finally {
      if (pinInput.current) pinInput.current.value = ''
      attempt.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  const steps = [
    ['Log in to Facebook', 'Use the account that manages your business.'],
    ['Pick or create a business portfolio', 'This is where Meta keeps your WhatsApp account.'],
    [path === 'coexist' ? 'Scan the QR code with the WhatsApp Business app' : 'Add your number and verify it by OTP', path === 'coexist' ? 'Your last 6 months of chats and contacts can come across.' : 'The number must not be active on any WhatsApp app.'],
    ['Add a payment method in Meta', 'Meta bills its message fees to this card. ConvoWins shows the costs at cost.'],
  ]

  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title={adding ? 'Add another WhatsApp number' : 'Connect your WhatsApp number'} sub="This uses Meta’s official signup window. It takes about 10 minutes and needs a desktop browser." />
      {adding && <p className="mb-4 rounded-xl bg-bubble px-4 py-3 text-forest"><Check className="mr-1 inline" size={18} />{primary.phone} is connected. <Link className="font-semibold underline" to="/app/settings">Back to your numbers</Link></p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {([['coexist', Smartphone, 'Use my current number', 'Keep using the WhatsApp Business app on your phone. ConvoWins adds the team inbox and automation.'], ['new', Laptop, 'Use a new number', 'Best for high volume: up to 80 messages a second and every API feature.']] as const).map(([v, Icon, t, d]) => (
          <button key={v} disabled={busy} onClick={() => { setPath(v); setNotice('') }} aria-pressed={path === v} className={clsx('rounded-2xl border-2 bg-white p-5 text-left', path === v ? 'border-forest' : 'border-line')}>
            <Icon className="text-leaf" /><div className="mt-2 text-lg font-bold">{t}</div><p className="mt-1 text-ink-2">{d}</p>
          </button>
        ))}
      </div>
      <Panel className="mt-6 p-6">
        <h2 className="text-lg font-bold">What happens next</h2>
        <ol className="mt-4 space-y-4">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-forest font-bold text-white">{i + 1}</span><div><div className="font-semibold">{t}</div><div className="text-ink-2">{d}</div></div></li>
          ))}
        </ol>
        {supabase && !pending && path === 'new' && <div className="mt-5">
          <label htmlFor="registration-pin" className="block font-semibold">Choose a six-digit PIN for the new number</label>
          <p className="mt-1 text-sm text-ink-2" id="registration-pin-help">Meta uses this PIN for two-step verification on first registration. Save it somewhere safe. Existing PINs stay unchanged.</p>
          <input ref={pinInput} id="registration-pin" className="field mt-2 max-w-52" type="password" inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" aria-describedby="registration-pin-help" disabled={busy} />
        </div>}
        <Button size="lg" className="mt-6" disabled={busy || pending} onClick={start}>{busy ? 'Waiting for Meta…' : checking ? 'Checking access…' : 'Continue with Facebook'}</Button>
        {notice && <p role="alert" className="mt-3 rounded-xl bg-mist p-4">{notice} <Link className="font-semibold underline" to="/app/settings">Check number in Settings</Link></p>}
        {gated && access === 'error' ? <p role="alert" className="mt-3">Could not check signup access. <button className="underline" onClick={() => { setAccess('loading'); setRetry((n) => n + 1) }}>Try again</button></p> : pending && !checking && <p className="mt-3 rounded-xl bg-black/[.05] px-3 py-2 text-sm">{WHATSAPP_PENDING_NOTE} We’ll email you when it opens.</p>}
        {!supabase && <p className="mt-3 text-sm text-ink-3">Sample workspace: this connects a sample number.</p>}
      </Panel>
      <Panel className="mt-6 p-6">
        <h2 className="text-lg font-bold">To unlock higher limits</h2>
        <ul className="mt-3 space-y-2 text-ink-2">
          {['Verify your business in Meta Business Settings with your GST certificate, Udyam or incorporation documents.', 'Use the same business name and address on your documents and your website.', 'New accounts can message 250 new customers a day; verification raises this to 2,000 and more.'].map((t) => <li key={t} className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-leaf" />{t}</li>)}
        </ul>
      </Panel>
    </div>
  )
}
