-- 006_admin_analytics.sql
-- Visitor tracking, daily traffic aggregates, and admin metrics RPCs

create table if not exists public.daily_traffic_stats (
  utc_date date primary key,
  page_views bigint not null default 0 check (page_views >= 0),
  unique_visitors integer not null default 0 check (unique_visitors >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_visitors (
  utc_date date not null,
  device_id uuid not null,
  origin_country text not null default 'IN',
  origin_label text not null default 'India',
  visit_count integer not null default 1 check (visit_count >= 1),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (utc_date, device_id)
);

create index if not exists idx_daily_visitors_first_seen
  on public.daily_visitors (first_seen_at desc);

create index if not exists idx_daily_visitors_origin
  on public.daily_visitors (utc_date, origin_label);

create index if not exists idx_votes_created_at
  on public.votes (created_at desc);

create index if not exists idx_guesses_created_at
  on public.guesses (created_at desc);

alter table public.daily_traffic_stats enable row level security;
alter table public.daily_visitors enable row level security;

revoke all on table public.daily_traffic_stats from public, anon, authenticated;
revoke all on table public.daily_visitors from public, anon, authenticated;

grant select, insert, update, delete on table
  public.daily_traffic_stats,
  public.daily_visitors
to service_role;

drop policy if exists "deny_public_daily_traffic" on public.daily_traffic_stats;
create policy "deny_public_daily_traffic"
  on public.daily_traffic_stats for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "deny_public_daily_visitors" on public.daily_visitors;
create policy "deny_public_daily_visitors"
  on public.daily_visitors for all
  to anon, authenticated
  using (false)
  with check (false);

-- Record a visit atomically (unique daily visitor + page view counter)
create or replace function public.record_visit(
  p_device_id uuid,
  p_country text default 'IN',
  p_label text default 'India'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_is_new boolean := false;
begin
  insert into public.daily_visitors (
    utc_date,
    device_id,
    origin_country,
    origin_label,
    visit_count,
    first_seen_at,
    last_seen_at
  )
  values (
    v_today,
    p_device_id,
    coalesce(nullif(p_country, ''), 'IN'),
    coalesce(nullif(p_label, ''), 'India'),
    1,
    now(),
    now()
  )
  on conflict (utc_date, device_id) do update
    set
      visit_count = public.daily_visitors.visit_count + 1,
      last_seen_at = now(),
      origin_country = coalesce(nullif(excluded.origin_country, ''), public.daily_visitors.origin_country),
      origin_label = coalesce(nullif(excluded.origin_label, ''), public.daily_visitors.origin_label)
  returning (xmax = 0) into v_is_new;

  insert into public.daily_traffic_stats (
    utc_date,
    page_views,
    unique_visitors,
    updated_at
  )
  values (
    v_today,
    1,
    case when v_is_new then 1 else 0 end,
    now()
  )
  on conflict (utc_date) do update
    set
      page_views = public.daily_traffic_stats.page_views + 1,
      unique_visitors = public.daily_traffic_stats.unique_visitors + case when v_is_new then 1 else 0 end,
      updated_at = now();
end;
$$;

revoke all on function public.record_visit(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_visit(uuid, text, text) to service_role, postgres;
