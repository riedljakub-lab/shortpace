-- Who can see and change what. Runs in a transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000c1','coach@t.test'),('00000000-0000-0000-0000-0000000000c2','ex@t.test'),
 ('00000000-0000-0000-0000-0000000000a1','trainee@t.test'),('00000000-0000-0000-0000-0000000000a2','stranger@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000c1','t_coach','Test Coach',true),
 ('00000000-0000-0000-0000-0000000000c2','t_ex','Test Ex',true),
 ('00000000-0000-0000-0000-0000000000a1','t_trainee','Test Trainee',false),
 ('00000000-0000-0000-0000-0000000000a2','t_stranger','Test Stranger',true);
insert into avatar values ('00000000-0000-0000-0000-0000000000a1','male','street','a','b','c','none','d','charcoal','street','f');
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s)
 values ('00000000-0000-0000-0000-0000000000a1','men',extract(year from current_date)::int-37,'10k','trail',true,'{tue,sat}','sat',300);
insert into run (id,account_id,date,distance_km,duration_s,type,effort,source) values
 ('00000000-0000-0000-0000-00000000b001','00000000-0000-0000-0000-0000000000a1','2026-11-24',8,2640,'easy',4,'manual');
insert into plan_week values ('00000000-0000-0000-0000-00000000d001','00000000-0000-0000-0000-0000000000a1','2026-11-23'),
 ('00000000-0000-0000-0000-00000000d002','00000000-0000-0000-0000-0000000000a2','2026-11-23');
insert into plan_session (id,plan_week_id,date,kind,title) values
 ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000d001','2026-11-24','easy','Easy run');
insert into coaching (id,coach_id,trainee_id,status,ended_at) values
 ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active',null),
 ('00000000-0000-0000-0000-00000000f002','00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1','ended',now());
insert into conversation values ('00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-00000000f001'),
 ('00000000-0000-0000-0000-000000009002','00000000-0000-0000-0000-00000000f002');
insert into message (conversation_id,sender_id,kind,body) values
 ('00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-0000000000a1','text','hi'),
 ('00000000-0000-0000-0000-000000009002','00000000-0000-0000-0000-0000000000a1','text','old');
insert into ledger_entry (account_id,kind,xp,source_key) values ('00000000-0000-0000-0000-0000000000a1','run',10,'r1');
insert into invitation (coach_id,code_hash,expires_at) values ('00000000-0000-0000-0000-0000000000c1','h',now());

-- What can the current user see of the trainee? One number per table.
create function pg_temp.seen() returns text language sql as $$ select format(
 'account=%s avatar=%s profile=%s run=%s week=%s session=%s coaching=%s conversation=%s message=%s ledger=%s',
 (select count(*) from account where id='00000000-0000-0000-0000-0000000000a1'),
 (select count(*) from avatar where account_id='00000000-0000-0000-0000-0000000000a1'),
 (select count(*) from runner_profile where account_id='00000000-0000-0000-0000-0000000000a1'),
 (select count(*) from run where account_id='00000000-0000-0000-0000-0000000000a1'),
 (select count(*) from plan_week where account_id='00000000-0000-0000-0000-0000000000a1'),
 (select count(*) from plan_session where plan_week_id='00000000-0000-0000-0000-00000000d001'),
 (select count(*) from coaching where trainee_id='00000000-0000-0000-0000-0000000000a1'),
 (select count(*) from conversation), (select count(*) from message),
 (select count(*) from ledger_entry)) $$;
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.affected(q text) returns int language plpgsql as $$
 declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;

select is((select count(*)::int from pg_tables where schemaname='public' and not rowsecurity),0,'every table has row rules on');
select is((select count(*)::int from information_schema.role_table_grants where grantee='anon' and table_schema='public'),0,'logged-out visitors have no grants');
select is((select age_category from runner_profile where account_id='00000000-0000-0000-0000-0000000000a1'),'M35','37-year-old man is M35');

-- logged out: every table refuses
set local role anon;
select throws_ok(format('select 1 from public.%I',t),'42501',null,'logged out cannot read '||t)
 from unnest(array['account','avatar','runner_profile','run','plan_week','plan_session','coaching','invitation','conversation','message','ledger_entry']) t;
select throws_ok($$select public.end_coaching('00000000-0000-0000-0000-00000000f001')$$,'42501',null,'logged out cannot end coaching');
select throws_ok($$select public.mark_read('00000000-0000-0000-0000-000000009001')$$,'42501',null,'logged out cannot mark read');

set local role authenticated;
-- owner
select pg_temp.login('a1');
select is(pg_temp.seen(),'account=1 avatar=1 profile=1 run=1 week=1 session=1 coaching=2 conversation=2 message=2 ledger=1','owner sees everything of theirs');
select is((select count(*)::int from account),2,'owner sees only self and active coach');
select throws_ok($$insert into ledger_entry(account_id,kind,coins,source_key) values('00000000-0000-0000-0000-0000000000a1','x',999,'x')$$,'42501',null,'nobody can give themselves coins');
select throws_ok($$update ledger_entry set coins=999$$,'42501',null,'nobody can edit the ledger');
select throws_ok($$insert into coaching(coach_id,trainee_id,status) values('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','active')$$,'42501',null,'nobody can make themselves a coach of someone');
select throws_ok($$update coaching set status='active'$$,'42501',null,'coaching rows cannot be edited directly');
select throws_ok($$select 1 from invitation$$,'42501',null,'invitations are closed');
select throws_ok($$insert into message(conversation_id,sender_id,kind,body) values('00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-0000000000c1','text','fake')$$,'42501',null,'cannot write as someone else');
select throws_ok($$insert into message(conversation_id,sender_id,kind,body) values('00000000-0000-0000-0000-000000009002','00000000-0000-0000-0000-0000000000a1','text','x')$$,'42501',null,'cannot write into an ended chat');
select throws_ok($$update run set account_id='00000000-0000-0000-0000-0000000000a2'$$,'42501',null,'cannot hand a run to someone else');
select throws_ok($$update runner_profile set age_category='M90'$$,'42501',null,'age category cannot be changed');
select throws_ok($$update runner_profile set distance_class='5k'$$,'42501',null,'distance cannot be changed for free');
select throws_ok($$update runner_profile set class_chosen_on='2020-01-01'$$,'42501',null,'start date cannot be moved');
select is(pg_temp.affected($$update plan_session set kind='rest'$$),0,'runner cannot rewrite their own plan');
select is(pg_temp.affected($$delete from plan_session$$),0,'runner cannot delete their own plan');
select throws_ok($$insert into plan_week(account_id,week_start) values('00000000-0000-0000-0000-0000000000a1','2026-11-16')$$,'42501',null,'runner cannot insert a week directly');
select throws_ok($$update avatar set shorts_style='checkered'$$,'23514',null,'cannot wear shorts you do not own');
select throws_ok($$update runner_profile set birth_year=extract(year from current_date)::int-17$$,'23514',null,'18+ only');

-- active coach
select pg_temp.login('c1');
select is(pg_temp.seen(),'account=1 avatar=1 profile=1 run=1 week=1 session=1 coaching=1 conversation=1 message=1 ledger=0','active coach sees training data, not the ledger');
select is(pg_temp.affected($$update run set notes='x'$$),0,'coach cannot change runs');
select is(pg_temp.affected($$delete from run$$),0,'coach cannot delete runs');
select is(pg_temp.affected($$update runner_profile set goal_pace_s=200$$),0,'coach cannot change the profile');
select is(pg_temp.affected($$update account set nickname='hacked' where id='00000000-0000-0000-0000-0000000000a1'$$),0,'coach cannot change the account');
select throws_ok($$insert into run(account_id,date,distance_km,duration_s,type,effort,source) values('00000000-0000-0000-0000-0000000000a1','2026-11-25',5,1800,'easy',4,'manual')$$,'42501',null,'coach cannot add runs');
select is(pg_temp.affected($$update plan_session set title='Hills'$$),1,'coach can edit a session');
select is((select edited_by from plan_session),'00000000-0000-0000-0000-0000000000c1'::uuid,'the edit is signed by the coach');
select throws_ok($$update plan_session set edited_by='00000000-0000-0000-0000-0000000000a1'$$,'42501',null,'the signature cannot be faked');
select throws_ok($$update plan_session set plan_week_id='00000000-0000-0000-0000-00000000d002'$$,'42501',null,'a session cannot be moved to another person');
select throws_ok($$update plan_session set date='2026-12-25'$$,'23514',null,'a session stays in its week');
select throws_ok($$insert into plan_session(plan_week_id,date,kind,title) values('00000000-0000-0000-0000-00000000d002','2026-11-24','easy','x')$$,'42501',null,'coach cannot plan for a stranger');
select lives_ok($$insert into plan_session(plan_week_id,date,kind,title) values('00000000-0000-0000-0000-00000000d001','2026-11-25','easy','Extra')$$,'coach can add a session');
select public.mark_read('00000000-0000-0000-0000-000000009001');
select isnt((select read_at from message),null,'receiver can mark as read');

-- ex-coach and stranger (who both ticked "I am a coach")
select pg_temp.login('c2');
select is(pg_temp.seen(),'account=0 avatar=0 profile=0 run=0 week=0 session=0 coaching=0 conversation=0 message=0 ledger=0','ex-coach sees nothing');
select is(pg_temp.affected($$update plan_session set title='x'$$),0,'ex-coach cannot edit the plan');
select pg_temp.login('a2');
select is(pg_temp.seen(),'account=0 avatar=0 profile=0 run=0 week=0 session=0 coaching=0 conversation=0 message=0 ledger=0','a stranger with the coach box ticked sees nothing');
select is(pg_temp.affected($$update plan_session set title='x'$$),0,'stranger cannot edit the plan');
select is(pg_temp.affected($$delete from plan_session$$),0,'stranger cannot delete the plan');
select throws_ok($$select public.end_coaching('00000000-0000-0000-0000-00000000f001')$$,'42501',null,'stranger cannot end coaching');

-- ending coaching removes access at once
select pg_temp.login('a1');
select lives_ok($$select public.end_coaching('00000000-0000-0000-0000-00000000f001')$$,'trainee can end coaching');
select pg_temp.login('c1');
select is(pg_temp.seen(),'account=0 avatar=0 profile=0 run=0 week=0 session=0 coaching=0 conversation=0 message=0 ledger=0','access is gone immediately');

reset role;
select throws_ok($$insert into coaching(coach_id,trainee_id,status) values('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','active')$$,'23514',null,'a non-coach can never coach');
insert into coaching(coach_id,trainee_id,status) values('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active');
select throws_ok($$insert into coaching(coach_id,trainee_id,status) values('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1','active')$$,'23505',null,'one active coach per trainee');
select * from finish();
rollback;
