-- ShortPace v2 core schema. Passwords are NOT here: Supabase Auth keeps a salted hash in auth.users.
-- Never edit this file after it is committed; add a new migration instead.

create schema private; -- helpers the API can never call directly
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------- tables ----------
create table public.account (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (nickname = btrim(nickname) and char_length(nickname) between 2 and 24),
  real_name text not null check (char_length(btrim(real_name)) between 2 and 80),
  is_coach boolean not null default false, -- opens the coach screens; grants NO data access by itself
  last_seen_level smallint check (last_seen_level between 1 and 10),
  created_at timestamptz not null default now()
);
create unique index account_nickname_unique on public.account (lower(nickname));

create table public.avatar (
  account_id uuid primary key references public.account (id) on delete cascade,
  body text not null check (body in ('male', 'female')),
  class text not null check (class in ('trail-runner', 'street', 'gym', 'marathon', 'old-shirt')),
  skin text not null, hair text not null, hair_color text not null,
  facial_hair text not null default 'none',
  shirt_color text not null, shorts_style text not null,
  shoe_type text not null check (shoe_type in ('street', 'all-terrain', 'hill')),
  shoe_color text not null
);

create table public.runner_profile (
  account_id uuid primary key references public.account (id) on delete cascade,
  sex text not null check (sex in ('men', 'women')),
  birth_year smallint not null,
  age_category text not null, -- always set by the trigger below
  distance_class text not null check (distance_class in ('5k', '10k', 'half', 'marathon')),
  category text not null check (category in ('trail', 'ultra-trail', 'universal', 'asphalt')),
  has_data boolean not null,
  run_days text[] not null check (
    cardinality(run_days) between 2 and 7
    and run_days <@ array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
  long_run_day text not null check (long_run_day = any (run_days)),
  baseline jsonb not null default '{"kind":"unknown"}',
  longest_run_km numeric(6, 2) check (longest_run_km >= 0),
  can_run_30_min boolean, ran_regularly_3_months boolean, -- null = derive from runs
  goal_pace_s integer not null check (goal_pace_s between 150 and 900),
  goal_elevation_m integer check (goal_elevation_m >= 0),
  goal_status text not null default 'unchecked'
    check (goal_status in ('unchecked', 'realistic', 'over-ambitious')),
  class_chosen_on date not null default current_date
);

create table public.run (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.account (id) on delete cascade,
  date date not null,
  distance_km numeric(6, 2) not null check (distance_km > 0 and distance_km <= 300),
  duration_s integer not null check (duration_s > 0),
  elevation_gain_m integer check (elevation_gain_m >= 0), -- null = unknown, 0 = flat
  type text not null check (type in ('easy', 'long', 'fast', 'race')),
  effort smallint not null check (effort between 1 and 10),
  avg_hr smallint check (avg_hr between 30 and 250),
  notes text check (char_length(notes) <= 500),
  splits integer[],
  source text not null check (source in ('manual', 'garmin')),
  created_at timestamptz not null default now()
);
create index run_account_date on public.run (account_id, date desc);

create table public.plan_week (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.account (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  unique (account_id, week_start)
);

create table public.plan_session (
  id uuid primary key default gen_random_uuid(),
  plan_week_id uuid not null references public.plan_week (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('easy', 'long', 'quality', 'strength', 'rest')),
  title text not null check (char_length(title) between 1 and 80),
  detail text not null default '' check (char_length(detail) <= 1000),
  target_km numeric(6, 2) check (target_km > 0),
  target_min integer check (target_min > 0),
  edited_by uuid references public.account (id) on delete set null,
  edited_at timestamptz
);
create index plan_session_week on public.plan_session (plan_week_id);

create table public.coaching (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.account (id) on delete cascade,
  trainee_id uuid not null references public.account (id) on delete cascade,
  status text not null check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  check (coach_id <> trainee_id),
  check ((status = 'ended') = (ended_at is not null))
);
create unique index one_active_coach on public.coaching (trainee_id) where status = 'active';
create index coaching_coach on public.coaching (coach_id);

create table public.invitation ( -- no API access until V9
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.account (id) on delete cascade,
  code_hash text not null unique, -- never the code itself
  expires_at timestamptz not null,
  accepted_by uuid references public.account (id) on delete set null
);
create index invitation_coach on public.invitation (coach_id);

create table public.conversation (
  id uuid primary key default gen_random_uuid(),
  coaching_id uuid not null unique references public.coaching (id) on delete cascade
);

create table public.message (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversation (id) on delete cascade,
  sender_id uuid not null references public.account (id) on delete cascade,
  kind text not null check (kind in ('text', 'voice')),
  body text check (char_length(body) between 1 and 4000),
  voice_path text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check ((kind = 'text' and body is not null and voice_path is null)
      or (kind = 'voice' and voice_path is not null and body is null))
);
create index message_conversation on public.message (conversation_id, created_at);

create table public.ledger_entry ( -- append-only; written by database functions only (V3)
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.account (id) on delete cascade,
  kind text not null,
  xp integer not null default 0 check (xp >= 0),
  coins integer not null default 0,
  source_key text not null, -- stops the same reward being paid twice
  created_at timestamptz not null default now(),
  unique (account_id, source_key)
);

-- ---------- triggers ----------
create function private.set_age_category() returns trigger
language plpgsql set search_path = '' as $$
declare
  age integer := extract(year from current_date)::integer - new.birth_year;
  lower_age integer;
begin
  if age < 18 or age > 110 then
    raise exception 'birth_year out of range (18+ only)' using errcode = '23514';
  end if;
  lower_age := case when age < 35 then 18 else least(age - age % 5, 90) end;
  new.age_category := (case new.sex when 'women' then 'W' else 'M' end) || lower_age;
  return new;
end $$;
create trigger age_category before insert or update on public.runner_profile
  for each row execute function private.set_age_category();

create function private.check_coach() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.account a where a.id = new.coach_id and a.is_coach) then
    raise exception 'this account is not a coach' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger coach_only before insert on public.coaching
  for each row execute function private.check_coach();

create function private.stamp_session() returns trigger
language plpgsql security definer set search_path = '' as $$
declare start date;
begin
  select w.week_start into start from public.plan_week w where w.id = new.plan_week_id;
  if new.date < start or new.date > start + 6 then
    raise exception 'session is outside its week' using errcode = '23514';
  end if;
  new.edited_by := auth.uid(); -- the browser cannot fake who edited
  new.edited_at := now();
  return new;
end $$;
create trigger stamp before insert or update on public.plan_session
  for each row execute function private.stamp_session();

-- ---------- who may see whom ----------
create function private.coaches(trainee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coaching c
    where c.coach_id = (select auth.uid()) and c.trainee_id = trainee and c.status = 'active')
$$;
create function private.coached_by(coach uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coaching c
    where c.trainee_id = (select auth.uid()) and c.coach_id = coach and c.status = 'active')
$$;
create function private.week_owner(week uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select w.account_id from public.plan_week w where w.id = week
$$;
-- The trainee keeps the history; the coach loses it the moment coaching ends.
create function private.can_read_chat(conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation v join public.coaching c on c.id = v.coaching_id
    where v.id = conv and ((select auth.uid()) = c.trainee_id
      or ((select auth.uid()) = c.coach_id and c.status = 'active')))
$$;
create function private.can_write_chat(conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation v join public.coaching c on c.id = v.coaching_id
    where v.id = conv and c.status = 'active' and (select auth.uid()) in (c.trainee_id, c.coach_id))
$$;
revoke all on all functions in schema private from public;
grant execute on function private.coaches(uuid), private.coached_by(uuid), private.week_owner(uuid),
  private.can_read_chat(uuid), private.can_write_chat(uuid) to authenticated;

-- Either side can end coaching. There is deliberately no API to start it until V9.
create function public.end_coaching(coaching_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.coaching c set status = 'ended', ended_at = now()
    where c.id = end_coaching.coaching_id and c.status = 'active'
      and (select auth.uid()) in (c.coach_id, c.trainee_id);
  if not found then raise exception 'no such coaching' using errcode = '42501'; end if;
end $$;

-- Only the receiver can mark messages as read.
create function public.mark_read(conv uuid) returns void
language sql security definer set search_path = '' as $$
  update public.message m set read_at = now()
    where m.conversation_id = conv and m.read_at is null
      and m.sender_id <> (select auth.uid()) and private.can_read_chat(conv)
$$;
revoke all on function public.end_coaching(uuid), public.mark_read(uuid) from public, anon;
grant execute on function public.end_coaching(uuid), public.mark_read(uuid) to authenticated;

-- ---------- layer 1: grants ----------
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant select on public.account, public.avatar, public.runner_profile, public.run, public.plan_week,
  public.plan_session, public.coaching, public.conversation, public.message, public.ledger_entry
  to authenticated;
grant insert (id, nickname, real_name, is_coach), update (nickname, real_name, is_coach, last_seen_level)
  on public.account to authenticated;
grant insert, update on public.avatar, public.runner_profile to authenticated;
grant insert, update, delete on public.run to authenticated;
grant insert on public.plan_week to authenticated;
grant insert (plan_week_id, date, kind, title, detail, target_km, target_min),
  update (date, kind, title, detail, target_km, target_min), delete on public.plan_session to authenticated;
grant insert (conversation_id, sender_id, kind, body, voice_path) on public.message to authenticated;

-- ---------- layer 2: row rules ----------
alter table public.account enable row level security;
alter table public.avatar enable row level security;
alter table public.runner_profile enable row level security;
alter table public.run enable row level security;
alter table public.plan_week enable row level security;
alter table public.plan_session enable row level security;
alter table public.coaching enable row level security;
alter table public.invitation enable row level security;
alter table public.conversation enable row level security;
alter table public.message enable row level security;
alter table public.ledger_entry enable row level security;

create policy read on public.account for select to authenticated
  using (id = (select auth.uid()) or private.coaches(id) or private.coached_by(id));
create policy add on public.account for insert to authenticated with check (id = (select auth.uid()));
create policy edit on public.account for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy read on public.avatar for select to authenticated
  using (account_id = (select auth.uid()) or private.coaches(account_id) or private.coached_by(account_id));
create policy add on public.avatar for insert to authenticated with check (account_id = (select auth.uid()));
create policy edit on public.avatar for update to authenticated
  using (account_id = (select auth.uid())) with check (account_id = (select auth.uid()));

create policy read on public.runner_profile for select to authenticated
  using (account_id = (select auth.uid()) or private.coaches(account_id));
create policy add on public.runner_profile for insert to authenticated
  with check (account_id = (select auth.uid()));
create policy edit on public.runner_profile for update to authenticated
  using (account_id = (select auth.uid())) with check (account_id = (select auth.uid()));

create policy read on public.run for select to authenticated
  using (account_id = (select auth.uid()) or private.coaches(account_id));
create policy add on public.run for insert to authenticated with check (account_id = (select auth.uid()));
create policy edit on public.run for update to authenticated
  using (account_id = (select auth.uid())) with check (account_id = (select auth.uid()));
create policy remove on public.run for delete to authenticated using (account_id = (select auth.uid()));

create policy read on public.plan_week for select to authenticated
  using (account_id = (select auth.uid()) or private.coaches(account_id));
create policy add on public.plan_week for insert to authenticated
  with check (account_id = (select auth.uid()));

create policy read on public.plan_session for select to authenticated
  using (private.week_owner(plan_week_id) = (select auth.uid())
    or private.coaches(private.week_owner(plan_week_id)));
create policy add on public.plan_session for insert to authenticated
  with check (private.week_owner(plan_week_id) = (select auth.uid())
    or private.coaches(private.week_owner(plan_week_id)));
create policy edit on public.plan_session for update to authenticated
  using (private.week_owner(plan_week_id) = (select auth.uid())
    or private.coaches(private.week_owner(plan_week_id)));
create policy remove on public.plan_session for delete to authenticated
  using (private.week_owner(plan_week_id) = (select auth.uid())
    or private.coaches(private.week_owner(plan_week_id)));

create policy read on public.coaching for select to authenticated
  using (trainee_id = (select auth.uid()) or (coach_id = (select auth.uid()) and status = 'active'));
create policy read on public.conversation for select to authenticated using (private.can_read_chat(id));
create policy read on public.message for select to authenticated
  using (private.can_read_chat(conversation_id));
create policy send on public.message for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.can_write_chat(conversation_id));
create policy read on public.ledger_entry for select to authenticated
  using (account_id = (select auth.uid()));
-- invitation: no policy on purpose, so nobody can read or write it through the API.
