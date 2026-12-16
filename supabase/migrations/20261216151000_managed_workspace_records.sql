-- Only server handlers can keep these records in sync with login access and Meta tokens.
-- The membership SELECT policies and the server's service_role grants stay in place.
revoke insert, update, delete on public.team_members, public.wa_accounts from anon, authenticated;

drop policy if exists "members insert team_members" on public.team_members;
drop policy if exists "members update team_members" on public.team_members;
drop policy if exists "members delete team_members" on public.team_members;
drop policy if exists "members insert wa_accounts" on public.wa_accounts;
drop policy if exists "members update wa_accounts" on public.wa_accounts;
drop policy if exists "members delete wa_accounts" on public.wa_accounts;
