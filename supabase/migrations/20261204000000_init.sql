-- WhatsWins initial schema: multi-tenant organizations, WhatsApp data, and row-level security.
-- Every tenant table carries org_id; RLS allows access only to members of that organization.

create extension if not exists pgcrypto;
create schema if not exists private;

-- ---------- organizations and membership ----------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'trial' check (plan in ('trial','starter','growth','pro','enterprise')),
  trial_ends_at timestamptz default now() + interval '14 days',
  seats int not null default 10,
  business_hours jsonb not null default '{"start":"10:00","end":"20:00","days":[1,2,3,4,5,6],"timezone":"Asia/Kolkata"}',
  wallet_balance numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table public.org_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'agent' check (role in ('owner','admin','agent')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.org_members (user_id);

-- security definer so policies can check membership without recursive RLS
create or replace function private.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.org_members m where m.org_id = p_org and m.user_id = (select auth.uid()));
$$;

create or replace function private.is_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.org_members m where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role in ('owner','admin'));
$$;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid), private.is_admin(uuid) to authenticated;

alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
create policy "members read org" on public.organizations for select using (private.is_member(id));
create policy "admins update org" on public.organizations for update using (private.is_admin(id));
create policy "members read membership" on public.org_members for select using (private.is_member(org_id));
create policy "admins manage membership" on public.org_members for all using (private.is_admin(org_id)) with check (private.is_admin(org_id));

-- ---------- tenant tables ----------
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null, email text not null,
  role text not null default 'agent' check (role in ('owner','admin','agent')),
  status text not null default 'invited' check (status in ('active','invited')),
  open_chats int not null default 0,
  created_at timestamptz not null default now()
);

create table public.wa_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  display_name text not null, phone text not null,
  waba_id text not null, phone_number_id text not null unique,
  business_id text, messaging_account_id text, waac_id text,       -- Meta account-model fields (2027 migration)
  quality text not null default 'green' check (quality in ('green','yellow','red')),
  messaging_tier text not null default '250 / day',
  verified_name_status text not null default 'pending' check (verified_name_status in ('approved','pending','none')),
  status text not null default 'connected' check (status in ('connected','pending','disconnected')),
  coexistence boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, phone text not null, email text,
  tags text[] not null default '{}',
  stage text not null default 'new' check (stage in ('new','contacted','qualified','won','lost')),
  source text not null default 'WhatsApp',
  opted_in boolean not null default true,
  opted_in_at timestamptz, opted_out_at timestamptz,
  deal_value numeric(12,2), notes text, last_seen_at timestamptz,
  attributes jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (org_id, phone)
);
create index on public.contacts using gin (tags);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  wa_account_id uuid references public.wa_accounts(id) on delete set null,
  status text not null default 'open' check (status in ('open','pending','resolved')),
  assignee_id uuid references public.team_members(id) on delete set null,
  unread_count int not null default 0,
  last_message text not null default '',
  last_message_at timestamptz not null default now(),
  window_expires_at timestamptz,
  labels text[] not null default '{}',
  channel text not null default 'whatsapp' check (channel in ('whatsapp','instagram')),
  bot_active boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.conversations (org_id, status, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  direction text not null check (direction in ('in','out')),
  type text not null default 'text',
  body text not null default '',
  status text not null default 'queued' check (status in ('queued','sent','delivered','read','failed','received')),
  author text,
  wa_message_id text unique,
  meta jsonb not null default '{}',        -- pricing object, error details, media ids
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, created_at);

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (name ~ '^[a-z0-9_]+$' and char_length(name) <= 512),
  category text not null check (category in ('marketing','utility','authentication')),
  language text not null default 'en',
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','paused')),
  header_type text not null default 'none', header_text text,
  body text not null, footer text,
  buttons jsonb not null default '[]',
  rejection_reason text, meta_template_id text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (org_id, name, language)
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  template_id uuid references public.templates(id) on delete set null,
  audience_type text not null default 'tags' check (audience_type in ('tags','all','sheet','csv')),
  audience_tags text[] not null default '{}',
  sheet_url text,
  variables jsonb not null default '{}',
  status text not null default 'draft' check (status in ('draft','scheduled','sending','completed','failed','cancelled')),
  scheduled_at timestamptz,
  stats jsonb not null default '{"total":0,"sent":0,"delivered":0,"read":0,"replied":0,"failed":0}',
  est_cost numeric(12,2) not null default 0,
  retry_failed boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.campaign_recipients (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  phone text not null,
  status text not null default 'queued' check (status in ('queued','sent','delivered','read','failed')),
  wa_message_id text unique, error text, sent_at timestamptz,
  unique (campaign_id, phone)
);
create index on public.campaign_recipients (campaign_id, status);

create table public.flows (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  trigger_type text not null default 'keyword',
  trigger_value text not null default '',
  active boolean not null default false,
  nodes jsonb not null default '[]',
  runs int not null default 0,
  completion_rate numeric(5,4) not null default 0,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.forms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, description text not null default '',
  fields jsonb not null default '[]',
  responses int not null default 0,
  status text not null default 'draft' check (status in ('draft','published')),
  sync_to text, meta_flow_id text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.form_responses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  form_id uuid not null references public.forms(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  answers jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, sku text not null,
  price numeric(12,2) not null, compare_at numeric(12,2),
  stock int not null default 0, category text not null default '',
  active boolean not null default true, color text not null default '#1a8f57', description text,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  items jsonb not null default '[]',
  total numeric(12,2) not null,
  status text not null default 'pending' check (status in ('pending','paid','shipped','delivered','cancelled')),
  payment_link text,
  channel text not null default 'whatsapp_catalog',
  created_at timestamptz not null default now()
);

create table public.automations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, kind text not null,
  active boolean not null default true,
  config jsonb not null default '{}',
  runs int not null default 0,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table public.quick_replies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  shortcut text not null, text text not null,
  created_at timestamptz not null default now(),
  unique (org_id, shortcut)
);

create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, prefix text not null,
  key_hash text,                        -- sha256 of the full key, set by a server function
  scopes text[] not null default '{}',
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  url text not null check (url like 'https://%'),
  events text[] not null default '{}',
  active boolean not null default true,
  last_status int,
  secret text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now()
);

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  key text not null, name text not null, category text not null,
  connected boolean not null default false,
  description text not null default '',
  created_at timestamptz not null default now(),
  unique (org_id, key)
);

-- public lead form on the marketing site
create table public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null, email text not null, phone text not null, company text not null,
  business_type text, message text,
  created_at timestamptz not null default now()
);
alter table public.demo_requests enable row level security;
create policy "anyone can request a demo" on public.demo_requests for insert to anon, authenticated with check (true);

-- ---------- RLS for every tenant table ----------
do $$
declare t text;
begin
  foreach t in array array['team_members','wa_accounts','contacts','conversations','messages','templates','campaigns','campaign_recipients','flows','forms','form_responses','products','orders','automations','quick_replies','api_keys','webhook_endpoints','integrations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index if not exists %I on public.%I (org_id)', t || '_org_idx', t);
    execute format('create policy "members read %1$s" on public.%1$I for select using (private.is_member(org_id))', t);
    execute format('create policy "members insert %1$s" on public.%1$I for insert with check (private.is_member(org_id))', t);
    execute format('create policy "members update %1$s" on public.%1$I for update using (private.is_member(org_id)) with check (private.is_member(org_id))', t);
    execute format('create policy "members delete %1$s" on public.%1$I for delete using (private.is_member(org_id))', t);
  end loop;
end $$;

-- Secret references live in the private schema, which the API does not expose.
create table private.wa_account_secrets (
  account_id uuid primary key references public.wa_accounts(id) on delete cascade,
  token_secret_id uuid not null            -- vault.secrets id for the Meta business token
);
create table private.integration_secrets (
  integration_id uuid primary key references public.integrations(id) on delete cascade,
  credentials_secret_id uuid not null
);
revoke all on private.wa_account_secrets, private.integration_secrets from public, anon, authenticated;

-- ---------- sign-up: create an organization for the new user ----------
create or replace function public.create_organization(org_name text)
returns public.organizations language plpgsql security definer set search_path = '' as $$
declare o public.organizations; u auth.users;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then raise exception 'Not signed in'; end if;
  insert into public.organizations (name) values (org_name) returning * into o;
  insert into public.org_members (org_id, user_id, role) values (o.id, u.id, 'owner');
  insert into public.team_members (org_id, user_id, name, email, role, status)
    values (o.id, u.id, coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)), u.email, 'owner', 'active');
  insert into public.integrations (org_id, key, name, category, description) values
    (o.id, 'shopify', 'Shopify', 'ecommerce', 'Orders, abandoned carts and product sync.'),
    (o.id, 'woocommerce', 'WooCommerce', 'ecommerce', 'Order and shipping messages for WordPress stores.'),
    (o.id, 'google_sheets', 'Google Sheets', 'productivity', 'Add contacts and form answers as rows.'),
    (o.id, 'razorpay', 'Razorpay', 'payments', 'Create payment links in chat and mark orders paid.'),
    (o.id, 'zoho_crm', 'Zoho CRM', 'crm', 'Send contacts and stage changes to Zoho as Leads.'),
    (o.id, 'hubspot', 'HubSpot', 'crm', 'Sync contacts and their stages to HubSpot.'),
    (o.id, 'indiamart', 'IndiaMART', 'marketplace', 'Pull buyer enquiries in and reply on WhatsApp in seconds.'),
    (o.id, 'tradeindia', 'TradeIndia', 'marketplace', 'Import TradeIndia leads with source tagging.'),
    (o.id, 'justdial', 'Justdial', 'marketplace', 'Route Justdial leads to the team inbox.'),
    (o.id, 'zapier', 'Zapier', 'automation', 'Send leads in and messages out with the WhatsWins API.'),
    (o.id, 'pabbly', 'Pabbly Connect', 'automation', 'Low-cost workflows between your apps.'),
    (o.id, 'meta_capi', 'Meta Conversions API', 'ads', 'Send purchase and lead events back to Meta.'),
    (o.id, 'instagram', 'Instagram', 'ads', 'Reply to Instagram DMs from the same inbox.');
  insert into public.quick_replies (org_id, shortcut, text) values
    (o.id, '/hours', 'We are open Monday to Saturday, 10 am to 8 pm.'),
    (o.id, '/thanks', 'Thank you for reaching out! Is there anything else I can help with?');
  return o;
end $$;
revoke execute on function public.create_organization(text) from public, anon;
grant execute on function public.create_organization(text) to authenticated;

-- ---------- Vault helpers for Meta tokens (service role only) ----------
create or replace function public.store_wa_token(p_account uuid, p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  sid := vault.create_secret(p_token, 'wa_token_' || p_account::text || '_' || extract(epoch from now())::bigint, 'Meta business token for a WhatsApp account');
  insert into private.wa_account_secrets (account_id, token_secret_id) values (p_account, sid)
  on conflict (account_id) do update set token_secret_id = excluded.token_secret_id;
end $$;

create or replace function public.wa_token(p_account uuid) returns text
language sql security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s
  join private.wa_account_secrets w on w.token_secret_id = s.id where w.account_id = p_account;
$$;
revoke execute on function public.store_wa_token(uuid, text), public.wa_token(uuid) from public, anon, authenticated;
grant execute on function public.store_wa_token(uuid, text), public.wa_token(uuid) to service_role;

-- ---------- live inbox ----------
alter publication supabase_realtime add table public.conversations, public.messages, public.campaigns, public.templates;
