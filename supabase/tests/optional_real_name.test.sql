-- The real name is optional: empty is stored as nothing, a given one keeps the length rule.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','one@t.test'),('00000000-0000-0000-0000-0000000000a2','two@t.test');
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.p(over jsonb default '{}', runner jsonb default '{}', avatar jsonb default '{}') returns jsonb language sql as $$
 select '{"nickname":" Ca_one ","real_name":"Test One","is_coach":true,"adult":true,"consent":1}'::jsonb || jsonb_build_object(
 'avatar','{"runner":"gym-girlie"}'::jsonb||avatar,
 'runner','{"sex":"women","birth_year":1990,"distance_class":"10k","category":"universal","run_days":["tue","sat"],"long_run_day":"sat","baseline":{"kind":"unknown"},"longest_run_km":5,"can_run_30_min":true,"ran_regularly_3_months":false,"goal_pace_s":330,"goal_status":"realistic","class_chosen_on":"2020-01-01","has_data":true}'::jsonb||runner) || over $$;
create function pg_temp.rows() returns text language sql as $$ select (select count(*) from account where id=auth.uid())||'/'||
 (select count(*) from avatar where account_id=auth.uid())||'/'||(select count(*) from runner_profile where account_id=auth.uid()) $$;

set local role authenticated;
select pg_temp.login('a1');
select throws_ok($$select create_account(pg_temp.p('{"real_name":"A"}'),current_date)$$,'23514',null,'one letter is not a name');
select lives_ok($$select create_account(pg_temp.p('{"real_name":"  "}'),current_date)$$,'an empty name is fine');
select ok((select real_name is null from account where id=auth.uid()),'and is stored as nothing');
select pg_temp.login('a2');
select lives_ok($$select create_account(pg_temp.p('{"nickname":"Second"}')-'real_name',current_date)$$,'so is a missing one');
select ok((select real_name is null from account where id=auth.uid()),'also nothing');
select lives_ok($$select update_my_profile('{"nickname":"Second","real_name":"Given Name","is_coach":false,"runner":{"sex":"women","birth_year":1990,"category":"universal","run_days":["tue","sat"],"long_run_day":"sat","goal_pace_s":330,"goal_status":"realistic"}}')$$,'a name can be added later');
select is((select real_name from account where id=auth.uid()),'Given Name','and is kept');
select lives_ok($$select update_my_profile('{"nickname":"Second","real_name":"","is_coach":false,"runner":{"sex":"women","birth_year":1990,"category":"universal","run_days":["tue","sat"],"long_run_day":"sat","goal_pace_s":330,"goal_status":"realistic"}}')$$,'and removed again');
select ok((select real_name is null from account where id=auth.uid()),'leaving nothing');

select * from finish();
rollback;
