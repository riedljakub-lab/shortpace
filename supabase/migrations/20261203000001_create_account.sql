-- V4: onboarding creates account, avatar and runner profile in ONE transaction, or nothing.

-- Birth year alone can't tell whether an 18th birthday has passed, so people confirm it.
alter table public.account add column adult_confirmed_at timestamptz;

insert into private.shop_item values ('black', 0), ('navy', 0), ('forest', 0), ('grey', 0);

-- The only way in: no half accounts, no skipped 18+ confirmation, no chosen start date.
revoke insert on public.account, public.avatar, public.runner_profile from authenticated;

create function public.create_account(p jsonb, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); a jsonb := p -> 'avatar'; r jsonb := p -> 'runner';
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  -- A retry after a lost reply: already done, change nothing.
  if exists (select 1 from public.account where id = me) then return; end if;
  if (p ->> 'adult')::boolean is not true then
    raise exception 'adults only' using errcode = '22023';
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
      goal_pace_s, goal_status, class_chosen_on)
    values (me, r ->> 'sex', (r ->> 'birth_year')::smallint, r ->> 'distance_class', r ->> 'category', false,
      array(select jsonb_array_elements_text(r -> 'run_days')), r ->> 'long_run_day',
      coalesce(r -> 'baseline', '{"kind":"unknown"}'), (r ->> 'longest_run_km')::numeric,
      (r ->> 'can_run_30_min')::boolean, (r ->> 'ran_regularly_3_months')::boolean,
      (r ->> 'goal_pace_s')::integer, coalesce(r ->> 'goal_status', 'unchecked'),
      private.clamp_today(p_today));
end $$;

-- Asked while typing a nickname, before there is a login. Says yes or no, nothing else.
create function public.nickname_free(p_nickname text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.account where lower(nickname) = lower(btrim(p_nickname)))
$$;

revoke all on function public.create_account(jsonb, date) from public, anon;
grant execute on function public.create_account(jsonb, date) to authenticated;
revoke all on function public.nickname_free(text) from public;
grant execute on function public.nickname_free(text) to anon, authenticated;
