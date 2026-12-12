// Runs every minute from pg_cron (service role). Does all scheduled work:
// automation jobs (incl. drip steps and booking reminders), follow-up tasks, the daily digest, outgoing events,
// scheduled and long broadcasts, lead polling, sheet rows, stale chatbot runs.
import { admin, cors, isSchedulerCall, json, type DB } from '../_shared/meta.ts'
import { contactVars, openConversation, sendToContact, systemNote, templateVars, upsertContact, type Row } from '../_shared/engine.ts'
import { fill } from '../_shared/meta.ts'
import { bookingSettings, dayBounds, humanTime, localDay } from '../_shared/slots.ts'
import { dispatchEvent, integration } from '../_shared/integrations.ts'
import { fetchSheet, normPhone } from '../_shared/sheets.ts'
import { rollup, runCampaign } from '../campaign-run/handler.ts'

const DEFAULT_VARS: Record<string, Record<string, string>> = {
  follow_up: { '1': '{{first_name}}', '2': '{{order_total}}', '3': '{{order_number}}' },
  abandoned_cart: { '1': '{{first_name}}', '2': '{{cart_items}}' },
  order_update: { '1': '{{first_name}}', '2': '{{order_number}}', '3': '{{order_total}}' },
  appointment_reminder: { '1': '{{first_name}}', '2': '{{appointment_date}}', '3': '{{appointment_time}}' },
  appointment_update: { '1': '{{first_name}}', '2': '{{appointment_date}}', '3': '{{appointment_time}}' },
}
const STATUS_WORDS: Record<string, string> = { requested: 'requested', confirmed: 'confirmed', cancelled: 'cancelled', completed: 'completed', no_show: 'missed' }

/** Has the contact written to us since this sequence started? */
async function repliedSince(db: DB, contactId: string, since: string): Promise<boolean> {
  const { data: convs } = await db.from('conversations').select('id').eq('contact_id', contactId)
  const ids = (convs ?? []).map((c: Row) => c.id)
  if (!ids.length) return false
  const { count } = await db.from('messages').select('id', { count: 'exact', head: true }).in('conversation_id', ids).eq('direction', 'in').gt('created_at', since)
  return (count ?? 0) > 0
}

export async function processJob(db: DB, job: Row): Promise<'done' | 'skipped'> {
  const { data: a } = await db.from('automations').select('*').eq('id', job.automation_id).maybeSingle()
  if (!a?.active) return 'skipped'
  const { data: contact } = await db.from('contacts').select('*').eq('id', job.contact_id).maybeSingle()
  if (!contact) return 'skipped'
  const step = Number(job.payload.step ?? 1)
  const steps: Row[] = Array.isArray(a.config.steps) ? a.config.steps : []
  // Drip sequences: later steps come from config.steps; "stop when they reply" ends the sequence.
  if (a.config.stop_on_reply && job.payload.enrolled_at && await repliedSince(db, contact.id, String(job.payload.enrolled_at))) return 'skipped'
  const content: Row | undefined = step > 1 && steps.length ? steps[step - 2] : a.config
  if (!content) return 'skipped'

  const ctx: Row = { ...contactVars(contact), ...(job.payload.row ?? {}) }
  if (job.payload.order_id) {
    const { data: o } = await db.from('orders').select('*').eq('id', job.payload.order_id).maybeSingle()
    if (!o) return 'skipped'
    if (a.kind === 'follow_up' && o.status !== 'pending') return 'skipped'
    Object.assign(ctx, { order_number: o.external_id ?? '#' + String(o.id).slice(0, 8).toUpperCase(), order_total: Number(o.total).toLocaleString('en-IN'), payment_link: o.payment_link ?? '', order_status: o.status, url: o.payment_link ?? '' })
  }
  if (job.payload.cart_items) Object.assign(ctx, { cart_items: job.payload.cart_items, cart_url: job.payload.cart_url ?? '', url: job.payload.cart_url ?? '' })
  if (job.payload.appointment_id) {
    const { data: ap } = await db.from('appointments').select('*').eq('id', job.payload.appointment_id).maybeSingle()
    if (!ap) return 'skipped'
    if (a.kind === 'appointment_reminder' && ap.status !== 'confirmed') return 'skipped'
    const { data: org } = await db.from('organizations').select('settings, business_hours').eq('id', job.org_id).single()
    const tz = bookingSettings(org?.settings?.booking).timezone || org?.business_hours?.timezone || 'Asia/Kolkata'
    const when = humanTime(tz, ap.starts_at)
    Object.assign(ctx, { appointment_date: when.date, appointment_time: when.time, service: ap.service || 'your appointment', appointment_status: STATUS_WORDS[ap.status] ?? ap.status })
  }

  if (content.template) {
    const vars = templateVars(content.variables ?? a.config.variables ?? DEFAULT_VARS[a.kind], ctx)
    if (ctx.url) vars.url = String(ctx.url)
    await sendToContact(db, job.org_id, contact.id, { kind: 'template', templateName: String(content.template), vars }, { author: `Automation: ${a.name}${step > 1 ? ` (step ${step})` : ''}` })
  } else if (content.message) {
    await sendToContact(db, job.org_id, contact.id, { kind: 'text', text: fill(String(content.message), ctx) }, { author: `Automation: ${a.name}${step > 1 ? ` (step ${step})` : ''}` })
  } else return 'skipped'

  await db.rpc('bump_counter', { p_table: 'automations', p_id: a.id, p_column: 'runs' })
  const next = steps[step - 1]
  if (next) {
    await db.from('automation_jobs').insert({ org_id: job.org_id, automation_id: a.id, contact_id: contact.id, run_at: new Date(Date.now() + Number(next.delay_hours ?? 24) * 3600e3).toISOString(), payload: { ...job.payload, step: step + 1 } })
  } else if (a.kind === 'follow_up' && !steps.length && step < Number(a.config.repeat ?? 1)) {
    await db.from('automation_jobs').insert({ org_id: job.org_id, automation_id: a.id, contact_id: contact.id, run_at: new Date(Date.now() + Number(a.config.repeat_hours ?? 24) * 3600e3).toISOString(), payload: { ...job.payload, step: step + 1 } })
  }
  return 'done'
}

/** Follow-up tasks from the AI agent or the team. Sent when WhatsApp allows it, otherwise handed to the team. */
async function runFollowups(db: DB, deadline: number) {
  const { data: due } = await db.from('followups').select('*').eq('status', 'pending').lte('due_at', new Date().toISOString()).order('due_at').limit(100)
  let n = 0
  for (const f of due ?? []) {
    if (Date.now() > deadline) break
    const { data: claimed } = await db.from('followups').update({ status: 'due' }).eq('id', f.id).eq('status', 'pending').select('id')
    if (!claimed?.length) continue
    n++
    try {
      const { data: contact } = await db.from('contacts').select('*').eq('id', f.contact_id).single()
      let convo: Row | null = f.conversation_id ? (await db.from('conversations').select('*').eq('id', f.conversation_id).maybeSingle()).data : null
      if (!convo || convo.status === 'resolved') convo = await openConversation(db, f.org_id, f.contact_id, String(contact.phone).startsWith('ig:') ? 'instagram' : 'whatsapp')
      const open = !!convo.window_expires_at && new Date(convo.window_expires_at).getTime() > Date.now()
      if (f.message && open && contact.opted_in !== false) {
        await sendToContact(db, f.org_id, f.contact_id, { kind: 'text', text: fill(String(f.message), contactVars(contact)) }, { author: f.source === 'ai' ? 'AI agent (follow-up)' : `Follow-up: ${f.created_by || 'team'}`, conversation: convo })
        await db.from('followups').update({ status: 'sent', sent_at: new Date().toISOString(), conversation_id: convo.id }).eq('id', f.id)
      } else {
        const why = !f.message ? 'This is a task for the team.' : contact.opted_in === false ? 'The customer opted out, so it was not sent.' : 'WhatsApp\'s 24-hour window has closed, so send an approved template instead.'
        await db.from('followups').update({ last_error: why, conversation_id: convo.id }).eq('id', f.id)
        await systemNote(db, f.org_id, convo.id, `Follow-up due: ${f.note || f.message}. ${why}`)
        await db.from('conversations').update({ status: 'open', unread_count: (convo.unread_count ?? 0) + 1 }).eq('id', convo.id)
      }
    } catch (e) {
      await db.from('followups').update({ status: 'failed', last_error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }).eq('id', f.id)
    }
  }
  return n
}

/** A morning summary for the owner: saved for the dashboard and sent on WhatsApp when a number is set. */
export async function runDigests(db: DB, at = new Date()) {
  const { data: orgs } = await db.from('organizations').select('id, name, settings, business_hours')
  for (const org of orgs ?? []) {
    const d = org.settings?.digest
    if (!d?.enabled) continue
    const tz = bookingSettings(org.settings?.booking).timezone || org.business_hours?.timezone || 'Asia/Kolkata'
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(at)) % 24
    if (hour < Number(d.hour ?? 9)) continue
    const day = localDay(tz, at)
    const { count: exists } = await db.from('digests').select('id', { count: 'exact', head: true }).eq('org_id', org.id).eq('day', day)
    if (exists) continue
    const since = new Date(at.getTime() - 864e5).toISOString()
    const { from, to } = dayBounds(tz, day)
    const c = async (q: any) => (await q).count ?? 0
    const head = { count: 'exact' as const, head: true }
    const summary = {
      new_contacts: await c(db.from('contacts').select('id', head).eq('org_id', org.id).gte('created_at', since)),
      waiting_chats: await c(db.from('conversations').select('id', head).eq('org_id', org.id).eq('status', 'open').gt('unread_count', 0)),
      bookings_today: await c(db.from('appointments').select('id', head).eq('org_id', org.id).in('status', ['requested', 'confirmed']).gte('starts_at', new Date(from).toISOString()).lt('starts_at', new Date(to).toISOString())),
      bookings_to_confirm: await c(db.from('appointments').select('id', head).eq('org_id', org.id).eq('status', 'requested').gte('starts_at', at.toISOString())),
      followups_need_you: await c(db.from('followups').select('id', head).eq('org_id', org.id).eq('status', 'due')),
      failed_messages: await c(db.from('automation_jobs').select('id', head).eq('org_id', org.id).eq('status', 'failed').gte('created_at', since)),
      paid_orders: 0, revenue: 0,
    }
    const { data: paid } = await db.from('orders').select('total').eq('org_id', org.id).in('status', ['paid', 'shipped', 'delivered']).gte('created_at', since)
    summary.paid_orders = (paid ?? []).length
    summary.revenue = (paid ?? []).reduce((t: number, o: Row) => t + Number(o.total), 0)
    const text = [`Good morning! ${org.name} summary for ${humanTime(tz, at.toISOString()).date}:`,
      `New contacts: ${summary.new_contacts}`, `Chats waiting for a reply: ${summary.waiting_chats}`,
      `Bookings today: ${summary.bookings_today} (${summary.bookings_to_confirm} to confirm)`, `Follow-ups that need you: ${summary.followups_need_you}`,
      `Paid orders: ${summary.paid_orders} (₹${summary.revenue.toLocaleString('en-IN')})`, ...(summary.failed_messages ? [`Messages that failed: ${summary.failed_messages}`] : [])].join('\n')
    const { data: row, error } = await db.from('digests').insert({ org_id: org.id, day, summary, text }).select('id').single()
    if (error || !row) continue // another run already made today's digest
    const phone = normPhone(String(d.phone ?? ''))
    if (!phone) continue
    try {
      const { contact } = await upsertContact(db, org.id, phone, { name: 'Owner', source: 'Daily digest', tags: ['Team'] })
      await sendToContact(db, org.id, contact.id, { kind: 'text', text }, { author: 'Daily digest' })
      await db.from('digests').update({ sent: true }).eq('id', row.id)
    } catch (e) {
      await db.from('digests').update({ error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }).eq('id', row.id)
    }
  }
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
  out.followups = await runFollowups(db, deadline)
  await runDigests(db).catch((e) => console.error('digest', e))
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
