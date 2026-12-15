-- One runner cannot fill the database: at most 30 runs a day, 20,000 in all, 300 splits a run.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','runner@l.test'),('00000000-0000-0000-0000-0000000000a2','other@l.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000a1','l_runner','Runner',false),
 ('00000000-0000-0000-0000-0000000000a2','l_other','Other',false);

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
set local role authenticated;
select pg_temp.login('a1');

-- Splits: 300 is fine, 301 is not.
select lives_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,splits,source)
  values (auth.uid(),'2026-11-20',300,90000,'long',6,array_fill(330,array[300]),'manual')$$,'300 splits are kept');
select throws_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,splits,source)
  values (auth.uid(),'2026-11-20',5,1500,'easy',3,array_fill(330,array[301]),'manual')$$,'23514',null,'301 splits are refused');

-- 30 runs on one day, the 1st already there: 29 more fit, one in one statement as a restore does.
select lives_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  select auth.uid(),'2026-11-20',1,300,'easy',2,'manual' from generate_series(1,29)$$,'up to 30 runs on one day');
select throws_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  values (auth.uid(),'2026-11-20',1,300,'easy',2,'manual')$$,'54000','too many runs on one day','the 31st is refused');
select throws_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  select auth.uid(),'2026-11-21',1,300,'easy',2,'manual' from generate_series(1,31)$$,'54000','too many runs on one day',
  'also inside one big insert');
select is((select count(*)::int from run where date = '2026-11-21'),0,'and then nothing of it is kept');

-- Moving a run onto a full day counts too; editing one on that day does not.
select lives_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  values (auth.uid(),'2026-11-22',8,2400,'easy',3,'manual')$$,'another day is free');
select throws_ok($$update run set date = '2026-11-20' where date = '2026-11-22'$$,'54000',null,'moving it onto the full day is refused');
select lives_ok($$update run set notes = 'felt good' where date = '2026-11-20'$$,'editing runs on the full day still works');

-- Each runner has their own count.
select pg_temp.login('a2');
select lives_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  values (auth.uid(),'2026-11-20',5,1500,'easy',3,'manual')$$,'another runner can still log that day');

-- The total: as the owner, so the test is quick. 19,999 runs over different days, then one more fits.
reset role;
alter table run disable trigger run_count; -- filling 19,998 rows one check at a time takes minutes
insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  select '00000000-0000-0000-0000-0000000000a2', date '1990-01-01' + (g / 20), 1, 300, 'easy', 2, 'manual'
  from generate_series(1,19998) g;
alter table run enable trigger run_count;
select is((select count(*)::int from run where account_id = '00000000-0000-0000-0000-0000000000a2'),19999,'19,999 runs');
select lives_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  values ('00000000-0000-0000-0000-0000000000a2','2026-11-23',5,1500,'easy',3,'manual')$$,'the 20,000th fits');
select throws_ok($$insert into run (account_id,date,distance_km,duration_s,type,effort,source)
  values ('00000000-0000-0000-0000-0000000000a2','2026-11-24',5,1500,'easy',3,'manual')$$,'54000','too many runs','the 20,001st is refused');

select * from finish();
rollback;
