-- The coach's template library: a session written once (label, title, note, targets) and put on
-- any runner's day later. Each coach sees and changes only their own.

-- Security audit F-14: Supabase gives anon and authenticated full rights on every new table by
-- default. From here on a new table starts closed; each migration grants what it needs.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

create table public.session_template (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.account (id) on delete cascade,
  tag text not null check (tag in ('zone2', 'long', 'intervals', 'hills', 'sprints', 'race', 'strength', 'rest')),
  title text not null check (title = btrim(title) and char_length(title) between 1 and 80),
  detail text not null default '' check (char_length(detail) <= 1000),
  target_km numeric(6, 2) check (target_km > 0 and target_km <= 300),
  target_min integer check (target_min between 1 and 1440),
  target_hr_min smallint check (target_hr_min between 30 and 250),
  target_hr_max smallint check (target_hr_max between 30 and 250),
  target_up_m integer check (target_up_m between 1 and 10000), -- climb, in metres
  created_at timestamptz not null default now(),
  check (target_hr_min is null or target_hr_max is null or target_hr_min <= target_hr_max),
  -- Rest and strength have no distance, time, heart rate or climb: the note says what to do.
  check (tag not in ('strength', 'rest') or (target_km is null and target_min is null
    and target_hr_min is null and target_hr_max is null and target_up_m is null))
);
create index session_template_coach on public.session_template (coach_id);

-- At most 200 per coach: plenty for a real library, and a script in a loop stops at once.
create function private.check_template_count() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.session_template t
      where t.coach_id = new.coach_id and t.id <> new.id) >= 200 then
    raise exception 'too many templates' using errcode = '54000';
  end if;
  return new;
end $$;
revoke all on function private.check_template_count() from public;
create trigger template_count before insert or update of coach_id on public.session_template
  for each row execute function private.check_template_count();

alter table public.session_template enable row level security;
create policy read on public.session_template for select to authenticated
  using (coach_id = (select auth.uid()));
create policy add on public.session_template for insert to authenticated
  with check (coach_id = (select auth.uid()));
create policy edit on public.session_template for update to authenticated
  using (coach_id = (select auth.uid())) with check (coach_id = (select auth.uid()));
create policy remove on public.session_template for delete to authenticated
  using (coach_id = (select auth.uid()));

-- Not coach_id: it is always the person logged in.
grant select, delete on public.session_template to authenticated;
grant insert (tag, title, detail, target_km, target_min, target_hr_min, target_hr_max, target_up_m),
  update (tag, title, detail, target_km, target_min, target_hr_min, target_hr_max, target_up_m)
  on public.session_template to authenticated;
grant all on public.session_template to service_role;

-- The data export includes the templates too. Same as before, plus 'session_templates'.
create or replace function public.export_my_data() returns jsonb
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
    'session_templates', coalesce((select jsonb_agg(to_jsonb(t) - 'coach_id' order by t.created_at)
                        from public.session_template t where t.coach_id = me), '[]'),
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
              'consent_at', c.consent_at, 'consent_version', c.consent_version,
              'shown_to_squad', c.squad_visible)
              order by c.started_at)
            from public.coaching c
            join public.account o on o.id = case when c.coach_id = me then c.trainee_id else c.coach_id end
            where me in (c.coach_id, c.trainee_id)), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
              'with', o.nickname,
              'direction', case when m.sender_id = me then 'sent' else 'received' end,
              'kind', m.kind, 'body', m.body, 'voice_seconds', m.voice_seconds,
              'voice_deleted_at', m.voice_deleted_at,
              'sent_at', m.created_at, 'read_at', m.read_at, 'reaction', m.reaction)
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
