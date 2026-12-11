-- A planned race, and reactions in chat: who may react, with what, and what the export shows.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000'||k)::uuid, k||'@t.test' from unnest(array['c1','a1','a2']) k;
insert into account (id,nickname,real_name,is_coach) select ('00000000-0000-0000-0000-0000000000'||k)::uuid,'r_'||k,'Test '||k,k like 'c%' from unnest(array['c1','a1','a2']) k;
insert into coaching (id,coach_id,trainee_id,status,ended_at) values
 ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active',null),
 ('00000000-0000-0000-0000-00000000f002','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a2','ended',now());
insert into conversation select ('00000000-0000-0000-0000-00000000900'||n)::uuid, ('00000000-0000-0000-0000-00000000f00'||n)::uuid from generate_series(1,2) n;
insert into message (id,conversation_id,sender_id,kind,body) values
 ('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-0000000000c1','text','Good run!'),
 ('00000000-0000-0000-0000-00000000a002','00000000-0000-0000-0000-000000009002','00000000-0000-0000-0000-0000000000c1','text','Bye');
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;

-- Race on the plan, not on runs.
insert into plan_week (id, account_id, week_start) values ('00000000-0000-0000-0000-00000000b001','00000000-0000-0000-0000-0000000000a1','2026-12-07');
select lives_ok($$insert into plan_session (plan_week_id,date,kind,title,focus) values ('00000000-0000-0000-0000-00000000b001','2026-12-13','quality','City 10K','race')$$,'a coach can plan a race');
select throws_ok($$insert into plan_session (plan_week_id,date,kind,title,focus) values ('00000000-0000-0000-0000-00000000b001','2026-12-12','long','Long','race')$$,'23514',null,'only as a hard session');
select throws_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,focus,source) values ('00000000-0000-0000-0000-0000000000a1','2026-12-01',10,3000,'fast',8,'race','manual')$$,'23514',null,'a run is a race by its type, not its focus');

set local role authenticated;
select pg_temp.login('a1');
select lives_ok($$select react('00000000-0000-0000-0000-00000000a001','🔥')$$,'the runner reacts to the coach');
select is((select reaction from message where id='00000000-0000-0000-0000-00000000a001'),'🔥','and everyone in the chat sees it');
select lives_ok($$select react('00000000-0000-0000-0000-00000000a001','👍')$$,'a new reaction replaces the old');
select throws_ok($$select react('00000000-0000-0000-0000-00000000a001','💩')$$,'23514',null,'only the friendly few');
select is((select m->>'reaction' from jsonb_array_elements(export_my_data()->'messages') m),'👍','the export has it');
select lives_ok($$select react('00000000-0000-0000-0000-00000000a001',null)$$,'and can take it back');
select is((select reaction from message where id='00000000-0000-0000-0000-00000000a001'),null,'gone');
select throws_ok($$update message set reaction='❤️'$$,'42501',null,'no side door');

select pg_temp.login('c1');
select throws_ok($$select react('00000000-0000-0000-0000-00000000a001','❤️')$$,'42501',null,'not on your own message');
select pg_temp.login('a2');
select throws_ok($$select react('00000000-0000-0000-0000-00000000a002','❤️')$$,'42501',null,'not in an ended chat');
select throws_ok($$select react('00000000-0000-0000-0000-00000000a001','❤️')$$,'42501',null,'not in someone else''s chat');
set local role anon;
select throws_ok($$select react('00000000-0000-0000-0000-00000000a001','❤️')$$,'42501',null,'not logged out');

select * from finish();
rollback;
