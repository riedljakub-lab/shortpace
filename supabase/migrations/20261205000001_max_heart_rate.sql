-- V5.1: the highest heart rate of a run, next to the average.
alter table public.run
  add column max_hr smallint check (max_hr between 30 and 250),
  add constraint run_max_not_below_avg check (max_hr >= avg_hr);

-- Same functions as before, carrying max_hr along.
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
                          avg_hr, max_hr, notes, splits, source, created_at)
    select me, r.date, r.distance_km, r.duration_s, r.elevation_gain_m, r.type, r.effort,
           r.avg_hr, r.max_hr, r.notes, r.splits, r.source, coalesce(r.created_at, now())
    from jsonb_to_recordset(p_runs) as r (date date, distance_km numeric, duration_s integer,
      elevation_gain_m integer, type text, effort smallint, avg_hr smallint, max_hr smallint, notes text,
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

create or replace function public.create_account(p jsonb, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  a jsonb := p -> 'avatar';
  r jsonb := p -> 'runner';
  runs jsonb := coalesce(p -> 'runs', '[]');
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  -- A retry after a lost reply: already done, change nothing.
  if exists (select 1 from public.account where id = me) then return; end if;
  if (p ->> 'adult')::boolean is not true then
    raise exception 'adults only' using errcode = '22023';
  end if;
  if jsonb_typeof(runs) <> 'array' or jsonb_array_length(runs) > 20000 then
    raise exception 'runs must be a list' using errcode = '22023';
  end if;
  insert into public.account (id, nickname, real_name, is_coach, adult_confirmed_at)
    values (me, btrim(p ->> 'nickname'), btrim(p ->> 'real_name'),
      coalesce((p ->> 'is_coach')::boolean, false), now());
  insert into public.avatar (account_id, body, class, skin, hair, hair_color, facial_hair,
      shirt_color, shorts_style, shoe_type, shoe_color)
    values (me, a ->> 'body', a ->> 'class', a ->> 'skin', a ->> 'hair', a ->> 'hair_color',
      a ->> 'facial_hair', a ->> 'shirt_color', a ->> 'shorts_style', a ->> 'shoe_type', a ->> 'shoe_color');
  insert into public.runner_profile (account_id, sex, birth_year, distance_class, category, has_data,
      run_days, long_run_day, baseline, longest_run_km, can_run_30_min, ran_regularly_3_months,
      goal_pace_s, goal_elevation_m, goal_status, class_chosen_on)
    values (me, r ->> 'sex', (r ->> 'birth_year')::smallint, r ->> 'distance_class', r ->> 'category',
      jsonb_array_length(runs) > 0,
      array(select jsonb_array_elements_text(r -> 'run_days')), r ->> 'long_run_day',
      coalesce(r -> 'baseline', '{"kind":"unknown"}'), (r ->> 'longest_run_km')::numeric,
      (r ->> 'can_run_30_min')::boolean, (r ->> 'ran_regularly_3_months')::boolean,
      (r ->> 'goal_pace_s')::integer, (r ->> 'goal_elevation_m')::integer,
      coalesce(r ->> 'goal_status', 'unchecked'), private.clamp_today(p_today));
  insert into public.run (account_id, date, distance_km, duration_s, elevation_gain_m, type, effort,
      avg_hr, max_hr, notes, splits, source, created_at)
    select me, x.date, x.distance_km, x.duration_s, x.elevation_gain_m, x.type, x.effort,
      x.avg_hr, x.max_hr, x.notes, x.splits, x.source, coalesce(x.created_at, now())
    from jsonb_to_recordset(runs) as x (date date, distance_km numeric, duration_s integer,
      elevation_gain_m integer, type text, effort smallint, avg_hr smallint, max_hr smallint, notes text,
      splits integer[], source text, created_at timestamptz);
end $$;
