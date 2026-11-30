-- Onboarding creates everything or nothing, once.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','one@t.test'),('00000000-0000-0000-0000-0000000000a2','two@t.test');
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.p(over jsonb default '{}', runner jsonb default '{}', avatar jsonb default '{}') returns jsonb language sql as $$
 select '{"nickname":" Ca_one ","real_name":"Test One","is_coach":true,"adult":true}'::jsonb || jsonb_build_object(
 'avatar','{"body":"female","class":"gym","skin":"tan","hair":"bun","hair_color":"black","facial_hair":"none","shirt_color":"teal","shorts_style":"navy","shoe_type":"hill","shoe_color":"white"}'::jsonb||avatar,
 'runner','{"sex":"women","birth_year":1990,"distance_class":"10k","category":"universal","run_days":["tue","sat"],"long_run_day":"sat","baseline":{"kind":"unknown"},"longest_run_km":5,"can_run_30_min":true,"ran_regularly_3_months":false,"goal_pace_s":330,"goal_status":"realistic","class_chosen_on":"2020-01-01","has_data":true}'::jsonb||runner) || over $$;
create function pg_temp.rows() returns text language sql as $$ select (select count(*) from account where id=auth.uid())||'/'||
 (select count(*) from avatar where account_id=auth.uid())||'/'||(select count(*) from runner_profile where account_id=auth.uid()) $$;

set local role anon;
select throws_ok($$select create_account(pg_temp.p(),current_date)$$,'42501',null,'logged out cannot create an account');
select ok(nickname_free('Ca_one'),'a free nickname is free');

set local role authenticated;
select pg_temp.login('a1');
select throws_ok($$insert into account(id,nickname,real_name) values(auth.uid(),'x_x','Test')$$,'42501',null,'no side door into account');
select throws_ok($$insert into runner_profile(account_id,sex) values(auth.uid(),'men')$$,'42501',null,'no side door into profile');
select throws_ok($$insert into avatar(account_id,body) values(auth.uid(),'male')$$,'42501',null,'no side door into avatar');
select throws_ok($$select create_account(pg_temp.p('{"adult":false}'),current_date)$$,'22023',null,'18+ must be confirmed');
select throws_ok($$select create_account(pg_temp.p()-'adult',current_date)$$,'22023',null,'and cannot be left out');
select throws_ok($$select create_account(pg_temp.p('{}',jsonb_build_object('birth_year',extract(year from current_date)::int-17)),current_date)$$,'23514',null,'17 is refused');
select throws_ok($$select create_account(pg_temp.p('{}','{}','{"shorts_style":"checkered"}'),current_date)$$,'23514',null,'no shop items for free');
select throws_ok($$select create_account(pg_temp.p('{}','{"long_run_day":"mon"}'),current_date)$$,'23514',null,'the profile is checked');
select throws_ok($$select create_account(pg_temp.p('{"nickname":" x "}'),current_date)$$,'23514',null,'the nickname is checked');
select is(pg_temp.rows(),'0/0/0','after every failure there is nothing, not half an account');
select lives_ok($$select create_account(pg_temp.p(),current_date+300)$$,'creating works');
select is(pg_temp.rows(),'1/1/1','with all three rows');
select is((select nickname||' '||is_coach||' '||(adult_confirmed_at is not null) from account where id=auth.uid()),'Ca_one true true','trimmed nickname, coach box, 18+ noted');
select is((select age_category like 'W%' and not has_data and class_chosen_on between current_date and current_date+1 from runner_profile),true,'start date and has_data come from the server, category from the trigger');
select lives_ok($$select create_account(pg_temp.p('{"nickname":"Changed"}'),current_date)$$,'a retry is harmless');
select is((select nickname from account where id=auth.uid()),'Ca_one','and changes nothing');

select pg_temp.login('a2');
select throws_ok($$select create_account(pg_temp.p('{"nickname":"CA_ONE"}'),current_date)$$,'23505',null,'a nickname belongs to one person, whatever the case');
select is(pg_temp.rows(),'0/0/0','nothing is left behind');
select ok(not nickname_free(' ca_ONE '),'a taken nickname is taken');
select is((select count(*)::int from account),0,'a stranger still sees nobody');
select * from finish();
rollback;
