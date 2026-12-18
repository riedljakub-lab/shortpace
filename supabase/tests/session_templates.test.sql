-- The coach's template library: each coach sees and changes only their own, within limits.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000c1','coach-a@t.test'),('00000000-0000-0000-0000-0000000000c2','coach-b@t.test'),
 ('00000000-0000-0000-0000-0000000000d1','runner@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000c1','t_coach_a','Coach A',true),
 ('00000000-0000-0000-0000-0000000000c2','t_coach_b','Coach B',true),
 ('00000000-0000-0000-0000-0000000000d1','t_runner','Runner',false);

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;

-- Logged out: nothing at all.
set local role anon;
select throws_ok($$select * from session_template$$,'42501',null,'logged out cannot read templates');

set local role authenticated;
select pg_temp.login('c1');
select lives_ok($$insert into session_template (tag,title,detail,target_km,target_min,target_hr_min,target_hr_max,target_up_m)
  values ('zone2','Easy 45','Keep it chatty',8,45,120,140,null)$$,'a coach saves a template');
select is((select coach_id from session_template),'00000000-0000-0000-0000-0000000000c1'::uuid,'it is theirs without saying so');
select throws_ok($$insert into session_template (coach_id,tag,title) values ('00000000-0000-0000-0000-0000000000c2','long','Planted')$$,
  '42501',null,'a coach cannot save one as someone else');
select lives_ok($$insert into session_template (tag,title,target_up_m) values ('hills','Hill repeats',300)$$,'climb in metres');

-- Checks on the values.
select throws_ok($$insert into session_template (tag,title,target_hr_min,target_hr_max) values ('zone2','Upside down',150,140)$$,
  '23514',null,'heart-rate range must go low to high');
select throws_ok($$insert into session_template (tag,title,target_km) values ('rest','Rest with km',5)$$,
  '23514',null,'rest has no targets');
select throws_ok($$insert into session_template (tag,title) values ('tempo','Unknown label')$$,'23514',null,'only known labels');
select throws_ok($$insert into session_template (tag,title) values ('zone2','')$$,'23514',null,'a title is needed');
select throws_ok($$insert into session_template (tag,title,detail) values ('zone2','Long note',repeat('x',1001))$$,
  '23514',null,'notes stay under 1000 characters');

-- Another coach and a runner see nothing and change nothing.
select pg_temp.login('c2');
select is((select count(*)::int from session_template),0,'another coach sees none of them');
update session_template set title = 'Changed';
delete from session_template;
select pg_temp.login('d1');
select is((select count(*)::int from session_template),0,'a runner sees none of them');
reset role;
select is((select count(*)::int from session_template where title <> 'Changed'),2,'and nothing was changed or removed');

-- The owner can change and remove their own, but not hand it to someone else.
set local role authenticated;
select pg_temp.login('c1');
select lives_ok($$update session_template set title = 'Easy 50', target_min = 50 where tag = 'zone2'$$,'the owner edits');
select throws_ok($$update session_template set coach_id = '00000000-0000-0000-0000-0000000000c2'$$,'42501',null,
  'nobody can move a template to another coach');
select lives_ok($$delete from session_template where tag = 'hills'$$,'the owner removes');
select is((select count(*)::int from session_template),1,'one left');

-- In the data export.
select is(jsonb_array_length(export_my_data() -> 'session_templates'),1,'the export includes them');

-- At most 200.
select lives_ok($$insert into session_template (tag,title) select 'long','Long '||g from generate_series(1,199) g$$,'up to 200');
select throws_ok($$insert into session_template (tag,title) values ('long','One too many')$$,'54000','too many templates','the 201st is refused');

-- Deleting the account takes the templates with it.
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000c1';
select is((select count(*)::int from session_template),0,'gone with the account');

-- New tables start closed (audit F-14).
create table public.f14_probe (id int);
select ok(not has_table_privilege('anon','public.f14_probe','select'),'a new table is closed to anon');
select ok(not has_table_privilege('authenticated','public.f14_probe','select'),'and to logged-in users');

select * from finish();
rollback;
