-- WhatsWins part 3: explicit Data API grants and the scheduler secret.

-- Explicit grants (RLS still decides which rows each user sees).
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant select on public.meta_rates to anon;
grant insert on public.demo_requests to anon;

-- Scheduler: pg_cron calls the cron-tick route every minute with a secret kept in Vault.
do $$ begin if exists (select 1 from pg_available_extensions where name = 'pg_cron') then create extension if not exists pg_cron; end if; end $$;
do $$ begin if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net with schema extensions; end if; end $$;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret', 'Shared secret for the WhatsWins scheduler');
  end if;
end $$;

create or replace function public.cron_secret() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1;
$$;
revoke execute on function public.cron_secret() from public, anon, authenticated;
grant execute on function public.cron_secret() to service_role;

-- Schedule it once per project (replace <project-ref>):
-- select cron.schedule('whatswins-tick', '* * * * *', $$
--   select net.http_post(
--     url := 'https://<project-ref>.supabase.co/functions/v1/whatswins/cron-tick',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
--     body := '{}'::jsonb, timeout_milliseconds := 60000);
-- $$);
