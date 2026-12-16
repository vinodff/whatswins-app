// Starts or continues a broadcast: { campaign_id }. cron-tick also calls runCampaign for scheduled and long campaigns.
// Sends in paced batches (~60/s, under Meta's 80/s per number). Anything left when time runs out stays queued.
import { admin, asUser, background, callerOrg, cors, fill, graph, json, templateComponents, tokenFor, waId, type DB } from '../_shared/meta.ts'
import { accountFor, contactVars, openConversation, type Row, orgActive } from '../_shared/engine.ts'
import { fetchSheet, normPhone } from '../_shared/sheets.ts'

const PER_SECOND = 60

export async function buildAudience(db: DB, c: Row) {
  const { count, error } = await db.from('campaign_recipients').select('id', { count: 'exact', head: true }).eq('org_id', c.org_id).eq('campaign_id', c.id)
  if (error) throw error
  // CSV and explicit selections are materialized by the client. Never widen an empty list to the whole workspace.
  if (count || c.audience_type === 'csv') return count ?? 0
  let rows: Row[] = []
  if (c.audience_type === 'sheet' && c.sheet_url) {
    const sheet = await fetchSheet(c.sheet_url)
    for (const r of sheet) {
      const phone = normPhone(r.phone ?? r.mobile ?? r.whatsapp ?? r.number ?? '')
      if (!phone) continue
      let { data: ct } = await db.from('contacts').select('id, opted_in').eq('org_id', c.org_id).eq('phone', phone).maybeSingle().throwOnError()
      if (!ct) ct = (await db.from('contacts').insert({ org_id: c.org_id, phone, name: r.name || phone, source: 'Google Sheet', tags: ['Sheet import'], opted_in_at: new Date().toISOString() }).select('id, opted_in').single().throwOnError()).data
      if (ct && ct.opted_in === false) continue
      rows.push({ org_id: c.org_id, campaign_id: c.id, contact_id: ct?.id ?? null, phone, vars: r })
    }
  } else if (c.audience_type === 'all' || (c.audience_type === 'tags' && c.audience_tags?.length)) {
    let q = db.from('contacts').select('id, phone').eq('org_id', c.org_id).eq('opted_in', true).not('phone', 'like', 'ig:%')
    if (c.audience_type === 'tags' && c.audience_tags?.length) q = q.overlaps('tags', c.audience_tags)
    const { data } = await q.limit(100000).throwOnError()
    rows = (data ?? []).map((p) => ({ org_id: c.org_id, campaign_id: c.id, contact_id: p.id, phone: p.phone }))
  }
  for (let i = 0; i < rows.length; i += 1000) await db.from('campaign_recipients').upsert(rows.slice(i, i + 1000), { onConflict: 'campaign_id,phone', ignoreDuplicates: true }).throwOnError()
  return rows.length
}

export async function rollup(db: DB, c: Row) {
  const { data: all, error } = await db.from('campaign_recipients').select('status, replied').eq('org_id', c.org_id).eq('campaign_id', c.id)
  if (error) throw error
  const list = (all ?? []) as Row[]
  const by = (s: string[]) => list.filter((r) => s.includes(r.status)).length
  const stats = { total: list.length, sent: by(['sent', 'delivered', 'read']), delivered: by(['delivered', 'read']), read: by(['read']), replied: list.filter((r) => r.replied).length, failed: by(['failed']) }
  return { stats, queued: by(['queued']) }
}

export async function runCampaign(db: DB, campaignId: string, budgetMs = 120_000) {
  const { data: c } = await db.from('campaigns').select('*').eq('id', campaignId).single()
  if (!c || !['scheduled', 'sending'].includes(c.status)) return
  // The minute scheduler can overlap a direct send. Claim the current stats snapshot
  // atomically. Normal rollup clears the lease, and an interrupted worker expires.
  const started = Date.now()
  if (Number(c.stats?.dispatchUntil) > started) return
  const claimedStats = { ...c.stats, dispatchUntil: started + budgetMs + 60_000 }
  const { data: claim, error: claimError } = await db.from('campaigns').update({ status: 'sending', stats: claimedStats })
    .eq('id', c.id).eq('org_id', c.org_id).eq('status', c.status).eq('stats', JSON.stringify(c.stats)).select('id').maybeSingle()
  if (claimError) throw claimError
  if (!claim) return
  if (!(await orgActive(db, c.org_id))) { await db.from('campaigns').update({ status: 'failed' }).eq('id', c.id); return }
  const { data: t } = await db.from('templates').select('*').eq('org_id', c.org_id).eq('id', c.template_id).single()
  if (!t || t.status !== 'approved') { await db.from('campaigns').update({ status: 'failed' }).eq('id', c.id); return }
  const acct = await accountFor(db, c.org_id)
  const token = await tokenFor(db, acct.id)

  let total: number
  try {
    total = await buildAudience(db, c)
  } catch {
    await db.from('campaigns').update({ status: 'failed' }).eq('id', c.id)
    return
  }
  if (!total && c.audience_type === 'csv') {
    await db.from('campaigns').update({ status: 'failed' }).eq('id', c.id)
    return
  }
  const { data: active } = await db.from('campaigns').update({ stats: { ...claimedStats, total } })
    .eq('id', c.id).eq('status', 'sending').eq('stats', JSON.stringify(claimedStats)).select('id').maybeSingle()
  if (!active) return
  while (Date.now() - started < budgetMs) {
    const { data: batch } = await db.from('campaign_recipients').select('*').eq('org_id', c.org_id).eq('campaign_id', c.id).eq('status', 'queued').order('id').limit(PER_SECOND).throwOnError()
    if (!batch?.length) break
    // Recheck consent at delivery time, including delayed and retried sends.
    const { data: people, error: contactError } = await db.from('contacts').select('*').eq('org_id', c.org_id).in('phone', batch.map((r) => r.phone))
    if (contactError) throw contactError
    const byPhone = new Map((people ?? []).map((p: Row) => [p.phone, p]))
    const tick = Date.now()
    let receiptFailed = false
    await Promise.all(batch.map(async (r: Row) => {
      const ct = byPhone.get(r.phone)
      const imported = c.audience_type === 'csv' && !c.audience_tags?.includes('selected') && !r.contact_id
      if (ct?.opted_in === false || (!ct && !imported) || (r.contact_id && ct?.id !== r.contact_id)) {
        await db.from('campaign_recipients').update({ status: 'failed', error: 'Contact unavailable or opted out' }).eq('id', r.id)
        return
      }
      const ctx = { ...(ct ? contactVars(ct) : {}), ...(r.vars ?? {}) }
      const vars = Object.fromEntries(Object.entries(c.variables as Record<string, string>).map(([k, v]) => [k, fill(String(v), ctx)]))
      let wamid: string
      try {
        const res = await graph<{ messages: { id: string }[] }>(`/${acct.phone_number_id}/messages`, token, {
          method: 'POST',
          body: JSON.stringify({ messaging_product: 'whatsapp', to: waId(r.phone), type: 'template', template: { name: t.name, language: { code: t.language }, components: templateComponents(t.body, vars, t.buttons) } }),
        })
        wamid = res.messages[0].id
      } catch (e) {
        await db.from('campaign_recipients').update({ status: 'failed', error: e instanceof Error ? e.message.slice(0, 300) : 'failed' }).eq('id', r.id)
        return
      }
      // Meta accepted the send. A local receipt or history failure must not trigger another delivery.
      const { error: receiptError } = await db.from('campaign_recipients').update({ status: 'sent', wa_message_id: wamid, sent_at: new Date().toISOString() }).eq('id', r.id)
      if (receiptError) {
        receiptFailed = true
        console.error('Could not record broadcast receipt', c.id, r.id, receiptError.code)
        return
      }
      if (ct) {
        try {
          const convo = await openConversation(db, c.org_id, ct.id, 'whatsapp', acct.id)
          const body = fill(t.body, vars)
          await db.from('messages').insert({ org_id: c.org_id, conversation_id: convo.id, direction: 'out', type: 'template', body, status: 'sent', wa_message_id: wamid, author: `Broadcast: ${c.name}`, meta: { campaign_id: c.id } }).throwOnError()
          await db.from('conversations').update({ last_message: body, last_message_at: new Date().toISOString() }).eq('id', convo.id).throwOnError()
        } catch {
          console.error('Could not save broadcast history', c.id, r.id)
        }
      }
    }))
    if (receiptFailed) {
      await db.from('campaigns').update({ status: 'failed' }).eq('id', c.id)
      return
    }
    const wait = 1000 - (Date.now() - tick)
    if (wait > 0) await new Promise((res) => setTimeout(res, wait))
  }

  const { stats, queued } = await rollup(db, c)
  // retry failed sends once, two hours later
  if (!queued && c.retry_failed && stats.failed && !c.variables?.__retried) {
    await db.from('campaign_recipients').update({ status: 'queued', error: null }).eq('org_id', c.org_id).eq('campaign_id', c.id).eq('status', 'failed')
    await db.from('campaigns').update({ stats, status: 'scheduled', scheduled_at: new Date(Date.now() + 2 * 3600e3).toISOString(), variables: { ...c.variables, __retried: '1' } }).eq('id', c.id)
    return
  }
  await db.from('campaigns').update({ stats, status: queued ? 'sending' : 'completed' }).eq('id', c.id)
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const me = await callerOrg(req)
  if (!me) return json({ error: 'Sign in first' }, 401)
  const { campaign_id } = await req.json().catch(() => ({}))
  const { data: c } = await asUser(req).from('campaigns').select('id, status').eq('id', campaign_id).maybeSingle()
  if (!c) return json({ error: 'Campaign not found' }, 404)
  const db = admin()
  const { data: started, error } = await db.from('campaigns').update({ status: 'sending', scheduled_at: new Date().toISOString() })
    .eq('id', c.id).eq('org_id', me.orgId).in('status', ['draft', 'scheduled']).select('id').maybeSingle()
  if (error || !started) return json({ error: 'This broadcast cannot be started again. Check its current status.' }, 409)
  if ((globalThis as any).EdgeRuntime?.waitUntil) background(runCampaign(db, c.id))
  else await runCampaign(db, c.id, 15_000)
  return json({ started: true })
}
