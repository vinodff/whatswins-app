import { Check } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { TRIAL_DAYS } from '../../content'
import { useAuth } from '../../lib/auth'
import { Button } from '../../components/ui'
import { MkLogo, usePageTitle } from '../../components/marketing/kit'
import { PRELAUNCH, PRELAUNCH_NOTE, WHATSAPP_LIVE, WHATSAPP_PENDING_NOTE } from '../../lib/launch'

function Shell({ title, sub, children }: { title: string; sub: ReactNode; children: ReactNode }) {
  const { demo } = useAuth()
  return (
    <div className="mk grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-[max(5vw,16px)] py-8">
        <Link to="/" aria-label="ConvoWins home" className="self-start"><MkLogo /></Link>
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-[56px] font-[820] uppercase leading-[.86] [font-stretch:62%]">{title}</h1>
          <p className="mt-3 text-grey">{sub}</p>
          {demo && !PRELAUNCH && <p className="mt-4 rounded-xl bg-tick-soft px-3 py-2 text-sm text-[#1d5fae]">Demo mode: Supabase isn’t connected, so any email and password opens the sample workspace.</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
      <div className="hidden bg-black p-14 text-white lg:flex lg:flex-col lg:justify-center">
        <h2 className="max-w-[11ch] text-[clamp(56px,5.6vw,92px)] font-[820] uppercase leading-[.86] [font-stretch:62%]">{PRELAUNCH ? 'The whole product, with sample data.' : `Your ${TRIAL_DAYS}-day trial includes all of Growth.`}</h2>
        <ul className="mt-10 space-y-4 text-lg">
          {(PRELAUNCH
            ? ['Team inbox, broadcasts and chatbots', 'AI agent, bookings and auto follow-ups', 'Contacts, catalog and analytics', 'A guide on every page', 'Changes stay in your browser']
            : [WHATSAPP_LIVE ? 'Connect your WhatsApp number in minutes' : 'Request WhatsApp connection access for your workspace', 'Shared inbox for up to 10 teammates', 'Unlimited chatbot flows and broadcasts', 'Shopify, Sheets and Razorpay integrations', 'No card needed to start']).map((t) => (
            <li key={t} className="flex gap-3"><span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime text-black"><Check size={16} strokeWidth={3} /></span>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** Google sign-in shows only once it's turned on in Supabase (Auth > Providers > Google); then build with VITE_GOOGLE_SIGNIN=true. */
const GOOGLE_SIGNIN = import.meta.env.VITE_GOOGLE_SIGNIN === 'true'

function GoogleButton() {
  if (!GOOGLE_SIGNIN) return null
  return <GoogleButtonInner />
}

function GoogleButtonInner() {
  const { signInWithGoogle } = useAuth()
  const nav = useNavigate()
  const [err, setErr] = useState('')
  return (
    <>
      <Button type="button" variant="outline" className="w-full" onClick={async () => {
        try { await signInWithGoogle(); nav('/app') } catch (e) { setErr(e instanceof Error ? e.message : 'Google sign-in failed') }
      }}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        Continue with Google
      </Button>
      {err && <p className="mt-2 text-sm text-rose">{err}</p>}
      <div className="my-5 flex items-center gap-3 text-sm text-ink-3"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
    </>
  )
}

/** Before launch, log in and sign up both open the sample workspace: no form, no account. */
function ExploreDemo() {
  const { signIn, user } = useAuth()
  const nav = useNavigate()
  usePageTitle('Explore the demo')
  if (user) return <Navigate to="/app" replace />
  return (
    <Shell title="Explore the ConvoWins demo" sub={<>Open a sample workspace without signing up. {PRELAUNCH_NOTE}</>}>
      <Button size="lg" variant="lime" className="w-full" onClick={async () => { await signIn('owner@chandnisarees.example', 'demo'); nav('/app') }}>Open sample workspace</Button>
      <p className="mt-4 text-sm text-ink-3">The sample workspace uses a sample shop. Nothing you do there is sent to anyone.</p>
    </Shell>
  )
}

export function Login() {
  if (PRELAUNCH) return <ExploreDemo />
  return <LoginForm />
}

function LoginForm() {
  usePageTitle('Log in')
  const { signIn, user } = useAuth()
  const nav = useNavigate()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to="/app" replace />
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErr('')
    try { await signIn(String(f.get('email')), String(f.get('password'))); nav('/app') }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not log in') }
    finally { setBusy(false) }
  }
  return (
    <Shell title="Log in" sub={<>New to ConvoWins? <Link to="/signup" className="font-semibold text-forest underline">Start a free trial</Link></>}>
      <GoogleButton />
      <form onSubmit={submit} className="space-y-4">
        <label className="block"><span className="label">Email</span><input name="email" type="email" required autoComplete="email" className="field" /></label>
        <label className="block"><span className="label">Password</span><input name="password" type="password" required autoComplete="current-password" className="field" /></label>
        <div className="text-right"><Link to="/forgot-password" className="text-sm font-medium text-forest underline">Forgot password?</Link></div>
        {err && <p className="text-sm text-rose">{err}</p>}
        <Button className="w-full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</Button>
      </form>
    </Shell>
  )
}

export function Signup() {
  if (PRELAUNCH) return <ExploreDemo />
  return <SignupForm />
}

function SignupForm() {
  usePageTitle('Start your free trial')
  const { signUp, user } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState('')
  if (user) return <Navigate to="/app" replace />
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    if (f.password.length < 8) { setErr('Use at least 8 characters for your password.'); return }
    setBusy(true); setErr('')
    try {
      const { needsConfirm } = await signUp({ name: f.name, email: f.email, password: f.password, business: f.business, phone: f.phone })
      if (needsConfirm) setConfirm(f.email)
      else nav('/app/onboarding')
    } catch (x) { setErr(x instanceof Error ? x.message : 'Could not create your account') }
    finally { setBusy(false) }
  }
  const plan = params.get('plan')
  if (confirm) {
    return <Shell title="Check your email" sub={<>We sent a confirmation link to <b>{confirm}</b>. Open it to finish creating your workspace.</>}><Link to="/login" className="font-semibold text-forest underline">Back to log in</Link></Shell>
  }
  return (
    <Shell title={`Start your ${TRIAL_DAYS}-day free trial`} sub={<>{plan ? <>You picked the <b className="capitalize">{plan}</b> plan; you won’t be charged during the trial. </> : null}Already have an account? <Link to="/login" className="font-semibold text-forest underline">Log in</Link>{!WHATSAPP_LIVE && <span className="mt-3 block rounded-xl bg-black/[.05] px-3 py-2 text-sm">{WHATSAPP_PENDING_NOTE}</span>}</>}>
      <GoogleButton />
      <form onSubmit={submit} className="space-y-4">
        <label className="block"><span className="label">Your name</span><input name="name" required autoComplete="name" className="field" /></label>
        <label className="block"><span className="label">Business name</span><input name="business" required autoComplete="organization" className="field" /></label>
        <label className="block"><span className="label">Work email</span><input name="email" type="email" required autoComplete="email" className="field" /></label>
        <label className="block"><span className="label">WhatsApp number</span><input name="phone" type="tel" required autoComplete="tel" placeholder="+91" className="field" /></label>
        <label className="block"><span className="label">Password</span><input name="password" type="password" required minLength={8} autoComplete="new-password" className="field" /></label>
        {err && <p className="text-sm text-rose">{err}</p>}
        <Button className="w-full" disabled={busy}>{busy ? 'Creating workspace…' : 'Create account'}</Button>
        <p className="text-sm text-ink-3">By creating an account you agree to our <Link to="/terms" className="underline">terms</Link> and <Link to="/privacy" className="underline">privacy policy</Link>.</p>
      </form>
    </Shell>
  )
}

export function NewPassword() {
  const { finishRecovery, signOut } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  usePageTitle('Choose a new password')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (fields.get('password') !== fields.get('confirm')) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      await finishRecovery(String(fields.get('password')))
      navigate('/app', { replace: true })
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update your password.') }
    finally { setBusy(false) }
  }
  return (
    <Shell title="Choose a new password" sub="Use at least 8 characters.">
      <form onSubmit={submit} className="space-y-4">
        <label className="block"><span className="label">New password</span><input type="password" name="password" required minLength={8} autoComplete="new-password" className="field" /></label>
        <label className="block"><span className="label">Confirm password</span><input type="password" name="confirm" required minLength={8} autoComplete="new-password" className="field" /></label>
        {error && <p role="alert" className="text-rose">{error}</p>}
        <Button className="w-full" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</Button>
        <button type="button" disabled={busy} className="underline" onClick={async () => {
          try { await signOut(); navigate('/login', { replace: true }) } catch { setError('Could not log out. Please try again.') }
        }}>Cancel and log out</button>
      </form>
    </Shell>
  )
}

export function ForgotPassword() {
  const { resetPassword } = useAuth()
  const [sent, setSent] = useState('')
  const [err, setErr] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email'))
    try { await resetPassword(email); setSent(email) } catch (x) { setErr(x instanceof Error ? x.message : 'Could not send the reset email') }
  }
  return (
    <Shell title="Reset your password" sub="We’ll email you a link to choose a new password.">
      {sent ? <p className="rounded-xl bg-bubble px-4 py-3 text-forest">If an account exists for <b>{sent}</b>, a reset link is on its way.</p> : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block"><span className="label">Email</span><input name="email" type="email" required autoComplete="email" className="field" /></label>
          {err && <p className="text-sm text-rose">{err}</p>}
          <Button className="w-full">Send reset link</Button>
        </form>
      )}
      <p className="mt-6"><Link to="/login" className="font-semibold text-forest underline">Back to log in</Link></p>
    </Shell>
  )
}
