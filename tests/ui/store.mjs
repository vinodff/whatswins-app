// Run with node tests/ui/store.mjs after the same Playwright setup as smoke.mjs.
// This exercises the production data path without real accounts, providers or Realtime events.
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const { chromium } = await import(process.env.PLAYWRIGHT_PATH ?? 'playwright')
const api = 'http://127.0.0.1:44799'
const server = await createServer({
  envDir: false,
  cacheDir: 'node_modules/.vite-store-test',
  server: { host: '127.0.0.1', port: 44790, hmr: false },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(api),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': '"local-fixture"',
    'import.meta.env.VITE_META_APP_ID': '"local-app"',
    'import.meta.env.VITE_META_CONFIG_ID': '"local-config"',
    'import.meta.env.VITE_WHATSAPP_OPEN': '"true"',
  },
})
const browser = await chromium.launch()
try {
  await server.listen()
  const base = server.resolvedUrls.local[0]
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const org = { id: 'store-test', plan: 'trial', trial_ends_at: new Date(Date.now() + 86400000).toISOString(), name: 'Test shop', settings: {} }
  const user = { id: 'test-owner', email: 'owner@example.test', user_metadata: {} }
  const account = { id: 'number', org_id: org.id, display_name: 'Test account', phone: '+1 555 0100', status: 'connected', quality: 'green', created_at: '2026-01-01' }
  const replies = []
  let membershipFailure = false
  let organizationCreates = 0
  let resetUpdates = 0
  let analyticsFailure = false
  const hook = { id: 'test-hook', url: 'https://example.test/events', active: true, events: ['message'] }
  const chats = ['first', 'second'].map((id) => ({
    id, contact_id: id, status: 'open', channel: 'whatsapp', labels: [], unread_count: 0,
    assignee_id: id === 'first' ? 'member-one' : null, window_expires_at: new Date(Date.now() + 60000).toISOString(),
    last_message: 'Preview ' + id, last_message_at: new Date().toISOString(),
  }))
  const secondChat = Promise.withResolvers()
  let connected = false
  let failRead = false
  let gate = Promise.withResolvers()
  // Simulate the SDK sending its code before the account details arrive.
  const sdk = `window.FB = { init() {}, login(callback) {
    callback({ authResponse: { code: 'local-code' } })
    setTimeout(() => window.dispatchEvent(new MessageEvent('message', {
      origin: 'https://www.facebook.com',
      data: { type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', data: { waba_id: '111', phone_number_id: '222' } },
    })), 10)
  } }; window.fbAsyncInit()`

  await page.routeWebSocket('**/*', () => {})
  await page.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.href.startsWith(base)) return route.continue()
    if (url.href === 'https://connect.facebook.net/en_US/sdk.js') {
      return route.fulfill({ contentType: 'application/javascript', body: sdk, headers: { 'access-control-allow-origin': '*' } })
    }
    if (url.origin !== api) return route.abort()
    const respond = (json, status = 200) => route.fulfill({ json, status, headers: { 'access-control-allow-origin': '*' } })
    const method = request.method()
    switch (url.pathname) {
      case '/auth/v1/token':
        return respond({ access_token: 'fixture', refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, user })
      case '/auth/v1/recover':
      case '/auth/v1/logout': return respond({})
      case '/auth/v1/user':
        if (method === 'PUT') resetUpdates++
        return respond(user)
      case '/rest/v1/org_members': return membershipFailure ? respond({ message: 'Unavailable' }, 403) : respond([{ organizations: org }])
      case '/rest/v1/rpc/create_organization': organizationCreates++; return respond(org)
      case '/rest/v1/team_members': return respond([{ id: 'member-one', user_id: user.id, role: 'owner', name: 'Owner', status: 'active' }])
      case '/rest/v1/rpc/plan_usage': return respond({ active: true, limits: { ai_replies: 100, flows: 5, integrations: 5 }, ai_replies: 0, flows: 0, integrations: 0, seats: 1, seat_limit: 10 })
      case '/rest/v1/rpc/analytics_summary': {
        if (analyticsFailure) return respond({ message: 'Unavailable' }, 403)
        const period = request.postDataJSON().p_days
        return respond({ messages_by_day: [], fees: {}, revenue: period * 10, resolved: period, open: 2, broadcast: { sent: period, replied: 1 }, team: [], revenue_by_week: [] })
      }
      case '/rest/v1/conversations': return respond(chats)
      case '/rest/v1/messages': {
        const chat = url.searchParams.get('conversation_id')?.slice(3)
        if (chat === 'second') await secondChat.promise
        return respond([{ id: chat, conversation_id: chat, type: 'text', direction: 'out', body: 'Message for ' + chat, created_at: new Date().toISOString(),
          status: 'failed', meta: { errors: [{ code: 131031, title: 'Business Account locked' }] } }])
      }
      case '/rest/v1/webhook_endpoints':
        if (method === 'PATCH') {
          hook.active = request.postDataJSON().active
          return respond({ id: hook.id })
        }
        return respond([hook])
      case '/rest/v1/wa_accounts':
        await gate.promise
        if (url.searchParams.get('org_id') !== 'eq.' + org.id) return respond({ message: 'Missing workspace filter' }, 400)
        if (failRead) return respond({ message: 'Test read failure' }, 403)
        return respond(connected ? [{ ...account, id: 'inactive', status: 'disconnected', phone: 'Inactive' }, account] : [])
      case '/functions/v1/whatswins/wa-health':
        assert.equal(request.postDataJSON().account_id, account.id)
        return respond({ status: 'CONNECTED', platform: 'CLOUD_API', phoneApp: true, messaging: 'LIMITED', codes: [141010], issues: [{ code: 141010, severity: 'LIMITED', description: 'Verification pending', suggestion: 'Check business settings.' }], subscribed: true })
      case '/functions/v1/whatswins/wa-onboard': {
        const signup = request.postDataJSON()
        assert.equal(signup.signup_event, 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING')
        assert.equal(signup.coexistence, true)
        assert.equal(signup.new_number, false)
        assert.ok(!('registration_pin' in signup))
        const { code, waba_id, phone_number_id } = request.postDataJSON()
        if (code !== 'local-code' || waba_id !== '111' || phone_number_id !== '222') return respond({ error: 'Incomplete signup' }, 400)
        connected = true
        return respond({ connected, phone: account.phone })
      }
      case '/rest/v1/quick_replies':
        if (method === 'POST') {
          replies.push(request.postDataJSON())
          return respond(replies[0], 201)
        }
        if (method === 'DELETE') return respond(replies.pop())
        return respond(replies)
      default: return respond([])
    }
  })

  const byRole = (role, name) => page.getByRole(role, { name, exact: true })
  const noPrompt = async () => {
    assert.equal(await page.locator('a[href="/app/onboarding"]').count(), 0)
    assert.equal(await byRole('heading', 'No number connected').count(), 0)
    assert.equal(await byRole('button', 'Continue with Facebook').count(), 0)
  }
  await page.goto(base + 'login')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill('fixture')
  await byRole('button', 'Log in').click()
  await page.getByText('Checking WhatsApp…', { exact: true }).waitFor()
  await noPrompt()
  gate.resolve()
  await byRole('link', 'Connect now').click()
  gate = Promise.withResolvers()
  await byRole('button', 'Continue with Facebook').click()
  await page.waitForURL(base + 'app')
  await page.getByText('Checking WhatsApp…', { exact: true }).waitFor()
  await noPrompt()
  gate.resolve()
  await byRole('link', 'WhatsApp connected').waitFor()
  await page.locator('aside').getByText(account.phone, { exact: true }).waitFor()
  await noPrompt()
  console.log('✓ Signup refreshes the existing layout without Realtime or a false setup prompt')

  gate = Promise.withResolvers()
  await page.goto(base + 'app/onboarding')
  await page.getByText('Checking WhatsApp connection…', { exact: true }).waitFor()
  await noPrompt()
  gate.resolve()
  await page.waitForURL(base + 'app/settings')
  await page.getByText('connected', { exact: true }).waitFor()
  await noPrompt()
  failRead = true
  await page.reload()
  await page.getByText('Could not check your WhatsApp connection.', { exact: true }).waitFor()
  await noPrompt()
  failRead = false
  await byRole('button', 'Try again').click()
  await page.getByText('connected', { exact: true }).waitFor()
  await noPrompt()
  console.log('✓ Reload, stale signup links, failed reads and retries preserve the correct account state')

  await byRole('button', 'Check connection with Meta').click()
  await page.getByText(/Meta status: CONNECTED.*Messaging: LIMITED.*Webhook subscription: Active/).waitFor()
  await page.getByText(/Verification pending.*Check business settings/).waitFor()
  await noPrompt()
  console.log('✓ Number health shows the response from Meta and preserves active setup')

  await byRole('link', 'Add another number').click()
  await byRole('heading', 'Add another WhatsApp number').waitFor()
  await byRole('link', 'Back to your numbers').click()
  await byRole('link', 'Choose a plan').click()
  await page.getByRole('tab', { name: 'Plan and billing', selected: true }).waitFor()
  await page.keyboard.press('Control+k')
  await byRole('combobox', 'Search pages and actions').fill('WhatsApp')
  await byRole('option', 'Manage WhatsApp numbers').click()
  await page.getByRole('tab', { name: 'WhatsApp number', selected: true }).waitFor()
  console.log('✓ Extra numbers require an explicit choice and settings shortcuts open the right tabs')

  await byRole('tab', 'Saved replies').click()
  await page.getByPlaceholder('/shortcut').fill('fixture')
  await page.getByPlaceholder('Reply text').fill('Saved locally')
  await byRole('button', 'Add').click()
  await page.getByText('Saved locally', { exact: true }).waitFor()
  assert.equal(replies[0].org_id, org.id)
  await byRole('button', 'Delete /fixture').click()
  await page.getByText('Saved locally', { exact: true }).waitFor({ state: 'hidden' })
  assert.equal(replies.length, 0)
  await byRole('link', 'API and webhooks').click()
  await byRole('switch', 'Endpoint active').click()
  await page.getByRole('switch', { name: 'Endpoint active', checked: false }).waitFor()
  assert.equal(hook.active, false)
  console.log('✓ Saved reply inserts/deletes and webhook updates refresh without Realtime')

  await byRole('link', 'Inbox').click()
  await byRole('button', 'Mine').click()
  await page.getByText('Preview first', { exact: true }).waitFor()
  assert.equal(await page.getByText('Preview second', { exact: true }).count(), 0)
  await byRole('button', 'All').click()
  await page.getByText('Preview first', { exact: true }).click()
  await page.getByText('Message for first').waitFor()
  await page.getByText(/Business Account locked .*131031/).waitFor()
  const composer = page.getByPlaceholder('Type a reply, or / for saved replies')
  await composer.fill('Draft for the first chat')
  await page.getByText('Preview second', { exact: true }).click()
  await page.waitForURL(base + 'app/inbox/second')
  await page.getByText('Message for first').waitFor({ state: 'hidden' })
  secondChat.resolve()
  await page.getByText('Message for second').waitFor()
  assert.equal(await composer.inputValue(), '')
  console.log('✓ Mine matches the team member, failed messages show the reason and drafts stay in their chat')

  await byRole('link', 'Analytics').click()
  await page.getByText('₹300', { exact: true }).waitFor()
  await byRole('tab', '7 days').click()
  await page.getByText('₹70', { exact: true }).waitFor()
  analyticsFailure = true
  await byRole('tab', '90 days').click()
  await page.getByText(/Analytics are unavailable/).waitFor()
  assert.equal(await byRole('button', 'Export CSV').isDisabled(), true)
  assert.equal(await page.locator('circle[cy="NaN"]').count(), 0)
  console.log('✓ Analytics use the selected time range and never export fallback figures on error')

  membershipFailure = true
  await page.reload()
  await byRole('heading', 'Could not load your workspace').waitFor()
  assert.equal(organizationCreates, 0)
  membershipFailure = false
  await byRole('button', 'Try again').click()
  await byRole('heading', 'Analytics').waitFor()
  await byRole('button', 'Log out').click()
  await page.waitForURL(base + 'login')
  await byRole('link', 'Forgot password?').click()
  await page.waitForURL(base + 'forgot-password')
  const resetForm = page.locator('form').filter({ has: byRole('button', 'Send reset link') })
  const email = resetForm.getByLabel('Email', { exact: true })
  await email.fill(user.email)
  assert.equal(await email.inputValue(), user.email)
  await byRole('button', 'Send reset link').click()
  await page.getByText(/If an account exists/).waitFor()
  await page.goto(base + 'login?code=local-recovery-code')
  await page.getByLabel('New password', { exact: true }).fill('test-password')
  await page.getByLabel('Confirm password').fill('test-mismatch')
  await byRole('button', 'Update password').click()
  await page.getByText('Passwords do not match.').waitFor()
  assert.equal(resetUpdates, 0)
  await page.getByLabel('Confirm password').fill('test-password')
  await byRole('button', 'Update password').click()
  await page.waitForURL(base + 'app')
  await byRole('link', 'WhatsApp connected').waitFor()
  assert.equal(resetUpdates, 1)
  assert.equal(organizationCreates, 0)
  assert.deepEqual(errors, [])
  console.log('✓ A failed lookup does not create an organization and email recovery allows a new password')
} finally {
  await browser.close()
  await server.close()
}
