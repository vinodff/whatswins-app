# Backend end-to-end tests

`./run.sh` runs 104 checks against the real migrations and Edge Functions:
chatbot flows, automations, AI replies, statuses and fees, media, agent replies, templates, broadcasts (tags, Google Sheets, scheduled),
Razorpay links and webhooks, follow-ups, Conversions API, Shopify and WooCommerce, Justdial and IndiaMART leads, outgoing webhooks,
HubSpot and Google Sheets sync, the public API and OTP, WhatsApp Forms, team invites, billing, Embedded Signup, Instagram, and row-level security.

`fake.mjs` is a test-only stand-in for Supabase's REST, auth and storage APIs plus fake Meta, Razorpay, Anthropic, HubSpot, IndiaMART and Sheets endpoints.
It is not a production server. Against a real Supabase project, deploy the functions and use the checklist in the main README instead.
