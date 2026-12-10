-- "Delete my account": everything of the caller goes, nothing of anyone else, nobody else can ask.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000'||k)::uuid $$;
insert into auth.users (id, email) select pg_temp.id(k), k||'@t.test' from unnest(array['c1','c2','a1','a2','a3']) k;
insert into account (id,nickname,real_name,is_coach) select pg_temp.id(k),'d_'||k,'Test '||k,k like 'c%' from unnest(array['c1','c2','a1','a2','a3']) k;
insert into avatar (account_id,runner) select pg_temp.id(k),'street' from unnest(array['a1','a2','a3']) k;
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s)
 select pg_temp.id(k),'men',extract(year from current_date)::int-37,'10k','trail',true,'{tue,sat}','sat',300 from unnest(array['a1','a2','a3']) k;
insert into run (account_id,date,distance_km,duration_s,type,effort,source) select pg_temp.id(k),'2026-11-24',8,2640,'easy',4,'manual' from unnest(array['a1','a2','a3']) k;
insert into plan_week (id,account_id,week_start) select ('00000000-0000-0000-0000-'||lpad('d'||k,12,'0'))::uuid, pg_temp.id('a'||k),'2026-11-23' from unnest(array['1','2','3']) k;
-- a3's plan session was edited by coach c1
insert into plan_session (plan_week_id,date,kind,title,edited_by) select ('00000000-0000-0000-0000-'||lpad('d'||k,12,'0'))::uuid,'2026-11-24','easy','Easy run', case when k='3' then pg_temp.id('c1') end from unnest(array['1','2','3']) k;
insert into ledger_entry (account_id,kind,xp,coins,source_key) select pg_temp.id(k),'run',10,5,'k'||k from unnest(array['a1','a2','a3']) k;
insert into badge (account_id,id,earned_on) select pg_temp.id(k),'first-run','2026-11-24' from unnest(array['a1','a2','a3']) k;
-- a1: ended with ex-coach c2, active with c1. a3: active with c1.
insert into coaching (id,coach_id,trainee_id,status,ended_at) values
 ('00000000-0000-0000-0000-00000000f001',pg_temp.id('c2'),pg_temp.id('a1'),'ended',now()),
 ('00000000-0000-0000-0000-00000000f002',pg_temp.id('c1'),pg_temp.id('a1'),'active',null),
 ('00000000-0000-0000-0000-00000000f003',pg_temp.id('c1'),pg_temp.id('a3'),'active',null);
insert into invitation (coach_id,code_hash,expires_at,accepted_by) values
 (pg_temp.id('c1'),'h1',now()+interval '1 day',pg_temp.id('a1')),
 (pg_temp.id('c1'),'h2',now()+interval '1 day',null);
insert into conversation values ('00000000-0000-0000-0000-000000009002','00000000-0000-0000-0000-00000000f002'),
 ('00000000-0000-0000-0000-000000009003','00000000-0000-0000-0000-00000000f003');
insert into message (conversation_id,sender_id,kind,body) values
 ('00000000-0000-0000-0000-000000009002',pg_temp.id('c1'),'text','hi a1'),
 ('00000000-0000-0000-0000-000000009003',pg_temp.id('c1'),'text','hi a3');
insert into storage.objects (bucket_id,name,created_at) values ('voice','00000000-0000-0000-0000-000000009002/rec1',now()-interval '2 days');
insert into message (conversation_id,sender_id,kind,voice_path,voice_seconds) values
 ('00000000-0000-0000-0000-000000009002',pg_temp.id('a1'),'voice','00000000-0000-0000-0000-000000009002/rec1',9);

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub',pg_temp.id(who),'role','authenticated')::text, true) $$;
create function pg_temp.rows_of(k text) returns int language sql as $$
 select (select count(*) from public.account where id = pg_temp.id(k))
      + (select count(*) from public.avatar where account_id = pg_temp.id(k))
      + (select count(*) from public.runner_profile where account_id = pg_temp.id(k))
      + (select count(*) from public.run where account_id = pg_temp.id(k))
      + (select count(*) from public.plan_week where account_id = pg_temp.id(k))
      + (select count(*) from public.ledger_entry where account_id = pg_temp.id(k))
      + (select count(*) from public.badge where account_id = pg_temp.id(k))
      + (select count(*) from public.coaching where pg_temp.id(k) in (coach_id, trainee_id))
      + (select count(*) from public.message where sender_id = pg_temp.id(k))
      + (select count(*) from auth.users where id = pg_temp.id(k))
$$;
grant execute on function pg_temp.id(text), pg_temp.rows_of(text) to public;

set local role anon;
select throws_ok($$select delete_my_account('d_a1')$$,'42501',null,'logged out cannot delete');

set local role authenticated;
select pg_temp.login('a2');
select throws_ok($$select delete_my_account('d_a1')$$,'22023',null,'a stranger cannot name someone else');
select throws_ok($$select delete_my_account(null)$$,'22023',null,'nor give nothing');
select pg_temp.login('c2');
select throws_ok($$select delete_my_account('d_a1')$$,'22023',null,'an ex-coach cannot either');
select pg_temp.login('a1');
select throws_ok($$select delete_my_account('d_wrong')$$,'22023',null,'the nickname must match');
reset role;
create temp table before as select pg_temp.rows_of('a2') n;
select ok(pg_temp.rows_of('a1') > 0 and (select n from before) > 0,'nothing was deleted by those');

set local role authenticated;
select pg_temp.login('a1');
select lives_ok($$select delete_my_account(' D_A1 ')$$,'the runner deletes, case and spaces forgiven');
reset role;
select is(pg_temp.rows_of('a1'),0,'every row of that account is gone, and the login');
select is((select count(*)::int from public.conversation where id = '00000000-0000-0000-0000-000000009002'),0,'the chat is gone');
select is((select count(*)::int from public.plan_session s join public.plan_week w on w.id=s.plan_week_id where w.account_id = pg_temp.id('a1')),0,'and the plan sessions');
select is(pg_temp.rows_of('a2'), (select n from before),'the stranger keeps all theirs');
select is((select count(*)::int from public.account where id in (pg_temp.id('c1'),pg_temp.id('c2'))),2,'coaches still exist');
select is((select count(*)::int from public.coaching where id = '00000000-0000-0000-0000-00000000f003'),1,'other coachings stay');
select is((select count(*)::int from public.message where conversation_id = '00000000-0000-0000-0000-000000009003'),1,'other chats stay');
select is((select count(*)::int from public.invitation where coach_id = pg_temp.id('c1') and accepted_by is null),2,'the invitation they used is blank, not deleted');
set local role service_role;
select ok(exists (select 1 from voice_to_delete() where path like '%rec1'),'their recording is now an orphan the cleanup removes');
reset role;

-- a coach deletes: the runner keeps their own plan and runs
set local role authenticated;
select pg_temp.login('c1');
select lives_ok($$select delete_my_account('d_c1')$$,'the coach deletes');
reset role;
select is(pg_temp.rows_of('c1'),0,'the coach is gone');
select is((select count(*)::int from public.run where account_id = pg_temp.id('a3')),1,'the trainee keeps their runs');
select is((select count(*)::int from public.plan_session s join public.plan_week w on w.id=s.plan_week_id where w.account_id = pg_temp.id('a3')),1,'and their plan');
select is((select edited_by from public.plan_session s join public.plan_week w on w.id=s.plan_week_id where w.account_id = pg_temp.id('a3')),null,'the coach''s edit mark is blank');
select is((select count(*)::int from public.coaching where trainee_id = pg_temp.id('a3')),0,'the coaching ended with it');
select is((select count(*)::int from public.account where id = pg_temp.id('a3')),1,'the trainee still has an account');

-- a login that never finished sign-up can be removed
insert into auth.users (id,email) values (pg_temp.id('b1'),'b1@t.test');
set local role authenticated;
select pg_temp.login('b1');
select lives_ok($$select delete_my_account('')$$,'an unfinished login can go');
reset role;
select is((select count(*)::int from auth.users where id = pg_temp.id('b1')),0,'and is gone');
select * from finish();
rollback;
