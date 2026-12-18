-- Heart-rate and climb targets on a planned day: who may set them, and their limits.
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
create function pg_temp.save(kind text, hr_min int, hr_max int, up int) returns void language sql as $$
 select coach_save_session((select id from pg_temp.wk), pg_temp.mon(1)+2, kind, 'Hills', 'detail', null, null,
   current_date, null, hr_min, hr_max, up) $$;

set local role authenticated;
select pg_temp.login('c1');
select pg_temp.prepare(1);
insert into pg_temp.wk select id, week_start from plan_week;

select lives_ok($$select pg_temp.save('easy', 120, 140, 300)$$,'a coach sets the targets');
select is((select target_hr_min||'-'||target_hr_max||' '||target_up_m from plan_session where date=pg_temp.mon(1)+2),'120-140 300','saved');
select lives_ok($$select pg_temp.save('easy', null, 150, null)$$,'one end of the range is enough');
select is((select coalesce(target_hr_min::text,'none')||' '||coalesce(target_up_m::text,'none') from plan_session where date=pg_temp.mon(1)+2),
  'none none','saving again replaces them');
select throws_ok($$select pg_temp.save('easy', 150, 140, null)$$,'23514',null,'the range goes low to high');
select throws_ok($$select pg_temp.save('easy', 20, null, null)$$,'23514',null,'heart rate within 30 to 250');
select throws_ok($$select pg_temp.save('easy', null, null, 0)$$,'23514',null,'climb is at least a metre');
select throws_ok($$select pg_temp.save('rest', 120, 140, null)$$,'23514',null,'rest has no targets');

-- The app that was live before this change sends none of them.
select lives_ok($$select coach_save_session((select id from pg_temp.wk), pg_temp.mon(1)+2, 'easy', 'Old app', '', 8, 40, current_date)$$,
  'the old call still works');

select lives_ok($$select pg_temp.save('easy', 120, 140, 300)$$,'set again');
select pg_temp.login('a1');
select is((select count(*)::int from plan_session where target_hr_max = 140),1,'the runner reads their own day');
select throws_ok($$update plan_session set target_hr_max = 200$$,'42501',null,'but cannot change it');
select throws_ok($$select pg_temp.save('easy', 100, 110, null)$$,'42501',null,'nor through the coach function');
select pg_temp.login('a2');
select is((select count(*)::int from plan_session),0,'another runner sees nothing');
select pg_temp.login('c2');
select is((select count(*)::int from plan_session),0,'a past coach sees nothing');

select * from finish();
rollback;
