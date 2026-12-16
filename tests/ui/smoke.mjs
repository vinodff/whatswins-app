// Browser smoke and accessibility test of every page, in demo mode (no Supabase needed).
// Setup once: npm i -D playwright axe-core && npx playwright install chromium
// Run: npm run build:demo && npx vite preview --outDir dist-demo --port 4174 &  then  node tests/ui/smoke.mjs
// Checks each page: loads, no JavaScript errors, has one main heading, no sideways scrolling on a phone,
// no serious or critical accessibility problems (axe-core, WCAG 2.1 A and AA). Then clicks through key flows.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ?? 'playwright')
const axeSource = readFileSync(process.env.AXE_PATH ?? require.resolve('axe-core/axe.min.js'), 'utf8')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'

let pass = 0, fail = 0
const failures = []
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ✓', name) } else { fail++; failures.push(`${name} ${extra}`); console.log('  ✗', name, extra) } }

const marketing = ['/', '/pricing', '/features', '/solutions', '/integrations', '/developers', '/demo', '/about', '/contact', '/privacy', '/terms', '/refunds', '/delivery', '/shipping', '/services', '/login', '/signup']
const app = ['/app', '/app/inbox', '/app/inbox/v1', '/app/contacts', '/app/broadcasts', '/app/templates', '/app/chatbots', '/app/forms', '/app/commerce', '/app/automations', '/app/bookings', '/app/analytics', '/app/integrations', '/app/developers', '/app/settings']

const browser = await chromium.launch()

async function check(page, path, { mobile }) {
  const errors = []
  const onErr = (e) => errors.push(String(e))
  const onConsole = (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()) }
  page.on('pageerror', onErr); page.on('console', onConsole)
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const label = `${mobile ? 'phone' : 'desktop'} ${path}`
  const h1 = await page.locator('h1').count()
  ok(`${label}: loads with one main heading and no errors`, h1 === 1 && !errors.length, `h1=${h1} ${errors.join(' | ').slice(0, 300)}`)
  if (mobile) {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ok(`${label}: no sideways scrolling`, over <= 1, `${over}px too wide`)
  } else {
    // Read final contrast after the delayed hero entrance, not a frame of its opacity transition.
    await page.evaluate(async () => {
      await document.fonts.ready
      const intro = document.getAnimations().filter((a) => a.animationName === 'mk-rise')
      await Promise.allSettled(intro.map((a) => a.finished))
    })
    await page.addScriptTag({ content: axeSource })
    const res = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], resultTypes: ['violations'] })).violations
      .filter((v) => ['serious', 'critical'].includes(v.impact))
      .map((v) => `${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`))
    ok(`${label}: no serious accessibility problems`, !res.length, res.join(' | ').slice(0, 600))
  }
  page.off('pageerror', onErr); page.off('console', onConsole)
}

async function login(page) {
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' })
  const sample = page.getByRole('button', { name: 'Open sample workspace' })
  if (await sample.count()) await sample.click() // pre-launch site: no form, straight into the sample workspace
  else {
    await page.fill('input[type=email]', 'demo@shop.in')
    await page.fill('input[type=password]', 'demo1234')
    await page.getByRole('button', { name: 'Log in', exact: true }).click()
  }
  await page.waitForURL(/\/app/)
}

for (const mobile of [false, true]) {
  console.log(`\n${mobile ? 'Phone' : 'Desktop'} pages`)
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 900 } })
  const page = await ctx.newPage()
  for (const p of marketing) await check(page, p, { mobile })
  await login(page)
  for (const p of app) await check(page, p, { mobile })
  await check(page, '/app/chatbots/f1', { mobile })
  const closeGuide = page.getByRole('button', { name: 'Close the guide' })
  if (await closeGuide.isVisible()) await closeGuide.click()
  const menu = page.getByRole('button', { name: 'Edit Welcome menu' })
  if (mobile) {
    await page.getByRole('combobox', { name: 'Add a step' }).selectOption('message')
    await page.getByLabel('Step name').fill('Mobile greeting')
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByText('Flow saved').waitFor()
    await page.reload({ waitUntil: 'networkidle' })
    ok('phone builder saves a new step', await page.getByRole('button', { name: 'Edit Mobile greeting' }).isVisible())
  } else {
    await menu.press('Enter')
    await page.getByLabel('Step name').waitFor()
    ok('keyboard opens the correct chatbot step', await page.getByLabel('Step name').inputValue() === 'Welcome menu')
  }
  await ctx.close()
}

console.log('\nKey flows')
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await login(page)

  // add a booking from the Bookings page
  await page.goto(BASE + '/app/bookings', { waitUntil: 'networkidle' })
  const before = await page.locator('text=/\\d{1,2}:\\d{2} (am|pm)/').count()
  await page.getByRole('button', { name: 'New booking' }).click()
  await page.getByLabel('Customer', { exact: true }).selectOption({ index: 1 })
  const day = new Date(Date.now() + 864e5 * 5); while ([0].includes(day.getDay())) day.setDate(day.getDate() + 1)
  await page.locator('input[type=date]').fill(day.toISOString().slice(0, 10))
  await page.locator('fieldset button').first().click()
  await page.getByRole('button', { name: 'Add booking' }).click()
  await page.waitForTimeout(400)
  ok('a booking can be added and shows in the list', (await page.locator('text=/\\d{1,2}:\\d{2} (am|pm)/').count()) === before + 1)

  // confirm a requested booking
  const confirmBtns = page.getByRole('button', { name: 'Confirm', exact: true })
  const n = await confirmBtns.count()
  await confirmBtns.first().click(); await page.waitForTimeout(300)
  ok('a requested booking can be confirmed', (await page.getByRole('button', { name: 'Confirm', exact: true }).count()) === n - 1)

  // schedule a follow-up from a chat
  await page.goto(BASE + '/app/inbox/v1', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Schedule a follow-up' }).click()
  await page.locator('textarea[name=message]').fill('Hi, checking in about the saree')
  await page.getByRole('button', { name: 'Schedule follow-up' }).click()
  await page.waitForTimeout(300)
  await page.goto(BASE + '/app/bookings', { waitUntil: 'networkidle' })
  await page.getByRole('tab', { name: /Follow-ups/ }).click()
  ok('a follow-up scheduled from a chat appears in Follow-ups', await page.getByText('Hi, checking in about the saree').isVisible())

  // a drip sequence step can be added to an automation
  await page.goto(BASE + '/app/automations', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /^Tag added/ }).last().click()
  await page.locator('input[name=tag]').fill('Wedding')
  await page.locator('textarea[name=message]').fill('Congratulations, {{first_name}}!')
  await page.getByRole('button', { name: 'Add a step' }).click()
  await page.locator('fieldset textarea').last().fill('Still interested, {{first_name}}?')
  await page.getByRole('button', { name: 'Turn on automation' }).click()
  await page.waitForTimeout(300)
  ok('an automation with a second step saves as a sequence', await page.getByText('2 steps').first().isVisible())

  // booking hours can be saved and turned on
  await page.goto(BASE + '/app/bookings', { waitUntil: 'networkidle' })
  await page.getByRole('tab', { name: 'Booking hours' }).click()
  await page.getByRole('switch', { name: 'Let customers book on WhatsApp' }).click()
  await page.getByRole('button', { name: 'Save booking hours' }).click()
  await page.waitForTimeout(300)
  await page.getByRole('tab', { name: 'Bookings', exact: true }).click()
  ok('turning bookings on removes the "can\'t book yet" warning', !(await page.getByText("can't book yet").isVisible()))

  // send a product from the inbox
  await page.goto(BASE + '/app/inbox/v1', { waitUntil: 'networkidle' })
  const send = page.getByRole('button', { name: 'Send a product' })
  if (await send.isEnabled()) {
    await send.click()
    await page.getByRole('button', { name: 'Send details' }).first().click()
    await page.waitForTimeout(800)
    ok('a product card can be sent from a chat', await page.locator('b', { hasText: /Silk|Cotton/ }).last().isVisible())
  }
  ok('no JavaScript errors during the flows', !errors.length, errors.join(' | '))
  await ctx.close()
}

await browser.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) console.log('Failed:\n - ' + failures.join('\n - '))
process.exit(fail ? 1 : 0)
