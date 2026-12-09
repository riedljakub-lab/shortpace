-- Backup import: all or nothing, and only ever your own data.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','one@t.test'),('00000000-0000-0000-0000-0000000000a2','two@t.test'),
 ('00000000-0000-0000-0000-0000000000a3','none@t.test');
insert into account (id,nickname,real_name) values
 ('00000000-0000-0000-0000-0000000000a1','r_one','Test One'),('00000000-0000-0000-0000-0000000000a2','r_two','Test Two');
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s)
 select id,'men',1990,'10k','trail',true,'{tue,sat}','sat',300 from account where nickname in ('r_one','r_two');
insert into run (id,account_id,date,distance_km,duration_s,type,effort,source) values
 ('00000000-0000-0000-0000-00000000b001','00000000-0000-0000-0000-0000000000a1','2026-11-24',8,2640,'easy',4,'manual'),
 ('00000000-0000-0000-0000-00000000b002','00000000-0000-0000-0000-0000000000a2','2026-11-24',9,2640,'easy',4,'manual');

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.mine() returns text language sql as $$
 select coalesce(string_agg(distance_km::float::text, ',' order by distance_km),'none') from run where account_id = auth.uid() $$;
create function pg_temp.a_run(km float) returns jsonb language sql as $$ select jsonb_build_object(
 'id','00000000-0000-0000-0000-00000000b002','account_id','00000000-0000-0000-0000-0000000000a2',
 'date','2026-11-25','distance_km',km,'duration_s',1800,'elevation_gain_m',120,'type','easy','effort',3,'source','manual') $$;

set local role anon;
select throws_ok($$select replace_my_data('[]')$$,'42501',null,'logged out cannot import');

set local role authenticated;
select pg_temp.login('a1');
select lives_ok($$select replace_my_data(jsonb_build_array(pg_temp.a_run(5), pg_temp.a_run(6)))$$,'import works');
select is(pg_temp.mine(),'5,6','runs are replaced, even if the file names another account');
select is((select count(*)::int from run where id='00000000-0000-0000-0000-00000000b002'),0,'ids from the file are not used');
select is((select min(elevation_gain_m) from run),120,'climbing is kept');
select is((select goal_pace_s from runner_profile),300,'no profile in the file: profile stays');

select throws_ok($$select replace_my_data(jsonb_build_array(pg_temp.a_run(7), pg_temp.a_run(-1)))$$,'23514',null,'one bad run stops the import');
select is(pg_temp.mine(),'5,6','and nothing was lost');
select throws_ok($$select replace_my_data(jsonb_build_array(pg_temp.a_run(7)),'{"goal_pace_s":1}')$$,'23514',null,'a bad profile stops the import');
select is(pg_temp.mine(),'5,6','and the runs were rolled back too');
select throws_ok($$select replace_my_data('{}')$$,'22023',null,'runs must be a list');
select throws_ok($$select replace_my_data(null)$$,'22023',null,'missing runs never wipe the log');
select lives_ok($$select replace_my_data('[]','{"goal_pace_s":310,"run_days":["mon","sun"],"long_run_day":"sun"}')$$,'profile import works');
select is((select goal_pace_s||' '||array_to_string(run_days,',')||' '||birth_year from runner_profile),'310 mon,sun 1990','only fields in the file change');
select is(pg_temp.mine(),'none','an empty list empties the log');

select pg_temp.login('a3');
select throws_ok($$select replace_my_data('[]','{"goal_pace_s":310}')$$,'23503',null,'no runner profile: refused');
select pg_temp.login('a2');
select is(pg_temp.mine(),'9','the other account is untouched');
select is((select goal_pace_s from runner_profile),300,'and so is its profile');
select pg_temp.login('a1');
select replace_my_data(jsonb_build_array(pg_temp.a_run(5) || '{"avg_hr":150,"max_hr":180}', pg_temp.a_run(6) || '{"max_hr":170}'));
select is((select count(*)::int from run where avg_hr is not null or max_hr is not null),0,'import drops heart rate');
select is(pg_temp.mine(),'5,6','the rest of the runs came in');
select lives_ok($$select replace_my_data(jsonb_build_array(pg_temp.a_run(7) || '{"avg_hr":150,"max_hr":149}'))$$,'odd beats are not an error, just dropped');
select replace_my_data(jsonb_build_array(pg_temp.a_run(5), pg_temp.a_run(6)));
select is(pg_temp.mine(),'5,6','and a refused import changes nothing');
select lives_ok($$update run set avg_hr=150, max_hr=150$$,'an update is fine');
select is((select count(*)::int from run where avg_hr is not null or max_hr is not null),0,'and still stores nothing');
select * from finish();
rollback;
