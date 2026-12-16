import { contactPhone } from '../../src/lib/contactPhone.ts'

Deno.test('manual and imported contact formats match the incoming WhatsApp contact key', () => {
  const incoming = '+919876543210'
  for (const raw of ['+91 9876543210', '+91 (98765) 43210', '91-98765-43210', ' +91\u00a098765.43210 ', incoming]) {
    if (contactPhone(raw) !== incoming) throw new Error(`Mismatched contact key for ${raw}`)
  }
})

Deno.test('contact formatting preserves supplied digits and non-phone identities', () => {
  for (const [raw, expected] of [['+1 (415) 555-0100', '+14155550100'], ['98765 43210', '+9876543210'], ['09876543210', '+09876543210'], ['ig:12345', 'ig:12345'], ['', '']]) {
    if (contactPhone(raw) !== expected) throw new Error(`Unexpected contact key for ${raw}`)
  }
})
