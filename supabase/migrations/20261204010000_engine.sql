-- WhatsWins part 2: chatbot runs, automation jobs, outgoing events, Meta fee ledger, AI knowledge,
-- OTP, payments, team invites, analytics and media storage.

alter table public.organizations add column if not exists settings jsonb not null default
  '{"away_message":"Thanks for writing! Our team is back during business hours and will reply first thing.","ai_enabled":false,"ai_instructions":"Be friendly and brief. Answer in the customer''s language.","round_robin":true}';

alter table public.organizations add column if not exists paid_until timestamptz;
alter table public.conversations add column if not exists first_response_at timestamptz;
alter table public.conversations add column if not exists resolved_at timestamptz;
alter table public.conversations add column if not exists last_inbound_at timestamptz;
alter table public.conversations add column if not exists away_sent_at timestamptz;
alter table public.orders add column if not exists external_id text;
alter table public.orders add column if not exists razorpay_link_id text;
alter table public.orders add column if not exists checkout_token text;
alter table public.orders add column if not exists updated_at timestamptz not null default now();
create unique index if not exists orders_external on public.orders (org_id, external_id);
alter table public.products add column if not exists external_id text;
create unique index if not exists products_external on public.products (org_id, external_id);
alter table public.integrations add column if not exists settings jsonb not null default '{}';
alter table public.webhook_endpoints add column if not exists last_error text;
alter table public.campaign_recipients add column if not exists replied boolean not null default false;
alter table public.campaign_recipients add column if not exists vars jsonb not null default '{}';

-- ---------- chatbot runs ----------
create table public.flow_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  flow_id uuid not null references public.flows(id) on delete cascade,
  node_id text,
  vars jsonb not null default '{}',
  status text not null default 'waiting' check (status in ('waiting','completed','handed_off','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index flow_runs_one_waiting on public.flow_runs (conversation_id) where status = 'waiting';

-- ---------- AI agent knowledge ----------
create table public.knowledge_articles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  title text not null, body text not null,
  created_at timestamptz not null default now()
);

-- ---------- scheduled automation work ----------
create table public.automation_jobs (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  automation_id uuid references public.automations(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete cascade,
  run_at timestamptz not null default now(),
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued','done','skipped','failed','cancelled')),
  attempts int not null default 0,
  last_error text,
  dedupe_key text,
  created_at timestamptz not null default now()
);
create index on public.automation_jobs (status, run_at);
create unique index automation_jobs_dedupe on public.automation_jobs (org_id, dedupe_key) where dedupe_key is not null and status = 'queued';

-- ---------- outgoing events (webhooks, CRM sync, Sheets) ----------
create table public.events_outbox (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  event text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','done','failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now()
);
create index on public.events_outbox (status, next_attempt_at);

-- ---------- Meta fee ledger (Meta bills the business directly; this is for visibility) ----------
create table public.meta_rates (category text primary key, rate numeric(10,4) not null, currency text not null default 'INR');
insert into public.meta_rates values ('marketing', 0.8631, 'INR'), ('utility', 0.115, 'INR'), ('authentication', 0.115, 'INR'), ('service', 0.115, 'INR')
on conflict (category) do update set rate = excluded.rate;
alter table public.meta_rates enable row level security;
create policy "anyone reads rates" on public.meta_rates for select using (true);

create table public.fee_ledger (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  wa_message_id text not null unique,
  category text not null,
  amount numeric(10,4) not null,
  currency text not null default 'INR',
  created_at timestamptz not null default now()
);

-- ---------- OTP API ----------
create table public.otp_codes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  phone text not null, code_hash text not null,
  expires_at timestamptz not null, attempts int not null default 0, verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.otp_codes (org_id, phone, created_at desc);

create table public.api_usage (
  key_id uuid not null references public.api_keys(id) on delete cascade,
  minute timestamptz not null,
  count int not null default 0,
  primary key (key_id, minute)
);

-- ---------- payments (plans) ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('plan')),
  plan text, billing text,
  amount numeric(12,2) not null, currency text not null default 'INR',
  razorpay_order_id text unique, razorpay_payment_id text,
  status text not null default 'created' check (status in ('created','paid','failed')),
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['flow_runs','knowledge_articles','automation_jobs','events_outbox','fee_ledger','otp_codes','payments']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "members read %1$s" on public.%1$I for select using (private.is_member(org_id))', t);
  end loop;
end $$;
create policy "members write knowledge" on public.knowledge_articles for all using (private.is_member(org_id)) with check (private.is_member(org_id));
create policy "members cancel runs" on public.flow_runs for update using (private.is_member(org_id)) with check (private.is_member(org_id));
alter table public.api_usage enable row level security;

-- ---------- helpers used by triggers ----------
create or replace function private.emit(p_org uuid, p_event text, p_payload jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.events_outbox (org_id, event, payload) values (p_org, p_event, p_payload);
$$;

-- queue every active automation of a kind for a contact; p_match filters on config keys
create or replace function private.queue_automations(p_org uuid, p_kind text, p_contact uuid, p_payload jsonb, p_dedupe text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  for a in select * from public.automations where org_id = p_org and kind = p_kind and active loop
    if p_kind = 'tag_added' and coalesce(a.config->>'tag', '') <> '' and a.config->>'tag' <> p_payload->>'tag' then continue; end if;
    if p_kind = 'form_submitted' and coalesce(a.config->>'form_id', '') <> '' and a.config->>'form_id' <> p_payload->>'form_id' then continue; end if;
    if p_kind = 'order_update' and coalesce(a.config->>'on_status', '') <> '' and a.config->>'on_status' <> p_payload->>'status' then continue; end if;
    insert into public.automation_jobs (org_id, automation_id, contact_id, run_at, payload, dedupe_key)
    values (p_org, a.id, p_contact, now() + coalesce(nullif(a.config->>'delay_hours', '')::numeric, 0) * interval '1 hour',
            p_payload || jsonb_build_object('step', 1), case when p_dedupe is null then null else a.id::text || ':' || p_dedupe end)
    on conflict do nothing;
  end loop;
end $$;

-- ---------- triggers ----------
create or replace function private.on_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.direction = 'in' then
    perform private.emit(new.org_id, 'message.received', jsonb_build_object('id', new.id, 'conversation_id', new.conversation_id, 'type', new.type, 'body', new.body, 'wa_message_id', new.wa_message_id, 'created_at', new.created_at));
  elsif tg_op = 'UPDATE' and new.direction = 'out' and new.status is distinct from old.status then
    perform private.emit(new.org_id, 'message.status', jsonb_build_object('id', new.id, 'conversation_id', new.conversation_id, 'status', new.status, 'wa_message_id', new.wa_message_id));
  end if;
  return new;
end $$;
create trigger messages_events after insert or update of status on public.messages for each row execute function private.on_message();

create or replace function private.on_contact() returns trigger language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if tg_op = 'INSERT' then
    perform private.emit(new.org_id, 'contact.created', to_jsonb(new));
  else
    if (new.name, new.stage, new.tags, new.email, new.opted_in) is distinct from (old.name, old.stage, old.tags, old.email, old.opted_in) then
      perform private.emit(new.org_id, 'contact.updated', to_jsonb(new));
    end if;
    foreach t in array new.tags loop
      if not (t = any(old.tags)) then perform private.queue_automations(new.org_id, 'tag_added', new.id, jsonb_build_object('tag', t)); end if;
    end loop;
  end if;
  return new;
end $$;
create trigger contacts_events after insert or update on public.contacts for each row execute function private.on_contact();

create or replace function private.on_form_response() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.forms set responses = responses + 1 where id = new.form_id;
  perform private.emit(new.org_id, 'form.submitted', to_jsonb(new));
  if new.contact_id is not null then
    perform private.queue_automations(new.org_id, 'form_submitted', new.contact_id, jsonb_build_object('form_id', new.form_id, 'response_id', new.id));
  end if;
  return new;
end $$;
create trigger form_responses_events after insert on public.form_responses for each row execute function private.on_form_response();

create or replace function private.on_order() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.emit(new.org_id, 'order.created', to_jsonb(new));
    if new.contact_id is not null then
      perform private.queue_automations(new.org_id, 'order_update', new.contact_id, jsonb_build_object('order_id', new.id, 'status', new.status));
      if new.status = 'pending' and new.payment_link is not null then
        perform private.queue_automations(new.org_id, 'follow_up', new.contact_id, jsonb_build_object('order_id', new.id), 'order:' || new.id);
      end if;
    end if;
    if new.checkout_token is not null then
      update public.automation_jobs set status = 'cancelled' where org_id = new.org_id and status = 'queued' and payload->>'checkout_token' = new.checkout_token;
    end if;
  elsif tg_op = 'UPDATE' and new.payment_link is not null and old.payment_link is null and new.status = 'pending' and new.contact_id is not null then
    perform private.queue_automations(new.org_id, 'follow_up', new.contact_id, jsonb_build_object('order_id', new.id), 'order:' || new.id);
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.updated_at := now();
    perform private.emit(new.org_id, 'order.updated', to_jsonb(new));
    if new.contact_id is not null and new.status <> 'pending' then
      perform private.queue_automations(new.org_id, 'order_update', new.contact_id, jsonb_build_object('order_id', new.id, 'status', new.status));
    end if;
  end if;
  return new;
end $$;
create trigger orders_events_ins after insert on public.orders for each row execute function private.on_order();
create trigger orders_events_upd before update on public.orders for each row execute function private.on_order();

create or replace function private.on_template() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    perform private.emit(new.org_id, 'template.status', jsonb_build_object('id', new.id, 'name', new.name, 'status', new.status, 'reason', new.rejection_reason));
  end if;
  return new;
end $$;
create trigger templates_events after update of status on public.templates for each row execute function private.on_template();

create or replace function private.on_conversation() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'resolved' and old.status is distinct from 'resolved' then new.resolved_at := now(); end if;
  if new.status <> 'resolved' then new.resolved_at := null; end if;
  return new;
end $$;
create trigger conversations_resolved before update of status on public.conversations for each row execute function private.on_conversation();

-- ---------- team invites: link a new auth user to pending invites by email ----------
create or replace function private.on_auth_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in select * from public.team_members where lower(email) = lower(new.email) and status = 'invited' loop
    update public.team_members set user_id = new.id, status = 'active' where id = m.id;
    insert into public.org_members (org_id, user_id, role) values (m.org_id, new.id, m.role) on conflict do nothing;
  end loop;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.on_auth_user();

-- ---------- analytics ----------
create or replace function public.analytics_summary(p_days int default 30) returns jsonb
language plpgsql stable set search_path = '' as $$
declare o uuid; since timestamptz := now() - make_interval(days => p_days); res jsonb;
begin
  select org_id into o from public.org_members where user_id = (select auth.uid()) limit 1;
  if o is null then return '{}'; end if;
  select jsonb_build_object(
    'first_reply_minutes', (select round(percentile_cont(0.5) within group (order by extract(epoch from (c.first_response_at - c.created_at)) / 60)::numeric, 1)
                             from public.conversations c where c.org_id = o and c.first_response_at is not null and c.created_at >= since),
    'resolved', (select count(*) from public.conversations c where c.org_id = o and c.resolved_at >= since),
    'open', (select count(*) from public.conversations c where c.org_id = o and c.status = 'open'),
    'broadcast', (select jsonb_build_object('sent', coalesce(sum((stats->>'sent')::int), 0), 'read', coalesce(sum((stats->>'read')::int), 0), 'replied', coalesce(sum((stats->>'replied')::int), 0))
                  from public.campaigns where org_id = o and created_at >= since),
    'revenue', (select coalesce(sum(total), 0) from public.orders where org_id = o and status in ('paid','shipped','delivered') and created_at >= since),
    'revenue_by_week', (select coalesce(jsonb_agg(jsonb_build_object('week', to_char(w, 'DD Mon'), 'orders', coalesce(r.orders, 0), 'links', coalesce(r.links, 0)) order by w), '[]')
                        from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') w
                        left join (select date_trunc('week', created_at) wk, sum(total) filter (where channel <> 'payment_link') orders, sum(total) filter (where channel = 'payment_link') links
                                   from public.orders where org_id = o and status in ('paid','shipped','delivered') group by 1) r on r.wk = w),
    'messages_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d, 'Dy'), 'sent', coalesce(m.sent, 0), 'read', coalesce(m.rd, 0)) order by d), '[]')
                        from generate_series(date_trunc('day', now()) - interval '6 days', date_trunc('day', now()), interval '1 day') d
                        left join (select date_trunc('day', created_at) dy, count(*) sent, count(*) filter (where status = 'read') rd
                                   from public.messages where org_id = o and direction = 'out' and created_at >= now() - interval '7 days' group by 1) m on m.dy = d),
    'team', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name,
                'open', (select count(*) from public.conversations c where c.assignee_id = t.id and c.status = 'open'),
                'resolved', (select count(*) from public.conversations c where c.assignee_id = t.id and c.resolved_at >= since),
                'first_reply_minutes', (select round(percentile_cont(0.5) within group (order by extract(epoch from (c.first_response_at - c.created_at)) / 60)::numeric, 1)
                                        from public.conversations c where c.assignee_id = t.id and c.first_response_at is not null and c.created_at >= since))), '[]')
             from public.team_members t where t.org_id = o and t.status = 'active'),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('source', source, 'count', n) order by n desc), '[]') from (select source, count(*) n from public.contacts where org_id = o group by source order by 2 desc limit 6) s),
    'fees', (select coalesce(jsonb_object_agg(category, total), '{}') from (select category, round(sum(amount), 2) total from public.fee_ledger where org_id = o and created_at >= date_trunc('month', now()) group by category) f)
  ) into res;
  return res;
end $$;
grant execute on function public.analytics_summary(int) to authenticated;

-- ---------- service helpers ----------
create or replace function public.store_integration_secret(p_integration uuid, p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  sid := vault.create_secret(p_secret, 'integration_' || p_integration::text || '_' || extract(epoch from clock_timestamp())::bigint, 'Integration credentials');
  insert into private.integration_secrets (integration_id, credentials_secret_id) values (p_integration, sid)
  on conflict (integration_id) do update set credentials_secret_id = excluded.credentials_secret_id;
end $$;

create or replace function public.integration_secret(p_integration uuid) returns text
language sql security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s
  join private.integration_secrets i on i.credentials_secret_id = s.id where i.integration_id = p_integration;
$$;
revoke execute on function public.store_integration_secret(uuid, text), public.integration_secret(uuid) from public, anon, authenticated;
grant execute on function public.store_integration_secret(uuid, text), public.integration_secret(uuid) to service_role;

create or replace function public.bump_counter(p_table text, p_id uuid, p_column text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_table not in ('flows','automations') or p_column not in ('runs') then raise exception 'not allowed'; end if;
  execute format('update public.%I set %I = %I + 1 where id = $1', p_table, p_column, p_column) using p_id;
end $$;
revoke execute on function public.bump_counter(text, uuid, text) from public, anon, authenticated;
grant execute on function public.bump_counter(text, uuid, text) to service_role;

-- ---------- media storage (private bucket, folder per organization) ----------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('media', 'media', false) on conflict (id) do nothing;
    execute $p$create policy "members read media" on storage.objects for select to authenticated
      using (bucket_id = 'media' and private.is_member(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy "members upload media" on storage.objects for insert to authenticated
      with check (bucket_id = 'media' and private.is_member(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;

alter publication supabase_realtime add table public.flow_runs, public.orders;

-- new leads from marketplaces, store webhooks and the API
create or replace function public.queue_new_lead(p_org uuid, p_contact uuid, p_source text) returns void
language sql security definer set search_path = '' as $$
  select private.queue_automations(p_org, 'new_lead', p_contact, jsonb_build_object('source', p_source));
$$;
create or replace function public.queue_cart(p_org uuid, p_contact uuid, p_payload jsonb) returns void
language sql security definer set search_path = '' as $$
  select private.queue_automations(p_org, 'abandoned_cart', p_contact, p_payload, 'cart:' || (p_payload->>'checkout_token'));
$$;
revoke execute on function public.queue_new_lead(uuid, uuid, text), public.queue_cart(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.queue_new_lead(uuid, uuid, text), public.queue_cart(uuid, uuid, jsonb) to service_role;

create or replace function public.user_id_by_email(p_email text) returns uuid
language sql security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;
revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;
