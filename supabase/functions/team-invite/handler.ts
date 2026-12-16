// Invite a teammate or manage existing workspace membership by member_id.
// When they accept, the on_auth_user_created trigger links them to this organization.
import { admin, callerOrg, cors, json } from '../_shared/meta.ts'

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const me = await callerOrg(req)
    if (!me) return json({ error: 'Sign in first' }, 401)
    if (me.role === 'agent') return json({ error: 'Only owners and admins can manage the team' }, 403)
    const body = await req.json()
    const { email, role = 'agent', action = 'invite', member_id } = body
    const db = admin()
    if (action !== 'invite') {
      if (!['set_role', 'remove'].includes(action) || !member_id || (action === 'set_role' && !['admin', 'agent'].includes(body.role))) {
        return json({ error: 'Invalid team change' }, 400)
      }
      const { data: member, error } = await db.from('team_members').select('user_id, role, status')
        .eq('id', member_id).eq('org_id', me.orgId).maybeSingle()
      if (error || !member) return json({ error: 'Team member not found' }, 404)
      if (member.role === 'owner' || member.user_id === me.userId) return json({ error: 'You cannot change the owner or your own access here.' }, 403)
      if (!member.user_id && member.status === 'active') return json({ error: 'This member has no linked login. Contact support.' }, 409)

      // Access is granted by org_members, not the roster shown in Settings.
      if (member.user_id) {
        const memberships = db.from('org_members')
        const change = action === 'remove' ? memberships.delete() : memberships.update({ role })
        const result = await change.eq('org_id', me.orgId).eq('user_id', member.user_id)
          .eq('role', member.role).select('user_id').maybeSingle()
        if (result.error) return json({ error: 'Could not change workspace access. Please try again.' }, 409)
        if (!result.data) {
          // A previous attempt may have changed access before its roster update failed.
          const current = await db.from('org_members').select('role').eq('org_id', me.orgId).eq('user_id', member.user_id).maybeSingle()
          if (current.error || (action === 'remove' ? current.data : current.data?.role !== role)) {
            return json({ error: 'Workspace access has changed. Refresh the team list before trying again.' }, 409)
          }
        }
      }
      const roster = db.from('team_members')
      const change = action === 'remove' ? roster.delete() : roster.update({ role })
      const result = await change.eq('id', member_id).eq('org_id', me.orgId).eq('status', member.status)
        .eq('role', member.role).select('id').single()
      if (result.error) return json({ error: member.user_id ? 'Access changed, but the team list could not be updated. Contact support.' : 'The invite changed. Refresh the team list.' }, 409)
      return json({ updated: true })
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) return json({ error: 'Enter a valid email' }, 400)
    if (!['admin', 'agent'].includes(role)) return json({ error: 'Role must be admin or agent' }, 400)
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
