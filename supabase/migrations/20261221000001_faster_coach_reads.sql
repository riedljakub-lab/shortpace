-- "Is this your runner?" was asked once for every row: every run, plan week and plan session a
-- coach opened. Now the coach's runners are listed once per question. Who may read is unchanged.
alter policy read on public.run using (
  account_id = (select auth.uid())
  or account_id in (select c.trainee_id from public.coaching c
    where c.coach_id = (select auth.uid()) and c.status = 'active'));

alter policy read on public.plan_week using (
  account_id = (select auth.uid())
  or account_id in (select c.trainee_id from public.coaching c
    where c.coach_id = (select auth.uid()) and c.status = 'active'));

-- A session is readable exactly when its week is: the rule above decides, in one place.
alter policy read on public.plan_session using (
  exists (select 1 from public.plan_week w where w.id = plan_week_id));
