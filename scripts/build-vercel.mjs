// Copies the pre-rendered website (dist-site, from `npm run build:site`) into deploy/vercel, which is the
// Root Directory of the Vercel project. Vercel serves that folder as-is (no build step on Vercel), because
// pre-rendering needs a headless browser that Vercel's build machines don't have.
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs'

const src = 'dist-site'
const out = 'deploy/vercel'
if (!existsSync(`${src}/index.html`) || !existsSync(`${src}/services.html`)) {
  console.error('dist-site is missing or not pre-rendered. Run `npm run build:site` first.')
  process.exit(1)
}

rmSync(out, { recursive: true, force: true })
cpSync(src, out, { recursive: true })
rmSync(`${out}/_redirects`, { force: true }) // Cloudflare-only file; vercel.json below does the same job

const config = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  cleanUrls: true, // /services serves services.html
  trailingSlash: false,
  redirects: [
    // convowins.live → www.convowins.live (the address registered with the payment gateways)
    { source: '/:path*', has: [{ type: 'host', value: 'convowins.live' }], destination: 'https://www.convowins.live/:path*', permanent: true },
  ],
  rewrites: [
    // App pages load the plain shell; public pages are pre-built HTML files.
    { source: '/app', destination: '/shell.html' },
    { source: '/app/:path*', destination: '/shell.html' },
    { source: '/forgot-password', destination: '/shell.html' },
    // Anything else that isn't a file: let the app show its not-found page.
    { source: '/:path*', destination: '/shell.html' },
  ],
  headers: [
    { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
}
writeFileSync(`${out}/vercel.json`, JSON.stringify(config, null, 2) + '\n')
console.log(`Wrote ${out} for Vercel.`)
