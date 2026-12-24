import { isSupabaseConfigured } from './supabase'

/** Before live WhatsApp onboarding and checkout open, the public site runs the sample workspace and says so:
 *  buttons read "Explore demo", pricing says paid plans open later, and sign-up opens the sample workspace.
 *  It switches off by itself once the site is built with Supabase keys. */
export const PRELAUNCH = !isSupabaseConfigured

export const PRELAUNCH_NOTE = 'WhatsApp connection is available to selected workspaces.'
export const CHECKOUT_NOTE = 'Paid plans will become available when checkout opens. You can explore the product in a free sample workspace today.'

/** The Meta app and Embedded Signup configuration IDs are in the build, so the connect flow can run. */
export const META_READY = Boolean(import.meta.env.VITE_META_APP_ID && import.meta.env.VITE_META_CONFIG_ID)
/** During a pilot, only workspaces with a feature_access grant see the active signup button. */
export const WHATSAPP_LIVE = META_READY && import.meta.env.VITE_WHATSAPP_OPEN === 'true'
/** Plan checkout: set VITE_CHECKOUT_OPEN=true in the build when the Razorpay keys are set on the server. */
export const CHECKOUT_OPEN = import.meta.env.VITE_CHECKOUT_OPEN === 'true'
export const TRIAL_NOTE = 'Start with a free trial. Paid plans can be bought when checkout opens; until then, email support@convowins.live to upgrade.'
export const WHATSAPP_PENDING_NOTE = 'To request WhatsApp connection access for your workspace, email support@convowins.live. You can set up contacts, templates and chatbots now.'

export const CONTACT = { email: 'support@convowins.live', phone: '+91 8019238515' }

/** Business details as registered with the payment gateways (PayU, Razorpay). Keep them identical everywhere. */
export const LEGAL = {
  name: 'KONDETI VINODKUMAR',
  brand: 'ConvoWins',
  address: '1-264, Laku Peta, Sakhinetipalli Laku, Sakhinetipalli, VTC: Sakhinetipalle, District: East Godavari, State: Andhra Pradesh, PIN Code: 533251, India',
  updated: '15 December 2026',
}
