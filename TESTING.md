# Testing ConvoWins

ConvoWins handles customers' messages and money, so the tests focus on the paths where a bug costs a sale, leaks data or spams someone.

```
            /  Browser  \        111 checks · every page on desktop and phone, accessibility, key flows
           /  End-to-end  \      155 checks · real Postgres + every server route + fake Meta, OpenAI, Razorpay, Shopify…
          /      Unit       \    16 tests · booking slots, time zones, phone numbers, CSV, templates, signatures, AI helpers
```

## How to run

| Command | What it runs | Time |
|---|---|---|
| `npm run test:unit` | Pure logic (Deno) | < 1 s |
| `npm run test:e2e` | The whole backend against a fresh Postgres 16 (needs Postgres, Node 20+, Deno 2; see `tests/e2e/README.md`) | ~1 min |
| `npm run build:demo`, then `npx vite preview --outDir dist-demo --port 4174` and `npm run test:ui` | Every page in a real browser (needs `npm i -D playwright axe-core && npx playwright install chromium`) | ~1 min |
| `npm run build` and `npx oxlint` | Type-check, production build, lint | ~15 s |

GitHub Actions runs all of it on every push and pull request (`.github/workflows/ci.yml`). A separate workflow deploys the server when `supabase/functions` changes and the `SUPABASE_ACCESS_TOKEN` secret is set.

## What is covered

| Area | Test type | What the tests prove |
|---|---|---|
| Meta webhook | E2E | Signature checked; messages, media, statuses and fees stored; **a message Meta delivers twice is stored and answered once** |
| Reply engine | E2E | Order of STOP/START, forms, waiting chatbot, flow triggers, keyword, welcome, away, AI; bots stay quiet once a person takes the chat |
| Chatbots | E2E | Buttons, questions saved to the contact, conditions, actions, handover, AI step, forms |
| AI agent | E2E (scripted OpenAI) | Answers in the customer's language; searches **only this business's catalog**; sends product photo and payment link; saves name, email, stage, tags, details; checks free times and books; schedules follow-ups; leaves a note and hands over with a reason; test mode saves nothing; monthly quota enforced; OpenAI errors shown clearly |
| Bookings | Unit + E2E + browser | Slots in local time, closed days, notice, range, daylight saving; second customer gets the next free time; **database refuses double bookings, even two at once**; reminders queued on confirm, cancelled on cancel, sent with date and time |
| Follow-ups | E2E + browser | Sent inside the 24-hour window; otherwise handed to the team with the reason; **three schedulers at once send it only once**; scheduling from a chat |
| Auto follow-ups and drips | E2E + browser | Every trigger kind; delays; repeat reminders stop when paid; multi-step sequences queue the next step; **sequence stops when the customer replies** |
| Broadcasts | E2E | Audiences (tags, all, sheet), variables, pacing, retries, counts, opt-outs |
| Payments and stores | E2E | Razorpay links and webhooks, Shopify and WooCommerce orders, carts and products, Conversions API |
| Leads and integrations | E2E | IndiaMART polling, lead URLs, HubSpot, Zoho, Google Sheets, signed outgoing webhooks with retries |
| Public API | E2E | Keys hashed, rate limit, messages, contacts, templates, campaigns, OTP send and verify, Pro-plan gate |
| Plans and billing | E2E | Trial expiry pauses sending, flow and integration caps, AI allowance, usage meters, GST |
| Security | E2E | Tenant isolation on every table including bookings, follow-ups and digests; agents cannot read secrets; only the server writes digests |
| Daily digest | E2E | Built once a day with the right numbers; delivery failure reason saved |
| Every screen | Browser | Loads with one main heading and no JavaScript errors on desktop and phone; no sideways scrolling on phones; no serious WCAG 2.1 AA problems (axe-core) |
| Key dashboard flows | Browser | Add and confirm a booking; schedule a follow-up from a chat; save a two-step sequence; turn on booking hours; send a product from a chat |

## Targets

- Every server route and every automation kind has at least one end-to-end check (met).
- Every money, messaging-limit and security rule has a check that would fail if it broke (met for the rules above).
- No serious or critical accessibility problems on any page (met: text colours were darkened to reach 4.5:1).
- CI must be green before deploying.

## Example: adding a test

A new automation kind needs three things in `tests/e2e/e2e.mjs`: create it with `auto(kind, config)`, trigger the event, call `tick()` and assert on `sentMessages()`. A new AI tool needs a keyword branch in `agentStep` in `tests/e2e/fake.mjs` so the scripted model calls it.

## Known gaps and next steps

1. **The live Meta API.** All Meta traffic is simulated from Meta's documented formats. Before launch, run the checklist in the README with a real number: sign-up, template approval, a broadcast, an inbound message, a payment.
2. **The real model.** The AI agent's tool use is tested with a scripted model. Add a small evaluation set (20 to 30 real customer questions with expected actions) and run it against OpenAI before changing prompts or models.
3. **Load.** Broadcast pacing is checked logically, not under load. Before a 100,000-contact customer, run a soak test against a staging project.
4. **Lint warnings.** 18 React warnings remain (time read during render, state set inside effects). They are not bugs today but are worth cleaning up.
