import { isSupabaseConfigured } from './supabase'

/** Before live WhatsApp onboarding and checkout open, the public site runs the sample workspace and says so:
 *  buttons read "Explore demo", pricing says paid plans open later, and sign-up opens the sample workspace.
 *  It switches off by itself once the site is built with Supabase keys. */
export const PRELAUNCH = !isSupabaseConfigured

export const PRELAUNCH_NOTE = 'Live WhatsApp onboarding is pending Meta approval.'
export const CHECKOUT_NOTE = 'Paid plans will become available when checkout opens. You can explore the product in a free sample workspace today.'

/** The Meta app and Embedded Signup configuration IDs are in the build, so the connect flow can run. */
export const META_READY = Boolean(import.meta.env.VITE_META_APP_ID && import.meta.env.VITE_META_CONFIG_ID)
/** WhatsApp connection is open to every workspace: set VITE_WHATSAPP_OPEN=true once Meta approves App Review.
 *  Until then the public pages say it opens after approval, and only workspaces with early access
 *  (a feature_access row, granted by the service role) can connect a number. */
export const WHATSAPP_LIVE = META_READY && import.meta.env.VITE_WHATSAPP_OPEN === 'true'
/** Plan checkout: set VITE_CHECKOUT_OPEN=true in the build when the Razorpay keys are set on the server. */
export const CHECKOUT_OPEN = import.meta.env.VITE_CHECKOUT_OPEN === 'true'
export const TRIAL_NOTE = 'Start with a free trial. Paid plans can be bought when checkout opens; until then, email support@convowins.live to upgrade.'
export const WHATSAPP_PENDING_NOTE = 'Connecting your WhatsApp number opens after Meta approves ConvoWins. You can set up your workspace, contacts, templates and chatbots now.'

export const CONTACT = { email: 'support@convowins.live', phone: '+91 8019238515' }

/** Business details as registered with the payment gateways (PayU, Razorpay). Keep them identical everywhere. */
export const LEGAL = {
  name: 'KONDETI VINODKUMAR',
  brand: 'ConvoWins',
  address: '1-264, Laku Peta, Sakhinetipalli Laku, Sakhinetipalli, VTC: Sakhinetipalle, District: East Godavari, State: Andhra Pradesh, PIN Code: 533251, India',
  updated: '15 December 2026',
}
