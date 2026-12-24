import { embeddedSignup, pairingBlocked, phonePairingId, signupOptions } from '../../src/lib/embeddedSignup.ts'

Deno.test('ConvoWins pairing ID stays scoped to its Meta app and can be overridden', () => {
  if (phonePairingId('2491257631403796') !== '1210274011436739' || phonePairingId('another-app') ||
      phonePairingId('2491257631403796', 'override') !== 'override') throw new Error('Wrong phone pairing configuration')
})

Deno.test('Phone pairing and new numbers launch separate v4 configurations', () => {
  const phone = signupOptions('coexist', 'ordinary', 'phone')
  const cloud = signupOptions('new', 'ordinary', 'phone')
  if (phone.config_id !== 'phone' || phone.extras.featureType !== 'whatsapp_business_app_onboarding') throw new Error('Wrong phone signup')
  if (cloud.config_id !== 'ordinary' || 'featureType' in cloud.extras) throw new Error('Wrong Cloud signup')
  if (signupOptions('coexist', 'ordinary', ' ').config_id !== 'ordinary') throw new Error('Missing fallback')
  for (const options of [phone, cloud]) {
    if (options.extras.version !== 'v4' || options.extras.sessionInfoVersion !== '3' || options.response_type !== 'code' || !options.override_default_response_type) throw new Error('Incorrect Meta options')
  }
})

Deno.test('Only a verified, unlinked Business app number with 141000 gets the skipped pairing guidance', () => {
  const health = { phoneApp: false, verification: 'VERIFIED', codes: [141010, 141000] }
  if (!pairingBlocked(true, health)) throw new Error('Missed verified number waiting for pairing')
  if (pairingBlocked(false, health) || pairingBlocked(true, { ...health, phoneApp: true }) ||
      pairingBlocked(true, { ...health, verification: 'PENDING' }) || pairingBlocked(true, { ...health, codes: [141010] }) ||
      pairingBlocked(true, { ...health, phoneApp: undefined })) throw new Error('Incorrect pairing diagnosis')
})

const sendDetails = (target: EventTarget, origin = 'https://www.facebook.com', waba_id = '123') => {
  const data = { type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', data: { waba_id, code: 'ignored', unexpected: 'ignored' } }
  target.dispatchEvent(new MessageEvent('message', { origin, data: JSON.stringify(data) }))
}

for (const detailsFirst of [true, false]) {
  Deno.test(`Meta signup pairs callback with account details in either order (details first: ${detailsFirst})`, async () => {
    const target = new EventTarget()
    const result = await embeddedSignup((callback) => {
      sendDetails(target, 'https://otherfacebook.com', 'bad')
      sendDetails(target, 'http://www.facebook.com', 'bad')
      if (detailsFirst) sendDetails(target)
      callback({ authResponse: { code: 'from-login' } })
      if (!detailsFirst) sendDetails(target)
    }, target, new AbortController().signal)
    if (result.waba_id !== '123' || result.code !== 'from-login' || 'unexpected' in result || result.signup_event !== 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') throw new Error('Wrong signup details')
  })
}

Deno.test('Only a recognized finish event identifies ordinary Cloud signup', async () => {
  const target = new EventTarget()
  const result = await embeddedSignup((callback) => {
    callback({ authResponse: { code: 'from-login' } })
    for (const event of ['FINISH_UNKNOWN', 'FINISH']) {
      const data = { type: 'WA_EMBEDDED_SIGNUP', event, data: { waba_id: '123', phone_number_id: '456' } }
      target.dispatchEvent(new MessageEvent('message', { origin: 'https://www.facebook.com', data }))
    }
  }, target, new AbortController().signal)
  if (result.signup_event !== 'FINISH' || result.phone_number_id !== '456') throw new Error('Wrong signup mode')
})

Deno.test('Meta signup rejects a cancelled login and cleans up an abandoned attempt', async () => {
  const target = new EventTarget()
  const abort = new AbortController()
  const cancelled = embeddedSignup((callback) => callback({}), target, abort.signal)
  const abandoned = embeddedSignup(() => {}, target, abort.signal)
  abort.abort()
  sendDetails(target)
  const results = await Promise.allSettled([cancelled, abandoned])
  if (results.some((result) => result.status !== 'rejected')) throw new Error('Cancelled signup should never succeed')
})
