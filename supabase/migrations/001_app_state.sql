create table if not exists public.app_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_state (id, data)
values ('massvis-pilot', '{}'::jsonb)
on conflict (id) do nothing;

-- Run supabase/auth-and-rls.sql after this migration to enable login-based access.
