-- 001_initial_schema.sql
-- Last Standing State (India: 28 States + 8 Union Territories)

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;

-- 1. Games (Seasons)
create table if not exists public.games (
  id bigint generated always as identity primary key,
  slug text not null unique,
  title text not null,
  starts_on date not null,
  current_day integer not null default 1 check (current_day >= 1),
  status text not null default 'active' check (status in ('active', 'finished')),
  winner_state_code text,
  created_at timestamptz not null default now()
);

-- 2. Indian States & Union Territories (36 total)
create table if not exists public.states (
  code text primary key,
  name text not null unique,
  kind text not null check (kind in ('state', 'ut')),
  is_active boolean not null default true,
  eliminated_day integer check (eliminated_day is null or eliminated_day >= 1),
  eliminated_at timestamptz,
  sort_order integer not null
);

alter table public.games
  drop constraint if exists games_winner_state_code_fkey;
alter table public.games
  add constraint games_winner_state_code_fkey
  foreign key (winner_state_code) references public.states(code);

-- 3. Daily Rounds (UTC midnight cycles)
create table if not exists public.daily_rounds (
  id bigint generated always as identity primary key,
  game_id bigint not null references public.games(id) on delete cascade,
  day_number integer not null check (day_number >= 1),
  utc_date date not null,
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'tallied')),
  eliminated_state_code text references public.states(code),
  total_votes integer not null default 0 check (total_votes >= 0),
  total_guessers integer not null default 0 check (total_guessers >= 0),
  correct_guesses integer not null default 0 check (correct_guesses >= 0),
  top_breakdown jsonb not null default '[]'::jsonb,
  voter_origin_breakdown jsonb not null default '{}'::jsonb,
  tallied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (game_id, day_number),
  unique (game_id, utc_date)
);

-- 4. Secret Votes (Private — service_role only)
create table if not exists public.votes (
  id bigint generated always as identity primary key,
  game_id bigint not null references public.games(id) on delete cascade,
  day_number integer not null check (day_number >= 1),
  device_id uuid not null,
  ip_hash text not null,
  target_state_code text not null references public.states(code),
  origin_country text not null default 'IN',
  origin_region text,
  origin_label text not null default 'India',
  reason text check (reason is null or (char_length(reason) between 1 and 140)),
  created_at timestamptz not null default now(),
  unique (game_id, day_number, device_id)
);

-- 5. Daily Predictions / Guesses (Private — service_role only)
create table if not exists public.guesses (
  id bigint generated always as identity primary key,
  game_id bigint not null references public.games(id) on delete cascade,
  day_number integer not null check (day_number >= 1),
  device_id uuid not null,
  ip_hash text not null,
  predicted_state_code text not null references public.states(code),
  is_correct boolean,
  created_at timestamptz not null default now(),
  unique (game_id, day_number, device_id)
);

-- 6. Player Streaks (Private — service_role only)
create table if not exists public.player_streaks (
  device_id uuid primary key,
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  last_guessed_day integer,
  last_correct_day integer,
  updated_at timestamptz not null default now()
);

-- 7. Active Presence Heartbeat (Private — service_role only)
create table if not exists public.presence_pings (
  session_id uuid primary key,
  last_seen_at timestamptz not null default now()
);

-- Indexes for fast tally, feed queries, and throttling
create index if not exists idx_states_active_sort
  on public.states (is_active, sort_order);

create index if not exists idx_daily_rounds_open_ends
  on public.daily_rounds (status, ends_at)
  where status = 'open';

create index if not exists idx_votes_day_target
  on public.votes (game_id, day_number, target_state_code);

create index if not exists idx_votes_day_id_desc
  on public.votes (game_id, day_number, id desc);

create index if not exists idx_votes_day_reason_id_desc
  on public.votes (game_id, day_number, id desc)
  where reason is not null;

create index if not exists idx_votes_day_ip_hash
  on public.votes (game_id, day_number, ip_hash);

create index if not exists idx_guesses_day_predicted
  on public.guesses (game_id, day_number, predicted_state_code);

create index if not exists idx_guesses_day_ip_hash
  on public.guesses (game_id, day_number, ip_hash);

create index if not exists idx_presence_last_seen
  on public.presence_pings (last_seen_at);

-- Row Level Security (RLS)
alter table public.games enable row level security;
alter table public.states enable row level security;
alter table public.daily_rounds enable row level security;
alter table public.votes enable row level security;
alter table public.guesses enable row level security;
alter table public.player_streaks enable row level security;
alter table public.presence_pings enable row level security;

-- Revoke direct writes/reads on sensitive tables from client roles
revoke all on table public.votes from public, anon, authenticated;
revoke all on table public.guesses from public, anon, authenticated;
revoke all on table public.player_streaks from public, anon, authenticated;
revoke all on table public.presence_pings from public, anon, authenticated;

-- Public read-only policies for non-secret catalog & tallied reveals
drop policy if exists "public_read_games" on public.games;
create policy "public_read_games"
  on public.games for select
  to anon, authenticated
  using (true);

drop policy if exists "public_read_states" on public.states;
create policy "public_read_states"
  on public.states for select
  to anon, authenticated
  using (true);

drop policy if exists "public_read_tallied_rounds" on public.daily_rounds;
create policy "public_read_tallied_rounds"
  on public.daily_rounds for select
  to anon, authenticated
  using (status = 'tallied');

-- Explicit deny policies for private tables so Advisor stays clean
drop policy if exists "deny_public_votes" on public.votes;
create policy "deny_public_votes"
  on public.votes for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "deny_public_guesses" on public.guesses;
create policy "deny_public_guesses"
  on public.guesses for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "deny_public_streaks" on public.player_streaks;
create policy "deny_public_streaks"
  on public.player_streaks for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "deny_public_presence" on public.presence_pings;
create policy "deny_public_presence"
  on public.presence_pings for all
  to anon, authenticated
  using (false)
  with check (false);
