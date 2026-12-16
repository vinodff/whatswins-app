// Finishes Meta Embedded Signup. The selected path is an instruction, not proof of the phone's registration.
// The code expires 30 seconds after Meta issues it, so the app calls this immediately.
// WhatsApp Business app numbers (coexistence) finish with only waba_id, so the number is looked up here, and
// Meta's one-time contact and history sync is started at once: it is only allowed within 24 hours of onboarding.
import { admin, callerOrg, cors, GRAPH, graph, json, MetaError } from '../_shared/meta.ts'

type PhoneInfo = {
  display_phone_number: string; verified_name: string; quality_rating?: string; name_status?: string
  whatsapp_business_manager_messaging_limit?: string; status?: string; platform_type?: string
  is_on_biz_app?: boolean; code_verification_status?: string; is_pin_enabled?: boolean; last_onboarded_time?: string
}
const pairAgain = 'Meta has not confirmed pairing with the WhatsApp Business app. Choose “Use my current number”, continue with Facebook and complete the pairing on your phone.'
const registrationPending = 'Meta has not confirmed Cloud API registration. Check the number in WhatsApp Manager, then check its status in Settings.'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'X-ConvoWins-Onboarding': '3' } })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    if (me.role === 'agent') return json({ error: 'Only owners and admins can connect numbers' }, 403)
    const body = await req.json()
    const { code, waba_id, business_id, signup_event } = body
    const newNumber = body.new_number === true && signup_event === 'FINISH' && body.coexistence === false
    const keepApp = body.new_number === false || body.coexistence === true || signup_event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
    let phone_number_id: string | undefined = body.phone_number_id
    if (!code || !waba_id) return json({ error: 'Signup did not return a WhatsApp account. Try again.' }, 400)
    const validId = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(v)
    if (!validId(waba_id) || (phone_number_id != null && !validId(phone_number_id))) return json({ error: 'Invalid WhatsApp account or phone number ID.' }, 400)
    if (!Deno.env.get('META_APP_ID') || !Deno.env.get('META_APP_SECRET')) return json({ error: 'WhatsApp connection is not set up on the server yet.' }, 503)

    const q = new URLSearchParams({ client_id: Deno.env.get('META_APP_ID')!, client_secret: Deno.env.get('META_APP_SECRET')!, code })
    const tokRes = await fetch(`${GRAPH}/oauth/access_token?${q}`)
    const tok = await tokRes.json()
    if (!tokRes.ok) return json({ error: tok.error?.message ?? 'Token exchange failed' }, 400)
    const token = tok.access_token
    if (typeof token !== 'string' || !token.trim()) return json({ error: 'Meta did not return an access token. Try connecting again.' }, 400)

    // Confirm the pair using Meta before reserving the number or making any changes.
    const list = await graph<{ data?: { id: string }[]; paging?: { next?: string } }>(`/${encodeURIComponent(waba_id)}/phone_numbers?fields=id&limit=1000`, token)
    if (!phone_number_id) {
      if ((list.data?.length ?? 0) > 1 || list.paging?.next) {
        return json({ error: 'This WhatsApp account has multiple numbers. Restart signup and select the exact phone number to connect.' }, 400)
      }
      phone_number_id = list.data?.[0]?.id
      if (!phone_number_id) return json({ error: 'Meta did not return a phone number for this WhatsApp account. Try again.' }, 400)
    }
    if (!validId(phone_number_id) || !list.data?.some(item => item.id === phone_number_id)) {
      return json({ error: 'Meta did not confirm this phone number on the selected WhatsApp account. Check the account and try again.' }, 409)
    }

    const fields = 'display_phone_number,verified_name,quality_rating,name_status,whatsapp_business_manager_messaging_limit,status,platform_type,is_on_biz_app'
    const phoneInfo = () => graph<PhoneInfo>(`/${encodeURIComponent(phone_number_id!)}?fields=${fields}`, token)
    let info = await phoneInfo()

    const db = admin()
    const { data: existing, error: lookupError } = await db.from('wa_accounts').select('id, org_id, status, coexistence').eq('phone_number_id', phone_number_id).maybeSingle()
    if (lookupError) return json({ error: 'Could not check the WhatsApp connection. Try again.' }, 503)
    if (existing && existing.org_id !== me.orgId) return json({ error: 'This WhatsApp number belongs to another workspace.' }, 409)

    const requiresPairing = keepApp || existing?.coexistence === true || info.is_on_biz_app === true
    // Registration sets a two-step verification PIN. Never try it on a phone-app signup or a known number.
    let register = false
    if (!existing && newNumber && !requiresPairing && info.is_on_biz_app === false && info.status === 'PENDING'
        && ['NOT_APPLICABLE', 'CLOUD_API'].includes(info.platform_type ?? '')) {
      const state = await graph<PhoneInfo>(`/${encodeURIComponent(phone_number_id)}?fields=code_verification_status,is_pin_enabled,last_onboarded_time`, token)
      register = state.code_verification_status === 'VERIFIED' && state.is_pin_enabled === false && !state.last_onboarded_time
      if (register && (typeof body.registration_pin !== 'string' || !/^\d{6}$/.test(body.registration_pin))) {
        return json({ error: 'Choose a six-digit two-step verification PIN for the new number.' }, 400)
      }
    }
    const tier = String(info.whatsapp_business_manager_messaging_limit ?? 'TIER_250').replace('TIER_', '').replace('UNLIMITED', 'Unlimited')
    const details = {
      waba_id, business_id: business_id ?? null, coexistence: requiresPairing,
      display_name: info.verified_name, phone: info.display_phone_number,
      quality: ({ GREEN: 'green', YELLOW: 'yellow', RED: 'red' } as Record<string, string>)[info.quality_rating ?? 'GREEN'] ?? 'green',
      messaging_tier: `${tier} / day`,
      verified_name_status: info.name_status === 'APPROVED' ? 'approved' : 'pending',
    }
    // Reserve the unique phone ID before making changes at Meta. A competing insert must never move the row to another org.
    let accountId = existing?.id
    if (!existing) {
      const { data: reserved, error } = await db.from('wa_accounts').insert({
        ...details, org_id: me.orgId, phone_number_id, status: 'pending',
      }).select('id').single()
      if (error?.code === '23505') return json({ error: 'This number is already being connected. Check Settings before trying again.' }, 409)
      if (error || !reserved) return json({ error: 'Could not save the WhatsApp number. Try again.' }, 503)
      accountId = reserved.id
    }

    try {
      await graph(`/${encodeURIComponent(waba_id)}/subscribed_apps`, token, { method: 'POST' })
    } catch (e) {
      // Before registration, only this request's newly created Cloud reservation can be released.
      if (register && !existing) {
        await db.from('wa_accounts').delete().eq('id', accountId).eq('org_id', me.orgId).eq('status', 'pending').eq('coexistence', false)
      }
      throw e
    }
    if (register) {
      try {
        await graph(`/${encodeURIComponent(phone_number_id)}/register`, token, { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', pin: body.registration_pin }) })
      } catch (e) {
        // Provider errors could contain request details. Never echo registration inputs.
        const code = e instanceof MetaError && e.code ? ` (${e.code})` : ''
        return json({ error: `Meta could not register this number${code}. Check registration in WhatsApp Manager.` }, 400)
      }
      info = await phoneInfo()
    }
    const ready = info.status === 'CONNECTED' && info.platform_type === 'CLOUD_API' && info.is_on_biz_app === requiresPairing
    const pending = () => json({ connected: false, reason: requiresPairing ? pairAgain : registrationPending })
    // Keep working credentials intact on an incomplete reconnect. A pending new number still needs its token for status checks.
    if (!ready && existing?.status === 'connected') {
      if (info.status === 'PENDING' || info.status === 'UNREGISTERED') {
        const result = await db.from('wa_accounts').update({ status: 'pending' }).eq('id', accountId).eq('org_id', me.orgId).eq('status', 'connected')
        if (result.error) return json({ error: 'Could not update the number status. Check Settings.' }, 503)
      }
      return pending()
    }
    const { error: tokenError } = await db.rpc('store_wa_token', { p_account: accountId, p_token: token })
    if (tokenError) return json({ error: 'Could not save the WhatsApp access token. Try connecting again.' }, 503)
    const { error: activationError } = await db.from('wa_accounts').update({ ...details, status: ready ? 'connected' : 'pending' })
      .eq('id', accountId).eq('org_id', me.orgId).eq('phone_number_id', phone_number_id).select('id').single()
    if (activationError) return json({ error: 'Could not finish connecting this WhatsApp number. Check Settings and try again.' }, 503)

    if (!ready) return pending()
    if (requiresPairing) {
      // The webhook must see a connected row before Meta starts sending one-time contact or history imports.
      const sync: Record<string, unknown> = {}
      for (const type of ['smb_app_state_sync', 'history']) {
        try {
          const r = await graph<{ request_id?: string }>(`/${encodeURIComponent(phone_number_id)}/smb_app_data`, token, { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', sync_type: type }) })
          sync[type] = { request_id: r.request_id ?? null, at: new Date().toISOString() }
        } catch (e) {
          sync[type] = { error: e instanceof Error ? e.message : String(e), at: new Date().toISOString() }
          if (e instanceof MetaError && e.code === 133010) {
            const result = await db.from('wa_accounts').update({ status: 'pending', meta_sync: sync })
              .eq('id', accountId).eq('org_id', me.orgId).eq('waba_id', waba_id).eq('status', 'connected')
            if (result.error) return json({ error: 'Meta reported the number is unregistered (133010). Check Settings.' }, 503)
            return json({ connected: false, reason: `Meta reports this number is not registered (133010). ${pairAgain}` })
          }
          console.error('coexistence sync failed', type, e)
        }
      }
      await db.from('wa_accounts').update({ meta_sync: sync }).eq('id', accountId).eq('org_id', me.orgId)
    }
    return json({ connected: true, phone: info.display_phone_number })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Onboarding failed' }, 400)
  }
}
