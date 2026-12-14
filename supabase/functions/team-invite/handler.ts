// Invite a teammate: { email, role }. Checks seats, then emails a Supabase invite.
// When they accept, the on_auth_user_created trigger links them to this organization.
import { admin, callerOrg, cors, json } from '../_shared/meta.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    if (me.role === 'agent') return json({ error: 'Only owners and admins can invite' }, 403)
    const { email, role = 'agent' } = await req.json()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) return json({ error: 'Enter a valid email' }, 400)
    if (!['admin', 'agent'].includes(role)) return json({ error: 'Role must be admin or agent' }, 400)
    const db = admin()
    const { data: org } = await db.from('organizations').select('seats, name').eq('id', me.orgId).single()
    const { count } = await db.from('team_members').select('id', { count: 'exact', head: true }).eq('org_id', me.orgId)
    if ((count ?? 0) >= (org?.seats ?? 0)) return json({ error: `Your plan includes ${org?.seats} team members. Upgrade to add more.` }, 400)
    const { data: dupe } = await db.from('team_members').select('id').eq('org_id', me.orgId).ilike('email', email).maybeSingle()
    if (dupe) return json({ error: 'This person is already on the team' }, 400)
    await db.from('team_members').insert({ org_id: me.orgId, name: String(email).split('@')[0], email, role, status: 'invited' })

    const { data: existing } = await db.rpc('user_id_by_email', { p_email: email })
    if (existing) {
      // already has a ConvoWins login: add them straight away
      await db.from('org_members').insert({ org_id: me.orgId, user_id: existing, role }).select()
      await db.from('team_members').update({ user_id: existing, status: 'active' }).eq('org_id', me.orgId).ilike('email', email)
      return json({ invited: true, existing: true })
    }
    const { error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${Deno.env.get('SITE_URL') ?? ''}/app`, data: { invited_to: org?.name } })
    if (error) return json({ error: error.message }, 400)
    return json({ invited: true })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Invite failed' }, 400)
  }
}
