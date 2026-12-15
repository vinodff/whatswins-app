// Pre-builds every public page into its own HTML file (pricing.html, refunds.html, …) so search engines and
// payment-gateway checks can read the text and title without running JavaScript. App pages get shell.html
// (see public/_redirects) so they never flash the home page first.
// Usage, after `vite build`: node scripts/prerender.mjs <outDir>   (PLAYWRIGHT_PATH may point at playwright/index.mjs)
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

const out = process.argv[2] || 'dist'
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || 'playwright')
const ROUTES = ['/', '/pricing', '/features', '/solutions', '/integrations', '/developers', '/about', '/contact',
  '/privacy', '/terms', '/refunds', '/delivery', '/shipping', '/services', '/demo', '/login', '/signup']
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' }

const shell = await readFile(join(out, 'index.html'), 'utf8')
await writeFile(join(out, 'shell.html'), shell)

// serve the build: real files for assets, the untouched shell for every page
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const ext = extname(path)
  if (ext && ext !== '.html') {
    try { res.writeHead(200, { 'content-type': TYPES[ext] ?? 'application/octet-stream' }); res.end(await readFile(join(out, path))); return }
    catch { res.writeHead(404); res.end(); return }
  }
  res.writeHead(200, { 'content-type': 'text/html' }); res.end(shell)
}).listen(0)
const base = `http://localhost:${server.address().port}`

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
for (const route of ROUTES) {
  await page.goto(base + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(250)
  // mark the markup as pre-built so the app skips the intro animation when it takes over
  const html = '<!doctype html>\n' + (await page.evaluate(() => {
    document.getElementById('root').setAttribute('data-prerendered', '')
    return document.documentElement.outerHTML
  }))
  const file = route === '/' ? 'index.html' : `${route.slice(1)}.html`
  await writeFile(join(out, file), html)
  console.log(`  ${route.padEnd(14)} → ${file}  “${await page.title()}”`)
}
await browser.close()
server.close()
if (errors.length) { console.error('Page errors while pre-building:\n' + errors.join('\n')); process.exit(1) }
