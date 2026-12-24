import { paise, type verifyPayment } from '../_shared/payuGateway.ts'

export function payer(input: Record<string, unknown>) {
  const field = (k: string) => typeof input[k] === 'string' ? input[k].trim() : ''
  const [firstName, email, phone, address1] = ['firstName', 'email', 'phone', 'address1'].map(field)
  if (!firstName || firstName.length > 60 || !/^\S+@[^\s@]+\.\S+$/.test(email) || email.length > 120 ||
    !/^[6-9]\d{9}$/.test(phone) || !address1 || address1.length > 150) return null
  return { firstName, email, phone, address1 }
}

export function capture(row: Awaited<ReturnType<typeof verifyPayment>>, txn: string) {
  if (!row || row.txnId !== txn || row.status !== 'success' || row.unmappedStatus !== 'captured') return null
  const id = String(row.mihpayId ?? '')
  if (!/^\d+$/.test(id) || (row.currency != null && row.currency !== 'INR') ||
    paise(row.amount) !== 100 || (row.originalAmount != null && paise(row.originalAmount) !== 100)) {
    throw new Error('Mismatched PayU receipt')
  }
  return id
}
