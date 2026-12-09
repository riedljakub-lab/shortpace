-- Pixel runners replace the dress-up avatar: you pick one of 21 runners, nothing else.
-- The shop sells runners, not shorts colours. Coins once spent on shorts are paid back.

-- ---------- the runner you wear ----------
alter table public.avatar add column runner text;
-- Today's five classes keep their names; the gym class splits by body.
update public.avatar set runner = case class
  when 'gym' then case body when 'female' then 'gym-girlie' else 'gym-bro' end
  else class end;
alter table public.avatar alter column runner set not null;

drop trigger owned_shorts on public.avatar;
drop function private.check_shorts();
drop trigger body_follows_category on public.runner_profile;
drop function private.body_follows_category();
drop function public.buy_shorts(text, date);
alter table public.avatar drop column body, drop column class, drop column skin, drop column hair,
  drop column hair_color, drop column facial_hair, drop column shirt_color, drop column shorts_style,
  drop column shoe_type, drop column shoe_color;

-- ---------- what the shop sells (prices are PLACEHOLDER, same as src/config/runners.ts) ----------
delete from private.shop_item;
insert into private.shop_item values
  ('marathon', 0), ('trail-runner', 0), ('street', 0), ('gym-bro', 0), ('gym-girlie', 0),
  ('old-shirt', 0), ('couch-to-5k', 0),
  ('sprinter', 150), ('data-nerd', 150), ('run-club', 150), ('early-bird', 150), ('barefoot', 150),
  ('retro', 150), ('dog-runner', 150), ('triathlete', 150), ('winter', 150),
  ('ultra', 300), ('super-shoe', 300), ('influencer', 300), ('costume', 300), ('medal-collector', 300);

-- You can only wear a runner that is free or bought, whoever writes the avatar row.
create function private.check_runner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.shop_item i where i.id = new.runner and (i.price = 0
      or exists (select 1 from public.ledger_entry l
        where l.account_id = new.account_id and l.source_key = 'runner:' || i.id))) then
    raise exception 'this runner is not owned' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger owned_runner before insert or update of runner on public.avatar
  for each row execute function private.check_runner();

create function public.buy_runner(p_item text, p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cost integer;
begin
  perform 1 from public.account where id = me for update; -- two purchases at once wait in line
  if not found then raise exception 'not logged in' using errcode = '42501'; end if;
  select price into cost from private.shop_item where id = p_item and price > 0;
  if cost is null then raise exception 'not for sale' using errcode = '22023'; end if;
  if exists (select 1 from public.ledger_entry where account_id = me and source_key = 'runner:' || p_item) then
    raise exception 'already owned' using errcode = '23505';
  end if;
  if private.balance(me) < cost then raise exception 'not enough coins' using errcode = '23514'; end if;
  insert into public.ledger_entry (account_id, kind, coins, source_key, item, earned_on)
    values (me, 'runner', -cost, 'runner:' || p_item, p_item, private.clamp_today(p_today));
  update public.avatar set runner = p_item where account_id = me; -- put it on
end $$;
revoke all on function public.buy_runner(text, date) from public, anon;
grant execute on function public.buy_runner(text, date) to authenticated;
revoke all on function private.check_runner() from public;

-- ---------- shorts bought earlier: coins back, once ----------
create function private.pay_back_shorts() returns void
language sql security definer set search_path = '' as $$
  insert into public.ledger_entry (account_id, kind, coins, source_key, item, earned_on)
    select account_id, 'payback', -sum(coins), 'payback:shorts', 'shorts', current_date
    from public.ledger_entry where kind = 'shorts'
    group by account_id having sum(coins) <> 0
  on conflict (account_id, source_key) do nothing
$$;
revoke all on function private.pay_back_shorts() from public;
select private.pay_back_shorts();

-- ---------- account creation and profile editing without the editor ----------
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


-- All or nothing, with the caller's own rights. Distance, start date and the runner have their own rules.
create or replace function public.update_my_profile(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid(); r jsonb := p -> 'runner';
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
end $$;
