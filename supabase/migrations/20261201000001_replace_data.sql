-- Backup import: replaces the caller's runs (and optionally profile) in ONE transaction,
-- so a failure half-way changes nothing. Runs with the caller's own rights, not more.
create function public.replace_my_data(p_runs jsonb, p_profile jsonb default null) returns void
language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  if jsonb_typeof(p_runs) is distinct from 'array' then
    raise exception 'runs must be a list' using errcode = '22023';
  end if;
  -- Two imports at once wait for each other; otherwise both sets of runs would stay.
  perform 1 from public.runner_profile where account_id = me for update;
  delete from public.run where account_id = me;
  -- New ids on purpose: a backup must never collide with another account's runs.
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
      distance_class = coalesce(p_profile ->> 'distance_class', p.distance_class),
      run_days = case when p_profile ? 'run_days'
        then array(select jsonb_array_elements_text(p_profile -> 'run_days')) else p.run_days end,
      long_run_day = coalesce(p_profile ->> 'long_run_day', p.long_run_day),
      baseline = coalesce(p_profile -> 'baseline', p.baseline),
      longest_run_km = coalesce((p_profile ->> 'longest_run_km')::numeric, p.longest_run_km),
      can_run_30_min = coalesce((p_profile ->> 'can_run_30_min')::boolean, p.can_run_30_min),
      ran_regularly_3_months =
        coalesce((p_profile ->> 'ran_regularly_3_months')::boolean, p.ran_regularly_3_months),
      goal_pace_s = coalesce((p_profile ->> 'goal_pace_s')::integer, p.goal_pace_s),
      class_chosen_on = coalesce((p_profile ->> 'class_chosen_on')::date, p.class_chosen_on)
    where p.account_id = me;
    if not found then raise exception 'no runner profile' using errcode = '23503'; end if;
  end if;
end $$;
revoke all on function public.replace_my_data(jsonb, jsonb) from public, anon;
grant execute on function public.replace_my_data(jsonb, jsonb) to authenticated;
