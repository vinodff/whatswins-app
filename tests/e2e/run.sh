#!/bin/bash
# End-to-end test of the ConvoWins backend: Postgres + a local stand-in for Supabase's APIs + fake Meta/Razorpay/Shopify/OpenAI.
# Needs: a local Postgres 16 you can reach as the postgres user, Node 20+, Deno 2. Uses the database named in PGDATABASE (default ww); it is dropped and recreated.
set -e
cd "$(dirname "$0")"
export PGHOST=${PGHOST:-/tmp} PGPORT=${PGPORT:-5499} PGUSER=${PGUSER:-postgres} PGDATABASE=${PGDATABASE:-ww}
[ -d node_modules/pg ] || npm install --no-save pg@8 >/dev/null
psql -d postgres -q -c "drop database if exists $PGDATABASE" -c "create database $PGDATABASE"
psql -q -v ON_ERROR_STOP=1 -f supabase-stubs.sql
for f in ../../supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -q -c "grant all on all tables in schema public to anon, authenticated, service_role; grant all on all sequences in schema public to authenticated, service_role; grant usage on schema private to service_role; grant all on all tables in schema private to service_role;"
ANON=$(node -e "import('./jwt.mjs').then(m=>console.log(m.jwt({role:'anon'})))")
SERVICE=$(node -e "import('./jwt.mjs').then(m=>console.log(m.jwt({role:'service_role'})))")
node fake.mjs > fake.log 2>&1 & FAKE=$!
SUPABASE_URL=http://localhost:54321 SUPABASE_ANON_KEY=$ANON SUPABASE_SERVICE_ROLE_KEY=$SERVICE \
META_GRAPH_URL=http://localhost:54321/graph META_APP_SECRET=appsecret META_VERIFY_TOKEN=vt META_APP_ID=123 \
RAZORPAY_API_URL=http://localhost:54321/razorpay RAZORPAY_KEY_ID=rzp_test_platform RAZORPAY_KEY_SECRET=platformsecret RAZORPAY_WEBHOOK_SECRET=platformhook \
OPENAI_API_URL=http://localhost:54321/openai OPENAI_API_KEY=test HUBSPOT_API_URL=http://localhost:54321/hubspot \
INDIAMART_API_URL=http://localhost:54321/indiamart SITE_URL=http://localhost:5173 ALLOW_TEST_URLS=1 \
deno run -A router.ts > router.log 2>&1 & ROUTER=$!
trap "kill $FAKE $ROUTER 2>/dev/null" EXIT
for i in $(seq 1 60); do curl -s -o /dev/null http://localhost:54322/functions/v1/x && break; sleep 0.5; done
node e2e.mjs
