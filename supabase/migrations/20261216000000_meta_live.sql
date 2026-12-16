-- Meta go-live (16 Dec 2026).
-- 1. Early access: until Meta approves App Review, only listed workspaces see the "Connect WhatsApp" button.
--    Members can read their own row; only the service role (dashboard or SQL) can grant access.
create table public.feature_access (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  whatsapp_connect boolean not null default false,
  note text,
  created_at timestamptz not null default now()
);
alter table public.feature_access enable row level security;
create policy feature_access_read on public.feature_access for select to authenticated using (private.is_member(org_id));
revoke insert, update, delete on public.feature_access from anon, authenticated;

-- 2. Coexistence (WhatsApp Business app numbers): Meta's contact and history sync request ids, kept for Meta support.
alter table public.wa_accounts add column if not exists meta_sync jsonb not null default '{}'::jsonb;

-- 3. Imported chat history is old news: don't send developer webhook events for it.
create or replace function private.on_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.direction = 'in' and coalesce(new.meta->>'imported', '') <> 'true' then
    perform private.emit(new.org_id, 'message.received', jsonb_build_object('id', new.id, 'conversation_id', new.conversation_id, 'type', new.type, 'body', new.body, 'wa_message_id', new.wa_message_id, 'created_at', new.created_at));
  elsif tg_op = 'UPDATE' and new.direction = 'out' and new.status is distinct from old.status then
    perform private.emit(new.org_id, 'message.status', jsonb_build_object('id', new.id, 'conversation_id', new.conversation_id, 'status', new.status, 'wa_message_id', new.wa_message_id));
  end if;
  return new;
end $$;
