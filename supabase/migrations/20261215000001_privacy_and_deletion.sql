-- V11: people agree to the privacy notice when they make an account, and the database keeps proof.
-- (Export and account deletion join this file in the next steps.)

-- Which wording of the privacy notice was agreed to, and when. Empty for accounts that are older
-- than the notice (local test accounts only: the hosted project starts fresh).
alter table public.account
  add column privacy_consent_version smallint,
  add column privacy_consent_at timestamptz;

-- Goes up when the notice changes in a way people must agree to again.
-- Keep in step with PRIVACY_VERSION in src/config/privacy.ts.
create function private.privacy_version() returns smallint
language sql immutable set search_path = '' as $$ select 1::smallint $$;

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
  -- Heart rate and age are health data: no account without agreeing to the current notice.
  if (p ->> 'consent')::smallint is distinct from private.privacy_version() then
    raise exception 'privacy notice not agreed' using errcode = '22023';
  end if;
  if jsonb_typeof(runs) <> 'array' or jsonb_array_length(runs) > 20000 then
    raise exception 'runs must be a list' using errcode = '22023';
  end if;
  insert into public.account (id, nickname, real_name, is_coach, adult_confirmed_at,
      privacy_consent_version, privacy_consent_at)
    values (me, btrim(p ->> 'nickname'), btrim(p ->> 'real_name'),
      coalesce((p ->> 'is_coach')::boolean, false), now(), private.privacy_version(), now());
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

-- Everything we hold about the caller, in one JSON file (GDPR access and portability).
-- Only ever auth.uid(): there is no argument to point it at someone else. Voice messages are
-- listed (date, length), not the audio. A chat partner appears by nickname only.
create function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) from public.account a where a.id = me),
    'avatar', (select to_jsonb(v) - 'account_id' from public.avatar v where v.account_id = me),
    'runner_profile', (select to_jsonb(r) - 'account_id' from public.runner_profile r where r.account_id = me),
    'runs', coalesce((select jsonb_agg(to_jsonb(u) - 'account_id' order by u.date, u.created_at)
                      from public.run u where u.account_id = me), '[]'),
    'plan', coalesce((select jsonb_agg(jsonb_build_object(
              'week_start', w.week_start,
              'sessions', coalesce((select jsonb_agg(to_jsonb(s) - 'plan_week_id' order by s.date)
                                    from public.plan_session s where s.plan_week_id = w.id), '[]'))
              order by w.week_start)
            from public.plan_week w where w.account_id = me), '[]'),
    'ledger', coalesce((select jsonb_agg(to_jsonb(l) - 'account_id' order by l.created_at)
                        from public.ledger_entry l where l.account_id = me), '[]'),
    'badges', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'earned_on', b.earned_on)
                                         order by b.earned_on, b.id)
                        from public.badge b where b.account_id = me), '[]'),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object(
              'label', i.label, 'created_at', i.created_at, 'expires_at', i.expires_at,
              'used_at', i.used_at, 'cancelled_at', i.cancelled_at) order by i.created_at)
            from public.invitation i where i.coach_id = me), '[]'),
    'coachings', coalesce((select jsonb_agg(jsonb_build_object(
              'role', case when c.coach_id = me then 'coach' else 'runner' end,
              'other_nickname', o.nickname,
              'status', c.status, 'started_at', c.started_at, 'ended_at', c.ended_at,
              'consent_at', c.consent_at, 'consent_version', c.consent_version)
              order by c.started_at)
            from public.coaching c
            join public.account o on o.id = case when c.coach_id = me then c.trainee_id else c.coach_id end
            where me in (c.coach_id, c.trainee_id)), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
              'with', o.nickname,
              'direction', case when m.sender_id = me then 'sent' else 'received' end,
              'kind', m.kind, 'body', m.body, 'voice_seconds', m.voice_seconds,
              'voice_deleted_at', m.voice_deleted_at,
              'sent_at', m.created_at, 'read_at', m.read_at)
              order by m.created_at)
            from public.message m
            join public.conversation v on v.id = m.conversation_id
            join public.coaching c on c.id = v.coaching_id
            join public.account o on o.id = case when c.coach_id = me then c.trainee_id else c.coach_id end
            where me in (c.coach_id, c.trainee_id)), '[]')
  );
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- Deletes the caller's login. Everything of theirs follows, because every table points at the
-- account with "on delete cascade": profile, runs, plan, ledger, badges, invitations, coachings
-- (so any active coaching ends), and the chats in them (the other person loses the chat too).
-- What stays, on purpose: a runner's own plan and runs when their coach deletes (they are the
-- runner's, not the coach's), and plan edits a coach made (the "edited by" mark just goes blank).
-- Voice files are not rows, so they outlive their messages by up to a day; the cleanup job
-- (voice_to_delete) removes uploads that no message points at.
-- The nickname must be typed as it is, so a stray call can't delete anything.
create function public.delete_my_account(p_nickname text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mine text;
begin
  if me is null then raise exception 'not logged in' using errcode = '42501'; end if;
  select nickname into mine from public.account where id = me;
  -- A login that never finished sign-up has no nickname yet and may always be removed.
  if mine is not null and lower(btrim(coalesce(p_nickname, ''))) is distinct from lower(mine) then
    raise exception 'nickname does not match' using errcode = '22023';
  end if;
  delete from auth.users where id = me;
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
