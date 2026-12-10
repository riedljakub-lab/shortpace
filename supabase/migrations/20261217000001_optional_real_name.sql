-- The real name is optional: only a coach and their runner see it, and nothing needs it.
-- The length rule stays for a name that is given; an empty one is stored as nothing.
alter table public.account alter column real_name drop not null;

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
  -- Heart rate and age are health data: no account without agreeing to the current notice.
  if (p ->> 'consent')::smallint is distinct from private.privacy_version() then
    raise exception 'privacy notice not agreed' using errcode = '22023';
  end if;
  if jsonb_typeof(runs) <> 'array' or jsonb_array_length(runs) > 20000 then
    raise exception 'runs must be a list' using errcode = '22023';
  end if;
  insert into public.account (id, nickname, real_name, is_coach, adult_confirmed_at,
      privacy_consent_version, privacy_consent_at)
    values (me, btrim(p ->> 'nickname'), nullif(btrim(coalesce(p ->> 'real_name', '')), ''),
      coalesce((p ->> 'is_coach')::boolean, false), now(), private.privacy_version(), now());
  insert into public.avatar (account_id, runner) values (me, a ->> 'runner');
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

create or replace function public.update_my_profile(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid(); r jsonb := p -> 'runner';
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  update public.account set nickname = btrim(p ->> 'nickname'), real_name = nullif(btrim(coalesce(p ->> 'real_name', '')), ''),
    is_coach = (p ->> 'is_coach')::boolean where id = me;
  if not found then raise exception 'no account' using errcode = '23503'; end if;
  update public.runner_profile set sex = r ->> 'sex', birth_year = (r ->> 'birth_year')::smallint,
    category = r ->> 'category',
    run_days = array(select jsonb_array_elements_text(r -> 'run_days')), long_run_day = r ->> 'long_run_day',
    goal_pace_s = (r ->> 'goal_pace_s')::integer, goal_status = r ->> 'goal_status' where account_id = me;
  if not found then raise exception 'no runner profile' using errcode = '23503'; end if;
end $$;
