-- V10b: badges. Once earned, always kept. They bring no XP or coins, and only their owner sees
-- them (a coach does not: XP, coins, badges and streaks are on the consent screen's "won't see").
create table private.badge_kind (id text primary key);
alter table private.badge_kind enable row level security;
insert into private.badge_kind values ('first-run'), ('run-5k'), ('run-10k'), ('run-half'),
  ('total-100'), ('total-500'), ('climb-1000'), ('week-1'), ('streak-4'), ('streak-12'),
  ('rest-10'), ('easy-10');

create table public.badge (
  account_id uuid not null references public.account (id) on delete cascade,
  id text not null references private.badge_kind (id),
  earned_on date not null,
  primary key (account_id, id)
);
alter table public.badge enable row level security;
create policy read on public.badge for select to authenticated using (account_id = (select auth.uid()));
revoke all on public.badge from anon, authenticated;
grant select on public.badge to authenticated;

-- The rules live in the app (src/domain/badges.ts): runs are typed in by hand anyway, so a forged
-- badge is worth nothing. This only accepts known ids, and never deletes or changes a date.
create function public.keep_badges(p_ids text[], p_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.account where id = me) then
    raise exception 'not logged in' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) > 100 then
    raise exception 'bad list' using errcode = '22023';
  end if;
  insert into public.badge (account_id, id, earned_on)
    select me, k.id, private.clamp_today(p_today) from private.badge_kind k where k.id = any (p_ids)
    on conflict do nothing;
end $$;
revoke all on function public.keep_badges(text[], date) from public, anon;
grant execute on function public.keep_badges(text[], date) to authenticated;
