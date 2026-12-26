begin;
alter table public.messages add column if not exists wa_delivered_at timestamptz,
  add column if not exists wa_read_at timestamptz;
commit;
