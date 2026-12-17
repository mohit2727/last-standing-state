-- 007_admin_metrics_rpc.sql
-- Comprehensive admin analytics RPC (service_role / postgres only)

create or replace function public.get_admin_metrics()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_game record;
  v_today date := (now() at time zone 'UTC')::date;
  v_summary jsonb;
  v_daily jsonb;
  v_hourly jsonb;
  v_today_targets jsonb;
  v_today_guesses jsonb;
  v_top_origins jsonb;
  v_recent jsonb;
begin
  select *
  into v_game
  from public.games
  where slug = 'season-1'
  limit 1;

  if v_game is null then
    return jsonb_build_object('error', 'Game not initialized');
  end if;

  -- Summary KPIs
  with traffic_agg as (
    select
      coalesce(sum(page_views), 0)::bigint as total_page_views,
      coalesce(sum(unique_visitors), 0)::bigint as total_unique_visitors,
      coalesce(avg(page_views), 0)::numeric(12, 2) as avg_daily_visits,
      coalesce(avg(unique_visitors), 0)::numeric(12, 2) as avg_daily_unique_visitors,
      coalesce((select page_views from public.daily_traffic_stats where utc_date = v_today), 0)::bigint as today_page_views,
      coalesce((select unique_visitors from public.daily_traffic_stats where utc_date = v_today), 0)::integer as today_unique_visitors
    from public.daily_traffic_stats
  ),
  vote_agg as (
    select
      count(*)::bigint as total_votes,
      count(*) filter (where day_number = v_game.current_day)::integer as today_votes
    from public.votes
    where game_id = v_game.id
  ),
  guess_agg as (
    select
      count(*)::bigint as total_guesses,
      count(*) filter (where day_number = v_game.current_day)::integer as today_guesses,
      count(*) filter (where is_correct is not null)::bigint as graded_guesses,
      count(*) filter (where is_correct = true)::bigint as correct_guesses
    from public.guesses
    where game_id = v_game.id
  ),
  streak_agg as (
    select
      coalesce(max(best_streak), 0)::integer as top_streak,
      coalesce(avg(current_streak), 0)::numeric(8, 2) as avg_streak
    from public.player_streaks
  ),
  state_agg as (
    select
      count(*) filter (where is_active = true)::integer as active_states,
      count(*) filter (where is_active = false)::integer as eliminated_states
    from public.states
  ),
  online_agg as (
    select greatest(1, count(*)::integer) as online_now
    from public.presence_pings
    where last_seen_at >= now() - interval '2 minutes'
  ),
  day_span as (
    select greatest(1, (v_today - v_game.starts_on + 1))::numeric as days_elapsed
  )
  select jsonb_build_object(
    'total_page_views', t.total_page_views,
    'total_unique_visitors', t.total_unique_visitors,
    'today_page_views', t.today_page_views,
    'today_unique_visitors', t.today_unique_visitors,
    'total_votes_all_time', v.total_votes,
    'total_guesses_all_time', g.total_guesses,
    'today_votes', v.today_votes,
    'today_guesses', g.today_guesses,
    'avg_daily_visits', round((t.total_page_views::numeric / ds.days_elapsed), 1),
    'avg_daily_unique_visitors', round((t.total_unique_visitors::numeric / ds.days_elapsed), 1),
    'avg_daily_votes', round((v.total_votes::numeric / ds.days_elapsed), 1),
    'avg_daily_guesses', round((g.total_guesses::numeric / ds.days_elapsed), 1),
    'guess_accuracy_pct', case
      when g.graded_guesses > 0 then round((g.correct_guesses::numeric * 100.0) / g.graded_guesses, 1)
      else 0
    end,
    'online_now', o.online_now,
    'active_states', s.active_states,
    'eliminated_states', s.eliminated_states,
    'current_day', v_game.current_day,
    'game_status', v_game.status,
    'winner_state_code', v_game.winner_state_code,
    'top_streak', st.top_streak,
    'avg_streak', st.avg_streak
  )
  into v_summary
  from traffic_agg t, vote_agg v, guess_agg g, streak_agg st, state_agg s, online_agg o, day_span ds;

  -- Daily time series
  with dates as (
    select generate_series(v_game.starts_on, v_today, interval '1 day')::date as utc_date
  ),
  votes_by_day as (
    select day_number, count(*)::integer as votes
    from public.votes
    where game_id = v_game.id
    group by day_number
  ),
  guesses_by_day as (
    select
      day_number,
      count(*)::integer as guesses,
      count(*) filter (where is_correct = true)::integer as correct_guesses
    from public.guesses
    where game_id = v_game.id
    group by day_number
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(d.utc_date, 'YYYY-MM-DD'),
        'day_number', dr.day_number,
        'page_views', coalesce(ts.page_views, 0),
        'unique_visitors', coalesce(ts.unique_visitors, 0),
        'votes', coalesce(vb.votes, dr.total_votes, 0),
        'guesses', coalesce(gb.guesses, dr.total_guessers, 0),
        'correct_guesses', coalesce(gb.correct_guesses, dr.correct_guesses, 0),
        'eliminated_code', dr.eliminated_state_code,
        'eliminated_name', s.name
      )
      order by d.utc_date asc
    ),
    '[]'::jsonb
  )
  into v_daily
  from dates d
  left join public.daily_rounds dr
    on dr.game_id = v_game.id and dr.utc_date = d.utc_date
  left join public.daily_traffic_stats ts
    on ts.utc_date = d.utc_date
  left join votes_by_day vb
    on vb.day_number = dr.day_number
  left join guesses_by_day gb
    on gb.day_number = dr.day_number
  left join public.states s
    on s.code = dr.eliminated_state_code;

  -- Last 24h hourly breakdown
  with hours as (
    select generate_series(
      date_trunc('hour', now() - interval '23 hours'),
      date_trunc('hour', now()),
      interval '1 hour'
    ) as bucket
  ),
  v_hr as (
    select date_trunc('hour', created_at) as bucket, count(*)::integer as cnt
    from public.votes
    where game_id = v_game.id
      and created_at >= now() - interval '24 hours'
    group by 1
  ),
  g_hr as (
    select date_trunc('hour', created_at) as bucket, count(*)::integer as cnt
    from public.guesses
    where game_id = v_game.id
      and created_at >= now() - interval '24 hours'
    group by 1
  ),
  vis_hr as (
    select date_trunc('hour', first_seen_at) as bucket, count(*)::integer as cnt
    from public.daily_visitors
    where first_seen_at >= now() - interval '24 hours'
    group by 1
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'hour', to_char(h.bucket at time zone 'UTC', 'HH24:00'),
        'visitors', coalesce(vh.cnt, 0),
        'votes', coalesce(voh.cnt, 0),
        'guesses', coalesce(gh.cnt, 0)
      )
      order by h.bucket asc
    ),
    '[]'::jsonb
  )
  into v_hourly
  from hours h
  left join v_hr voh on voh.bucket = h.bucket
  left join g_hr gh on gh.bucket = h.bucket
  left join vis_hr vh on vh.bucket = h.bucket;

  -- Secret ballot live target distribution for today
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'code', sub.code,
        'name', sub.name,
        'votes', sub.votes
      )
      order by sub.votes desc, sub.code asc
    ),
    '[]'::jsonb
  )
  into v_today_targets
  from (
    select v.target_state_code as code, s.name, count(*)::integer as votes
    from public.votes v
    join public.states s on s.code = v.target_state_code
    where v.game_id = v_game.id
      and v.day_number = v_game.current_day
    group by v.target_state_code, s.name
    order by count(*) desc, v.target_state_code asc
    limit 12
  ) sub;

  -- Today's prediction distribution
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'code', sub.code,
        'name', sub.name,
        'guesses', sub.guesses
      )
      order by sub.guesses desc, sub.code asc
    ),
    '[]'::jsonb
  )
  into v_today_guesses
  from (
    select g.predicted_state_code as code, s.name, count(*)::integer as guesses
    from public.guesses g
    join public.states s on s.code = g.predicted_state_code
    where g.game_id = v_game.id
      and g.day_number = v_game.current_day
    group by g.predicted_state_code, s.name
    order by count(*) desc, g.predicted_state_code asc
    limit 10
  ) sub;

  -- Top visitor & voter origins
  with visitor_origins as (
    select origin_label as label, count(*)::integer as visitors
    from public.daily_visitors
    group by origin_label
  ),
  vote_origins as (
    select origin_label as label, count(*)::integer as votes
    from public.votes
    where game_id = v_game.id
    group by origin_label
  ),
  combined as (
    select
      coalesce(vo.label, vto.label) as label,
      coalesce(vo.visitors, 0) as visitors,
      coalesce(vto.votes, 0) as votes
    from visitor_origins vo
    full outer join vote_origins vto on vto.label = vo.label
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'label', c.label,
        'visitors', c.visitors,
        'votes', c.votes
      )
      order by (c.visitors + c.votes) desc, c.label asc
    ),
    '[]'::jsonb
  )
  into v_top_origins
  from (
    select * from combined
    order by (visitors + votes) desc, label asc
    limit 10
  ) c;

  -- Recent activity feed (with reasons for moderation)
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sub.id,
        'day_number', sub.day_number,
        'target_code', sub.target_state_code,
        'target_name', sub.target_name,
        'origin_label', sub.origin_label,
        'reason', sub.reason,
        'created_at', sub.created_at
      )
      order by sub.id desc
    ),
    '[]'::jsonb
  )
  into v_recent
  from (
    select
      v.id,
      v.day_number,
      v.target_state_code,
      s.name as target_name,
      v.origin_label,
      v.reason,
      v.created_at
    from public.votes v
    join public.states s on s.code = v.target_state_code
    where v.game_id = v_game.id
    order by v.id desc
    limit 40
  ) sub;

  return jsonb_build_object(
    'summary', v_summary,
    'daily_series', v_daily,
    'hourly_series', v_hourly,
    'today_targets', v_today_targets,
    'today_guesses', v_today_guesses,
    'top_origins', v_top_origins,
    'recent_activity', v_recent
  );
end;
$$;

revoke all on function public.get_admin_metrics() from public, anon, authenticated;
grant execute on function public.get_admin_metrics() to service_role, postgres;
