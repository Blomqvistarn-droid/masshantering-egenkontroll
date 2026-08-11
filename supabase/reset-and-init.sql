drop table if exists public.app_state;

create table public.app_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_state (id, data)
values ('massvis-pilot', '{}'::jsonb);

-- Run supabase/auth-and-rls.sql after this file to enable login-based access.
