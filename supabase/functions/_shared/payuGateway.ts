export type Merchant = { key: string; salt: string; env: 'test' | 'live' }

export function paise(value: unknown): number {
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^\d{1,10}(\.\d{1,2})?$/.test(String(value))) {
    return 0
  }
  return Math.round(Number(value) * 100)
}

type Result = {
  status?: string
  amount?: number
  originalAmount?: number
  currency?: string
  txnId?: string
  mihpayId?: string | number
  unmappedStatus?: string
}
type GatewayResponse = { status: string | number; txnId?: string; result?: Result[] | { checkoutUrl?: string } }

// PayU v2 signs the exact serialized bytes sent over the wire, including whitespace.
async function request(merchant: Merchant, body: object, verify: boolean): Promise<GatewayResponse> {
  const test = merchant.env === 'test'
  const host = verify ? (test ? 'test' : 'info') : (test ? 'apitest' : 'api')
  const base = test && Deno.env.get('ALLOW_TEST_URLS') === '1' ? Deno.env.get('PAYU_TEST_URL') : null
  const endpoint = (base || 'https://' + host + '.payu.in') + (verify ? '/v3/transaction' : '/v2/payments')
  const data = JSON.stringify(body)
  const date = new Date().toUTCString()
  const digest = await crypto.subtle.digest(
    'SHA-512',
    new TextEncoder().encode(data + '|' + date + '|' + merchant.salt),
  )
  const signature = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  const response = await fetch(endpoint, {
    method: 'POST',
    body: data,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      'Content-Type': 'application/json',
      date,
      authorization: `hmac username="${merchant.key}", algorithm="sha512", headers="date", signature="${signature}"`,
      ...(verify ? { 'Info-Command': 'verify_payment' } : {}),
    },
  })
  if (!response.ok) throw new Error('PayU could not authenticate or process the request.')
  return await response.json()
}

export async function verifyPayment(merchant: Merchant, txnId: string) {
  const reply = await request(merchant, { txnId: [txnId] }, true)
  if (Number(reply.status) !== 1 || !Array.isArray(reply.result)) throw new Error('PayU verification unavailable.')
  return reply.result.find((row) => row.txnId === txnId)
}

export async function createHosted(
  merchant: Merchant,
  txnId: string,
  amount: number,
  productInfo: string,
  callback: string,
  billingDetails: Record<string, string>,
) {
  const reply = await request(merchant, {
    accountId: merchant.key,
    txnId,
    currency: 'INR',
    order: {
      productInfo,
      paymentChargeSpecification: { price: amount },
    },
    billingDetails,
    callBackActions: { successAction: callback, failureAction: callback, cancelAction: callback },
    additionalInfo: { txnFlow: 'nonseamless' },
  }, false)
  const link = !Array.isArray(reply.result) && reply.result?.checkoutUrl
  // Some hosted replies only include the checkout URL. Never accept a mismatched echo.
  if (reply.status !== 'PENDING' || (reply.txnId != null && reply.txnId !== txnId) || !link) {
    throw new Error('Checkout could not start.')
  }
  const url = new URL(link)
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.payu.in') || url.username || url.password) {
    throw new Error('Invalid checkout URL.')
  }
  return url.href
}
