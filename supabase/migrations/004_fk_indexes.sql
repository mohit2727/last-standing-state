-- 004_fk_indexes.sql
-- Covering indexes for foreign key columns

create index if not exists idx_games_winner_state
  on public.games (winner_state_code)
  where winner_state_code is not null;

create index if not exists idx_daily_rounds_eliminated_state
  on public.daily_rounds (eliminated_state_code)
  where eliminated_state_code is not null;

create index if not exists idx_votes_target_state
  on public.votes (target_state_code);

create index if not exists idx_guesses_predicted_state
  on public.guesses (predicted_state_code);
