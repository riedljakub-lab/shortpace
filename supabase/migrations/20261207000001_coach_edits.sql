-- V7: coaches edit plans through functions only, so every rule holds whatever the browser sends.

create unique index plan_session_day on public.plan_session (plan_week_id, date); -- one session per day

revoke insert, update, delete on public.plan_session from authenticated;
drop policy add on public.plan_session;
drop policy edit on public.plan_session;
drop policy remove on public.plan_session;

-- Generating a week is not editing it, even when the coach's browser does it.
create or replace function private.stamp_session() returns trigger
language plpgsql security definer set search_path = '' as $$
declare start date; owner uuid;
begin
  select w.week_start, w.account_id into start, owner
    from public.plan_week w where w.id = new.plan_week_id;
  if new.date < start or new.date > start + 6 then
    raise exception 'session is outside its week' using errcode = '23514';
  end if;
  if auth.uid() is distinct from owner
      and coalesce(current_setting('shortpace.generating', true), '') <> 'on' then
    new.edited_by := auth.uid(); -- the browser cannot fake who edited
    new.edited_at := now();
  else
    new.edited_by := null;
    new.edited_at := null;
  end if;
  return new;
end $$;

-- Stores one generated week, unless it exists already.
create function private.store_week(owner uuid, w jsonb, earliest date, latest date) returns void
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
  insert into public.plan_session (plan_week_id, date, kind, title, detail, target_km, target_min)
    select week, s.date, s.kind, s.title, coalesce(s.detail, ''), s.target_km, s.target_min
    from jsonb_to_recordset(w -> 'sessions') as s (date date, kind text, title text, detail text,
      target_km numeric, target_min integer);
  perform set_config('shortpace.generating', 'off', true);
end $$;

create or replace function public.save_plan_weeks(p_weeks jsonb, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); start date; w jsonb;
begin
  select class_chosen_on into start from public.runner_profile where account_id = me;
  if start is null then raise exception 'no runner profile' using errcode = '42501'; end if;
  for w in select * from jsonb_array_elements(p_weeks) loop
    perform private.store_week(me, w, date_trunc('week', start)::date, private.clamp_today(p_today));
  end loop;
end $$;

-- The coach starts editing a week: this one or one of the next four.
create function public.coach_prepare_week(p_trainee uuid, p_week jsonb, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare monday date := date_trunc('week', private.clamp_today(p_today))::date;
begin
  if not private.coaches(p_trainee) then raise exception 'not your trainee' using errcode = '42501'; end if;
  perform private.store_week(p_trainee, p_week, monday, monday + 28);
end $$;

-- From today until the end of the fourth week ahead, and only for your own active trainees.
create function private.check_coach_day(p_week uuid, p_date date, p_today date) returns void
language plpgsql stable security definer set search_path = '' as $$
declare today date := private.clamp_today(p_today); owner uuid := private.week_owner(p_week);
begin
  if owner is null or not private.coaches(owner) then
    raise exception 'not your trainee' using errcode = '42501';
  end if;
  if p_date is null or p_date < today or p_date > date_trunc('week', today)::date + 34 then
    raise exception 'day cannot be edited' using errcode = '23514';
  end if;
end $$;

create function public.coach_save_session(p_week uuid, p_date date, p_kind text, p_title text,
  p_detail text, p_target_km numeric, p_target_min integer, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_coach_day(p_week, p_date, p_today);
  insert into public.plan_session (plan_week_id, date, kind, title, detail, target_km, target_min)
    values (p_week, p_date, p_kind, btrim(p_title), coalesce(btrim(p_detail), ''), p_target_km, p_target_min)
  on conflict (plan_week_id, date) do update set kind = excluded.kind, title = excluded.title,
    detail = excluded.detail, target_km = excluded.target_km, target_min = excluded.target_min;
end $$;

create function public.coach_remove_session(p_week uuid, p_date date, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_coach_day(p_week, p_date, p_today);
  delete from public.plan_session where plan_week_id = p_week and date = p_date;
end $$;

revoke all on function private.store_week(uuid, jsonb, date, date),
  private.check_coach_day(uuid, date, date) from public;
revoke all on function public.coach_prepare_week(uuid, jsonb, date),
  public.coach_save_session(uuid, date, text, text, text, numeric, integer, date),
  public.coach_remove_session(uuid, date, date) from public, anon;
grant execute on function public.coach_prepare_week(uuid, jsonb, date),
  public.coach_save_session(uuid, date, text, text, text, numeric, integer, date),
  public.coach_remove_session(uuid, date, date) to authenticated;
