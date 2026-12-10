-- "Download all my data": complete for the caller, and only for the caller.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000c1','coach@t.test'),
 ('00000000-0000-0000-0000-0000000000a1','trainee@t.test'),
 ('00000000-0000-0000-0000-0000000000a2','stranger@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000c1','x_coach','Coach Real',true),
 ('00000000-0000-0000-0000-0000000000a1','x_trainee','Trainee Real',false),
 ('00000000-0000-0000-0000-0000000000a2','x_stranger','Stranger Real',false);
insert into avatar (account_id,runner) values ('00000000-0000-0000-0000-0000000000a1','street');
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s)
 values ('00000000-0000-0000-0000-0000000000a1','men',extract(year from current_date)::int-37,'10k','trail',true,'{tue,sat}','sat',300);
insert into run (id,account_id,date,distance_km,duration_s,type,effort,notes,source) values
 ('00000000-0000-0000-0000-00000000b001','00000000-0000-0000-0000-0000000000a1','2026-11-24',8,2640,'easy',4,'my own note','manual'),
 ('00000000-0000-0000-0000-00000000b002','00000000-0000-0000-0000-0000000000a2','2026-11-24',5,1800,'easy',3,'stranger secret','manual');
insert into plan_week values ('00000000-0000-0000-0000-00000000d001','00000000-0000-0000-0000-0000000000a1','2026-11-23');
insert into plan_session (id,plan_week_id,date,kind,title) values
 ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000d001','2026-11-24','easy','Easy run');
insert into ledger_entry (account_id,kind,xp,coins,source_key) values
 ('00000000-0000-0000-0000-0000000000a1','run',10,5,'k1'),('00000000-0000-0000-0000-0000000000a2','run',10,5,'k2');
insert into badge (account_id,id,earned_on) values ('00000000-0000-0000-0000-0000000000a1','first-run','2026-11-24');
insert into coaching (id,coach_id,trainee_id,status) values
 ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active');
insert into invitation (coach_id,code_hash,expires_at,label) values
 ('00000000-0000-0000-0000-0000000000c1','SECRETHASH',now()+interval '1 day','for Sam');
insert into conversation values ('00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-00000000f001');
-- Distinct times: inside one transaction now() is the same for both, and the order would be luck.
insert into message (id,conversation_id,sender_id,kind,body,created_at) values
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-0000000000c1','text','hello runner',now() - interval '1 hour');
insert into message (id,conversation_id,sender_id,kind,voice_path,voice_seconds,created_at) values
 ('00000000-0000-0000-0000-00000000c002','00000000-0000-0000-0000-000000009001','00000000-0000-0000-0000-0000000000a1','voice','SECRETPATH',12,now());

create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;

set local role anon;
select throws_ok($$select export_my_data()$$,'42501',null,'logged out cannot export');

set local role authenticated;
select pg_temp.login('a1');
create temp table mine as select export_my_data() d;
grant select on mine to authenticated;
select is((select d #>> '{account,nickname}' from mine),'x_trainee','the account');
select is((select d #>> '{runner_profile,distance_class}' from mine),'10k','the profile');
select is((select d #>> '{avatar,runner}' from mine),'street','the runner look');
select is((select jsonb_array_length(d -> 'runs') from mine),1,'only my runs');
select is((select d #>> '{runs,0,notes}' from mine),'my own note','with the notes');
select is((select d #>> '{plan,0,sessions,0,title}' from mine),'Easy run','the plan');
select is((select jsonb_array_length(d -> 'ledger') from mine),1,'only my XP and coins');
select is((select d #>> '{badges,0,id}' from mine),'first-run','badges');
select is((select d #>> '{coachings,0,role}' from mine),'runner','my coaching, as the runner');
select is((select d #>> '{coachings,0,other_nickname}' from mine),'x_coach','with the coach by nickname');
select is((select jsonb_array_length(d -> 'messages') from mine),2,'both directions of the chat');
select is((select d #>> '{messages,0,direction}' from mine),'received','what the coach sent me');
select is((select d #>> '{messages,1,voice_seconds}' from mine),'12','voice as a length');
select ok((select d::text not like '%SECRETPATH%' and d::text not like '%voice_path%' from mine),'no voice file path');
select ok((select d::text not like '%Stranger%' and d::text not like '%stranger secret%' from mine),'nothing of anyone else');
select ok((select d::text not like '%Real%' or d #>> '{account,real_name}' = 'Trainee Real' from mine),'no one else''s real name');

select pg_temp.login('c1');
create temp table coachs as select export_my_data() d;
grant select on coachs to authenticated;
select is((select d #>> '{coachings,0,role}' from coachs),'coach','the coach sees their side');
select is((select jsonb_array_length(d -> 'runs') from coachs),0,'but none of the runner''s runs');
select ok((select d::text not like '%my own note%' from coachs),'nor the runner''s notes');
select is((select jsonb_array_length(d -> 'messages') from coachs),2,'the chat');
select is((select d #>> '{invitations,0,label}' from coachs),'for Sam','their invitations');
select ok((select d::text not like '%SECRETHASH%' from coachs),'never the code hash');

select pg_temp.login('a2');
create temp table strangers as select export_my_data() d;
grant select on strangers to authenticated;
select is((select d #>> '{runs,0,notes}' from strangers),'stranger secret','a stranger gets their own run');
select is((select jsonb_array_length(d -> 'messages') + jsonb_array_length(d -> 'coachings') from strangers),0,'and no chat or coaching');
select ok((select d::text not like '%hello runner%' and d::text not like '%my own note%' from strangers),'nothing of others');

reset role;
select * from finish();
rollback;
