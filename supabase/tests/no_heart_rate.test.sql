-- Accounts keep no heart rate, whichever way it arrives, and whoever looks.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000c1','coach@t.test'),('00000000-0000-0000-0000-0000000000a1','trainee@t.test'),
 ('00000000-0000-0000-0000-0000000000a2','stranger@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000c1','h_coach','Coach',true),
 ('00000000-0000-0000-0000-0000000000a1','h_trainee','Trainee',false),
 ('00000000-0000-0000-0000-0000000000a2','h_stranger','Stranger',false);
insert into coaching (coach_id,trainee_id,status) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active');
-- Straight inserts, as the table owner: the trigger does not depend on who writes.
insert into run (id,account_id,date,distance_km,duration_s,type,effort,avg_hr,max_hr,notes,source) values
 ('00000000-0000-0000-0000-00000000b001','00000000-0000-0000-0000-0000000000a1','2026-11-24',8,2640,'easy',4,150,180,'keep me','manual');

select is((select avg_hr||'/'||max_hr from run where id='00000000-0000-0000-0000-00000000b001'),null,'insert: heart rate is stored empty');
select is((select notes from run where id='00000000-0000-0000-0000-00000000b001'),'keep me','the rest of the run is untouched');
update run set avg_hr = 160, max_hr = 170 where id='00000000-0000-0000-0000-00000000b001';
select is((select count(*)::int from run where avg_hr is not null or max_hr is not null),0,'update: still empty');
select is((select distance_km from run where id='00000000-0000-0000-0000-00000000b001'),8.00,'and the distance is as it was');
-- The "max is not below the average" rule can no longer be tripped by a client.
select lives_ok($$update run set avg_hr = 200, max_hr = 100$$,'odd values are not an error');

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
set local role authenticated;
select pg_temp.login('a1');
select lives_ok($$insert into run (id,account_id,date,distance_km,duration_s,type,effort,avg_hr,max_hr,source) values
 ('00000000-0000-0000-0000-00000000b002',auth.uid(),'2026-11-25',5,1500,'easy',3,140,170,'garmin')
 on conflict (id) do update set avg_hr = excluded.avg_hr, max_hr = excluded.max_hr$$,'a client that still sends heart rate, as the app does, works');
select is((select count(*)::int from run where avg_hr is not null or max_hr is not null),0,'the app''s own way of saving stores none');
select is((select count(*)::int from run where account_id = auth.uid()),2,'and both runs are there');
select ok((select export_my_data()::text not like '%"avg_hr": 1%' and export_my_data()::text not like '%"max_hr": 1%'),'the export has no heart rate');
select pg_temp.login('c1');
select is((select count(*)::int from run where avg_hr is not null or max_hr is not null),0,'the coach sees none');
select pg_temp.login('a2');
select is((select count(*)::int from run),0,'a stranger sees no runs at all');
reset role;
select * from finish();
rollback;
