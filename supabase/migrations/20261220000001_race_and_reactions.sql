-- Two small additions.
--
-- 1. The coach can plan a race. It is a hard session ('quality') with the focus 'race', so every
--    rule that counts run days (rewards, the plan checks) already treats it as a run. Runs keep
--    their own type 'race', so the focus on a run stays sprints / hills / intervals only.
alter table public.plan_session drop constraint plan_session_focus_check;
alter table public.plan_session
  add constraint plan_session_focus_check check (focus in ('sprints', 'hills', 'intervals', 'race'));

-- 2. Reactions in chat. A chat has two people, so a message holds one reaction: the one from the
--    person it was sent to. A short fixed list keeps it friendly and small.
alter table public.message
  add column reaction text check (reaction in ('👍', '❤️', '😂', '🔥', '💪', '👏'));

-- null takes the reaction away. Only the receiver, and only while the chat is open for writing.
create function public.react(p_message uuid, p_reaction text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m public.message;
begin
  select * into m from public.message where id = p_message;
  if me is null or m.id is null or m.sender_id = me or not private.can_write_chat(m.conversation_id) then
    raise exception 'cannot react here' using errcode = '42501';
  end if;
  update public.message set reaction = p_reaction where id = p_message;
end $$;
revoke all on function public.react(uuid, text) from public, anon;
grant execute on function public.react(uuid, text) to authenticated;

-- The data export carries the reaction along with each message.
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
