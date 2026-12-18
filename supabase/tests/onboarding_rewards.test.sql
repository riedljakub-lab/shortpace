-- Getting started: each step pays once, only when the stored data shows it was done.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','one@t.test'),('00000000-0000-0000-0000-0000000000a2','two@t.test'),
 ('00000000-0000-0000-0000-0000000000c1','coach@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000a1','o_one','Test One',false),('00000000-0000-0000-0000-0000000000a2','o_two','Test Two',false),
 ('00000000-0000-0000-0000-0000000000c1','o_coach','Test Coach',true);
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s,class_chosen_on)
 select id,'men',1990,'10k','trail',false,'{tue,sat}','sat',300,current_date-7 from account where nickname in ('o_one','o_two');

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.paid() returns text language plpgsql as $$ begin
 perform settle_rewards(current_date);
 return (select coalesce(string_agg(source_key||'='||coins, ' ' order by source_key),'') from ledger_entry
   where account_id = auth.uid() and kind = 'onboarding'); end $$;
create function pg_temp.log(days_ago int, src text) returns void language sql as $$
 insert into run(account_id,date,distance_km,duration_s,type,effort,source)
 values (auth.uid(),current_date-days_ago,5,1800,'easy',4,src) $$;

set local role anon;
select throws_ok($$select settle_rewards(current_date)$$,'42501',null,'logged out cannot settle');

set local role authenticated;
select pg_temp.login('a1');
select throws_ok($$select private.settle_run_rewards(current_date)$$,'42501',null,'the inner function is not callable');
select is(pg_temp.paid(),'onboarding:goal=10 onboarding:runner=10','a new runner has two steps done');

select lives_ok($$select pg_temp.log(20,'manual')$$,'an old run typed by hand');
select lives_ok($$select pg_temp.log(1,'garmin')$$,'an imported run from after the start');
select is(pg_temp.paid(),'onboarding:goal=10 onboarding:runner=10','neither counts as older runs');
select lives_ok($$select pg_temp.log(30,'garmin')$$,'an imported run from before the start');
select is(pg_temp.paid(),'onboarding:goal=10 onboarding:history=20 onboarding:runner=10','older runs pay');

reset role;
insert into coaching (coach_id,trainee_id,status) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active');
set local role authenticated;
select pg_temp.login('a1');
select is(pg_temp.paid(),'onboarding:coach=20 onboarding:goal=10 onboarding:history=20 onboarding:runner=10','joining a coach pays');
select is(pg_temp.paid(),'onboarding:coach=20 onboarding:goal=10 onboarding:history=20 onboarding:runner=10','and only once');

select pg_temp.login('a2');
select is(pg_temp.paid(),'onboarding:goal=10 onboarding:runner=10','another runner gets only their own steps');

select * from finish();
rollback;
