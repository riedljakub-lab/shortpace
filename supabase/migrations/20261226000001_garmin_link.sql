-- Garmin connection, part 1: who may connect, the short-lived login state, and the link itself.
-- Everything sits in `private`. Only the server functions (service role) can call the functions
-- that touch it; the browser gets two read-only answers: may I connect, and am I connected.

-- Garmin is switched on for a few accounts first. The owner adds them by hand.
create table private.garmin_allow (
  account_id uuid primary key references public.account (id) on delete cascade
);

-- One login attempt: the random state Garmin sends back and the PKCE verifier. Used once,
-- good for 10 minutes, and only for the account that started it.
create table private.garmin_oauth_state (
  state text primary key check (state ~ '^[A-Za-z0-9_-]{43}$'),
  account_id uuid not null references public.account (id) on delete cascade,
  verifier text not null check (verifier ~ '^[A-Za-z0-9._~-]{43,128}$'),
  created_at timestamptz not null default now()
);
create index garmin_oauth_state_account on private.garmin_oauth_state (account_id, created_at);

-- The link. Tokens arrive already encrypted by the server functions (AES-GCM, key only in
-- their secrets), so the database never holds a usable token.
create table private.garmin_link (
  account_id uuid primary key references public.account (id) on delete cascade,
  -- One Garmin account feeds one ShortPace account, never two.
  garmin_user_id text not null unique check (garmin_user_id ~ '^[A-Za-z0-9-]{1,100}$'),
  access_token text not null check (char_length(access_token) between 20 and 8000),
  refresh_token text not null check (char_length(refresh_token) between 20 and 8000),
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz not null,
  permissions text[] not null default '{}' check (cardinality(permissions) <= 20),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

revoke all on private.garmin_allow, private.garmin_oauth_state, private.garmin_link
  from public, anon, authenticated;

-- ---------- for the server functions only ----------

-- Starts a login. 'ok', 'not-allowed' or 'too-many' (5 starts in 10 minutes).
create function public.garmin_begin(p_account uuid, p_state text, p_verifier text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.garmin_allow where account_id = p_account) then
    return 'not-allowed';
  end if;
  delete from private.garmin_oauth_state where created_at < now() - interval '10 minutes';
  if (select count(*) from private.garmin_oauth_state where account_id = p_account) >= 5 then
    return 'too-many';
  end if;
  insert into private.garmin_oauth_state (state, account_id, verifier) values (p_state, p_account, p_verifier);
  return 'ok';
end $$;

-- Finishes a login: the verifier, once, only for its own account and only while fresh.
create function public.garmin_take_state(p_account uuid, p_state text) returns text
language sql security definer set search_path = '' as $$
  delete from private.garmin_oauth_state
  where state = p_state and account_id = p_account and created_at >= now() - interval '10 minutes'
  returning verifier
$$;

-- 'saved', or 'taken' when this Garmin account already feeds another ShortPace account.
create function public.garmin_save_link(p_account uuid, p_user_id text, p_access text, p_refresh text,
  p_access_expires timestamptz, p_refresh_expires timestamptz, p_permissions text[]) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.garmin_link where garmin_user_id = p_user_id and account_id <> p_account) then
    return 'taken';
  end if;
  insert into private.garmin_link (account_id, garmin_user_id, access_token, refresh_token,
      access_expires_at, refresh_expires_at, permissions)
    values (p_account, p_user_id, p_access, p_refresh, p_access_expires, p_refresh_expires, p_permissions)
  on conflict (account_id) do update set garmin_user_id = excluded.garmin_user_id,
    access_token = excluded.access_token, refresh_token = excluded.refresh_token,
    access_expires_at = excluded.access_expires_at, refresh_expires_at = excluded.refresh_expires_at,
    permissions = excluded.permissions, connected_at = now(), updated_at = now();
  return 'saved';
end $$;

-- The sealed tokens, for disconnecting.
create function public.garmin_link_of(p_account uuid)
  returns table (access_token text, refresh_token text, access_expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select access_token, refresh_token, access_expires_at from private.garmin_link where account_id = p_account
$$;

create function public.garmin_forget(p_account uuid) returns void
language sql security definer set search_path = '' as $$
  delete from private.garmin_link where account_id = p_account;
  delete from private.garmin_oauth_state where account_id = p_account;
$$;

revoke all on function public.garmin_begin(uuid, text, text), public.garmin_take_state(uuid, text),
  public.garmin_save_link(uuid, text, text, text, timestamptz, timestamptz, text[]),
  public.garmin_link_of(uuid), public.garmin_forget(uuid) from public, anon, authenticated;
grant execute on function public.garmin_begin(uuid, text, text), public.garmin_take_state(uuid, text),
  public.garmin_save_link(uuid, text, text, text, timestamptz, timestamptz, text[]),
  public.garmin_link_of(uuid), public.garmin_forget(uuid) to service_role;

-- ---------- for the browser ----------

create function public.garmin_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.garmin_allow where account_id = auth.uid())
$$;

-- Connected since when, and whether the runner lets Garmin export activities. No ids, no tokens.
create function public.my_garmin() returns table (connected_at timestamptz, activity_export boolean)
language sql stable security definer set search_path = '' as $$
  select connected_at, 'ACTIVITY_EXPORT' = any (permissions) from private.garmin_link where account_id = auth.uid()
$$;

revoke all on function public.garmin_allowed(), public.my_garmin() from public, anon;
grant execute on function public.garmin_allowed(), public.my_garmin() to authenticated;
