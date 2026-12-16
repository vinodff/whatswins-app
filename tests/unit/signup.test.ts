import { embeddedSignup } from '../../src/lib/embeddedSignup.ts'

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
