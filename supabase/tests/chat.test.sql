-- Text chat: who may write, what a retry does, what the list shows.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000'||k)::uuid, k||'@t.test' from unnest(array['c1','c2','a1','a2','e1']) k;
insert into account (id,nickname,real_name,is_coach) select ('00000000-0000-0000-0000-0000000000'||k)::uuid,'m_'||k,'Test '||k,k like 'c%' from unnest(array['c1','c2','a1','a2','e1']) k;
insert into coaching (id,coach_id,trainee_id,status,ended_at) values
 ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active',null),
 ('00000000-0000-0000-0000-00000000f002','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a2','active',null),
 ('00000000-0000-0000-0000-00000000f003','00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1','ended',now()),
 ('00000000-0000-0000-0000-00000000f004','00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000c1','active',null);
insert into conversation select ('00000000-0000-0000-0000-00000000900'||n)::uuid, ('00000000-0000-0000-0000-00000000f00'||n)::uuid from generate_series(1,4) n;
insert into message (conversation_id,sender_id,kind,body,created_at) values
 ('00000000-0000-0000-0000-000000009003','00000000-0000-0000-0000-0000000000c2','text','old days',now()-interval '9 days');
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.send(n int, body text, k int default null) returns void language sql as $$
 select send_message(('00000000-0000-0000-0000-00000000900'||n)::uuid, coalesce(('00000000-0000-0000-0000-00000000a0'||lpad(k::text,2,'0'))::uuid, gen_random_uuid()), body) $$;
create function pg_temp.list() returns text language sql as $$ select string_agg(concat_ws(':',right(conversation_id::text,1),case when i_am_coach then 'coach' else 'runner' end,coalesce(other_nickname,'-'),case when active then 'on' else 'off' end,coalesce(last_body,'-'),unread),' ' order by conversation_id) from my_chats() $$;

select is((select count(*)::int from pg_publication_tables where pubname='supabase_realtime' and tablename<>'message'),0,'only messages are live');
set local role anon;
select throws_ok($$select pg_temp.send(1,'hi')$$,'42501',null,'logged out cannot send');
select throws_ok($$select * from my_chats()$$,'42501',null,'logged out has no chats');

set local role authenticated;
select pg_temp.login('a1');
select lives_ok($$select pg_temp.send(1,E'  hello\n ',1)$$,'runner writes');
select lives_ok($$select pg_temp.send(1,'hello again, same id',1)$$,'a retry is harmless');
select is((select string_agg(body,'|') from message where conversation_id='00000000-0000-0000-0000-000000009001'),'hello','sent once, trimmed');
select throws_ok($$select pg_temp.send(1,E' \n\t ')$$,'23514',null,'nothing to say');
select throws_ok($$select pg_temp.send(1,repeat('x',4001))$$,'23514',null,'too long');
select throws_ok($$select pg_temp.send(3,'still there?')$$,'42501',null,'an ended chat is closed');
select throws_ok($$select pg_temp.send(2,'hi')$$,'42501',null,'not into someone else''s chat');
select throws_ok($$insert into message(conversation_id,sender_id,kind,body) values('00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-0000000000a1','text','x')$$,'42501',null,'no side door');
select throws_ok($$insert into message(conversation_id,sender_id,kind,voice_path) values('00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-0000000000a1','voice','x')$$,'42501',null,'no voice yet');
select throws_ok($$update message set body='changed'$$,'42501',null,'messages cannot be changed');
select throws_ok($$delete from message$$,'42501',null,'or deleted');
select is(pg_temp.list(),'1:runner:m_c1:on:hello:0 3:runner:-:off:old days:1','runner keeps the old chat, without the former coach''s name');

select pg_temp.login('c1');
select is(pg_temp.list(),'1:coach:m_a1:on:hello:1 2:coach:m_a2:on:-:0 4:runner:m_c2:on:-:0','a coach who is also coached sees both sides');
select throws_ok($$select pg_temp.send(1,'mine now',1)$$,'23505',null,'an id of someone else is not overwritten');
select is((select body from message where id='00000000-0000-0000-0000-00000000a001'),'hello','and the message stays');
select mark_read('00000000-0000-0000-0000-000000009001');
select is((select unread::int from my_chats() where other_nickname='m_a1'),0,'reading clears the count');
select pg_temp.send(1,'answer');
select is((select unread::int from my_chats() where other_nickname='m_a1'),0,'your own message is never unread');
select pg_temp.send(1,'m'||n) from generate_series(1,29) n;
select throws_ok($$select pg_temp.send(1,'one too many')$$,'54000',null,'30 a minute is the limit');
select throws_ok($$select pg_temp.send(2,'elsewhere')$$,'54000',null,'across all chats');

select pg_temp.login('a1');
select is((select unread::int from my_chats() where active),30,'the runner sees what is new');
select is((select last_body||' '||last_mine from my_chats() where active),'m29 false','the list shows the newest message');
select lives_ok($$select pg_temp.send(1,'my limit is mine')$$,'someone else''s limit does not stop you');
select pg_temp.login('e1');
select is((select count(*)::int from my_chats()),0,'a stranger has no chats');
select throws_ok($$select pg_temp.send(1,'hi')$$,'42501',null,'and cannot write');
select mark_read('00000000-0000-0000-0000-000000009001');
select pg_temp.login('a1');
select is((select unread::int from my_chats() where active),30,'or mark someone else''s as read');
select end_coaching('00000000-0000-0000-0000-00000000f001');
select pg_temp.login('c1');
select is(pg_temp.list(),'2:coach:m_a2:on:-:0 4:runner:m_c2:on:-:0','an ended chat leaves the coach''s list');
select throws_ok($$select pg_temp.send(1,'wait')$$,'42501',null,'and closes');
select * from finish();
rollback;
