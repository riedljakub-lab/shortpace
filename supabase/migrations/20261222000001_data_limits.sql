-- Security audit F-08: one runner cannot fill the database for everyone.
-- Runs are written straight into the table, so the limits live here, not in the app.

-- Pace per km: a 300 km run is the longest the table allows, so 300 splits is the most that means
-- anything.
alter table public.run
  add constraint run_splits_size check (splits is null or cardinality(splits) <= 300);

-- At most 30 runs on one day and 20,000 in all (55 years of a run every day). Real runners come
-- nowhere near either; a script in a loop hits them at once.
create function private.check_run_count() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.run r
      where r.account_id = new.account_id and r.date = new.date and r.id <> new.id) >= 30 then
    raise exception 'too many runs on one day' using errcode = '54000';
  end if;
  if (select count(*) from public.run r
      where r.account_id = new.account_id and r.id <> new.id) >= 20000 then
    raise exception 'too many runs' using errcode = '54000';
  end if;
  return new;
end $$;
revoke all on function private.check_run_count() from public;

-- Also when an existing run is moved to another day or person.
create trigger run_count before insert or update of date, account_id on public.run
  for each row execute function private.check_run_count();
