type Session = {
  waba_id: string
  phone_number_id?: string
  business_id?: string
  signup_event: 'FINISH' | 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
}
type LoginResult = { authResponse?: { code?: string } }
type Login = (callback: (result: LoginResult) => void) => void
type SignupMessage = { origin: string; data: unknown }

export type SignupPath = 'coexist' | 'new'

// The public login configuration belongs to the ConvoWins app only.
export function phonePairingId(appId?: string, override?: string) {
  return override?.trim() || (appId === '2491257631403796' ? '1210274011436739' : undefined)
}

export function signupOptions(path: SignupPath, configId: string, pairingId?: string) {
  return {
    config_id: path === 'coexist' ? pairingId?.trim() || configId : configId,
    response_type: 'code',
    override_default_response_type: true,
    extras: {
      setup: {},
      version: 'v4',
      sessionInfoVersion: '3',
      ...(path === 'coexist' ? { featureType: 'whatsapp_business_app_onboarding' } : {}),
    },
  }
}

export const pairingHelp = 'Meta has not linked your WhatsApp Business app. Check the official Facebook Business chat on your phone for a connection request. If Meta skipped pairing and selected an existing account, stop here and contact support@convowins.live with the last four digits of your number. Keep the app installed and never share a verification code.'

export function pairingBlocked(keepApp: boolean, health: {
  phoneApp?: boolean; verification?: string; codes: number[]
}) {
  return keepApp && health.phoneApp === false && health.verification === 'VERIFIED' && health.codes.includes(141000)
}

function readSession(event: SignupMessage): Session | null {
  if (!/^https:\/\/(?:[a-z0-9-]+\.)*facebook\.com$/i.test(event.origin)) return null
  try {
    const message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
    if (message?.type !== 'WA_EMBEDDED_SIGNUP' || !['FINISH', 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'].includes(message.event)) return null
    const { waba_id, phone_number_id, business_id } = message.data ?? {}
    if (!waba_id) return null
    return { waba_id, phone_number_id, business_id, signup_event: message.event }
  } catch { return null }
}

// Meta sends the code and the WhatsApp account details independently, in either order.
export function embeddedSignup(login: Login, events: EventTarget, signal: AbortSignal) {
  return new Promise<Session & { code: string }>((resolve, reject) => {
    let session: Session | null = null
    let code: string | undefined
    let done = false
    let timer = setTimeout(() => fail(new Error('Signup timed out. Please try again.')), 10 * 60_000)
    function cleanup() {
      done = true
      clearTimeout(timer)
      events.removeEventListener('message', onMessage)
      signal.removeEventListener('abort', abort)
    }
    function fail(reason: unknown) { cleanup(); reject(reason) }
    function abort() { fail(signal.reason) }
    function finish() {
      if (code && session) {
        cleanup()
        resolve({ ...session, code })
      }
    }
    function onMessage(event: Event) {
      const details = readSession(event as Event & SignupMessage)
      if (details) { session = details; finish() }
    }
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort)
    events.addEventListener('message', onMessage)
    try {
      // FB.login accepts a regular callback only.
      login((response) => {
        if (done) return
        code = response.authResponse?.code
        if (!code) return fail(new Error('Signup was closed before finishing'))
        clearTimeout(timer)
        timer = setTimeout(() => fail(new Error('Meta did not return a WhatsApp account. Please try again.')), 5000)
        finish()
      })
    } catch (error) { fail(error) }
  })
}
