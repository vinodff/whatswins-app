-- Server-only. The bridge can look up exactly one active WhatsApp sender
-- for a verified owner. Ambiguous workspaces never select the first sender.
begin;
create table public.callwins_links (
  owner_id uuid primary key,
  link_id uuid unique not null default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  account_id uuid not null references public.wa_accounts(id) on delete cascade,
  owner_user uuid not null references auth.users(id) on delete cascade,
  website text not null,
  connected_at timestamptz not null default now()
);
create table public.callwins_receipts (
  owner_id uuid not null,
  call_id uuid not null,
  org_id uuid not null references public.organizations(id) on delete cascade,
  link_id uuid not null,
  message_id uuid references public.messages(id) on delete set null,
  status text not null default 'sending',
  consent_at timestamptz not null default now(),
  primary key (owner_id,call_id)
);
alter table public.callwins_links enable row level security;
alter table public.callwins_receipts enable row level security;
revoke all on public.callwins_links, public.callwins_receipts from public, anon, authenticated;
grant select,insert,delete on public.callwins_links to service_role;
grant select,insert,update on public.callwins_receipts to service_role;
create function public.callwins_sender(verified_email text)
returns table(owner_user uuid,org_id uuid,account_id uuid,sender text,website text)
language sql security definer stable set search_path='' as $$
 select u.id,o.id,w.id,right(w.phone,4),
   case when o.settings->>'iw_sales'='true' then 'https://www.interviewwin.live' else null end
 from auth.users u
 join public.org_members m on u.id=m.user_id and m.role='owner'
 join public.organizations o on o.id=m.org_id
 join public.wa_accounts w on w.org_id=o.id and w.status='connected'
 where lower(u.email)=lower(verified_email) and u.email_confirmed_at is not null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
 and public.org_active(o.id)
 limit 2
$$;
revoke all on function public.callwins_sender(text) from public, anon, authenticated;
grant execute on function public.callwins_sender(text) to service_role;
commit;
