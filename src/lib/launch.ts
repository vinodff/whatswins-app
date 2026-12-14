import { isSupabaseConfigured } from './supabase'

/** Before live WhatsApp onboarding and checkout open, the public site runs the sample workspace and says so:
 *  buttons read "Explore demo", pricing says paid plans open later, and sign-up opens the sample workspace.
 *  It switches off by itself once the site is built with Supabase keys. */
export const PRELAUNCH = !isSupabaseConfigured

export const PRELAUNCH_NOTE = 'Live WhatsApp onboarding is pending Meta approval.'
export const CHECKOUT_NOTE = 'Paid plans will become available when checkout opens. You can explore the product in a free sample workspace today.'

export const CONTACT = { email: 'support@convowins.live', phone: '+91 8019238515' }
