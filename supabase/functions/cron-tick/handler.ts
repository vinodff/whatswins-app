// Runs every minute from pg_cron (service role). Does all scheduled work:
// automation jobs, outgoing events, scheduled and long broadcasts, lead polling, sheet rows, stale chatbot runs.
import { admin, cors, isSchedulerCall, json, type DB } from '../_shared/meta.ts'
import { contactVars, sendToContact, templateVars, upsertContact, type Row } from '../_shared/engine.ts'
import { dispatchEvent, integration } from '../_shared/integrations.ts'
import { fetchSheet, normPhone } from '../_shared/sheets.ts'
import { rollup, runCampaign } from '../campaign-run/handler.ts'

const DEFAULT_VARS: Record<string, Record<string, string>> = {
  follow_up: { '1': '{{first_name}}', '2': '{{order_total}}', '3': '{{order_number}}' },
  abandoned_cart: { '1': '{{first_name}}', '2': '{{cart_items}}' },
  order_update: { '1': '{{first_name}}', '2': '{{order_number}}', '3': '{{order_total}}' },
}

export async function processJob(db: DB, job: Row): Promise<'done' | 'skipped'> {
  const { data: a } = await db.from('automations').select('*').eq('id', job.automation_id).maybeSingle()
  if (!a?.active) return 'skipped'
  const { data: contact } = await db.from('contacts').select('*').eq('id', job.contact_id).maybeSingle()
  if (!contact) return 'skipped'
  const ctx: Row = { ...contactVars(contact), ...(job.payload.row ?? {}) }
  if (job.payload.order_id) {
    const { data: o } = await db.from('orders').select('*').eq('id', job.payload.order_id).maybeSingle()
    if (!o) return 'skipped'
    if (a.kind === 'follow_up' && o.status !== 'pending') return 'skipped'
    Object.assign(ctx, { order_number: o.external_id ?? '#' + String(o.id).slice(0, 8).toUpperCase(), order_total: Number(o.total).toLocaleString('en-IN'), payment_link: o.payment_link ?? '', order_status: o.status, url: o.payment_link ?? '' })
  }
  if (job.payload.cart_items) Object.assign(ctx, { cart_items: job.payload.cart_items, cart_url: job.payload.cart_url ?? '', url: job.payload.cart_url ?? '' })

  if (a.config.template) {
    const vars = templateVars(a.config.variables ?? DEFAULT_VARS[a.kind], ctx)
    if (ctx.url) vars.url = String(ctx.url)
    await sendToContact(db, job.org_id, contact.id, { kind: 'template', templateName: String(a.config.template), vars }, { author: `Automation: ${a.name}` })
  } else if (a.config.message) {
    const { fill } = await import('../_shared/meta.ts')
    await sendToContact(db, job.org_id, contact.id, { kind: 'text', text: fill(String(a.config.message), ctx) }, { author: `Automation: ${a.name}` })
  } else return 'skipped'

  await db.rpc('bump_counter', { p_table: 'automations', p_id: a.id, p_column: 'runs' })
  const step = Number(job.payload.step ?? 1)
  if (a.kind === 'follow_up' && step < Number(a.config.repeat ?? 1)) {
    await db.from('automation_jobs').insert({ org_id: job.org_id, automation_id: a.id, contact_id: contact.id, run_at: new Date(Date.now() + Number(a.config.repeat_hours ?? 24) * 3600e3).toISOString(), payload: { ...job.payload, step: step + 1 } })
  }
  return 'done'
}

async function runJobs(db: DB, deadline: number) {
  const { data: jobs } = await db.from('automation_jobs').select('*').eq('status', 'queued').lte('run_at', new Date().toISOString()).order('run_at').limit(200)
  let n = 0
  for (const job of (jobs ?? []) as Row[]) {
    if (Date.now() > deadline) break
    try {
      const status = await processJob(db, job)
      await db.from('automation_jobs').update({ status, attempts: job.attempts + 1 }).eq('id', job.id)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      const permanent = /not approved|opted out|window is closed|not found/i.test(msg) || job.attempts >= 2
      await db.from('automation_jobs').update(permanent ? { status: 'failed', attempts: job.attempts + 1, last_error: msg } : { attempts: job.attempts + 1, last_error: msg, run_at: new Date(Date.now() + 10 * 60e3).toISOString() }).eq('id', job.id)
    }
    n++
  }
  return n
}

async function runOutbox(db: DB, deadline: number) {
  const { data: events } = await db.from('events_outbox').select('*').eq('status', 'pending').lte('next_attempt_at', new Date().toISOString()).order('id').limit(200)
  let n = 0
  for (const ev of (events ?? []) as Row[]) {
    if (Date.now() > deadline) break
    try {
      await dispatchEvent(db, ev)
      await db.from('events_outbox').update({ status: 'done', attempts: ev.attempts + 1 }).eq('id', ev.id)
    } catch (e) {
      const attempts = ev.attempts + 1
      // backoff 2, 4, 8 … minutes; gives up after about 24 hours
      await db.from('events_outbox').update({ attempts, last_error: String(e instanceof Error ? e.message : e).slice(0, 500), status: attempts >= 11 ? 'failed' : 'pending', next_attempt_at: new Date(Date.now() + 2 ** attempts * 60e3).toISOString() }).eq('id', ev.id)
    }
    n++
  }
  return n
}

async function runCampaigns(db: DB, deadline: number) {
  const nowIso = new Date().toISOString()
  const { data } = await db.from('campaigns').select('id').or(`status.eq.sending,and(status.eq.scheduled,scheduled_at.lte.${nowIso})`).limit(5)
  for (const c of (data ?? []) as Row[]) {
    const left = deadline - Date.now()
    if (left < 5000) break
    await runCampaign(db, c.id, Math.min(45_000, left - 3000)).catch((e) => console.error('campaign', c.id, e))
  }
  // keep delivered/read/replied counts fresh for recent broadcasts
  const { data: recent } = await db.from('campaigns').select('*').eq('status', 'completed').gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).limit(20)
  for (const c of (recent ?? []) as Row[]) {
    const { stats } = await rollup(db, c)
    if (JSON.stringify(stats) !== JSON.stringify(c.stats)) await db.from('campaigns').update({ stats }).eq('id', c.id)
  }
  return data?.length ?? 0
}

function istStamp(d: Date) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d)
  const g = (t: string) => p.find((x) => x.type === t)!.value
  return `${g('day')}-${g('month')}-${g('year')} ${g('hour')}:${g('minute')}:${g('second')}`
}

/** Pull new IndiaMART buyer enquiries every 10 minutes and add them as contacts. */
async function pollIndiaMart(db: DB) {
  const { data: list } = await db.from('integrations').select('*').eq('key', 'indiamart').eq('connected', true)
  for (const row of (list ?? []) as Row[]) {
    const last = row.settings?.last_polled_at ? new Date(row.settings.last_polled_at) : new Date(Date.now() - 24 * 3600e3)
    if (Date.now() - last.getTime() < 10 * 60e3) continue
    const it = await integration(db, row.org_id, 'indiamart')
    if (!it?.creds.crm_key) continue
    const end = new Date()
    const url = `${Deno.env.get('INDIAMART_API_URL') ?? 'https://mapi.indiamart.com'}/wservce/crm/crmListing/v2/?${new URLSearchParams({ glusr_crm_key: it.creds.crm_key, start_time: istStamp(last), end_time: istStamp(end) })}`
    try {
      const res = await fetch(url)
      const out = await res.json()
      for (const l of (out.RESPONSE ?? []) as Row[]) {
        const phone = normPhone(l.SENDER_MOBILE ?? '')
        if (!phone) continue
        const { contact, created } = await upsertContact(db, row.org_id, phone, { name: l.SENDER_NAME || phone, email: l.SENDER_EMAIL || null, source: 'IndiaMART', tags: ['IndiaMART', 'Lead'], attributes: { Product: l.QUERY_PRODUCT_NAME ?? '', City: l.SENDER_CITY ?? '', 'Enquiry ID': String(l.UNIQUE_QUERY_ID ?? '') } })
        if (created) await db.rpc('queue_new_lead', { p_org: row.org_id, p_contact: contact.id, p_source: 'IndiaMART' })
      }
      await db.from('integrations').update({ settings: { ...row.settings, last_polled_at: end.toISOString(), last_error: out.STATUS === 'FAILURE' ? out.MESSAGE : null } }).eq('id', row.id)
    } catch (e) {
      await db.from('integrations').update({ settings: { ...row.settings, last_error: String(e).slice(0, 200) } }).eq('id', row.id)
    }
  }
}

/** Watch Google Sheets for new rows (automations of kind sheet_row). */
async function pollSheets(db: DB) {
  const { data: autos } = await db.from('automations').select('*').eq('kind', 'sheet_row').eq('active', true)
  for (const a of (autos ?? []) as Row[]) {
    if (!a.config.sheet_url) continue
    if (a.config.polled_at && Date.now() - new Date(String(a.config.polled_at)).getTime() < 4 * 60e3) continue
    try {
      const rows = await fetchSheet(String(a.config.sheet_url))
      const seen = a.config.rows_seen == null ? rows.length : Number(a.config.rows_seen) // first look: don't message old rows
      for (const r of rows.slice(seen)) {
        const phone = normPhone(r.phone ?? r.mobile ?? r.whatsapp ?? '')
        if (!phone) continue
        const { contact } = await upsertContact(db, a.org_id, phone, { name: r.name || phone, source: 'Google Sheet' })
        await db.from('automation_jobs').insert({ org_id: a.org_id, automation_id: a.id, contact_id: contact.id, payload: { row: r, step: 1 } })
      }
      await db.from('automations').update({ config: { ...a.config, rows_seen: rows.length, polled_at: new Date().toISOString(), last_error: null } }).eq('id', a.id)
    } catch (e) {
      await db.from('automations').update({ config: { ...a.config, polled_at: new Date().toISOString(), last_error: String(e instanceof Error ? e.message : e).slice(0, 200) } }).eq('id', a.id)
    }
  }
}

export async function tick(db: DB, budgetMs = 50_000) {
  const deadline = Date.now() + budgetMs
  const out: Row = {}
  out.jobs = await runJobs(db, deadline)
  out.events = await runOutbox(db, deadline)
  out.campaigns = await runCampaigns(db, deadline)
  await pollIndiaMart(db).catch((e) => console.error('indiamart', e))
  await pollSheets(db).catch((e) => console.error('sheets', e))
  // chatbots waiting more than 24 hours give up and hand back to the team
  const { data: stale } = await db.from('flow_runs').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('status', 'waiting').lt('updated_at', new Date(Date.now() - 24 * 3600e3).toISOString()).select('conversation_id')
  for (const r of (stale ?? []) as Row[]) await db.from('conversations').update({ bot_active: false }).eq('id', r.conversation_id)
  out.jobs_after = await runJobs(db, deadline) // jobs queued by events in this tick
  return out
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!(await isSchedulerCall(req))) return json({ error: 'Forbidden' }, 403)
  return json(await tick(admin()))
}
