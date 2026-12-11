-- A coach can plan up to a year ahead (it was four weeks). Same checks otherwise.
create or replace function public.coach_prepare_week(p_trainee uuid, p_week jsonb, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare monday date := date_trunc('week', private.clamp_today(p_today))::date;
begin
  if not private.coaches(p_trainee) then raise exception 'not your trainee' using errcode = '42501'; end if;
  perform private.store_week(p_trainee, p_week, monday, monday + 364);
end $$;

-- From today until the end of the 52nd week ahead, and only for your own active trainees.
create or replace function private.check_coach_day(p_week uuid, p_date date, p_today date) returns void
language plpgsql stable security definer set search_path = '' as $$
declare today date := private.clamp_today(p_today); owner uuid := private.week_owner(p_week);
begin
  if owner is null or not private.coaches(owner) then
    raise exception 'not your trainee' using errcode = '42501';
  end if;
  if p_date is null or p_date < today or p_date > date_trunc('week', today)::date + 370 then
    raise exception 'day cannot be edited' using errcode = '23514';
  end if;
end $$;
