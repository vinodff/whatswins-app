// Finishes Meta Embedded Signup (v4): { code, waba_id, phone_number_id?, business_id?, coexistence }.
// The code expires 30 seconds after Meta issues it, so the app calls this immediately.
// WhatsApp Business app numbers (coexistence) finish with only waba_id, so the number is looked up here, and
// Meta's one-time contact and history sync is started at once: it is only allowed within 24 hours of onboarding.
import { admin, callerOrg, cors, GRAPH, graph, json } from '../_shared/meta.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'X-ConvoWins-Onboarding': '2' } })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    if (me.role === 'agent') return json({ error: 'Only owners and admins can connect numbers' }, 403)
    const body = await req.json()
    const { code, waba_id, business_id, coexistence } = body
    let phone_number_id: string | undefined = body.phone_number_id
    if (!code || !waba_id) return json({ error: 'Signup did not return a WhatsApp account. Try again.' }, 400)
    if (!Deno.env.get('META_APP_ID') || !Deno.env.get('META_APP_SECRET')) return json({ error: 'WhatsApp connection is not set up on the server yet.' }, 503)

    const q = new URLSearchParams({ client_id: Deno.env.get('META_APP_ID')!, client_secret: Deno.env.get('META_APP_SECRET')!, code })
    const tokRes = await fetch(`${GRAPH}/oauth/access_token?${q}`)
    const tok = await tokRes.json()
    if (!tokRes.ok) return json({ error: tok.error?.message ?? 'Token exchange failed' }, 400)
    const token = tok.access_token
    if (typeof token !== 'string' || !token.trim()) return json({ error: 'Meta did not return an access token. Try connecting again.' }, 400)

    if (!phone_number_id) {
      const list = await graph<{ data?: { id: string }[]; paging?: { next?: string } }>(`/${waba_id}/phone_numbers?fields=id,display_phone_number`, token)
      if ((list.data?.length ?? 0) > 1 || list.paging?.next) {
        return json({ error: 'This WhatsApp account has multiple numbers. Restart signup and select the exact phone number to connect.' }, 400)
      }
      phone_number_id = list.data?.[0]?.id
      if (!phone_number_id) return json({ error: 'Meta did not return a phone number for this WhatsApp account. Try again.' }, 400)
    }

    const info = await graph<{ display_phone_number: string; verified_name: string; quality_rating?: string; name_status?: string; whatsapp_business_manager_messaging_limit?: string }>(
      `/${phone_number_id}?fields=display_phone_number,verified_name,quality_rating,name_status,whatsapp_business_manager_messaging_limit`, token)

    const db = admin()
    const { data: existing, error: lookupError } = await db.from('wa_accounts').select('id, org_id').eq('phone_number_id', phone_number_id).maybeSingle()
    if (lookupError) return json({ error: 'Could not check the WhatsApp connection. Try again.' }, 503)
    if (existing && existing.org_id !== me.orgId) return json({ error: 'This WhatsApp number belongs to another workspace.' }, 409)

    const tier = String(info.whatsapp_business_manager_messaging_limit ?? 'TIER_250').replace('TIER_', '').replace('UNLIMITED', 'Unlimited')
    const details = {
      waba_id, business_id: business_id ?? null, coexistence: !!coexistence,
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

    await graph(`/${waba_id}/subscribed_apps`, token, { method: 'POST' })
    if (!coexistence) {
      const pin = String(Math.floor(100000 + Math.random() * 900000))
      await graph(`/${phone_number_id}/register`, token, { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', pin }) })
    }
    // Leave an existing connection intact until Vault accepts the replacement token.
    const { error: tokenError } = await db.rpc('store_wa_token', { p_account: accountId, p_token: token })
    if (tokenError) return json({ error: 'Could not save the WhatsApp access token. Try connecting again.' }, 503)
    const { error: activationError } = await db.from('wa_accounts').update({ ...details, status: 'connected' })
      .eq('id', accountId).eq('org_id', me.orgId).eq('phone_number_id', phone_number_id).select('id').single()
    if (activationError) return json({ error: 'Could not finish connecting this WhatsApp number. Check Settings and try again.' }, 503)

    if (coexistence) {
      // Contacts first, then history. Each can run once; a failure here must not undo the connection.
      const sync: Record<string, unknown> = {}
      for (const type of ['smb_app_state_sync', 'history']) {
        try {
          const r = await graph<{ request_id?: string }>(`/${phone_number_id}/smb_app_data`, token, { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', sync_type: type }) })
          sync[type] = { request_id: r.request_id ?? null, at: new Date().toISOString() }
        } catch (e) {
          sync[type] = { error: e instanceof Error ? e.message : String(e), at: new Date().toISOString() }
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
