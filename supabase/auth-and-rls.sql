create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text not null,
  role text not null check (role in ('transportor', 'lasbehorig', 'anlaggningsansvarig')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;
alter table public.app_state enable row level security;

drop policy if exists "Users can read their own profile" on public.user_profiles;
create policy "Users can read their own profile"
on public.user_profiles
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Pilot app can read app state" on public.app_state;
drop policy if exists "Pilot app can write app state" on public.app_state;
drop policy if exists "Pilot app can update app state" on public.app_state;
drop policy if exists "Authenticated MassVis users can read app state" on public.app_state;
drop policy if exists "MassVis managers can insert app state" on public.app_state;
drop policy if exists "MassVis operators can update app state" on public.app_state;

create policy "Authenticated MassVis users can read app state"
on public.app_state
for select
to authenticated
using (
  id = 'massvis-pilot'
  and exists (
    select 1 from public.user_profiles
    where user_id = auth.uid()
  )
);

create policy "MassVis managers can insert app state"
on public.app_state
for insert
to authenticated
with check (
  id = 'massvis-pilot'
  and exists (
    select 1 from public.user_profiles
    where user_id = auth.uid()
    and role = 'anlaggningsansvarig'
  )
);

create policy "MassVis operators can update app state"
on public.app_state
for update
to authenticated
using (
  id = 'massvis-pilot'
  and exists (
    select 1 from public.user_profiles
    where user_id = auth.uid()
    and role in ('transportor', 'anlaggningsansvarig')
  )
)
with check (id = 'massvis-pilot');

-- After a user has created an account in the app, add or update their role with:
-- insert into public.user_profiles (user_id, email, name, role)
-- select id, email, 'Christian Lekberg', 'anlaggningsansvarig'
-- from auth.users
-- where email = 'christian.lekberg@example.se'
-- on conflict (user_id) do update set
--   name = excluded.name,
--   role = excluded.role,
--   updated_at = now();
