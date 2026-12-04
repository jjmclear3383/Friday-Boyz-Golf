-- Friday Boyz Golf - Supabase schema
-- Run this in the Supabase SQL Editor after creating your project

-- Trips / Games
create table if not exists trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date,
  end_date date,
  course_id text not null default 'forest-creek-north',
  selected_tee_id text not null default 'long',
  buy_in numeric not null default 0,
  stableford_pct numeric not null default 80,
  skins_pct numeric not null default 20,
  place_pcts numeric[] not null default '{50,30,20}',
  selected_games text[] not null default '{stableford,skins}',
  nassau_front numeric default 0,
  nassau_back numeric default 0,
  nassau_overall numeric default 0,
  nassau_press text default 'none',
  junk_allowed boolean default false,
  junk_amount numeric default 0,
  invite_code text unique not null,
  teams jsonb default '[]'::jsonb,
  nassau_matches jsonb default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- Players signed up for a trip
create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  name text not null,
  handicap_index numeric not null,
  tee_id text not null,
  transport text not null check (transport in ('walking', 'riding')),
  course_handicap integer,
  created_at timestamptz not null default now()
);

-- Hole scores
create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  hole integer not null check (hole between 1 and 18),
  score integer check (score is null or (score >= 1 and score <= 15)),
  junk integer default 0,
  unique (player_id, hole)
);

-- Indexes for fast lookups
create index if not exists idx_players_trip on players(trip_id);
create index if not exists idx_scores_trip on scores(trip_id);
create index if not exists idx_scores_player on scores(player_id);
create index if not exists idx_trips_invite on trips(invite_code);

-- Allow public read/write for now (simple buddy trip app, no auth required)
-- For a private group this is fine; you can tighten later with RLS + auth
alter table trips enable row level security;
alter table players enable row level security;
alter table scores enable row level security;

create policy "Public access trips" on trips for all using (true) with check (true);
create policy "Public access players" on players for all using (true) with check (true);
create policy "Public access scores" on scores for all using (true) with check (true);