-- A planned day can carry a template's other targets: a heart-rate range and a climb. They are what
-- the coach asks for, not a measurement of the runner. The note stays in `detail`.
alter table public.plan_session
  add column target_hr_min smallint check (target_hr_min between 30 and 250),
  add column target_hr_max smallint check (target_hr_max between 30 and 250),
  add column target_up_m integer check (target_up_m between 1 and 10000),
  add constraint plan_session_hr_order
    check (target_hr_min is null or target_hr_max is null or target_hr_min <= target_hr_max),
  add constraint plan_session_no_targets_off_days
    check (kind not in ('strength', 'rest')
      or (target_hr_min is null and target_hr_max is null and target_up_m is null));

-- Same checks as before, three more values. All new ones have defaults, so the app that is live
-- while this is applied keeps working.
drop function public.coach_save_session(uuid, date, text, text, text, numeric, integer, date, text);
create function public.coach_save_session(p_week uuid, p_date date, p_kind text, p_title text,
  p_detail text, p_target_km numeric, p_target_min integer, p_today date, p_focus text default null,
  p_hr_min integer default null, p_hr_max integer default null, p_up_m integer default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_coach_day(p_week, p_date, p_today);
  insert into public.plan_session (plan_week_id, date, kind, title, detail, target_km, target_min, focus,
      target_hr_min, target_hr_max, target_up_m)
    values (p_week, p_date, p_kind, btrim(p_title), coalesce(btrim(p_detail), ''), p_target_km,
      p_target_min, p_focus, p_hr_min, p_hr_max, p_up_m)
  on conflict (plan_week_id, date) do update set kind = excluded.kind, title = excluded.title,
    detail = excluded.detail, target_km = excluded.target_km, target_min = excluded.target_min,
    focus = excluded.focus, target_hr_min = excluded.target_hr_min,
    target_hr_max = excluded.target_hr_max, target_up_m = excluded.target_up_m;
end $$;

revoke all on function public.coach_save_session(uuid, date, text, text, text, numeric, integer, date, text,
  integer, integer, integer) from public, anon;
grant execute on function public.coach_save_session(uuid, date, text, text, text, numeric, integer, date, text,
  integer, integer, integer) to authenticated;
