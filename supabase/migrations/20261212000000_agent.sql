-- WhatsWins part 5: AI agent actions, bookings, follow-ups, drip sequences and the daily digest.

alter table public.products add column if not exists image_url text;

-- ---------- bookings ----------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null,
  service text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'requested' check (status in ('requested','confirmed','cancelled','completed','no_show')),
  notes text not null default '',
  source text not null default 'team' check (source in ('team','ai','api')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
-- One live booking per start time: the database refuses a double booking even if two requests race.
create unique index if not exists appointments_one_per_slot on public.appointments (org_id, starts_at) where status in ('requested','confirmed');
create index if not exists appointments_org_time on public.appointments (org_id, starts_at);

-- ---------- follow-up tasks ----------
create table if not exists public.followups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  due_at timestamptz not null,
  message text not null default '',
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','sent','due','done','cancelled','failed')),
  source text not null default 'team' check (source in ('team','ai')),
  created_by text not null default '',
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists followups_due on public.followups (status, due_at);

-- ---------- daily digest ----------
create table if not exists public.digests (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  summary jsonb not null default '{}',
  text text not null default '',
  sent boolean not null default false,
  error text,
  created_at timestamptz not null default now(),
  unique (org_id, day)
);

do $$
declare t text;
begin
  foreach t in array array['appointments','followups','digests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index if not exists %I on public.%I (org_id)', t || '_org_idx', t);
    execute format('drop policy if exists "members read %1$s" on public.%1$I', t);
    execute format('create policy "members read %1$s" on public.%1$I for select using (private.is_member(org_id))', t);
    if t <> 'digests' then
      execute format('drop policy if exists "members insert %1$s" on public.%1$I', t);
      execute format('drop policy if exists "members update %1$s" on public.%1$I', t);
      execute format('drop policy if exists "members delete %1$s" on public.%1$I', t);
      execute format('create policy "members insert %1$s" on public.%1$I for insert with check (private.is_member(org_id))', t);
      execute format('create policy "members update %1$s" on public.%1$I for update using (private.is_member(org_id)) with check (private.is_member(org_id))', t);
      execute format('create policy "members delete %1$s" on public.%1$I for delete using (private.is_member(org_id))', t);
    end if;
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
alter publication supabase_realtime add table public.appointments, public.followups;

-- ---------- drip sequences: remember when someone was enrolled, so "stop when they reply" can compare ----------
create or replace function private.queue_automations(p_org uuid, p_kind text, p_contact uuid, p_payload jsonb, p_dedupe text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  for a in select * from public.automations where org_id = p_org and kind = p_kind and active loop
    if p_kind = 'tag_added' and coalesce(a.config->>'tag', '') <> '' and a.config->>'tag' <> p_payload->>'tag' then continue; end if;
    if p_kind = 'form_submitted' and coalesce(a.config->>'form_id', '') <> '' and a.config->>'form_id' <> p_payload->>'form_id' then continue; end if;
    if p_kind in ('order_update','appointment_update') and coalesce(a.config->>'on_status', '') <> '' and a.config->>'on_status' <> p_payload->>'status' then continue; end if;
    insert into public.automation_jobs (org_id, automation_id, contact_id, run_at, payload, dedupe_key)
    values (p_org, a.id, p_contact, now() + coalesce(nullif(a.config->>'delay_hours', '')::numeric, 0) * interval '1 hour',
            p_payload || jsonb_build_object('step', 1, 'enrolled_at', now()), case when p_dedupe is null then null else a.id::text || ':' || p_dedupe end)
    on conflict do nothing;
  end loop;
end $$;

-- ---------- booking events: status messages and reminders ----------
create or replace function private.on_appointment() returns trigger language plpgsql security definer set search_path = '' as $$
declare a record; at timestamptz;
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and (new.status is distinct from old.status or new.starts_at is distinct from old.starts_at) then
    -- a cancelled or moved booking drops its old reminders
    update public.automation_jobs set status = 'cancelled'
     where org_id = new.org_id and status = 'queued' and payload->>'appointment_id' = new.id::text;
  end if;
  if new.contact_id is null then return new; end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    perform private.queue_automations(new.org_id, 'appointment_update', new.contact_id, jsonb_build_object('appointment_id', new.id, 'status', new.status));
    perform private.emit(new.org_id, 'appointment.updated', to_jsonb(new));
  end if;
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from 'confirmed' or new.starts_at is distinct from old.starts_at) then
    for a in select * from public.automations where org_id = new.org_id and kind = 'appointment_reminder' and active loop
      at := new.starts_at - coalesce(nullif(a.config->>'hours_before', '')::numeric, 24) * interval '1 hour';
      if at > now() then
        insert into public.automation_jobs (org_id, automation_id, contact_id, run_at, payload, dedupe_key)
        values (new.org_id, a.id, new.contact_id, at, jsonb_build_object('appointment_id', new.id, 'step', 1, 'enrolled_at', now()),
                a.id::text || ':appt:' || new.id::text || ':' || extract(epoch from new.starts_at)::bigint)
        on conflict do nothing;
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists appointments_events on public.appointments;
create trigger appointments_events before insert or update on public.appointments for each row execute function private.on_appointment();
