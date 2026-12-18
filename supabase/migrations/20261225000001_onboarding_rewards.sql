-- Getting started pays coins, once per account and step. Every step is checked against stored data,
-- so the browser can't claim one. Same numbers as ONBOARDING in src/config/economy.ts.

-- The run, rest-day and week rewards stay as they were; settle_rewards now pays both.
alter function public.settle_rewards(date) rename to settle_run_rewards;
alter function public.settle_run_rewards(date) set schema private;
revoke all on function private.settle_run_rewards(date) from public, anon, authenticated;

create function public.settle_rewards(p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := private.clamp_today(p_today);
  start date;
begin
  -- Locks the account and refuses anyone without a runner profile.
  perform private.settle_run_rewards(p_today);
  select class_chosen_on into start from public.runner_profile where account_id = me;

  insert into public.ledger_entry (account_id, kind, coins, source_key, earned_on)
    select me, 'onboarding', s.coins, 'onboarding:' || s.step, today
    from (values
      ('runner', 10, true),
      ('goal', 10, true),
      ('coach', 20, exists (select 1 from public.coaching where trainee_id = me and status = 'active')),
      -- Older runs brought in from a watch file: from before the day you started.
      ('history', 20, exists (select 1 from public.run
          where account_id = me and source = 'garmin' and date < start))
    ) s (step, coins, done)
    where s.done
    on conflict (account_id, source_key) do nothing;
end $$;

revoke all on function public.settle_rewards(date) from public, anon;
grant execute on function public.settle_rewards(date) to authenticated;
