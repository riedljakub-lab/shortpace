-- Badges: kept once earned, only known ones, only the owner sees them.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000b1','b1@t.test'),('00000000-0000-0000-0000-0000000000b2','b2@t.test'),
 ('00000000-0000-0000-0000-0000000000b3','b3@t.test'),('00000000-0000-0000-0000-0000000000b9','b9@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000b1','b_one','Test One',false),('00000000-0000-0000-0000-0000000000b2','b_coach','Test Coach',true),
 ('00000000-0000-0000-0000-0000000000b3','b_ex','Test Ex',true);
insert into coaching (coach_id,trainee_id,status) values
 ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b1','active');
insert into coaching (coach_id,trainee_id,status,ended_at) values
 ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b1','ended',now());

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.mine() returns text language sql as $$
 select coalesce(string_agg(id, ',' order by id), '') from badge $$;

set local role anon;
select throws_ok($$select keep_badges('{first-run}',current_date)$$,'42501',null,'logged out cannot keep badges');
select throws_ok($$select * from badge$$,'42501',null,'logged out cannot read badges');

set local role authenticated;
select pg_temp.login('b9');
select throws_ok($$select keep_badges('{first-run}',current_date)$$,'42501',null,'a login without an account cannot keep badges');

select pg_temp.login('b1');
select lives_ok($$select keep_badges('{first-run,run-5k,made-up,first-run}',current_date)$$,'keeping badges works');
select is(pg_temp.mine(),'first-run,run-5k','known ones only, each once');
select is((select count(*)::int from badge where earned_on = current_date),2,'dated today');
select lives_ok($$select keep_badges('{}',current_date)$$,'an empty list is harmless');
select lives_ok($$select keep_badges('{first-run}',current_date+300)$$,'again, with a faked date');
select is((select count(*)::int from badge where earned_on = current_date),2,'the date never changes');
select lives_ok($$select keep_badges('{run-10k}',current_date+300)$$,'a new one with a faked date');
select is((select earned_on from badge where id='run-10k'),current_date+1,'gets at most tomorrow');
select throws_ok($$select keep_badges(null,current_date)$$,'22023',null,'no list');
select throws_ok($$select keep_badges(array_fill('x'::text, array[101]),current_date)$$,'22023',null,'not a huge list');
select throws_ok($$insert into badge values (auth.uid(),'total-500',current_date)$$,'42501',null,'no writing the table directly');
select throws_ok($$delete from badge$$,'42501',null,'no deleting');
select throws_ok($$update badge set earned_on = current_date - 99$$,'42501',null,'no changing dates');
select is(pg_temp.mine(),'first-run,run-10k,run-5k','still all there');

select pg_temp.login('b2');
select is(pg_temp.mine(),'','the active coach sees none');
select pg_temp.login('b3');
select is(pg_temp.mine(),'','nor does a former coach');
select lives_ok($$select keep_badges('{week-1}',current_date)$$,'others keep their own');
select is(pg_temp.mine(),'week-1','and see only their own');
select pg_temp.login('b1');
select is(pg_temp.mine(),'first-run,run-10k,run-5k','which never reach anyone else');

reset role;
delete from account where id='00000000-0000-0000-0000-0000000000b1';
select is((select count(*)::int from badge where account_id='00000000-0000-0000-0000-0000000000b1'),0,'deleted with the account');
select * from finish();
rollback;
