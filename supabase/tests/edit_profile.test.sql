-- Editing your profile: all or nothing, only yours, and no way around other rules.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','one@t.test'),('00000000-0000-0000-0000-0000000000a2','two@t.test'),
 ('00000000-0000-0000-0000-0000000000a3','none@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000a1','e_one','Test One',true),('00000000-0000-0000-0000-0000000000a2','e_two','Test Two',false);
insert into avatar select id,'male','street','tan','short','black','none','teal','charcoal','street','white' from account where nickname like 'e\_%';
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s)
 select id,'men',1990,'10k','trail',true,'{tue,sat}','sat',300 from account where nickname like 'e\_%';
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.p(over jsonb default '{}', runner jsonb default '{}', avatar jsonb default '{}') returns jsonb language sql as $$
 select '{"nickname":" e_new ","real_name":"New Name","is_coach":true,"class_chosen_on":"2020-01-01"}'::jsonb || jsonb_build_object(
 'avatar','{"body":"male","class":"gym","skin":"fair","hair":"bun","hair_color":"grey","facial_hair":"beard","shirt_color":"pink","shorts_style":"checkered","shoe_type":"hill","shoe_color":"lime"}'::jsonb||avatar,
 'runner','{"sex":"women","birth_year":1980,"category":"asphalt","run_days":["mon","sun"],"long_run_day":"sun","goal_pace_s":280,"goal_status":"over-ambitious","distance_class":"5k","class_chosen_on":"2020-01-01"}'::jsonb||runner) || over $$;
create function pg_temp.now() returns text language sql as $$ select concat_ws(' ',a.nickname,a.real_name,p.sex,v.body,v.class,v.shorts_style,p.category,p.goal_pace_s,p.distance_class,array_to_string(p.run_days,','))
 from account a join runner_profile p on p.account_id=a.id join avatar v on v.account_id=a.id where a.id=auth.uid() $$;

set local role anon;
select throws_ok($$select update_my_profile(pg_temp.p())$$,'42501',null,'logged out cannot edit');
set local role authenticated;
select pg_temp.login('a1');
select throws_ok($$select update_my_profile(pg_temp.p('{"nickname":"E_TWO"}'))$$,'23505',null,'nickname of someone else');
select throws_ok($$select update_my_profile(pg_temp.p('{}','{"long_run_day":"fri"}'))$$,'23514',null,'bad schedule');
select throws_ok($$select update_my_profile(pg_temp.p('{}','{"category":"moon"}'))$$,'23514',null,'bad category');
select throws_ok($$select update_my_profile(pg_temp.p('{}','{}','{"class":"king"}'))$$,'23514',null,'bad class, written last');
select throws_ok($$select update_my_profile(pg_temp.p('{}',jsonb_build_object('birth_year',extract(year from current_date)::int-17)))$$,'23514',null,'18+ stays');
select is(pg_temp.now(),'e_one Test One men male street charcoal trail 300 10k tue,sat','after every failure nothing changed');
select lives_ok($$select update_my_profile(pg_temp.p())$$,'editing works');
select is(pg_temp.now(),'e_new New Name women female gym charcoal asphalt 280 10k mon,sun','body follows the category; shorts and distance stay');
select is((select class_chosen_on from runner_profile where account_id=auth.uid()),current_date,'start date stays');
select ok((select age_category like 'W%' from runner_profile where account_id=auth.uid()),'age category follows');
select lives_ok($$select update_my_profile(pg_temp.p())$$,'saving twice is harmless');
select replace_my_data('[]','{"sex":"men"}');
select is((select body from avatar where account_id=auth.uid()),'male','a backup cannot separate body and category');

reset role;
insert into coaching(coach_id,trainee_id,status) values('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','active');
set local role authenticated;
select throws_ok($$select update_my_profile(pg_temp.p('{"is_coach":false,"nickname":"e_other"}'))$$,'P0001',null,'a coach with trainees stays a coach');
select throws_ok($$update account set is_coach=false where id=auth.uid()$$,'P0001',null,'also directly');
select is((select nickname from account where id=auth.uid()),'e_new','and nothing else changed');
select end_coaching((select id from coaching));
select lives_ok($$select update_my_profile(pg_temp.p('{"is_coach":false}'))$$,'afterwards it works');

select pg_temp.login('a3');
select throws_ok($$select update_my_profile(pg_temp.p('{"nickname":"e_three"}'))$$,'23503',null,'no account, nothing to edit');
select pg_temp.login('a2');
select is(pg_temp.now(),'e_two Test Two men male street charcoal trail 300 10k tue,sat','the other account is untouched');
select * from finish();
rollback;
