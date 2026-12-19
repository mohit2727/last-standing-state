-- 008_admin_reset_rpc.sql
-- Admin-only season reset RPC to clear votes/days/guesses and restart cleanly on Day 1

create or replace function public.reset_game_season(
  p_clear_traffic boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_game_id bigint;
  v_today date := (now() at time zone 'UTC')::date;
  v_ends timestamptz := (((now() at time zone 'UTC')::date + 1)::timestamp at time zone 'UTC');
  v_votes_cleared integer := 0;
  v_guesses_cleared integer := 0;
  v_rounds_cleared integer := 0;
  v_streaks_cleared integer := 0;
  v_states_restored integer := 0;
  v_visitors_cleared integer := 0;
  v_traffic_cleared integer := 0;
begin
  select id
  into v_game_id
  from public.games
  where slug = 'season-1'
  for update;

  if v_game_id is null then
    raise exception 'Game season-1 not found';
  end if;

  delete from public.votes where game_id = v_game_id;
  get diagnostics v_votes_cleared = row_count;

  delete from public.guesses where game_id = v_game_id;
  get diagnostics v_guesses_cleared = row_count;

  delete from public.daily_rounds where game_id = v_game_id;
  get diagnostics v_rounds_cleared = row_count;

  delete from public.player_streaks where true;
  get diagnostics v_streaks_cleared = row_count;

  update public.states
  set
    is_active = true,
    eliminated_day = null,
    eliminated_at = null
  where is_active = false
    or eliminated_day is not null
    or eliminated_at is not null;
  get diagnostics v_states_restored = row_count;

  update public.games
  set
    starts_on = v_today,
    current_day = 1,
    status = 'active',
    winner_state_code = null
  where id = v_game_id;

  insert into public.daily_rounds (
    game_id,
    day_number,
    utc_date,
    ends_at,
    status
  )
  values (
    v_game_id,
    1,
    v_today,
    v_ends,
    'open'
  );

  if coalesce(p_clear_traffic, true) then
    delete from public.daily_visitors where true;
    get diagnostics v_visitors_cleared = row_count;

    delete from public.daily_traffic_stats where true;
    get diagnostics v_traffic_cleared = row_count;
  end if;

  return jsonb_build_object(
    'ok', true,
    'current_day', 1,
    'starts_on', to_char(v_today, 'YYYY-MM-DD'),
    'votes_cleared', v_votes_cleared,
    'guesses_cleared', v_guesses_cleared,
    'rounds_cleared', v_rounds_cleared,
    'streaks_cleared', v_streaks_cleared,
    'states_restored', v_states_restored,
    'visitors_cleared', v_visitors_cleared,
    'traffic_cleared', v_traffic_cleared
  );
end;
$$;

revoke all on function public.reset_game_season(boolean) from public, anon, authenticated;
grant execute on function public.reset_game_season(boolean) to service_role, postgres;
