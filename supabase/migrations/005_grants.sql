-- 005_grants.sql
-- Explicit table & sequence grants for Supabase Data API (service_role + public read-only tables)

grant usage on schema public to service_role, anon, authenticated;

grant select, insert, update, delete on table
  public.games,
  public.states,
  public.daily_rounds,
  public.votes,
  public.guesses,
  public.player_streaks,
  public.presence_pings
to service_role;

grant usage, select on all sequences in schema public to service_role;

grant select on table
  public.games,
  public.states,
  public.daily_rounds
to anon, authenticated;
