-- V8b: voice messages. Recordings live in a private bucket; the rules below decide who may listen,
-- so there are no links that could be passed on.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('voice', 'voice', false, 2097152, array['audio/mp4', 'audio/webm', 'audio/ogg']);

alter table public.message
  add column voice_seconds smallint check (voice_seconds between 1 and 120),
  add column voice_deleted_at timestamptz, -- set by the cleanup, once the file is really gone
  add constraint voice_has_length check ((kind = 'voice') = (voice_seconds is not null));

-- Recordings can be heard this long. src/config/voice.ts repeats it; a test compares the two.
create function private.voice_keep() returns interval
language sql immutable set search_path = '' as $$ select interval '90 days' $$;

-- Path = chat id / message id. Anything else belongs to nobody.
create function private.voice_chat(path text) returns uuid
language sql immutable set search_path = '' as $$
  select case when path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then split_part(path, '/', 1)::uuid end
$$;

create function private.can_upload_voice(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.can_write_chat(private.voice_chat(path)), false)
    and (select count(*) from storage.objects o where o.bucket_id = 'voice'
      and o.owner_id = (select auth.uid())::text and o.created_at > now() - interval '1 hour') < 60
$$;

-- Only through a message you may read, and only while it is kept.
create function private.can_hear_voice(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.message m
    where m.voice_path = path and m.kind = 'voice' and m.created_at > now() - private.voice_keep()
      and private.can_read_chat(m.conversation_id))
$$;
revoke all on function private.voice_keep(), private.voice_chat(text),
  private.can_upload_voice(text), private.can_hear_voice(text) from public;
grant execute on function private.can_upload_voice(text), private.can_hear_voice(text) to authenticated;
create index message_voice on public.message (voice_path) where kind = 'voice';

create policy voice_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'voice' and private.can_upload_voice(name));
create policy voice_hear on storage.objects for select to authenticated
  using (bucket_id = 'voice' and private.can_hear_voice(name));
-- No update and no delete policy on purpose: a sent recording cannot be swapped.

-- Shared by text and voice: may you write here, and not too much at once?
create function private.check_send(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not coalesce(private.can_write_chat(p_conversation), false) then
    raise exception 'cannot write here' using errcode = '42501';
  end if;
  perform 1 from public.account where id = me for update; -- one at a time, so the limit holds
end $$;
create function private.check_rate() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select count(*) from public.message m where m.sender_id = auth.uid()
      and m.created_at > clock_timestamp() - interval '1 minute') >= 30 then
    raise exception 'too many messages' using errcode = '54000';
  end if;
end $$;
revoke all on function private.check_send(uuid), private.check_rate() from public;

create or replace function public.send_message(p_conversation uuid, p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_send(p_conversation);
  if exists (select 1 from public.message m
      where m.id = p_id and m.sender_id = auth.uid() and m.conversation_id = p_conversation) then
    return;
  end if;
  perform private.check_rate();
  insert into public.message (id, conversation_id, sender_id, kind, body, created_at)
    values (p_id, p_conversation, auth.uid(), 'text', btrim(p_body, E' \t\r\n'), clock_timestamp());
end $$;

-- The recording is uploaded first; only then does the message appear.
create function public.send_voice(p_conversation uuid, p_id uuid, p_seconds integer) returns void
language plpgsql security definer set search_path = '' as $$
declare path text := p_conversation || '/' || p_id;
begin
  perform private.check_send(p_conversation);
  if exists (select 1 from public.message m
      where m.id = p_id and m.sender_id = auth.uid() and m.conversation_id = p_conversation) then
    return;
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'voice' and o.name = path
      and o.owner_id = auth.uid()::text) then
    raise exception 'recording is missing' using errcode = '22023';
  end if;
  perform private.check_rate();
  insert into public.message (id, conversation_id, sender_id, kind, voice_path, voice_seconds, created_at)
    values (p_id, p_conversation, auth.uid(), 'voice', path, p_seconds, clock_timestamp());
end $$;

drop function public.my_chats();
create function public.my_chats() returns table (conversation_id uuid, i_am_coach boolean,
  other_id uuid, other_nickname text, active boolean, last_body text, last_kind text,
  last_mine boolean, last_at timestamptz, unread bigint)
language sql stable security invoker set search_path = '' as $$
  select v.id, c.coach_id = (select auth.uid()), o.id, o.nickname, c.status = 'active',
    l.body, l.kind, l.sender_id = (select auth.uid()), l.created_at,
    (select count(*) from public.message m where m.conversation_id = v.id and m.read_at is null
      and m.sender_id <> (select auth.uid()))
  from public.conversation v
  join public.coaching c on c.id = v.coaching_id
  left join public.account o on o.id = case when c.coach_id = (select auth.uid()) then c.trainee_id else c.coach_id end
  left join lateral (select m.body, m.kind, m.sender_id, m.created_at from public.message m
    where m.conversation_id = v.id order by m.created_at desc, m.id desc limit 1) l on true
  order by l.created_at desc nulls last, o.nickname
$$;

-- For the cleanup job only (service key): expired recordings, and uploads that never became a message.
create function public.voice_to_delete() returns table (path text)
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'voice' and (
    exists (select 1 from public.message m
      where m.voice_path = o.name and m.created_at <= now() - private.voice_keep())
    or (o.created_at < now() - interval '1 day'
      and not exists (select 1 from public.message m where m.voice_path = o.name)))
$$;
create function public.voice_deleted(p_paths text[]) returns void
language sql security definer set search_path = '' as $$
  update public.message m set voice_deleted_at = now()
    where m.voice_path = any (p_paths) and m.voice_deleted_at is null
      and not exists (select 1 from storage.objects o where o.bucket_id = 'voice' and o.name = m.voice_path)
$$;

revoke all on function public.send_voice(uuid, uuid, integer), public.my_chats(),
  public.voice_to_delete(), public.voice_deleted(text[]) from public, anon, authenticated;
grant execute on function public.send_voice(uuid, uuid, integer), public.my_chats() to authenticated;
grant execute on function public.voice_to_delete(), public.voice_deleted(text[]) to service_role;
