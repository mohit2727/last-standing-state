-- 003_seed_states.sql
-- Seed all 28 Indian States and 8 Union Territories (36 total) + Season 1 Day 1

insert into public.states (code, name, kind, sort_order) values
  ('AP', 'Andhra Pradesh', 'state', 1),
  ('AR', 'Arunachal Pradesh', 'state', 2),
  ('AS', 'Assam', 'state', 3),
  ('BR', 'Bihar', 'state', 4),
  ('CG', 'Chhattisgarh', 'state', 5),
  ('GA', 'Goa', 'state', 6),
  ('GJ', 'Gujarat', 'state', 7),
  ('HR', 'Haryana', 'state', 8),
  ('HP', 'Himachal Pradesh', 'state', 9),
  ('JH', 'Jharkhand', 'state', 10),
  ('KA', 'Karnataka', 'state', 11),
  ('KL', 'Kerala', 'state', 12),
  ('MP', 'Madhya Pradesh', 'state', 13),
  ('MH', 'Maharashtra', 'state', 14),
  ('MN', 'Manipur', 'state', 15),
  ('ML', 'Meghalaya', 'state', 16),
  ('MZ', 'Mizoram', 'state', 17),
  ('NL', 'Nagaland', 'state', 18),
  ('OD', 'Odisha', 'state', 19),
  ('PB', 'Punjab', 'state', 20),
  ('RJ', 'Rajasthan', 'state', 21),
  ('SK', 'Sikkim', 'state', 22),
  ('TN', 'Tamil Nadu', 'state', 23),
  ('TG', 'Telangana', 'state', 24),
  ('TR', 'Tripura', 'state', 25),
  ('UK', 'Uttarakhand', 'state', 26),
  ('UP', 'Uttar Pradesh', 'state', 27),
  ('WB', 'West Bengal', 'state', 28),
  ('AN', 'Andaman and Nicobar Islands', 'ut', 29),
  ('CH', 'Chandigarh', 'ut', 30),
  ('DH', 'Dadra and Nagar Haveli and Daman and Diu', 'ut', 31),
  ('DL', 'Delhi', 'ut', 32),
  ('JK', 'Jammu and Kashmir', 'ut', 33),
  ('LA', 'Ladakh', 'ut', 34),
  ('LD', 'Lakshadweep', 'ut', 35),
  ('PY', 'Puducherry', 'ut', 36)
on conflict (code) do nothing;

insert into public.games (slug, title, starts_on, current_day, status)
values (
  'season-1',
  'Last standing state',
  (now() at time zone 'UTC')::date,
  1,
  'active'
)
on conflict (slug) do nothing;

insert into public.daily_rounds (game_id, day_number, utc_date, ends_at, status)
select
  g.id,
  1,
  (now() at time zone 'UTC')::date,
  (((now() at time zone 'UTC')::date + 1)::timestamp at time zone 'UTC'),
  'open'
from public.games g
where g.slug = 'season-1'
on conflict (game_id, day_number) do nothing;
