import clsx from 'clsx'
import { Check, Laptop, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, invoke, useTable } from '../../lib/store'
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
  const { rows: accounts } = useTable('wa_accounts')
  const [path, setPath] = useState<'coexist' | 'new'>('coexist')
  const [busy, setBusy] = useState(false)
  const connected = accounts.some((a) => a.status === 'connected')
  const { org } = useAuth()
  // Until Meta approves App Review, only workspaces with early access can connect (others would hit Meta's error).
  const [early, setEarly] = useState(false)
  useEffect(() => {
    if (!supabase || !META_READY || WHATSAPP_LIVE || !org) return
    supabase.from('feature_access').select('whatsapp_connect').eq('org_id', org.id).maybeSingle()
      .then(({ data }) => setEarly(!!(data as { whatsapp_connect?: boolean } | null)?.whatsapp_connect))
  }, [org])
  /** A live workspace can connect only with the Meta app keys in the build and access opened. The sample workspace fakes it. */
  const PENDING = !!supabase && !(META_READY && (WHATSAPP_LIVE || early))

  async function start() {
    if (PENDING) return
    setBusy(true)
    try {
      if (supabase && APP_ID && CONFIG_ID) {
        await loadFbSdk()
        let session: { waba_id?: string; phone_number_id?: string; business_id?: string } = {}
        const onMsg = (ev: MessageEvent) => {
          if (!String(ev.origin).endsWith('facebook.com')) return
          try {
            const d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data
            // FINISH, FINISH_ONLY_WABA or FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING carry the account ids; CANCEL and ERROR don't
            if (d?.type === 'WA_EMBEDDED_SIGNUP' && String(d.event ?? '').startsWith('FINISH') && d.data) session = d.data
          } catch { /* not ours */ }
        }
        const finish = async (code: string | undefined) => {
          window.removeEventListener('message', onMsg)
          if (!code) { toast('Signup was closed before finishing', 'error'); setBusy(false); return }
          try { await invoke('wa-onboard', { code, ...session, coexistence: path === 'coexist' }); toast('Number connected'); nav('/app') }
          catch (e) { toast(e instanceof Error ? e.message : 'Could not connect the number', 'error') }
          setBusy(false)
        }
        window.addEventListener('message', onMsg)
        try {
          // The Facebook SDK refuses async callbacks ("Expression is of type asyncfunction, not function"), so pass a plain one.
          window.FB!.login((r) => { void finish(r.authResponse?.code) }, {
            config_id: CONFIG_ID, response_type: 'code', override_default_response_type: true,
            extras: { setup: {}, sessionInfoVersion: '3', ...(path === 'coexist' ? { featureType: 'whatsapp_business_app_onboarding' } : {}) },
          })
        } catch (e) {
          window.removeEventListener('message', onMsg)
          throw e
        }
        return
      }
      // demo: pretend Meta returned a connected number
      await new Promise((r) => setTimeout(r, 1200))
      if (!connected) await db.insert('wa_accounts', { display_name: 'My Business', phone: '+91 90000 10001', waba_id: '1029384757', phone_number_id: '5647382911', quality: 'green', messaging_tier: '250 / day', verified_name_status: 'pending', status: 'connected', coexistence: path === 'coexist' })
      toast('Number connected (demo)'); nav('/app')
    } catch (e) { toast(e instanceof Error ? e.message : 'Signup failed', 'error'); setBusy(false) }
    finally { if (!supabase) setBusy(false) }
  }

  const steps = [
    ['Log in to Facebook', 'Use the account that manages your business.'],
    ['Pick or create a business portfolio', 'This is where Meta keeps your WhatsApp account.'],
    [path === 'coexist' ? 'Scan the QR code with the WhatsApp Business app' : 'Add your number and verify it by OTP', path === 'coexist' ? 'Your last 6 months of chats and contacts can come across.' : 'The number must not be active on any WhatsApp app.'],
    ['Add a payment method in Meta', 'Meta bills its message fees to this card. ConvoWins shows the costs at cost.'],
  ]

  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title="Connect your WhatsApp number" sub="This uses Meta’s official signup window. It takes about 10 minutes and needs a desktop browser." />
      {connected && <p className="mb-4 rounded-xl bg-bubble px-4 py-3 text-forest"><Check className="mr-1 inline" size={18} />A number is already connected. You can add another one below.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {([['coexist', Smartphone, 'Use my current number', 'Keep using the WhatsApp Business app on your phone. ConvoWins adds the team inbox and automation.'], ['new', Laptop, 'Use a new number', 'Best for high volume: up to 80 messages a second and every API feature.']] as const).map(([v, Icon, t, d]) => (
          <button key={v} onClick={() => setPath(v)} aria-pressed={path === v} className={clsx('rounded-2xl border-2 bg-white p-5 text-left', path === v ? 'border-forest' : 'border-line')}>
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
        <Button size="lg" className="mt-6" disabled={busy || PENDING} onClick={start}>{busy ? 'Waiting for Meta…' : 'Continue with Facebook'}</Button>
        {PENDING && <p className="mt-3 rounded-xl bg-black/[.05] px-3 py-2 text-sm">{WHATSAPP_PENDING_NOTE} We’ll email you when it opens.</p>}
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
