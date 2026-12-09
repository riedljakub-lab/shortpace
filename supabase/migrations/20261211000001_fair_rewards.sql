-- V10a: splitting one run into many no longer pays more, and a complete week counts run days.
-- Same numbers as PAYING_RUNS in src/config/economy.ts. What was already paid stays paid.
create or replace function public.settle_rewards(p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := private.clamp_today(p_today);
  start date;
  w record;
  planned integer;
  logged integer;
  streak integer := 0;
begin
  perform 1 from public.account where id = me for update;
  select class_chosen_on into start from public.runner_profile where account_id = me;
  if start is null then raise exception 'no runner profile' using errcode = '42501'; end if;

  -- Runs: at least 1 km, the first 2 of a day. The key is "1st, 2nd... run of
  -- that day", not the run's id, so deleting and logging again (or importing a backup) never pays twice.
  insert into public.ledger_entry (account_id, kind, xp, coins, source_key, earned_on)
    select me, 'run', 10 + round(r.distance_km * 2)::integer, 5, 'run:' || r.date || ':' || r.n, r.date
    from (select date, distance_km, row_number() over (partition by date order by created_at, id) n
          from public.run where account_id = me and date between start and today and distance_km >= 1) r
    where r.n <= 2
    on conflict (account_id, source_key) do nothing;

  -- Planned rest days that are over and had no run.
  insert into public.ledger_entry (account_id, kind, xp, coins, source_key, earned_on)
    select me, 'rest-day', 5, 2, 'rest:' || s.date, s.date
    from public.plan_week pw join public.plan_session s on s.plan_week_id = pw.id
    where pw.account_id = me and s.date >= start and s.date < today
      and not exists (select 1 from public.run r where r.account_id = me and r.date = s.date)
    group by s.date having bool_and(s.kind = 'rest')
    on conflict (account_id, source_key) do nothing;

  -- Complete weeks and streaks: only weeks that are fully over.
  for w in select id, week_start from public.plan_week
      where account_id = me and week_start + 6 < today order by week_start loop
    select count(*) into planned from public.plan_session
      where plan_week_id = w.id and kind in ('easy', 'long', 'quality') and date >= start;
    continue when planned = 0; -- neither completes nor breaks a streak
    select count(distinct date) into logged from public.run
      where account_id = me and distance_km >= 1 and date between greatest(w.week_start, start) and w.week_start + 6;
    if logged >= planned or exists (select 1 from public.ledger_entry
        where account_id = me and source_key = 'week:' || w.week_start) then
      streak := streak + 1;
      insert into public.ledger_entry (account_id, kind, xp, coins, source_key, earned_on)
        values (me, 'week-complete', 25, 10 + least(25, (streak - 1) * 5), 'week:' || w.week_start, w.week_start + 6)
        on conflict (account_id, source_key) do nothing;
    else
      streak := 0;
    end if;
  end loop;
end $$;
