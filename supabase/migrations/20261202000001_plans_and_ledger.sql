-- V3: plan weeks are stored once, and XP and coins live in an append-only ledger.
-- Only the functions below write the ledger. A reward is never taken back or recalculated.

alter table public.ledger_entry
  add column earned_on date not null default current_date,
  add column item text; -- what was bought

-- ---------- closing the side doors ----------
-- Distance and start date decide prices, the 30-day lock and where rewards begin,
-- so the app can no longer write them directly.
revoke insert, update on public.runner_profile from authenticated;
grant insert (account_id, sex, birth_year, distance_class, category, has_data, run_days, long_run_day,
    baseline, longest_run_km, can_run_30_min, ran_regularly_3_months, goal_pace_s, goal_elevation_m),
  update (sex, birth_year, category, has_data, run_days, long_run_day, baseline, longest_run_km,
    can_run_30_min, ran_regularly_3_months, goal_pace_s, goal_elevation_m, goal_status)
  on public.runner_profile to authenticated;

-- Runners cannot rewrite their own plan (rewards depend on it). Their active coach can.
revoke insert on public.plan_week from authenticated;
drop policy add on public.plan_week;
drop policy add on public.plan_session;
drop policy edit on public.plan_session;
drop policy remove on public.plan_session;
create policy add on public.plan_session for insert to authenticated
  with check (private.coaches(private.week_owner(plan_week_id)));
create policy edit on public.plan_session for update to authenticated
  using (private.coaches(private.week_owner(plan_week_id)));
create policy remove on public.plan_session for delete to authenticated
  using (private.coaches(private.week_owner(plan_week_id)));

-- A generated session is not "edited by" anyone: only someone else's change is signed.
create or replace function private.stamp_session() returns trigger
language plpgsql security definer set search_path = '' as $$
declare start date; owner uuid;
begin
  select w.week_start, w.account_id into start, owner
    from public.plan_week w where w.id = new.plan_week_id;
  if new.date < start or new.date > start + 6 then
    raise exception 'session is outside its week' using errcode = '23514';
  end if;
  if auth.uid() is distinct from owner then
    new.edited_by := auth.uid(); -- the browser cannot fake who edited
    new.edited_at := now();
  else
    new.edited_by := null;
    new.edited_at := null;
  end if;
  return new;
end $$;

-- ---------- shop ----------
create table private.shop_item (id text primary key, price integer not null check (price >= 0));
alter table private.shop_item enable row level security;
insert into private.shop_item values ('charcoal', 0), ('cobalt', 40), ('track-red', 40), ('sunset', 40),
  ('volt', 60), ('flamingo', 60), ('racing-stripe', 80), ('checkered', 100);

-- You can only wear what is free or bought, whoever writes the avatar row.
create function private.check_shorts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.shop_item i where i.id = new.shorts_style and (i.price = 0
      or exists (select 1 from public.ledger_entry l
        where l.account_id = new.account_id and l.source_key = 'shorts:' || i.id))) then
    raise exception 'these shorts are not owned' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger owned_shorts before insert or update of shorts_style on public.avatar
  for each row execute function private.check_shorts();

-- The runner's own date may be a day off from the server's, never more.
create function private.clamp_today(p_today date) returns date
language sql stable set search_path = '' as $$
  select least(greatest(coalesce(p_today, current_date), current_date - 1), current_date + 1)
$$;

create function private.balance(who uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(coins), 0) from public.ledger_entry where account_id = who
$$;

create function public.buy_shorts(p_item text, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cost integer;
begin
  perform 1 from public.account where id = me for update; -- two purchases at once wait in line
  if not found then raise exception 'not logged in' using errcode = '42501'; end if;
  select price into cost from private.shop_item where id = p_item and price > 0;
  if cost is null then raise exception 'not for sale' using errcode = '22023'; end if;
  if exists (select 1 from public.ledger_entry where account_id = me and source_key = 'shorts:' || p_item) then
    raise exception 'already owned' using errcode = '23505';
  end if;
  if private.balance(me) < cost then raise exception 'not enough coins' using errcode = '23514'; end if;
  insert into public.ledger_entry (account_id, kind, coins, source_key, item, earned_on)
    values (me, 'shorts', -cost, 'shorts:' || p_item, p_item, private.clamp_today(p_today));
  update public.avatar set shorts_style = p_item where account_id = me; -- put them on
end $$;

create function public.switch_distance(p_to text, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); p public.runner_profile; today date := private.clamp_today(p_today);
begin
  perform 1 from public.account where id = me for update;
  select * into p from public.runner_profile where account_id = me;
  if p.account_id is null then raise exception 'not logged in' using errcode = '42501'; end if;
  if p.distance_class = p_to then raise exception 'already on this distance' using errcode = '23514'; end if;
  if today - p.class_chosen_on < 30 then raise exception 'locked' using errcode = '23514'; end if;
  if private.balance(me) < 100 then raise exception 'not enough coins' using errcode = '23514'; end if;
  insert into public.ledger_entry (account_id, kind, coins, source_key, item, earned_on)
    values (me, 'class-switch', -100, 'switch:' || gen_random_uuid(), p.distance_class || '>' || p_to, today);
  update public.runner_profile set distance_class = p_to where account_id = me;
end $$;

-- ---------- plan ----------
-- Saves weeks that don't exist yet. A stored week is never overwritten.
create function public.save_plan_weeks(p_weeks jsonb, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); start date; w jsonb; monday date; week uuid;
begin
  select class_chosen_on into start from public.runner_profile where account_id = me;
  if start is null then raise exception 'no runner profile' using errcode = '42501'; end if;
  for w in select * from jsonb_array_elements(p_weeks) loop
    monday := (w ->> 'week_start')::date;
    if monday < date_trunc('week', start)::date or monday > private.clamp_today(p_today) then
      raise exception 'week out of range' using errcode = '23514';
    end if;
    if (select count(distinct s ->> 'date') <> 7 or count(*) <> 7
          or count(*) filter (where s ->> 'kind' in ('easy', 'long', 'quality')) < 2
        from jsonb_array_elements(w -> 'sessions') s) then
      raise exception 'not a full week' using errcode = '23514';
    end if;
    insert into public.plan_week (account_id, week_start) values (me, monday)
      on conflict (account_id, week_start) do nothing returning id into week;
    if week is not null then
      insert into public.plan_session (plan_week_id, date, kind, title, detail, target_km, target_min)
        select week, s.date, s.kind, s.title, coalesce(s.detail, ''), s.target_km, s.target_min
        from jsonb_to_recordset(w -> 'sessions') as s (date date, kind text, title text, detail text,
          target_km numeric, target_min integer);
    end if;
  end loop;
end $$;

-- ---------- rewards ----------
-- Pays everything earned and not yet paid. Safe to call any number of times.
-- The amounts repeat src/config/economy.ts; a test fails if the two differ.
create function public.settle_rewards(p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := private.clamp_today(p_today);
  start date;
  w record;
  planned integer;
  logged integer;
  streak integer := 0;
begin
  perform 1 from public.account where id = me for update;
  select class_chosen_on into start from public.runner_profile where account_id = me;
  if start is null then raise exception 'no runner profile' using errcode = '42501'; end if;

  -- Runs. The key is "1st, 2nd... run of that day", not the run's id, so deleting and
  -- logging again (or importing a backup) never pays twice.
  insert into public.ledger_entry (account_id, kind, xp, coins, source_key, earned_on)
    select me, 'run', 10 + round(r.distance_km * 2)::integer, 5, 'run:' || r.date || ':' || r.n, r.date
    from (select date, distance_km, row_number() over (partition by date order by created_at, id) n
          from public.run where account_id = me and date between start and today) r
    on conflict (account_id, source_key) do nothing;

  -- Planned rest days that are over and had no run.
  insert into public.ledger_entry (account_id, kind, xp, coins, source_key, earned_on)
    select me, 'rest-day', 5, 2, 'rest:' || s.date, s.date
    from public.plan_week pw join public.plan_session s on s.plan_week_id = pw.id
    where pw.account_id = me and s.date >= start and s.date < today
      and not exists (select 1 from public.run r where r.account_id = me and r.date = s.date)
    group by s.date having bool_and(s.kind = 'rest')
    on conflict (account_id, source_key) do nothing;

  -- Complete weeks and streaks: only weeks that are fully over.
  for w in select id, week_start from public.plan_week
      where account_id = me and week_start + 6 < today order by week_start loop
    select count(*) into planned from public.plan_session
      where plan_week_id = w.id and kind in ('easy', 'long', 'quality') and date >= start;
    continue when planned = 0; -- neither completes nor breaks a streak
    select count(*) into logged from public.run
      where account_id = me and date between greatest(w.week_start, start) and w.week_start + 6;
    if logged >= planned or exists (select 1 from public.ledger_entry
        where account_id = me and source_key = 'week:' || w.week_start) then
      streak := streak + 1;
      insert into public.ledger_entry (account_id, kind, xp, coins, source_key, earned_on)
        values (me, 'week-complete', 25, 10 + least(25, (streak - 1) * 5), 'week:' || w.week_start, w.week_start + 6)
        on conflict (account_id, source_key) do nothing;
    else
      streak := 0;
    end if;
  end loop;
end $$;

-- A backup no longer changes distance or start date: that would skip the lock and the price.
create or replace function public.replace_my_data(p_runs jsonb, p_profile jsonb default null) returns void
language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  if jsonb_typeof(p_runs) is distinct from 'array' then
    raise exception 'runs must be a list' using errcode = '22023';
  end if;
  perform 1 from public.runner_profile where account_id = me for update;
  delete from public.run where account_id = me;
  insert into public.run (account_id, date, distance_km, duration_s, elevation_gain_m, type, effort,
                          avg_hr, notes, splits, source, created_at)
    select me, r.date, r.distance_km, r.duration_s, r.elevation_gain_m, r.type, r.effort,
           r.avg_hr, r.notes, r.splits, r.source, coalesce(r.created_at, now())
    from jsonb_to_recordset(p_runs) as r (date date, distance_km numeric, duration_s integer,
      elevation_gain_m integer, type text, effort smallint, avg_hr smallint, notes text,
      splits integer[], source text, created_at timestamptz);
  if p_profile is not null then
    update public.runner_profile p set
      sex = coalesce(p_profile ->> 'sex', p.sex),
      birth_year = coalesce((p_profile ->> 'birth_year')::smallint, p.birth_year),
      run_days = case when p_profile ? 'run_days'
        then array(select jsonb_array_elements_text(p_profile -> 'run_days')) else p.run_days end,
      long_run_day = coalesce(p_profile ->> 'long_run_day', p.long_run_day),
      baseline = coalesce(p_profile -> 'baseline', p.baseline),
      longest_run_km = coalesce((p_profile ->> 'longest_run_km')::numeric, p.longest_run_km),
      can_run_30_min = coalesce((p_profile ->> 'can_run_30_min')::boolean, p.can_run_30_min),
      ran_regularly_3_months =
        coalesce((p_profile ->> 'ran_regularly_3_months')::boolean, p.ran_regularly_3_months),
      goal_pace_s = coalesce((p_profile ->> 'goal_pace_s')::integer, p.goal_pace_s)
    where p.account_id = me;
    if not found then raise exception 'no runner profile' using errcode = '23503'; end if;
  end if;
end $$;

revoke all on function private.check_shorts(), private.clamp_today(date), private.balance(uuid) from public;
revoke all on function public.buy_shorts(text, date), public.switch_distance(text, date),
  public.save_plan_weeks(jsonb, date), public.settle_rewards(date) from public, anon;
grant execute on function public.buy_shorts(text, date), public.switch_distance(text, date),
  public.save_plan_weeks(jsonb, date), public.settle_rewards(date) to authenticated;
