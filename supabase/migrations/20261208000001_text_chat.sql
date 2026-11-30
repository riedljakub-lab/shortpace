-- V8a: text chat. Who may read is decided by the row rules from V1; sending goes through one function.

revoke insert on public.message from authenticated;
drop policy send on public.message;
drop index public.message_conversation;
create index message_conversation on public.message (conversation_id, created_at desc, id desc);

-- The browser picks the id, so trying again after a lost reply never sends twice.
create function public.send_message(p_conversation uuid, p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not private.can_write_chat(p_conversation) then
    raise exception 'cannot write here' using errcode = '42501';
  end if;
  perform 1 from public.account where id = me for update; -- one at a time, so the limit holds
  if exists (select 1 from public.message m
      where m.id = p_id and m.sender_id = me and m.conversation_id = p_conversation) then
    return;
  end if;
  if (select count(*) from public.message m
      where m.sender_id = me and m.created_at > clock_timestamp() - interval '1 minute') >= 30 then
    raise exception 'too many messages' using errcode = '54000';
  end if;
  insert into public.message (id, conversation_id, sender_id, kind, body, created_at)
    values (p_id, p_conversation, me, 'text', btrim(p_body, E' \t\r\n'), clock_timestamp());
end $$;

-- Your chats, newest first. Runs with your own rights: it can't show more than you may read.
-- After an ended coaching the runner keeps the chat, but the former coach's name is gone.
create function public.my_chats() returns table (conversation_id uuid, i_am_coach boolean,
  other_id uuid, other_nickname text, active boolean, last_body text, last_mine boolean,
  last_at timestamptz, unread bigint)
language sql stable security invoker set search_path = '' as $$
  select v.id, c.coach_id = (select auth.uid()), o.id, o.nickname, c.status = 'active',
    l.body, l.sender_id = (select auth.uid()), l.created_at,
    (select count(*) from public.message m where m.conversation_id = v.id and m.read_at is null
      and m.sender_id <> (select auth.uid()))
  from public.conversation v
  join public.coaching c on c.id = v.coaching_id
  left join public.account o on o.id = case when c.coach_id = (select auth.uid()) then c.trainee_id else c.coach_id end
  left join lateral (select m.body, m.sender_id, m.created_at from public.message m
    where m.conversation_id = v.id order by m.created_at desc, m.id desc limit 1) l on true
  order by l.created_at desc nulls last, o.nickname
$$;

revoke all on function public.send_message(uuid, uuid, text), public.my_chats() from public, anon;
grant execute on function public.send_message(uuid, uuid, text), public.my_chats() to authenticated;

-- Live updates. Realtime checks the row rules for every listener and every message.
alter publication supabase_realtime add table public.message;
