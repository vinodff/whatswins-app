// Test-only stand-in for Supabase (REST subset, auth, storage, functions proxy) plus fake Meta, Razorpay,
// OpenAI, Gemini, Anthropic, HubSpot, IndiaMART, Google Sheets and a customer webhook receiver. Not for production.
import http from 'node:http'
import pg from 'pg'

pg.types.setTypeParser(1700, parseFloat)
pg.types.setTypeParser(20, Number)
const pool = new pg.Pool({ host: process.env.PGHOST ?? '/tmp', port: Number(process.env.PGPORT ?? 5499), user: process.env.PGUSER ?? 'postgres', database: process.env.PGDATABASE ?? 'ww', max: 10 })
const calls = [] // every fake third-party request
const storage = new Map()
const FN_PORT = 54322

const b64url = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()
const claimsOf = (req) => {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers.apikey || ''
  try { return JSON.parse(b64url(t.split('.')[1])) } catch { return { role: 'anon' } }
}
// A scripted stand-in for an OpenAI agent: picks tools from keywords in the customer's latest message.
let callN = 0
function agentStep(msgs, tools) {
  const names = tools.map((t) => t.function.name)
  const lastUserIdx = msgs.map((m) => m.role).lastIndexOf('user')
  const lastUser = String(msgs[lastUserIdx]?.content ?? '')
  const low = lastUser.toLowerCase()
  const results = {}
  for (const m of msgs.slice(lastUserIdx + 1)) {
    if (m.role === 'assistant') for (const c of m.tool_calls ?? []) results[c.id] = { name: c.function.name }
    if (m.role === 'tool') results[m.tool_call_id].result = JSON.parse(m.content)
  }
  const done = Object.values(results)
  const got = (n) => done.find((r) => r.name === n)?.result
  const call = (...list) => ({ id: 'chatcmpl-agent', choices: [{ index: 0, message: { role: 'assistant', content: null, tool_calls: list.map(([name, args]) => ({ id: 'call_' + (++callN), type: 'function', function: { name, arguments: JSON.stringify(args) } })) }, finish_reason: 'tool_calls' }] })
  const say = (text) => ({ id: 'chatcmpl-agent', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] })
  if (low.includes('cod')) return say('Yes, cash on delivery is available across Andhra Pradesh for orders up to Rs 10,000.')
  if (low.includes('kurta') && names.includes('search_catalog')) {
    const found = got('search_catalog')
    if (!found) return call(['search_catalog', { query: 'blue kurta', max_price: 0 }])
    if (!found.results.length) return say('Sorry, I could not find that. A team member can help.')
    if (!got('send_product')) return call(['send_product', { product_id: found.results[0].id, with_payment_link: low.includes('buy'), quantity: 1 }])
    return say(`Here is the ${found.results[0].name}. Anything else?`)
  }
  if (low.includes('book') && names.includes('get_slots')) {
    const date = (lastUser.match(/\d{4}-\d{2}-\d{2}/) ?? [''])[0]
    const slots = got('get_slots')
    if (!slots) return call(['get_slots', { date }])
    if (!slots.slots.length) return say('No free times that day. Another day?')
    const booked = got('book_appointment')
    if (!booked) return call(['book_appointment', { starts_at: slots.slots[0].starts_at, service: 'Consultation', notes: 'Booked on WhatsApp' }])
    return say(booked.ok ? `Your appointment is requested for ${booked.when}.` : `That did not work: ${booked.error}`)
  }
  if (low.includes('remind me')) {
    const f = got('create_followup')
    if (!f) return call(['create_followup', { in_hours: 0.25, message: 'Hi {{first_name}}, following up as promised.', note: 'Asked to be reminded' }])
    return say(f.ok ? 'Sure, I will message you later.' : 'Sorry, I could not set that reminder.')
  }
  if (low.includes('my name is')) {
    if (!got('update_contact')) return call(['update_contact', { name: lastUser.split(/my name is/i)[1].trim().split(/[ ,.]/)[0], email: 'ravi@example.com', stage: 'qualified', add_tags: ['Lead: AI'], details: { City: 'Vijayawada', Budget: 'under 2000' } }])
    return say('Thanks! Noted.')
  }
  if (low.includes('manager')) {
    if (!got('handoff_to_human')) return call(['note_for_team', { note: 'Wants to talk about a bulk discount' }], ['handoff_to_human', { reason: 'Customer asked for the manager' }])
    return say('A team member will reply shortly.')
  }
  return say('HANDOFF')
}

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body))
}
const readBody = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))) })
const qi = (s) => '"' + String(s).replace(/"/g, '""') + '"'

function col(c) {
  const m = c.match(/^(\w+)->>(\w+)$/)
  if (m) return `${qi(m[1])}->>'${m[2]}'`
  const j = c.match(/^(\w+)->(\w+)$/)
  if (j) return `${qi(j[1])}->'${j[2]}'`
  return qi(c)
}
function splitTop(s) { // split on commas not inside () or {}
  const out = []; let d = 0, cur = ''
  for (const ch of s) {
    if (ch === '(' || ch === '{') d++
    if (ch === ')' || ch === '}') d--
    if (ch === ',' && d === 0) { out.push(cur); cur = '' } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}
function cond(column, expr, params) {
  let neg = false
  if (expr.startsWith('not.')) { neg = true; expr = expr.slice(4) }
  const dot = expr.indexOf('.')
  const op = expr.slice(0, dot), val = expr.slice(dot + 1)
  const p = (v) => { params.push(v); return `$${params.length}` }
  const c = col(column)
  let sql
  switch (op) {
    case 'eq': sql = `${c} = ${p(val)}`; break
    case 'neq': sql = `${c} <> ${p(val)}`; break
    case 'gt': sql = `${c} > ${p(val)}`; break
    case 'gte': sql = `${c} >= ${p(val)}`; break
    case 'lt': sql = `${c} < ${p(val)}`; break
    case 'lte': sql = `${c} <= ${p(val)}`; break
    case 'like': sql = `${c}::text like ${p(val.replace(/\*/g, '%'))}`; break
    case 'ilike': sql = `${c}::text ilike ${p(val.replace(/\*/g, '%'))}`; break
    case 'is': sql = `${c} is ${val === 'null' ? 'null' : val === 'true' ? 'true' : 'false'}`; break
    case 'in': { const items = splitTop(val.slice(1, -1)).map((x) => x.replace(/^"|"$/g, '')); sql = `${c}::text = any(${p(items)}::text[])`; break }
    case 'cs': sql = `${c} @> ${p(val)}`; break
    case 'cd': sql = `${c} <@ ${p(val)}`; break
    case 'ov': sql = `${c} && ${p(val)}`; break
    default: throw new Error('unsupported op ' + op)
  }
  return neg ? `not (${sql})` : sql
}
function logic(kind, inner, params) { // or=(a.eq.1,and(b.eq.2,c.lte.3))
  const parts = splitTop(inner).map((t) => {
    const m = t.match(/^(and|or)\((.*)\)$/)
    if (m) return `(${logic(m[1], m[2], params)})`
    const i = t.indexOf('.')
    return cond(t.slice(0, i), t.slice(i + 1), params)
  })
  return parts.join(kind === 'or' ? ' or ' : ' and ')
}
function where(url, params) {
  const out = []
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue
    if (k === 'or' || k === 'and') out.push(`(${logic(k, v.slice(1, -1), params)})`)
    else out.push(cond(k, v, params))
  }
  return out.length ? ' where ' + out.join(' and ') : ''
}
function selectCols(url) {
  const s = url.searchParams.get('select') || '*'
  if (s.includes('(')) throw new Error('embedded selects are not supported by the test server: ' + s)
  return s === '*' ? '*' : s.split(',').map((x) => col(x.trim())).join(', ')
}
function order(url) {
  const o = url.searchParams.get('order')
  if (!o) return ''
  return ' order by ' + o.split(',').map((x) => { const [c, dir, nulls] = x.split('.'); return `${col(c)} ${dir === 'desc' ? 'desc' : 'asc'}${nulls ? ` ${nulls.replace('nulls', 'nulls ')}` : ''}` }).join(', ')
}

async function asRole(req, fn) {
  const claims = claimsOf(req)
  const role = ['service_role', 'authenticated', 'anon'].includes(claims.role) ? claims.role : 'anon'
  const client = await pool.connect()
  try {
    await client.query('begin')
    await client.query(`set local role ${role}`)
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
    const r = await fn(client)
    await client.query('commit')
    return r
  } catch (e) { await client.query('rollback').catch(() => {}); throw e } finally { client.release() }
}

async function rest(req, res, url, body) {
  const rel = url.pathname.replace('/rest/v1/', '')
  const prefer = req.headers.prefer || ''
  const wantsObject = (req.headers.accept || '').includes('vnd.pgrst.object')
  const finish = (rows, count) => {
    const headers = {}
    if (count != null) headers['content-range'] = `${rows.length ? `0-${rows.length - 1}` : '*'}/${count}`
    if (req.method === 'HEAD') return send(res, 200, undefined, headers)
    if (wantsObject) {
      if (rows.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows`, hint: null })
      return send(res, 200, rows[0], headers)
    }
    if (req.method !== 'GET' && !prefer.includes('return=representation')) return send(res, 201, undefined, headers)
    return send(res, 200, rows, headers)
  }
  try {
    if (rel.startsWith('rpc/')) {
      const fn = rel.slice(4)
      const args = body.length ? JSON.parse(body) : {}
      const out = await asRole(req, async (c) => {
        const info = await c.query(`select p.prorettype::regtype::text rt, (select typtype from pg_type where oid = p.prorettype) tt from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1 limit 1`, [fn])
        if (!info.rows.length) throw Object.assign(new Error(`function ${fn} not found`), { code: 'PGRST202' })
        const keys = Object.keys(args)
        const params = keys.map((k) => { const v = args[k]; return v !== null && typeof v === 'object' ? JSON.stringify(v) : v })
        const call = `public.${qi(fn)}(${keys.map((k, i) => `${qi(k)} => $${i + 1}`).join(', ')})`
        if (info.rows[0].rt === 'void') { await c.query(`select ${call}`, params); return null }
        const r = await c.query(`select to_jsonb(${call}) as r`, params)
        return r.rows[0].r
      })
      return send(res, 200, JSON.stringify(out ?? null))
    }
    const table = `public.${qi(rel)}`
    const params = []
    if (req.method === 'GET' || req.method === 'HEAD') {
      const lim = url.searchParams.get('limit'), off = url.searchParams.get('offset')
      const w = where(url, params)
      const rows = await asRole(req, async (c) => (await c.query(`select ${selectCols(url)} from ${table}${w}${order(url)}${lim ? ` limit ${Number(lim)}` : ''}${off ? ` offset ${Number(off)}` : ''}`, params)).rows)
      let count = null
      if (prefer.includes('count=exact')) count = await asRole(req, async (c) => Number((await c.query(`select count(*) n from ${table}${where(url, [])}`.replace(/\$\d+/g, (m) => m), params)).rows[0].n))
      return finish(rows, count)
    }
    if (req.method === 'POST') {
      const data = JSON.parse(body.toString() || '[]')
      const arr = Array.isArray(data) ? data : [data]
      if (!arr.length) return finish([], null)
      const cols = [...new Set(arr.flatMap((r) => Object.keys(r)))]
      const jsonArr = arr.map((r) => Object.fromEntries(cols.filter((k) => k in r).map((k) => [k, r[k]])))
      params.push(JSON.stringify(jsonArr))
      let sql = `insert into ${table} (${cols.map(qi).join(', ')}) select ${cols.map(qi).join(', ')} from json_populate_recordset(null::${table}, $1::json)`
      // fill defaults for keys missing in a row: insert row by row when shapes differ
      const uniform = arr.every((r) => cols.every((k) => k in r))
      const conflict = url.searchParams.get('on_conflict')
      const merge = prefer.includes('resolution=merge-duplicates'), ignore = prefer.includes('resolution=ignore-duplicates')
      const tail = (merge || ignore) ? ` on conflict (${(conflict || 'id').split(',').map(qi).join(', ')}) do ${ignore ? 'nothing' : `update set ${cols.map((k) => `${qi(k)} = excluded.${qi(k)}`).join(', ')}`}` : ''
      const rows = await asRole(req, async (c) => {
        const ret = prefer.includes('return=representation') || wantsObject ? ' returning ' + selectCols(url) : ''
        if (uniform) return (await c.query(sql + tail + ret, params)).rows
        const out = []
        for (const r of arr) {
          const k = Object.keys(r)
          const q = `insert into ${table} (${k.map(qi).join(', ')}) select ${k.map(qi).join(', ')} from json_populate_record(null::${table}, $1::json)${(merge || ignore) ? ` on conflict (${(conflict || 'id').split(',').map(qi).join(', ')}) do ${ignore ? 'nothing' : `update set ${k.map((x) => `${qi(x)} = excluded.${qi(x)}`).join(', ')}`}` : ''}${ret}`
          out.push(...(await c.query(q, [JSON.stringify(r)])).rows)
        }
        return out
      })
      return finish(rows, null)
    }
    if (req.method === 'PATCH') {
      const data = JSON.parse(body.toString() || '{}')
      const cols = Object.keys(data)
      params.push(JSON.stringify(data))
      const sets = cols.map((k) => `${qi(k)} = (json_populate_record(null::${table}, $1::json)).${qi(k)}`).join(', ')
      const rows = await asRole(req, async (c) => (await c.query(`update ${table} set ${sets}${where(url, params)} returning ${selectCols(url)}`, params)).rows)
      return finish(rows, null)
    }
    if (req.method === 'DELETE') {
      const rows = await asRole(req, async (c) => (await c.query(`delete from ${table}${where(url, params)} returning *`, params)).rows)
      return finish(rows, null)
    }
    send(res, 405, { message: 'method' })
  } catch (e) {
    const status = e.code === '23505' ? 409 : e.code === '42501' ? 403 : e.code === 'PGRST202' ? 404 : 400
    send(res, status, { code: e.code ?? 'ERR', message: e.message, details: e.detail ?? null, hint: null })
  }
}

// ---------------- fake third parties ----------------
let wamid = 1000
const registeredPhones = new Set()
function fakeGraph(req, res, url, body) {
  const path = url.pathname.replace(/^\/graph\/v[\d.]+/, '')
  const ctype = req.headers['content-type'] || ''
  let parsed = null
  try { parsed = ctype.includes('json') ? JSON.parse(body.toString() || '{}') : null } catch { /* ignore */ }
  calls.push({ svc: 'meta', method: req.method, path, query: Object.fromEntries(url.searchParams), body: parsed ?? (ctype.includes('multipart') ? '[multipart]' : body.toString()), auth: req.headers.authorization })
  if (req.method === 'GET' && path.startsWith('/media-bytes/')) { res.writeHead(200, { 'content-type': 'image/jpeg' }); return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])) }
  if (path === '/oauth/access_token') return send(res, 200, { access_token: 'BUSINESS_TOKEN_' + url.searchParams.get('code') })
  if (req.method === 'GET' && path === '/PNID_CHECK') {
    if (url.searchParams.get('fields') === 'health_status') {
      return send(res, 200, { health_status: { can_send_message: 'BLOCKED', entities: [{ can_send_message: 'BLOCKED', errors: [{ error_code: 133010, error_description: 'Account not registered', possible_solution: 'Check setup. https://example.test/?access_token=CHECK_TOKEN' }] }] } })
    }
    return send(res, 200, { status: 'PENDING', platform_type: 'NOT_APPLICABLE', is_on_biz_app: false, code_verification_status: 'VERIFIED' })
  }
  if (path === '/WABA_CHECK/subscribed_apps' && req.method === 'GET') return send(res, 200, { data: [{ whatsapp_business_api_data: { id: '123' } }] })
  if (/\/messages$/.test(path) && req.method === 'POST') {
    if (parsed?.to === '910000000000') return send(res, 400, { error: { message: 'Recipient not on WhatsApp', code: 131026 } })
    if (parsed?.recipient) return send(res, 200, { recipient_id: parsed.recipient.id, message_id: 'ig_mid_' + (++wamid) })
    return send(res, 200, { messaging_product: 'whatsapp', contacts: [{ input: parsed?.to, wa_id: parsed?.to }], messages: [{ id: `wamid.TEST${++wamid}` }] })
  }
  if (/\/media$/.test(path) && req.method === 'POST') return send(res, 200, { id: 'MEDIA_UP_' + (++wamid) })
  if (/^\/MEDIA_IN_/.test(path)) return send(res, 200, { url: `http://localhost:54321/graph/v27.0/media-bytes${path}`, mime_type: 'image/jpeg' })
  if (/\/message_templates$/.test(path) && req.method === 'POST') { const id = 'TPL' + (++wamid); return send(res, 200, { id, status: 'PENDING', category: parsed.category }) }
  if (/\/message_templates$/.test(path)) return send(res, 200, { data: [] })
  if (/\/flows$/.test(path) && req.method === 'POST') return send(res, 200, { id: 'FLOW' + (++wamid), success: true, validation_errors: [] })
  if (/\/subscribed_apps$/.test(path)) return send(res, 200, { success: true })
  if (/\/register$/.test(path)) {
    registeredPhones.add(path.slice(0, -'/register'.length))
    return send(res, 200, { success: true })
  }
  if (path === '/WABA_MULTI/phone_numbers') return send(res, 200, { data: [{ id: 'PNID_FIRST' }, { id: 'PNID_SECOND' }] })
  if (path === '/WABA_PAGED/phone_numbers') return send(res, 200, { data: [{ id: 'PNID_FIRST' }], paging: { next: 'page2' } })
  if (/\/phone_numbers$/.test(path) && req.method === 'GET') {
    const waba = path.split('/')[1]
    const id = waba === 'WABA_LOOK' ? 'PNID_LOOKUP' : waba === 'WABA_CHANGED' ? 'PNID_PENDING'
      : waba.startsWith('WABA_PNID_') ? waba.slice(5) : waba.replace(/^WABA_/, 'PNID_')
    return send(res, 200, { data: [{ id }] })
  }
  if (path === '/PNID_UNREGISTERED/smb_app_data') return send(res, 400, { error: { code: 133010, message: 'Account not registered' } })
  if (path === '/PNID_SYNC_DECLINED/smb_app_data') return send(res, 400, { error: { code: 2593109, message: 'Contact sharing declined' } })
  if (/\/smb_app_data$/.test(path) && req.method === 'POST') return send(res, 200, { messaging_product: 'whatsapp', request_id: 'REQ_' + parsed?.sync_type })
  if (/\/events$/.test(path)) return send(res, 200, { events_received: 1 })
  if (req.method === 'GET') {
    const cloudOnly = ['/PNID_NEW', '/PNID_KEEP_APP', '/PNID_WITH_PIN', '/PNID_RECHECK', '/PNID_ALREADY_CLOUD'].includes(path)
    const pending = (cloudOnly && path !== '/PNID_ALREADY_CLOUD' && !registeredPhones.has(path)) || path === '/PNID_PAIRING'
      || path === '/PNID_RECHECK' || req.headers.authorization === 'Bearer BUSINESS_TOKEN_RECONNECT_PENDING'
    return send(res, 200, {
      display_phone_number: '+91 90000 22222', verified_name: 'Test Shop', quality_rating: 'GREEN', name_status: 'APPROVED', whatsapp_business_manager_messaging_limit: 'TIER_2K',
      status: pending ? 'PENDING' : 'CONNECTED', platform_type: pending ? 'NOT_APPLICABLE' : 'CLOUD_API', is_on_biz_app: !cloudOnly,
      code_verification_status: 'VERIFIED', is_pin_enabled: path === '/PNID_WITH_PIN',
    })
  }
  return send(res, 200, { success: true })
}
function fakeOther(req, res, url, body, svc) {
  let parsed = null
  try { parsed = JSON.parse(body.toString() || 'null') } catch { parsed = body.toString() }
  calls.push({ svc, method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body: parsed, headers: req.headers })
  if (svc === 'razorpay') {
    if (url.pathname.endsWith('/payment_links') && req.method === 'POST') return send(res, 200, { id: 'plink_' + (++wamid), short_url: 'https://rzp.io/i/test' + wamid, status: 'created' })
    if (url.pathname.endsWith('/orders') && req.method === 'POST') return send(res, 200, { id: 'order_' + (++wamid), amount: parsed.amount, currency: 'INR' })
    return send(res, 200, { items: [] })
  }
  if (svc === 'openai') {
    if (req.headers.authorization !== 'Bearer test') return send(res, 401, { error: { message: 'Incorrect API key provided', code: 'invalid_api_key' } })
    const msgs = parsed?.messages ?? []
    const system = String(msgs[0]?.content ?? '')
    const last = String(msgs.at(-1)?.content ?? '')
    const lastUserText = String(msgs.filter((m) => m.role === 'user').at(-1)?.content ?? '')
    if (parsed?.tools?.length && !/RATE_LIMIT|NO_CREDIT/.test(lastUserText)) {
      if (!['user', 'tool'].includes(msgs.at(-1)?.role)) return send(res, 400, { error: { message: 'Last message must be from the user or a tool' } })
      return send(res, 200, agentStep(msgs, parsed.tools))
    }
    if (msgs.at(-1)?.role !== 'user') return send(res, 400, { error: { message: 'Last message must be from the user' } })
    if (last.includes('RATE_LIMIT')) return send(res, 429, { error: { message: 'Rate limit reached for requests', code: 'rate_limit_exceeded' } })
    if (last.includes('NO_CREDIT')) return send(res, 429, { error: { message: 'You exceeded your current quota, please check your plan and billing details.', code: 'insufficient_quota' } })
    let text
    if (system.includes('health check')) text = 'OK'
    else if (system.includes('You draft WhatsApp replies')) text = 'Hi Meena, yes, COD is available up to Rs 10,000. Shall I share the catalogue?'
    else if (system.includes('You edit WhatsApp messages')) text = `Rewritten: ${last}`
    else if (system.includes('message templates')) text = JSON.stringify({ name: 'Diwali Sale!', body: 'Hi {{1}}, our Diwali sale is live with {{2}}', footer: '' })
    else text = last.toLowerCase().includes('cod') ? 'Yes, cash on delivery is available across Andhra Pradesh for orders up to Rs 10,000.' : 'HANDOFF'
    return send(res, 200, { id: 'chatcmpl-test', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 20 } })
  }
  if (svc === 'gemini') {
    if (req.headers['x-goog-api-key'] !== 'test') return send(res, 403, { error: { code: 403, message: 'API key not valid', status: 'PERMISSION_DENIED' } })
    const system = String(parsed?.systemInstruction?.parts?.[0]?.text ?? '')
    const last = String(parsed?.contents?.at(-1)?.parts?.[0]?.text ?? '')
    if (parsed?.contents?.at(-1)?.role !== 'user') return send(res, 400, { error: { code: 400, message: 'Please ensure that the last turn is a user turn' } })
    if (last.includes('RATE_LIMIT')) return send(res, 429, { error: { code: 429, message: 'Resource has been exhausted', status: 'RESOURCE_EXHAUSTED' } })
    let text
    if (system.includes('health check')) text = 'OK'
    else if (system.includes('You draft WhatsApp replies')) text = 'Hi Meena, yes, COD is available up to Rs 10,000. Shall I share the catalogue?'
    else if (system.includes('You edit WhatsApp messages')) text = `Rewritten: ${last}`
    else if (system.includes('message templates')) text = JSON.stringify({ name: 'Diwali Sale!', body: 'Hi {{1}}, our Diwali sale is live with {{2}}', footer: '' })
    else text = last.toLowerCase().includes('cod') ? 'Yes, cash on delivery is available across Andhra Pradesh for orders up to Rs 10,000.' : 'HANDOFF'
    return send(res, 200, { candidates: [{ content: { role: 'model', parts: [{ text: 'Thinking about the knowledge base...', thought: true }, { text }] }, finishReason: 'STOP' }] })
  }
  if (svc === 'anthropic') {
    const q = String(parsed?.messages?.at(-1)?.content ?? '').split('\n').at(-1).toLowerCase()
    const text = q.includes('cod') ? 'Yes, cash on delivery is available across Andhra Pradesh for orders up to Rs 10,000.' : 'HANDOFF'
    return send(res, 200, { content: [{ type: 'text', text }] })
  }
  if (svc === 'hubspot') return send(res, 200, url.pathname.endsWith('/search') ? { results: [] } : { id: 'hs1' })
  if (svc === 'indiamart') return send(res, 200, { CODE: 200, STATUS: 'SUCCESS', RESPONSE: [{ UNIQUE_QUERY_ID: '9001', SENDER_NAME: 'Ramesh Traders', SENDER_MOBILE: '+91-9000099001', QUERY_PRODUCT_NAME: 'Cotton sarees', SENDER_CITY: 'Rajahmundry' }] })
  if (svc === 'sheet') { res.writeHead(200, { 'content-type': 'text/csv' }); return res.end('Name,Phone,City\nAsha,9000088001,Guntur\n"Bala, K",+91 90000 88002,Vijayawada\n') }
  return send(res, 200, { ok: true })
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:54321')
  const body = await readBody(req)
  try {
    if (url.pathname === '/__calls') return send(res, 200, calls)
    if (url.pathname === '/__reset') { calls.length = 0; return send(res, 200, {}) }
    if (url.pathname.startsWith('/rest/v1/')) return rest(req, res, url, body)
    if (url.pathname === '/auth/v1/user') {
      const c = claimsOf(req)
      const r = await pool.query('select id, email, raw_user_meta_data from auth.users where id = $1', [c.sub ?? '00000000-0000-0000-0000-000000000000'])
      if (!r.rows.length) return send(res, 401, { message: 'invalid token' })
      return send(res, 200, { id: r.rows[0].id, email: r.rows[0].email, user_metadata: r.rows[0].raw_user_meta_data, aud: 'authenticated', role: 'authenticated' })
    }
    if (url.pathname === '/auth/v1/invite') {
      const b = JSON.parse(body.toString())
      const r = await pool.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id, email', [b.email, b.data ?? {}])
      calls.push({ svc: 'auth', path: '/invite', body: b })
      return send(res, 200, { id: r.rows[0].id, email: r.rows[0].email })
    }
    const st = url.pathname.match(/^\/storage\/v1\/object\/(?:authenticated\/|public\/)?([^/]+)\/(.+)$/)
    if (st) {
      const key = `${st[1]}/${decodeURIComponent(st[2])}`
      if (req.method === 'GET') { const f = storage.get(key); if (!f) return send(res, 404, { message: 'not found' }); res.writeHead(200, { 'content-type': f.type }); return res.end(f.data) }
      storage.set(key, { data: body, type: req.headers['content-type'] || 'application/octet-stream' })
      return send(res, 200, { Key: key })
    }
    if (url.pathname === '/__storage') return send(res, 200, [...storage.keys()])
    if (url.pathname.startsWith('/functions/v1/')) {
      const fwd = http.request({ host: 'localhost', port: FN_PORT, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
      fwd.on('error', (e) => send(res, 502, { error: String(e) }))
      return fwd.end(body)
    }
    if (url.pathname.startsWith('/graph/')) return fakeGraph(req, res, url, body)
    for (const svc of ['razorpay', 'openai', 'gemini', 'anthropic', 'hubspot', 'indiamart', 'sheet', 'hook', 'script', 'capi']) {
      if (url.pathname.startsWith(`/${svc}/`) || url.pathname === `/${svc}`) return fakeOther(req, res, url, body, svc)
    }
    send(res, 404, { message: 'no route ' + url.pathname })
  } catch (e) { send(res, 500, { message: String(e) }) }
}).listen(54321, () => console.log('fake cloud on 54321'))
