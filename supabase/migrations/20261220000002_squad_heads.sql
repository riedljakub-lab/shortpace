-- The squad: a runner sees their coach and the coach's other runners as heads (nickname and
-- runner picture, nothing else). Each runner decides whether the squad sees them. Coachings
-- accepted with the consent wording 3 or later start shown, because that wording says so; older
-- ones start hidden until the runner turns it on in Settings. Only someone who is shown sees the
-- others.
alter table public.coaching add column squad_visible boolean not null default false;

create function private.squad_visible_on_consent() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.squad_visible := coalesce(new.consent_version, 0) >= 3;
  return new;
end $$;
create trigger squad_visible_on_consent before insert on public.coaching
  for each row execute function private.squad_visible_on_consent();

create function public.set_squad_visible(p_visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.coaching set squad_visible = coalesce(p_visible, false)
    where trainee_id = me and status = 'active';
  if me is null or not found then
    raise exception 'no coach' using errcode = '42501';
  end if;
end $$;

-- Coach first, then teammates by nickname. Never ids, real names or anything about running.
create function public.my_squad() returns table (nickname text, runner text, sex text, is_coach boolean)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select c.coach_id, c.squad_visible from public.coaching c
    where c.trainee_id = (select auth.uid()) and c.status = 'active'
  )
  select * from (
    select a.nickname, v.runner, p.sex, true as is_coach
    from mine m
    join public.account a on a.id = m.coach_id
    left join public.avatar v on v.account_id = a.id
    left join public.runner_profile p on p.account_id = a.id
    where a.nickname is not null
    union all
    select a.nickname, v.runner, p.sex, false
    from mine m
    join public.coaching o on o.coach_id = m.coach_id and o.status = 'active' and o.squad_visible
      and o.trainee_id <> (select auth.uid())
    join public.account a on a.id = o.trainee_id
    left join public.avatar v on v.account_id = a.id
    left join public.runner_profile p on p.account_id = a.id
    where m.squad_visible and a.nickname is not null
  ) s
  order by s.is_coach desc, lower(s.nickname)
$$;

revoke all on function public.set_squad_visible(boolean), public.my_squad() from public, anon;
grant execute on function public.set_squad_visible(boolean), public.my_squad() to authenticated;

-- The data export says whether you were shown to your squad.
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
