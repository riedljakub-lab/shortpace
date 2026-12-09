-- Beta without health data: accounts do not keep heart rate. The app stops asking and stops
-- sending it, and this makes the promise hold even if a client forgets: whatever arrives is
-- stored as empty. The columns stay, so turning it back on later (with the explicit-consent
-- screen) is: drop the trigger below.
create function private.drop_heart_rate() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.avg_hr := null;
  new.max_hr := null;
  return new;
end $$;
revoke all on function private.drop_heart_rate() from public;

-- Runs when the row is built, before the "max is not below the average" check.
create trigger drop_heart_rate before insert or update on public.run
  for each row execute function private.drop_heart_rate();

-- Anything already stored (local test data only: the hosted project starts fresh).
update public.run set avg_hr = null, max_hr = null where avg_hr is not null or max_hr is not null;
