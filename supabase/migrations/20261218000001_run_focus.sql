-- What a fast run was (sprints, hills, intervals), on runs and on planned sessions, so the coach
-- can plan "Hills" and the runner logs it with one tap. Optional everywhere; old rows stay empty.
alter table public.run
  add column focus text check (focus in ('sprints', 'hills', 'intervals')),
  add constraint run_focus_only_fast check (focus is null or type = 'fast');
alter table public.plan_session
  add column focus text check (focus in ('sprints', 'hills', 'intervals')),
  add constraint plan_session_focus_only_quality check (focus is null or kind = 'quality');

-- Same functions as before, carrying focus along.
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
                          avg_hr, max_hr, notes, splits, source, created_at, focus)
    select me, r.date, r.distance_km, r.duration_s, r.elevation_gain_m, r.type, r.effort,
           r.avg_hr, r.max_hr, r.notes, r.splits, r.source, coalesce(r.created_at, now()), r.focus
    from jsonb_to_recordset(p_runs) as r (date date, distance_km numeric, duration_s integer,
      elevation_gain_m integer, type text, effort smallint, avg_hr smallint, max_hr smallint, notes text,
      splits integer[], source text, created_at timestamptz, focus text);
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
      avg_hr, max_hr, notes, splits, source, created_at, focus)
    select me, x.date, x.distance_km, x.duration_s, x.elevation_gain_m, x.type, x.effort,
      x.avg_hr, x.max_hr, x.notes, x.splits, x.source, coalesce(x.created_at, now()), x.focus
    from jsonb_to_recordset(runs) as x (date date, distance_km numeric, duration_s integer,
      elevation_gain_m integer, type text, effort smallint, avg_hr smallint, max_hr smallint, notes text,
      splits integer[], source text, created_at timestamptz, focus text);
end $$;

create or replace function private.store_week(owner uuid, w jsonb, earliest date, latest date) returns void
language plpgsql security definer set search_path = '' as $$
declare monday date := (w ->> 'week_start')::date; week uuid;
begin
  if monday is null or monday < earliest or monday > latest then
    raise exception 'week out of range' using errcode = '23514';
  end if;
  if (select count(distinct s ->> 'date') <> 7 or count(*) <> 7
        or count(*) filter (where s ->> 'kind' in ('easy', 'long', 'quality')) < 2
      from jsonb_array_elements(w -> 'sessions') s) then
    raise exception 'not a full week' using errcode = '23514';
  end if;
  insert into public.plan_week (account_id, week_start) values (owner, monday)
    on conflict (account_id, week_start) do nothing returning id into week;
  if week is null then return; end if;
  perform set_config('shortpace.generating', 'on', true);
  insert into public.plan_session (plan_week_id, date, kind, title, detail, target_km, target_min, focus)
    select week, s.date, s.kind, s.title, coalesce(s.detail, ''), s.target_km, s.target_min, s.focus
    from jsonb_to_recordset(w -> 'sessions') as s (date date, kind text, title text, detail text,
      target_km numeric, target_min integer, focus text);
  perform set_config('shortpace.generating', 'off', true);
end $$;

drop function public.coach_save_session(uuid, date, text, text, text, numeric, integer, date);
create function public.coach_save_session(p_week uuid, p_date date, p_kind text, p_title text,
  p_detail text, p_target_km numeric, p_target_min integer, p_today date, p_focus text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_coach_day(p_week, p_date, p_today);
  insert into public.plan_session (plan_week_id, date, kind, title, detail, target_km, target_min, focus)
    values (p_week, p_date, p_kind, btrim(p_title), coalesce(btrim(p_detail), ''), p_target_km, p_target_min,
      p_focus)
  on conflict (plan_week_id, date) do update set kind = excluded.kind, title = excluded.title,
    detail = excluded.detail, target_km = excluded.target_km, target_min = excluded.target_min,
    focus = excluded.focus;
end $$;

revoke all on function public.coach_save_session(uuid, date, text, text, text, numeric, integer, date, text) from public, anon;
grant execute on function public.coach_save_session(uuid, date, text, text, text, numeric, integer, date, text) to authenticated;
