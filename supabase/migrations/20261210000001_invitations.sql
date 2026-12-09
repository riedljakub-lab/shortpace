-- V9a: a coach invites with a code, the runner accepts. Nothing is shared before that.

alter table public.invitation
  add column label text not null default '' check (char_length(label) <= 60), -- only the coach sees it
  add column created_at timestamptz not null default now(),
  add column used_at timestamptz,
  add column cancelled_at timestamptz;
alter table public.coaching
  add column consent_at timestamptz,
  add column consent_version smallint; -- which wording was accepted; empty for pairs made before V9

-- Wrong codes per person. Functions below return a status instead of raising, because a raised
-- error would undo the count and make guessing free.
create table private.wrong_code (account_id uuid not null references public.account (id) on delete cascade,
  at timestamptz not null default now());
create index wrong_code_account on private.wrong_code (account_id, at);
alter table private.wrong_code enable row level security;

create function private.code_hash(p_code text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g'), 'sha256'), 'hex')
$$;

-- 8 characters without look-alikes (no 0 O 1 I L). Bytes that would favour some letters are skipped.
create function private.new_code() returns text
language plpgsql set search_path = '' as $$
declare letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; code text := ''; b integer;
begin
  while length(code) < 8 loop
    b := get_byte(extensions.gen_random_bytes(1), 0);
    if b < 248 then code := code || substr(letters, b % 31 + 1, 1); end if;
  end loop;
  return code;
end $$;

-- The code leaves the database once, here. Only its hash is kept.
create function public.create_invitation(p_label text) returns table (id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text := private.new_code();
begin
  perform 1 from public.account a where a.id = me and a.is_coach for update;
  if not found then raise exception 'coaches only' using errcode = '42501'; end if;
  if (select count(*) from public.invitation i where i.coach_id = me and i.used_at is null
      and i.cancelled_at is null and i.expires_at > now()) >= 20 then
    raise exception 'too many open invitations' using errcode = '54000';
  end if;
  return query insert into public.invitation as i (coach_id, code_hash, label, expires_at)
    values (me, private.code_hash(c), btrim(coalesce(p_label, '')), now() + interval '7 days')
    returning i.id, c, i.expires_at;
end $$;

create function public.my_invitations() returns table (id uuid, label text, created_at timestamptz,
  expires_at timestamptz, expired boolean)
language sql stable security definer set search_path = '' as $$
  select i.id, i.label, i.created_at, i.expires_at, i.expires_at <= now() from public.invitation i
  where i.coach_id = (select auth.uid()) and i.used_at is null and i.cancelled_at is null
    and i.expires_at > now() - interval '7 days'
  order by i.created_at desc
$$;

-- Already cancelled or used is fine: either way it can't be accepted any more.
create function public.cancel_invitation(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.invitation i set cancelled_at = now()
    where i.id = p_id and i.coach_id = (select auth.uid()) and i.used_at is null and i.cancelled_at is null
$$;

-- Finds the invitation and says what stands in the way, for preview and accept alike.
create function private.check_code(p_code text, out status text, out inv public.invitation)
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform 1 from public.account a where a.id = me for update; -- one try at a time
  if not found or not exists (select 1 from public.runner_profile r where r.account_id = me) then
    status := 'no-account'; return;
  end if;
  delete from private.wrong_code w where w.account_id = me and w.at < now() - interval '1 hour';
  if (select count(*) from private.wrong_code w where w.account_id = me) >= 10 then
    status := 'too-many'; return;
  end if;
  select i.* into inv from public.invitation i where i.code_hash = private.code_hash(p_code) for update;
  if inv.id is null then
    insert into private.wrong_code (account_id, at) values (me, now());
    status := 'not-found'; return;
  end if;
  status := case
    when inv.coach_id = me then 'own'
    when inv.used_at is not null and inv.accepted_by = me and exists (select 1 from public.coaching c
      where c.coach_id = inv.coach_id and c.trainee_id = me and c.status = 'active') then 'accepted'
    when inv.used_at is not null then 'used'
    when inv.cancelled_at is not null
      or not exists (select 1 from public.account a where a.id = inv.coach_id and a.is_coach) then 'cancelled'
    when inv.expires_at <= now() then 'expired'
    when exists (select 1 from public.coaching c where c.trainee_id = me and c.status = 'active') then 'has-coach'
    else 'ok' end;
end $$;

create function public.preview_invitation(p_code text)
returns table (status text, coach_nickname text, coach_real_name text)
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not logged in' using errcode = '42501'; end if;
  select * into r from private.check_code(p_code);
  return query select r.status, a.nickname, a.real_name
    from (select 1) x left join public.account a
      on a.id = (r.inv).coach_id and r.status in ('ok', 'accepted', 'has-coach');
end $$;

-- Coaching and chat together, or nothing. A second try after a lost reply says 'accepted'.
create function public.accept_invitation(p_code text, p_consent integer) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r record; inv public.invitation; coaching uuid;
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  if p_consent is null or p_consent < 1 then
    raise exception 'consent is needed' using errcode = '22023';
  end if;
  select * into r from private.check_code(p_code);
  if r.status <> 'ok' then return r.status; end if;
  inv := r.inv;
  insert into public.coaching (coach_id, trainee_id, status, consent_at, consent_version)
    values (inv.coach_id, me, 'active', now(), p_consent) returning id into coaching;
  insert into public.conversation (coaching_id) values (coaching);
  update public.invitation i set used_at = now(), accepted_by = me where i.id = inv.id;
  return 'accepted';
end $$;

revoke all on function private.code_hash(text), private.new_code(), private.check_code(text) from public;
revoke all on function public.create_invitation(text), public.my_invitations(), public.cancel_invitation(uuid),
  public.preview_invitation(text), public.accept_invitation(text, integer) from public, anon;
grant execute on function public.create_invitation(text), public.my_invitations(), public.cancel_invitation(uuid),
  public.preview_invitation(text), public.accept_invitation(text, integer) to authenticated;
