do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if; if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; alter role service_role bypassrls;
create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create schema vault; create table vault.secrets (id uuid primary key default gen_random_uuid(), secret text, name text unique, description text);
create view vault.decrypted_secrets as select id, secret as decrypted_secret, name from vault.secrets;
create function vault.create_secret(s text, n text, d text) returns uuid language sql as $$ insert into vault.secrets(secret,name,description) values (s,n,d) returning id $$;
create extension if not exists pgcrypto;
create publication supabase_realtime;
grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
grant usage on schema vault to service_role; grant select on vault.decrypted_secrets to service_role; grant all on vault.secrets to service_role;
grant execute on function vault.create_secret(text,text,text) to service_role;

create schema if not exists extensions;
create or replace function extensions.gen_random_bytes(int) returns bytea language sql as $$ select gen_random_bytes($1) $$;
