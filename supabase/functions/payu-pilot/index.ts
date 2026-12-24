import { admin, callerOrg, sha256Hex } from '../_shared/meta.ts'
import { createHosted, type Merchant, verifyPayment } from '../_shared/payuGateway.ts'
import { capture, payer } from './checks.ts'

const site = 'https://www.convowins.live'
const table = 'payu_owner_pilot'
// SHA-256 of the authenticated wins owner UUID and workspace UUID.
const owner = 'ac9a4f9843ac16fb8f0298ccd045589a52bf5bb997f61826acaeffb9ea8e7452'
const headers = {
  'Access-Control-Allow-Origin': site,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}
const send = (body: object, status = 200) => Response.json(body, { status, headers })

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  // A redirect is never evidence of a payment. Only the owner can trigger verification.
  if (new URL(req.url).pathname.endsWith('/return')) {
    return new Response(null, { status: 303, headers: {
      Location: site + '/app/payu-pilot', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    } })
  }
  if (req.method !== 'POST') return send({ error: 'POST required' }, 405)
  try {
    const who = await callerOrg(req)
    if (!who) return send({ error: 'Please sign in.' }, 401)
    if (who.role !== 'owner' || await sha256Hex(who.userId + ':' + who.orgId) !== owner) {
      return send({ error: 'Only the invited workspace owner can access this checkout.' }, 403)
    }
    const input = await req.json().catch(() => null)
    if (!input || !['status', 'start'].includes(input.action)) return send({ error: 'Unknown action.' }, 400)
    const merchant: Merchant = {
      env: 'live', key: Deno.env.get('PAYU_PILOT_KEY') || '', salt: Deno.env.get('PAYU_PILOT_SALT') || '',
    }
    if (!merchant.key || !merchant.salt) return send({ error: 'Live checkout is unavailable.' }, 503)
    const db = admin()
    const hash = await sha256Hex(merchant.key)
    const { data: row } = await db.from(table).select('*').eq('singleton', true).maybeSingle().throwOnError()
    if (row) {
      if (row.merchant_hash !== hash) return send({ error: 'Merchant changed. Contact support.' }, 409)
      if (row.payment) return send({ status: 'paid', txn: row.txn, payment: row.payment })
      if (input.action !== 'status') return send({ error: 'Checkout already started. Check its status.' }, 409)
      const result = await verifyPayment(merchant, row.txn)
      const payment = capture(result, row.txn)
      if (payment) {
        await db.from(table).update({ payment, checkout_url: null }).eq('txn', row.txn).throwOnError()
        return send({ status: 'paid', txn: row.txn, payment })
      }
      const failed = result?.status === 'failure'
      const resume = !failed && result?.status !== 'success' &&
        Date.now() - Date.parse(row.started_at) < 15 * 60_000
      return send({ status: failed ? 'failed' : 'pending', txn: row.txn, url: resume ? row.checkout_url : null })
    }
    if (Deno.env.get('PAYU_PILOT_PAUSED') === 'true') return send({ error: 'Checkout paused.' }, 503)
    if (input.action === 'status') return send({ status: 'ready', email: who.email })
    const details = payer(input)
    if (!details) return send({ error: 'Check all four billing fields.' }, 400)
    const txn = 'CW1' + crypto.randomUUID().replaceAll('-', '').slice(0, 20)
    // The singleton primary key makes concurrent clicks and retries mutually exclusive.
    const { error } = await db.from(table).insert({ txn, merchant_hash: hash })
    if (error) return send({ error: 'Could not reserve checkout. Check status before retrying.' }, 409)
    const callback = Deno.env.get('SUPABASE_URL') + '/functions/v1/payu-pilot/return'
    const url = await createHosted(merchant, txn, 1, 'ConvoWins live payment test', callback, details)
    await db.from(table).update({ checkout_url: url }).eq('txn', txn).is('payment', null).throwOnError()
    return send({ status: 'pending', txn, url })
  } catch {
    return send({ error: 'Could not confirm checkout. Check PayU status before attempting another payment.' }, 502)
  }
})
