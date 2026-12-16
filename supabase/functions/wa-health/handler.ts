// Read the provider's current state without registering, unlinking or messaging a number.
import { admin, callerOrg, cors, graph, json, MetaError, tokenFor } from '../_shared/meta.ts'

type Phone = { status?: string; platform_type?: string; is_on_biz_app?: boolean; code_verification_status?: string }
type Issue = { error_code?: number; code?: number; error_description?: string; possible_solution?: string }
type Health = { can_send_message?: string; entities?: { entity_type?: string; can_send_message?: string; errors?: Issue[] }[] }
type Apps = { data?: { whatsapp_business_api_data?: { id?: string } }[]; paging?: { next?: string } }

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  const me = await callerOrg(req)
  if (!me) return json({ error: 'Sign in first' }, 401)
  if (!['owner', 'admin'].includes(me.role)) return json({ error: 'Ask a workspace owner or admin to check the number.' }, 403)
  const body = await req.json().catch(() => null)
  if (typeof body?.account_id !== 'string' || !body.account_id) return json({ error: 'Choose a WhatsApp number.' }, 400)
  const db = admin()
  const { data: acct, error } = await db.from('wa_accounts')
    .select('id, phone_number_id, waba_id, status, coexistence')
    .eq('org_id', me.orgId).eq('id', body.account_id).maybeSingle()
  if (error || !acct || acct.status === 'disconnected') return json({ error: 'No linked number found in this workspace.' }, 404)
  const id = encodeURIComponent(acct.phone_number_id)
  try {
    const token = await tokenFor(db, acct.id)
    const options = () => ({ signal: AbortSignal.timeout(10000) })
    const providerCodes = new Set<number>()
    function optionalFailure(e: unknown) {
      if (e instanceof MetaError && e.code) providerCodes.add(e.code)
      return undefined
    }
    const [phone, check, apps] = await Promise.all([
      graph<Phone>(`/${id}?fields=status,platform_type,is_on_biz_app,code_verification_status`, token, options())
        .catch((e) => {
          if (!(e instanceof MetaError) || e.code !== 100) throw e
          return graph<Phone>(`/${id}?fields=status,platform_type`, token, options())
        }).catch((e): Phone => {
          if (!(e instanceof MetaError) || e.code !== 133010) throw e
          providerCodes.add(e.code)
          return { status: 'UNREGISTERED' }
        }),
      graph<{ health_status?: Health }>(`/${id}?fields=health_status`, token, options())
        .then(r => r.health_status).catch(optionalFailure),
      graph<Apps>(`/${encodeURIComponent(acct.waba_id)}/subscribed_apps`, token, options()).catch(optionalFailure),
    ])
    if (!phone.status) return json({ error: 'Meta did not confirm the number status. Try again later.' }, 502)
    const appId = Deno.env.get('META_APP_ID')
    const found = appId && apps?.data?.some(a => a.whatsapp_business_api_data?.id === appId)
    const subscribed = found ? true : appId && apps?.data && !apps.paging?.next ? false : null
    const issues = []
    for (const entity of check?.entities ?? []) {
      for (const item of entity.errors ?? []) {
        const code = Number(item.error_code ?? item.code)
        if (!Number.isInteger(code)) continue
        providerCodes.add(code)
        // Only forward the provider's human-readable health guidance. No raw responses or IDs.
        const safeText = (value: unknown) => typeof value === 'string'
          ? value.replaceAll(token, '[redacted]').replace(/https?:\/\/\S+/g, '').trim().slice(0, 450) : ''
        const description = safeText(item.error_description)
        if (description) issues.push({ code, severity: entity.can_send_message, description, suggestion: safeText(item.possible_solution) })
      }
    }
    const codes = [...providerCodes]
    // Only an explicit registration status changes the workspace. A timeout or a messaging
    // restriction is not proof that a previously connected number has been unregistered.
    const pending = ['PENDING', 'UNREGISTERED'].includes(phone.status) || codes.includes(133010)
    const ready = phone.status === 'CONNECTED' && phone.platform_type === 'CLOUD_API' &&
      phone.is_on_biz_app === acct.coexistence && subscribed === true && !codes.includes(131031) && check?.can_send_message !== 'BLOCKED'
    const status = pending ? 'pending' : ready ? 'connected' : acct.status
    if (status !== acct.status) {
      const saved = await db.from('wa_accounts').update({ status })
        .eq('id', acct.id).eq('org_id', me.orgId).eq('status', acct.status)
        .eq('phone_number_id', acct.phone_number_id).eq('waba_id', acct.waba_id).select('id').single()
      if (saved.error) return json({ error: 'The account changed. Refresh Settings and check again.' }, 409)
    }
    return json({ status: phone.status, platform: phone.platform_type, phoneApp: phone.is_on_biz_app,
      verification: phone.code_verification_status, messaging: check?.can_send_message, codes, issues, subscribed })
  } catch (e) {
    if (e instanceof MetaError && e.code === 131031) return json({ error: 'Meta reports Business Account locked (131031). Check Meta Business Support Home.' }, 409)
    if (e instanceof MetaError && e.code === 133010) return json({ error: 'Meta reports the number is not registered (133010). Finish setup in WhatsApp Business.' }, 409)
    if (e instanceof MetaError && e.code === 190) return json({ error: 'Your Meta login expired. Reconnect this number through WhatsApp setup.' }, 409)
    return json({ error: 'Could not confirm the number with Meta. Check its setup in WhatsApp Manager and try again.' }, 502)
  }
}
