import { capture, payer } from '../../supabase/functions/payu-pilot/checks.ts'
import { createHosted } from '../../supabase/functions/_shared/payuGateway.ts'

const details = { firstName: 'Test', email: 'owner@example.test', phone: '9000000000', address1: 'Test street' }
Deno.test('Pilot accepts only billing fields and never forwards an amount or card field', () => {
  const fields = payer({ ...details, price: 300, card: 'unexpected', callback: 'unexpected' })
  if (JSON.stringify(fields) !== JSON.stringify(details) || payer({ ...details, phone: '0' })) throw Error()
})

Deno.test('Pilot requires a matching captured INR 1 receipt from PayU', () => {
  const row = { status: 'success', unmappedStatus: 'captured', txnId: 't', amount: 1, currency: 'INR', mihpayId: '23' }
  if (capture(row, 't') !== '23' || capture(row, 'other') || capture({ ...row, unmappedStatus: 'auth' }, 't')) throw Error()
  for (const change of [{ amount: 1.01 }, { currency: 'USD' }, { originalAmount: 2 }, { mihpayId: '' }]) {
    let rejected = false
    try { capture({ ...row, ...change }, 't') } catch { rejected = true }
    if (!rejected) throw Error('Invalid receipt accepted')
  }
})

Deno.test('Hosted checkout enforces PayU destination and matching transaction if echoed', async () => {
  const original = globalThis.fetch
  try {
    for (const [url, txnId, expected] of [
      ['https://secure.payu.in/test', undefined, true],
      ['https://secure.payu.in/test', 't', true],
      ['https://secure.payu.in/test', 'other', false],
      ['https://secure.payu.in.invalid/test', 't', false],
    ] as const) {
      globalThis.fetch = async (_target, init) => {
        const body = JSON.parse(String(init?.body))
        if (body.order.paymentChargeSpecification.price !== 1 || body.currency !== 'INR') throw Error()
        return Response.json({ status: 'PENDING', txnId, result: { checkoutUrl: url } })
      }
      const got = await createHosted({ env: 'live', key: 'fixture', salt: 'fixture' }, 't', 1, 'test',
        'https://example.test/return', details).catch(() => null)
      if (got !== (expected ? url : null)) throw Error('Unexpected hosted URL')
    }
  } finally {
    globalThis.fetch = original
  }
})
