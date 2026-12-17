-- 002_tally_rpc.sql
-- Atomic midnight UTC round tally, streak scoring, and pg_cron schedules

create or replace function internal.tally_due_rounds()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_round record;
  v_total_votes integer;
  v_total_guessers integer;
  v_correct_guesses integer;
  v_eliminated_code text;
  v_top_breakdown jsonb;
  v_voter_origins jsonb;
  v_remaining_count integer;
  v_winner_code text;
  v_processed integer := 0;
begin
  for v_round in
    select dr.*
    from public.daily_rounds dr
    join public.games g on g.id = dr.game_id
    where dr.status = 'open'
      and dr.ends_at <= now()
      and g.status = 'active'
    order by dr.day_number asc
    for update of dr skip locked
  loop
    select count(*)::integer into v_total_votes
    from public.votes v
    where v.game_id = v_round.game_id
      and v.day_number = v_round.day_number;

    select count(*)::integer into v_total_guessers
    from public.guesses g
    where g.game_id = v_round.game_id
      and g.day_number = v_round.day_number;

    -- Aggregate votes only for currently active states
    with candidate_counts as (
      select
        v.target_state_code as code,
        s.name as name,
        count(*)::integer as votes,
        max(v.id) as last_vote_id
      from public.votes v
      join public.states s on s.code = v.target_state_code
      where v.game_id = v_round.game_id
        and v.day_number = v_round.day_number
        and s.is_active = true
      group by v.target_state_code, s.name
      order by count(*) desc, max(v.id) asc, v.target_state_code asc
      limit 5
    ),
    origin_counts as (
      select
        v.target_state_code,
        v.origin_label,
        count(*)::integer as origin_votes,
        row_number() over (
          partition by v.target_state_code
          order by count(*) desc, v.origin_label asc
        ) as rn
      from public.votes v
      join candidate_counts cc on cc.code = v.target_state_code
      where v.game_id = v_round.game_id
        and v.day_number = v_round.day_number
      group by v.target_state_code, v.origin_label
    ),
    top_with_origins as (
      select
        cc.code,
        cc.name,
        cc.votes,
        cc.last_vote_id,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'label', oc.origin_label,
                'votes', oc.origin_votes
              )
              order by oc.rn asc
            )
            from origin_counts oc
            where oc.target_state_code = cc.code
              and oc.rn <= 5
          ),
          '[]'::jsonb
        ) as origins
      from candidate_counts cc
    )
    select
      (
        select t1.code
        from top_with_origins t1
        order by t1.votes desc, t1.last_vote_id asc, t1.code asc
        limit 1
      ),
      coalesce(
        (
          select jsonb_agg(
            jsonb_build_object(
              'id', t2.code,
              'name', t2.name,
              'votes', t2.votes,
              'origins', t2.origins
            )
            order by t2.votes desc, t2.last_vote_id asc, t2.code asc
          )
          from top_with_origins t2
        ),
        '[]'::jsonb
      ),
      coalesce(
        (
          select jsonb_object_agg(
            t3.code,
            jsonb_build_object(
              'day', v_round.day_number,
              'votes', t3.votes,
              'from', t3.origins,
              'since', floor(extract(epoch from v_round.created_at) * 1000)::bigint
            )
          )
          from top_with_origins t3
        ),
        '{}'::jsonb
      )
    into v_eliminated_code, v_top_breakdown, v_voter_origins;

    -- Mark the #1 state as eliminated (if votes were cast)
    if v_eliminated_code is not null then
      update public.states
      set
        is_active = false,
        eliminated_day = v_round.day_number,
        eliminated_at = now()
      where code = v_eliminated_code
        and is_active = true;
    end if;

    -- Score guesses
    update public.guesses
    set is_correct = (
      v_eliminated_code is not null
      and predicted_state_code = v_eliminated_code
    )
    where game_id = v_round.game_id
      and day_number = v_round.day_number;

    select count(*)::integer into v_correct_guesses
    from public.guesses g
    where g.game_id = v_round.game_id
      and g.day_number = v_round.day_number
      and g.is_correct = true;

    -- Update player streaks
    insert into public.player_streaks (
      device_id,
      current_streak,
      best_streak,
      last_guessed_day,
      last_correct_day,
      updated_at
    )
    select
      g.device_id,
      case when g.is_correct then 1 else 0 end,
      case when g.is_correct then 1 else 0 end,
      v_round.day_number,
      case when g.is_correct then v_round.day_number else null end,
      now()
    from public.guesses g
    where g.game_id = v_round.game_id
      and g.day_number = v_round.day_number
    on conflict (device_id) do update
      set
        current_streak = case
          when excluded.current_streak = 1 then
            case
              when public.player_streaks.last_correct_day = v_round.day_number - 1
                then public.player_streaks.current_streak + 1
              else 1
            end
          else 0
        end,
        best_streak = greatest(
          public.player_streaks.best_streak,
          case
            when excluded.current_streak = 1 then
              case
                when public.player_streaks.last_correct_day = v_round.day_number - 1
                  then public.player_streaks.current_streak + 1
                else 1
              end
            else 0
          end
        ),
        last_guessed_day = excluded.last_guessed_day,
        last_correct_day = coalesce(excluded.last_correct_day, public.player_streaks.last_correct_day),
        updated_at = now();

    -- Close the round
    update public.daily_rounds
    set
      status = 'tallied',
      eliminated_state_code = v_eliminated_code,
      total_votes = v_total_votes,
      total_guessers = v_total_guessers,
      correct_guesses = v_correct_guesses,
      top_breakdown = v_top_breakdown,
      voter_origin_breakdown = v_voter_origins,
      tallied_at = now()
    where id = v_round.id;

    -- Check if <= 1 state remains
    select count(*)::integer, min(s.code)
    into v_remaining_count, v_winner_code
    from public.states s
    where s.is_active = true;

    if v_remaining_count <= 1 then
      update public.games
      set
        status = 'finished',
        winner_state_code = v_winner_code
      where id = v_round.game_id;
    else
      insert into public.daily_rounds (
        game_id,
        day_number,
        utc_date,
        ends_at,
        status
      )
      values (
        v_round.game_id,
        v_round.day_number + 1,
        (v_round.utc_date + 1),
        ((v_round.utc_date + 2)::timestamp at time zone 'UTC'),
        'open'
      )
      on conflict (game_id, day_number) do nothing;

      update public.games
      set current_day = v_round.day_number + 1
      where id = v_round.game_id;
    end if;

    v_processed := v_processed + 1;
  end loop;

  return v_processed;
end;
$$;

grant usage on schema internal to service_role, postgres;
grant execute on function internal.tally_due_rounds() to service_role, postgres;

-- Safe wrapper callable only by service_role / postgres
create or replace function public.run_due_tallies()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return internal.tally_due_rounds();
end;
$$;

revoke all on function public.run_due_tallies() from public, anon, authenticated;
grant execute on function public.run_due_tallies() to service_role, postgres;

-- Aggregate helper for current day's secret total (safe count only, no per-state totals)
create or replace function public.get_open_round_vote_count(p_game_id bigint, p_day_number integer)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select count(*)::integer
  from public.votes
  where game_id = p_game_id
    and day_number = p_day_number;
$$;

revoke all on function public.get_open_round_vote_count(bigint, integer) from public, anon, authenticated;
grant execute on function public.get_open_round_vote_count(bigint, integer) to service_role, postgres;

-- Schedule UTC midnight tally and 5-minute stale presence cleanup
do $$
begin
  perform cron.unschedule('last-standing-midnight-tally');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'last-standing-midnight-tally',
  '0 0 * * *',
  $$select internal.tally_due_rounds();$$
);

do $$
begin
  perform cron.unschedule('last-standing-presence-cleanup');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'last-standing-presence-cleanup',
  '*/5 * * * *',
  $$delete from public.presence_pings where last_seen_at < now() - interval '5 minutes';$$
);
