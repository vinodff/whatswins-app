-- WhatsWins part 4: plan limits, monthly AI quota and subscription status.
-- One source of truth for what each plan includes. null means unlimited.

create or replace function public.plan_limits(p_plan text) returns jsonb
language sql immutable set search_path = '' as $$
  select (case p_plan
    when 'starter'    then '{"ai_replies": 300,   "flows": 3,    "integrations": 1,    "api": false, "instagram": false}'
    when 'growth'     then '{"ai_replies": 2000,  "flows": null, "integrations": 3,    "api": false, "instagram": true}'
    when 'pro'        then '{"ai_replies": 10000, "flows": null, "integrations": null, "api": true,  "instagram": true}'
    when 'enterprise' then '{"ai_replies": null,  "flows": null, "integrations": null, "api": true,  "instagram": true}'
    else                   '{"ai_replies": 300,   "flows": null, "integrations": null, "api": true,  "instagram": true}'  -- free trial: everything, AI capped
  end)::jsonb;
$$;
grant execute on function public.plan_limits(text) to anon, authenticated, service_role;

-- Trial still running, or the paid period has not lapsed (3 days' grace for renewals).
create or replace function public.org_active(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when o.plan = 'trial' then coalesce(o.trial_ends_at, now()) > now()
                else o.paid_until is null or o.paid_until > now() - interval '3 days' end
    from public.organizations o where o.id = p_org), false);
$$;
revoke execute on function public.org_active(uuid) from public, anon;
grant execute on function public.org_active(uuid) to authenticated, service_role;

-- ---------- AI usage per organization per month ----------
create table if not exists public.ai_usage (
  org_id uuid not null references public.organizations(id) on delete cascade,
  month date not null,
  count int not null default 0,
  primary key (org_id, month)
);
alter table public.ai_usage enable row level security;
drop policy if exists "members read ai usage" on public.ai_usage;
create policy "members read ai usage" on public.ai_usage for select using (private.is_member(org_id));
grant select on public.ai_usage to authenticated;
grant all on public.ai_usage to service_role;

-- Count one AI call if the plan allows it. Returns { ok, used, limit }.
create or replace function public.ai_take(p_org uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare lim int; used int; m date := date_trunc('month', now())::date;
begin
  select (public.plan_limits(o.plan)->>'ai_replies')::int into lim from public.organizations o where o.id = p_org;
  insert into public.ai_usage (org_id, month, count) values (p_org, m, 0) on conflict do nothing;
  update public.ai_usage set count = count + 1
   where org_id = p_org and month = m and (lim is null or count < lim)
   returning count into used;
  return jsonb_build_object('ok', used is not null, 'used', coalesce(used, lim), 'limit', lim);
end $$;
revoke execute on function public.ai_take(uuid) from public, anon, authenticated;
grant execute on function public.ai_take(uuid) to service_role;

-- ---------- limits enforced in the database ----------
create or replace function private.check_flow_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lim int; n int;
begin
  select (public.plan_limits(o.plan)->>'flows')::int into lim from public.organizations o where o.id = new.org_id;
  if lim is not null then
    select count(*) into n from public.flows where org_id = new.org_id;
    if n >= lim then raise exception 'Your plan includes % chatbot flows. Upgrade to Growth for unlimited flows.', lim using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
drop trigger if exists flows_plan_limit on public.flows;
create trigger flows_plan_limit before insert on public.flows for each row execute function private.check_flow_limit();

create or replace function private.check_integration_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lims jsonb; lim int; n int;
begin
  if new.connected and not coalesce(old.connected, false) then
    select public.plan_limits(o.plan) into lims from public.organizations o where o.id = new.org_id;
    if new.key = 'instagram' and not coalesce((lims->>'instagram')::boolean, false) then
      raise exception 'Instagram DMs are included from the Growth plan.' using errcode = 'P0001';
    end if;
    lim := (lims->>'integrations')::int;
    if lim is not null then
      select count(*) into n from public.integrations where org_id = new.org_id and connected and id <> new.id;
      if n >= lim then raise exception 'Your plan includes % connected integration(s). Disconnect one or upgrade your plan.', lim using errcode = 'P0001'; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists integrations_plan_limit on public.integrations;
create trigger integrations_plan_limit before update of connected on public.integrations for each row execute function private.check_integration_limit();

-- What the dashboard shows on the billing tab.
create or replace function public.plan_usage() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plan', o.plan,
    'active', public.org_active(o.id),
    'limits', public.plan_limits(o.plan),
    'ai_replies', coalesce((select u.count from public.ai_usage u where u.org_id = o.id and u.month = date_trunc('month', now())::date), 0),
    'flows', (select count(*) from public.flows f where f.org_id = o.id),
    'integrations', (select count(*) from public.integrations i where i.org_id = o.id and i.connected),
    'seats', (select count(*) from public.team_members t where t.org_id = o.id),
    'seat_limit', o.seats)
  from public.organizations o
  where o.id = (select m.org_id from public.org_members m where m.user_id = (select auth.uid()) limit 1);
$$;
revoke execute on function public.plan_usage() from public, anon;
grant execute on function public.plan_usage() to authenticated;
