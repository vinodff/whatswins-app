-- One live payment attempt for the owner. No billing details or plan changes.
create table if not exists public.payu_owner_pilot (
  singleton boolean primary key default true check (singleton),
  txn text not null unique,
  merchant_hash text not null,
  checkout_url text,
  started_at timestamptz not null default now(),
  payment text
);
alter table public.payu_owner_pilot enable row level security;
revoke all on public.payu_owner_pilot from public, anon, authenticated;
grant select, insert, update on public.payu_owner_pilot to service_role;
