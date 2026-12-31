-- Friday Boyz Golf: registered players directory and weekly games.
-- Additive only: creates two new tables and does not alter existing tables or data.

create table if not exists public.registered_players (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  ghin text not null,
  email text not null,
  handicap_index numeric,
  transport text check (transport is null or transport in ('walking', 'riding')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists registered_players_ghin_key
  on public.registered_players (ghin);

create table if not exists public.recurring_games (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  course_id text not null,
  tee_id text not null,
  day_of_week integer not null check (day_of_week between 0 and 6),
  tee_time text,
  player_ids jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  -- Occurrence dates already handled, so a deleted game is not recreated.
  created_dates jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Same access model as trips/players/scores: anon key, public policies, no auth.
alter table public.registered_players enable row level security;
alter table public.recurring_games enable row level security;

drop policy if exists "Public access registered_players" on public.registered_players;
create policy "Public access registered_players"
  on public.registered_players for all using (true) with check (true);

drop policy if exists "Public access recurring_games" on public.recurring_games;
create policy "Public access recurring_games"
  on public.recurring_games for all using (true) with check (true);

grant select, insert, update, delete on public.registered_players to anon, authenticated;
grant select, insert, update, delete on public.recurring_games to anon, authenticated;
