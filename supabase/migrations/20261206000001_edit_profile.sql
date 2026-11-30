-- V6: editing your profile after onboarding.

-- One answer, two uses: the avatar's body follows the race category, whoever changes it.
create function private.body_follows_category() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.avatar set body = case new.sex when 'women' then 'female' else 'male' end
    where account_id = new.account_id;
  return new;
end $$;
create trigger body_follows_category after update of sex on public.runner_profile
  for each row when (old.sex is distinct from new.sex) execute function private.body_follows_category();

-- Unticking "coach" while people train with you would leave them with a coach who has no screens.
create function private.keep_coach() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.coaching c where c.coach_id = new.id and c.status = 'active') then
    raise exception 'has active trainees' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger keep_coach before update of is_coach on public.account
  for each row when (old.is_coach and not new.is_coach) execute function private.keep_coach();
revoke all on function private.body_follows_category(), private.keep_coach() from public;

-- All or nothing, with the caller's own rights. Distance, start date and shorts have their own rules.
create function public.update_my_profile(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid(); a jsonb := p -> 'avatar'; r jsonb := p -> 'runner';
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  update public.account set nickname = btrim(p ->> 'nickname'), real_name = btrim(p ->> 'real_name'),
    is_coach = (p ->> 'is_coach')::boolean where id = me;
  if not found then raise exception 'no account' using errcode = '23503'; end if;
  update public.runner_profile set sex = r ->> 'sex', birth_year = (r ->> 'birth_year')::smallint,
    category = r ->> 'category',
    run_days = array(select jsonb_array_elements_text(r -> 'run_days')), long_run_day = r ->> 'long_run_day',
    goal_pace_s = (r ->> 'goal_pace_s')::integer, goal_status = r ->> 'goal_status' where account_id = me;
  if not found then raise exception 'no runner profile' using errcode = '23503'; end if;
  update public.avatar set body = case r ->> 'sex' when 'women' then 'female' else 'male' end,
    class = a ->> 'class', skin = a ->> 'skin', hair = a ->> 'hair', hair_color = a ->> 'hair_color',
    facial_hair = a ->> 'facial_hair', shirt_color = a ->> 'shirt_color',
    shoe_type = a ->> 'shoe_type', shoe_color = a ->> 'shoe_color' where account_id = me;
  if not found then raise exception 'no avatar' using errcode = '23503'; end if;
end $$;
revoke all on function public.update_my_profile(jsonb) from public, anon;
grant execute on function public.update_my_profile(jsonb) to authenticated;
