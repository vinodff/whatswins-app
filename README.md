# ConvoWins

WhatsApp Business API platform for Indian businesses. It includes a marketing site with a pricing page and a Meta fee calculator, a full dashboard, and a Supabase backend that talks to Meta's WhatsApp Cloud API (Graph API v27.0).

**Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Supabase (Postgres with RLS, Auth, Realtime, Vault, Edge Functions).

## Run it now (demo mode)

```bash
npm install
npm run dev
```

With no Supabase keys, the app runs on sample data for a demo saree shop. Any email and password logs in. The data is kept in your browser, and **Reset** in the top bar restores the sample data.

## What works

Everything below is built for real Supabase tables and Meta's Cloud API (Graph API v27.0). The backend passes 148 end-to-end checks in `tests/e2e`, run against stand-ins for Meta and the other services. It has not yet run against a live Meta account (see "Before you go live").

| Area | What it does |
|---|---|
| Inbox | Live chats from WhatsApp and Instagram, queues and filters, assignment, private notes, saved replies, 24-hour window guard, templates, attachments (images, PDFs, video), WhatsApp Forms, contact panel. Incoming media is copied to Storage. |
| Chatbots | Visual builder with buttons, questions (answers saved to the contact), conditions, actions (tag, stage, field, webhook), handoff (named or least-busy teammate), AI reply and form steps. Triggers: keyword, button, ad click, new contact, any message or after hours. |
| Auto follow-ups | Welcome, away, keyword, unpaid-order reminders (repeating), abandoned carts, order status updates, new leads, Google Sheet rows, form submitted, tag added, booking reminders and booking confirmed/cancelled. Any of them can be a **drip sequence** of several messages that stops when the customer replies. |
| AI agent (OpenAI gpt-6-luna) | Answers unassigned chats in the customer's own language and **takes actions** with OpenAI tool calling: searches the catalog, sends product photos and Razorpay payment links, saves the customer's name, email, stage, tags and requirements, checks free times and books appointments, schedules follow-ups, leaves notes for the team and hands over with a reason. Agents can draft a reply, rewrite or translate from the inbox and write templates that follow Meta's rules. "Try the AI agent" runs the same actions in test mode. |
| Bookings | Booking hours (days, times, slot length, notice, services, auto-confirm), free-slot checking, no double bookings (enforced by the database), a bookings list to confirm, cancel or mark missed, reminders before confirmed bookings. |
| Follow-ups | Scheduled by the AI agent or from the inbox. Sent automatically inside WhatsApp's 24-hour window, otherwise flagged as a task for the team. |
| Daily digest | Morning summary of new contacts, waiting chats, today's bookings, follow-ups that need you, paid orders and failed messages, sent to the owner's WhatsApp. |
| Broadcasts | Tags, all opted-in contacts, a Google Sheet or a CSV; per-contact variables; scheduling; paced sending under Meta's limit; retry of failed sends; live sent, delivered, read and replied counts. STOP always opts people out. |
| Templates | Editor with Meta's rules, submit for review, approval updates by webhook, refresh from Meta. |
| Forms | Published as WhatsApp Flows (Flow JSON 7.3); answers saved per contact and to Google Sheets. |
| Catalog and orders | Products, orders, Razorpay payment links sent in chat, paid status from Razorpay's webhook, Shopify and WooCommerce orders, carts and products. |
| Integrations | Shopify, WooCommerce, Razorpay, Google Sheets (Apps Script), HubSpot, Zoho CRM, IndiaMART (polled), Justdial and TradeIndia (lead URL), Zapier and Pabbly (lead URL and API), Meta Conversions API, Instagram DMs. Secrets live in Vault. |
| API and webhooks | REST API with hashed keys and rate limits: messages, contacts, templates, campaigns and OTP send/verify. Signed outgoing webhooks with retries. |
| Team and billing | Email invites with seat limits and roles, plan checkout with Razorpay (no GST added by default; set `GST_PERCENT` after GST registration), Meta fee ledger from status webhooks, usage meters on the billing tab. |
| Plans and limits | Enforced in the database and the server: Starter 300 AI replies a month, 3 chatbot flows, 1 integration, no API or Instagram; Growth 2,000 AI replies, 3 integrations, Instagram; Pro 10,000 AI replies and everything else; Enterprise unlimited. When a trial ends or a paid plan lapses (3 days' grace), sending, broadcasts and automations pause until a plan is bought. |
| Analytics | First reply time, resolved chats, broadcast funnel, revenue by week, team table and contact sources from live data. |

## Server functions

All server code runs as one Supabase Edge Function, `whatswins`, at `https://<project-ref>.supabase.co/functions/v1/whatswins/<route>`. Each route checks who is calling. (The function kept its original name when the product was renamed to ConvoWins, so webhook URLs and the scheduler did not have to change.)

| Route | Who calls it |
|---|---|
| `wa-webhook` | Meta (WhatsApp and Instagram). Public, signature-checked. |
| `cron-tick` | pg_cron every minute, with a secret from Vault: automation jobs, outgoing webhooks and CRM sync, scheduled and long broadcasts, IndiaMART and Sheet polling. |
| `wa-send`, `wa-templates`, `campaign-run`, `forms-publish`, `payments`, `billing`, `integrations-connect`, `api-keys`, `team-invite`, `webhooks-test`, `wa-onboard` | The dashboard, as the signed-in user. |
| `razorpay-webhook`, `store-webhook`, `lead-webhook` | Razorpay, Shopify/WooCommerce and lead sources. Public, signature or token checked. |
| `ai` | The dashboard: AI agent test, reply drafts, rewrite and translate, template writer (OpenAI by default). |
| `api/v1/...` | Your customers' systems, with a `ww_live_` key. |

To redeploy after changing code: `supabase functions deploy whatswins --no-verify-jwt`.

## Connect Supabase

1. Create a project at supabase.com.
2. Run the migrations: `supabase link --project-ref <ref>`, then `supabase db push`. You can also paste the three files in `supabase/migrations/` into the SQL editor, in date order. They create the tables, security rules, triggers, the private `media` Storage bucket, the analytics function and the scheduler secret.
3. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. In Authentication, then URL Configuration, add your site URL and `<site>/app` as redirect URLs. Turn on the Google provider if you want Google sign-in.
5. Restart `npm run dev`. Signing up now creates a real organization, with you as its owner.

The migrations are tested on Postgres 16 by `tests/e2e`, including checks that one organization cannot read or change another's data.

## Connect WhatsApp (Meta Cloud API)

Meta has to approve you before customers can connect their numbers, so start this early:

1. **Verify your business** in Meta Business Settings (GST, Udyam or incorporation documents).
2. Create a **Business app** in Meta for Developers and add the **WhatsApp** product.
3. Apply as a **Tech Provider**. App Review needs advanced access to `whatsapp_business_messaging` and `whatsapp_business_management`, plus two demo videos: one sending a message, one creating a template.
4. Create a **Facebook Login for Business** configuration for Embedded Signup and copy its `config_id`.
5. Set the function secrets and deploy the function:

```bash
supabase secrets set META_APP_ID=... META_APP_SECRET=... META_VERIFY_TOKEN=<any random string> SITE_URL=https://your-site
# optional
supabase secrets set OPENAI_API_KEY=...               # AI agent, reply drafts, rewrite/translate, template writer
# Optional: OPENAI_MODEL (default gpt-6-luna), OPENAI_REASONING_EFFORT (default low).
# GEMINI_API_KEY or ANTHROPIC_API_KEY also work; AI_PROVIDER=openai|gemini|anthropic picks one when several are set.
supabase secrets set RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=... RAZORPAY_WEBHOOK_SECRET=...   # your own plan billing
supabase secrets set GST_PERCENT=18  # only after GST registration; by default no GST is added to plan prices
supabase functions deploy whatswins --no-verify-jwt
```

6. In the Meta app's WhatsApp configuration, set the callback URL to `https://<project-ref>.supabase.co/functions/v1/whatswins/wa-webhook`, use the same verify token, and subscribe to `messages`, `message_template_status_update`, `phone_number_quality_update`, `user_preferences` and (for numbers that also use the WhatsApp Business app) `smb_message_echoes`. For Instagram DMs, subscribe the Instagram `messages` field to the same URL.
7. For plan billing, add a Razorpay webhook to `https://<project-ref>.supabase.co/functions/v1/whatswins/razorpay-webhook?org=platform` with the `payment.captured` event.
8. Add `VITE_META_APP_ID` and `VITE_META_CONFIG_ID` to `.env.local`. ConvoWins uses a separate Embedded Signup configuration for WhatsApp Business app pairing. Set `VITE_META_PAIRING_CONFIG_ID` to override it. Keep `VITE_WHATSAPP_OPEN=false` for the pilot. The signup button is available to owners or admins of workspaces with `feature_access.whatsapp_connect`. The server checks workspace roles independently. See [Meta's pairing guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/).
9. Test onboarding with `node tests/ui/signup.mjs` and `node tests/ui/signup.mjs --open`. Both use simulated accounts. For a real pilot, confirm the customer controls the portfolio that owns their number. Stop if Meta skips phone approval. Never use new-number registration to recover a phone-app number.

### Turn on the scheduler

`cron-tick` does all scheduled work. The third migration turns on `pg_cron` and `pg_net` and stores a random `cron_secret` in Vault. Then run once in the SQL editor:

```sql
select cron.schedule('whatswins-tick', '* * * * *', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/whatswins/cron-tick',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$$);
```

## Tests

`tests/e2e/run.sh` creates a fresh database from the migrations and runs every route of the function. Each run makes 148 checks, using stand-ins for Meta, Razorpay, Shopify, HubSpot, IndiaMART, OpenAI and Sheets. It needs a local Postgres 16, Node and Deno. The frontend type-checks with `npm run build`.

## Before you go live

- Meta must approve you as a Tech Provider before customers can connect numbers. Until then you can test with numbers in your own Meta business.
- Check Meta's current per-message rates in `meta_rates` (India rates from October 2026 are seeded) and in `src/content.ts`.
- On the first IndiaMART sync, check its Pull API date format and response fields against your account's API documentation.
- The privacy policy and terms pages are drafts for a lawyer to review.

## Deploy the server automatically

`.github/workflows/deploy-supabase.yml` type-checks and deploys the `whatswins` function on every push to `main` that changes `supabase/functions`. Add a repository secret `SUPABASE_ACCESS_TOKEN` (Supabase dashboard > Account > Access tokens) once. Database migrations are applied separately (`supabase db push`, or the SQL editor).

## Deploy the site

The website (www.convowins.live) is hosted on **Vercel**, project `convowins`, connected to this repo with Root Directory `deploy/vercel` and no build step. Every public page is pre-rendered HTML, which needs a headless browser, so the site is built here and the result is committed:

```bash
npm run build:vercel   # build + pre-render → deploy/vercel (with vercel.json)
git add deploy/vercel && git commit -m "Update website" && git push
```

Vercel deploys automatically when `deploy/vercel` changes on `main` (pushes that don't touch it are skipped). `deploy/vercel/vercel.json` gives clean URLs (`/services` → `services.html`), loads the app shell for `/app/*` and `/forgot-password`, and redirects `convowins.live` to `www`.

DNS is at Spaceship: `www` is a CNAME to Vercel. `convowins.live` uses Spaceship's URL redirect to `www`. Email MX and TXT records are Zoho's. `build:site` uses `--mode demo`, which blanks the Supabase keys, so the site stays in pre-launch mode (sample workspace, no real sign-up). At launch, build without `--mode demo` so the `VITE_SUPABASE_*` values from `.env.local` are used.

## Where to change things

- Plans, prices, trial length and Meta rates: `src/content.ts`
- Colours and fonts: `src/index.css` (dashboard) and `src/marketing.css` (marketing site: off-white, black, lime `#B8F000`, Archivo at 62% width)
- Home page stories (the animated phone and laptop mockups): `src/components/marketing/stories.tsx`. Each story is a list of beat durations; the device parts are in `devices.tsx` and the timeline engine is in `motion.ts`. Each story has a caption per step and a bar to pause it or jump to any step; stories play only while on screen and rest on their last beat when the visitor's system asks for reduced motion.
- "Try it yourself" chat (scripted questions and the behind-the-scenes steps): `src/components/marketing/TryIt.tsx`. The everything-included grid: `src/components/marketing/Bento.tsx`.
- Sample data: `src/lib/demo-data.ts`
- Data layer (Supabase or demo): `src/lib/store.ts`
- Graph API version: `supabase/functions/_shared/meta.ts`

## Ideas for later

- Instagram comment replies, WhatsApp Calling, and translating a template into several languages in one click.
- Two-way CRM sync (changes in HubSpot or Zoho flowing back).
- Meta's 2027 account-model changes: replace `paid_messaging_account_id` with `messaging_account_id` and store WAAC IDs (the `wa_accounts` table already has the columns).

WhatsApp is a trademark of WhatsApp LLC. ConvoWins is independent and not affiliated with Meta.
