-- What a coach may do to a plan, and everything they may not.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000'||k)::uuid, k||'@t.test' from unnest(array['c1','c2','a1','a2']) k;
insert into account (id,nickname,real_name,is_coach) select ('00000000-0000-0000-0000-0000000000'||k)::uuid,'k_'||k,'Test '||k,k like 'c%' from unnest(array['c1','c2','a1','a2']) k;
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s,class_chosen_on)
 select id,'men',1990,'10k','trail',true,'{tue,sat}','sat',300,current_date-20 from account where nickname like 'k\_a%';
insert into coaching (coach_id,trainee_id,status,ended_at) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active',null),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1','ended',now());
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.mon(n int) returns date language sql as $$ select date_trunc('week',current_date)::date + n*7 $$;
create function pg_temp.week(n int) returns jsonb language sql as $$
 select jsonb_build_object('week_start',pg_temp.mon(n),'sessions',jsonb_agg(jsonb_build_object('date',pg_temp.mon(n)+d,
  'kind',case d when 1 then 'easy' when 5 then 'long' else 'rest' end,'title','Generated','detail','x'))) from generate_series(0,6) d $$;
create function pg_temp.prepare(n int, who text default 'a1') returns void language sql as $$
 select coach_prepare_week(('00000000-0000-0000-0000-0000000000'||who)::uuid, pg_temp.week(n), current_date) $$;
create table pg_temp.wk as select null::uuid id, null::date monday where false;
grant all on pg_temp.wk to authenticated;
create function pg_temp.save(n int, d int, kind text default 'quality', title text default ' Hills ', today date default current_date, km numeric default null) returns void language sql as $$
 select coach_save_session((select id from pg_temp.wk where monday=pg_temp.mon(n)), pg_temp.mon(n)+d, kind, title, 'detail', km, 40, today) $$;

set local role anon;
select throws_ok($$select pg_temp.prepare(0)$$,'42501',null,'logged out cannot prepare');
select throws_ok($$select coach_save_session(null,null,null,null,null,null,null,null)$$,'42501',null,'logged out cannot edit');
select throws_ok($$select coach_remove_session(null,null,null)$$,'42501',null,'logged out cannot remove');

set local role authenticated;
select pg_temp.login('c1');
select lives_ok($$select pg_temp.prepare(0), pg_temp.prepare(1), pg_temp.prepare(4)$$,'coach starts this week and weeks ahead');
select is((select count(*)::int from plan_session),21,'seven days each');
select is((select count(*)::int from plan_session where edited_by is not null),0,'generating is not editing');
select throws_ok($$select pg_temp.prepare(53)$$,'23514',null,'not more than a year ahead');
select throws_ok($$select pg_temp.prepare(-1)$$,'23514',null,'not the past');
select throws_ok($$select pg_temp.prepare(0,'a2')$$,'42501',null,'not for a stranger');
insert into pg_temp.wk select id, week_start from plan_week;

select lives_ok($$select pg_temp.save(1,2)$$,'coach edits next Wednesday');
select is((select kind||'|'||title||'|'||target_min||'|'||(edited_by='00000000-0000-0000-0000-0000000000c1')::text from plan_session where date=pg_temp.mon(1)+2),'quality|Hills|40|true','saved, trimmed and signed');
select is((select count(*)::int from plan_session where edited_by is not null),1,'only that day is signed');
select pg_temp.prepare(1);
select is((select title from plan_session where date=pg_temp.mon(1)+2),'Hills','preparing again keeps the edit');
select lives_ok($$select coach_remove_session((select id from pg_temp.wk where monday=pg_temp.mon(1)),pg_temp.mon(1)+2,current_date)$$,'coach removes it');
select lives_ok($$select pg_temp.save(1,2,'easy','Back again')$$,'and adds one to the free day');
select is((select count(*)::int from plan_session where date=pg_temp.mon(1)+2),1,'never two a day');
select lives_ok($$select pg_temp.save(0,current_date-pg_temp.mon(0))$$,'today can be edited');
select lives_ok($$select pg_temp.save(4,6)$$,'the last day of week four too');

select throws_ok($$select pg_temp.save(1,9)$$,'23514',null,'a day stays in its week');
select throws_ok($$select pg_temp.save(1,3,'party')$$,'23514',null,'only known types');
select throws_ok($$select pg_temp.save(1,3,'easy','  ')$$,'23514',null,'a title is needed');
select throws_ok($$select pg_temp.save(1,3,'easy','x',current_date,-1)$$,'23514',null,'no negative distance');
select throws_ok($$update plan_session set title='x'$$,'42501',null,'no direct edit');
select throws_ok($$delete from plan_session$$,'42501',null,'no direct delete');
select throws_ok($$insert into plan_session(plan_week_id,date,kind,title) select id,monday,'easy','x' from pg_temp.wk$$,'42501',null,'no direct insert');
select throws_ok($$select private.store_week('00000000-0000-0000-0000-0000000000a2',pg_temp.week(0),'2020-01-01','2030-01-01')$$,'42501',null,'the helper is closed');

-- past days
reset role;
insert into plan_week (id,account_id,week_start) values ('00000000-0000-0000-0000-00000000d009','00000000-0000-0000-0000-0000000000a1',pg_temp.mon(-1));
insert into plan_session (plan_week_id,date,kind,title) values ('00000000-0000-0000-0000-00000000d009',pg_temp.mon(-1)+6,'rest','Past');
set local role authenticated;
insert into pg_temp.wk values ('00000000-0000-0000-0000-00000000d009',pg_temp.mon(-1));
select throws_ok($$select pg_temp.save(-1,0)$$,'23514',null,'past days are closed');
select throws_ok($$select pg_temp.save(-1,0,'easy','x',current_date-300)$$,'23514',null,'also with a faked date');
select throws_ok($$select coach_remove_session('00000000-0000-0000-0000-00000000d009',pg_temp.mon(-1),current_date)$$,'23514',null,'and cannot be removed');

select throws_ok($$select pg_temp.save(-1,4,'easy','x',pg_temp.mon(-1)+4)$$,'23514',null,'nor with a date faked by a few days');
reset role;
insert into plan_week (id,account_id,week_start) values ('00000000-0000-0000-0000-00000000d005','00000000-0000-0000-0000-0000000000a1',pg_temp.mon(53));
set local role authenticated;
insert into pg_temp.wk values ('00000000-0000-0000-0000-00000000d005',pg_temp.mon(53));
select throws_ok($$select pg_temp.save(53,0)$$,'23514',null,'more than a year ahead is closed, even if such a week exists');

-- everyone else
select pg_temp.login('c2');
select throws_ok($$select pg_temp.save(1,3)$$,'42501',null,'an ex-coach cannot edit');
select throws_ok($$select pg_temp.prepare(2)$$,'42501',null,'an ex-coach cannot prepare');
select throws_ok($$select coach_remove_session((select id from pg_temp.wk where monday=pg_temp.mon(1)),pg_temp.mon(1)+3,current_date)$$,'42501',null,'an ex-coach cannot remove');
select pg_temp.login('a2');
select throws_ok($$select pg_temp.save(1,3)$$,'42501',null,'a stranger cannot edit');
select pg_temp.login('a1');
select throws_ok($$select pg_temp.save(1,3)$$,'42501',null,'the runner cannot edit their own plan');
select throws_ok($$select pg_temp.prepare(2)$$,'42501',null,'nor prepare future weeks');
select is((select title from plan_session where date=pg_temp.mon(1)+2),'Back again','but sees what the coach did');
select lives_ok($$select save_plan_weeks(jsonb_build_array(pg_temp.week(0)),current_date)$$,'the runner opening the app');
select is((select title from plan_session where date=current_date),'Hills','never overwrites the coach');
select throws_ok($$select save_plan_weeks(jsonb_build_array(pg_temp.week(2)),current_date)$$,'23514',null,'a runner still stores no future weeks');

select end_coaching((select id from coaching where status='active'));
select pg_temp.login('c1');
select throws_ok($$select pg_temp.save(1,3)$$,'42501',null,'ended coaching closes editing at once');
select * from finish();
rollback;
