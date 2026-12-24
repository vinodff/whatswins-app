// Synthetic workspace only. Intercept every API request and replace the Facebook SDK.
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const { chromium } = await import(process.env.PLAYWRIGHT_PATH ?? 'playwright')
const api = 'http://127.0.0.1:44799'
const open = process.argv.includes('--open')
const server = await createServer({
  envDir: false,
  cacheDir: 'node_modules/.vite-signup-test',
  server: { host: '127.0.0.1', port: 44790, hmr: false },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(api),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': '"fixture"',
    'import.meta.env.VITE_META_APP_ID': '"2491257631403796"',
    'import.meta.env.VITE_META_CONFIG_ID': '"fixture-cloud"',
    'import.meta.env.VITE_WHATSAPP_OPEN': JSON.stringify(String(open)),
  },
})
const browser = await chromium.launch()
try {
  await server.listen()
  const base = server.resolvedUrls.local[0]
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let role = 'owner'
  let granted = false
  let submitted
  let grantChecks = 0
  await page.addInitScript(() => {
    localStorage.setItem('sb-127-auth-token', JSON.stringify({
      user: { id: 'user1', email: 'owner@example.test', user_metadata: {} },
      access_token: 'fixture', refresh_token: 'fixture', expires_at: Math.floor(Date.now() / 1000) + 3600,
    }))
    window.FB = { login(callback, options) {
      window.lastOptions = options
      const data = { type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { waba_id: '10', phone_number_id: '11' } }
      window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.facebook.com', data }))
      callback({ authResponse: { code: 'fixture' } })
    } }
  })
  await page.route('**/*', async route => {
    const request = route.request()
    if (request.url().startsWith(base)) return route.continue()
    const url = new URL(request.url())
    if (url.origin !== api) return route.abort()
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*' }
    if (request.method() === 'OPTIONS') return route.fulfill({ headers, body: '' })
    let json = []
    switch (url.pathname.split('/').pop()) {
      case 'org_members':
        json = url.searchParams.get('select') === 'role' ? [{ role }] : [{ organizations: { id: 'org1', name: 'Test shop', plan: 'growth' } }]
        break
      case 'feature_access':
        grantChecks++
        json = granted ? [{ whatsapp_connect: true }] : []
        break
      case 'team_members': json = [{ user_id: 'user1', role }]; break
      case 'wa_accounts': json = [{ id: 'one', display_name: 'Shop', phone: '+91 90000 00000', status: 'pending', coexistence: true }]; break
      case 'wa-onboard':
        submitted = request.postDataJSON()
        json = { connected: false, reason: 'Repeat signup' }
        break
      case 'wa-health':
        json = { status: 'PENDING', phoneApp: false, verification: 'VERIFIED', codes: [141000, 141010], subscribed: true,
          issues: [{ code: 141000, description: 'Phone not linked', suggestion: 'Repeat OTP' }] }
        break
    }
    return route.fulfill({ headers, json })
  })
  const signup = base + 'app/onboarding'
  const proceed = page.getByRole('button', { name: 'Continue with Facebook' })
  await page.goto(signup)
  if (!open) {
    await page.getByText(/To request WhatsApp connection access/).waitFor()
    assert.ok(await proceed.isDisabled())
    granted = true
    await page.reload()
  }
  await proceed.click()
  await page.getByRole('alert').filter({ hasText: 'Meta has not linked' }).waitFor()
  assert.equal(await page.evaluate(() => window.lastOptions.config_id), '1210274011436739')
  assert.equal(submitted.new_number, false)
  assert.equal('registration_pin' in submitted, false)
  await page.goto(base + 'app/settings')
  await page.getByRole('button', { name: 'Check connection with Meta' }).click()
  await page.getByText(/Phone pairing missing/).waitFor()
  await page.getByText('Technical details from Meta').click()
  assert.equal(await page.getByText(/Repeat OTP/).count(), 0)
  role = 'agent'
  await page.goto(signup)
  await page.getByText(/Ask a workspace owner/).waitFor()
  assert.equal(await proceed.count(), 0)
  assert.equal(grantChecks > 0, !open)
  assert.deepEqual(errors, [])
  console.log('Passed WhatsApp onboarding, skipped phone approval, health and role checks', open ? 'open' : 'pilot')
} finally {
  await browser.close()
  await server.close()
}
