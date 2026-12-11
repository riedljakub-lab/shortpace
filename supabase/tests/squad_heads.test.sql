-- The squad: who shows up, what is shown, and who decides.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000'||k)::uuid, k||'@t.test' from unnest(array['c1','c2','a1','a2','a3','a4','e1']) k;
insert into account (id,nickname,real_name,is_coach) select ('00000000-0000-0000-0000-0000000000'||k)::uuid,'s_'||k,'Real '||k,k like 'c%' from unnest(array['c1','c2','a1','a2','a3','a4','e1']) k;
insert into avatar (account_id, runner) values ('00000000-0000-0000-0000-0000000000c1','marathon'),('00000000-0000-0000-0000-0000000000a2','street');
-- a1, a2 agreed to wording 3 (shown); a3 to wording 2 (hidden); a4 has an ended coaching; e1 another coach.
insert into coaching (coach_id,trainee_id,status,ended_at,consent_version) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active',null,3),
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a2','active',null,3),
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a3','active',null,2),
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a4','ended',now(),3),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000e1','active',null,3);
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.squad() returns text language sql as $$
 select coalesce(string_agg(nickname||':'||coalesce(runner,'-')||case when is_coach then ':coach' else '' end, ' '), '') from my_squad() $$;

select is((select squad_visible from coaching where trainee_id='00000000-0000-0000-0000-0000000000a3'),false,'older consent starts hidden');
set local role authenticated;
select pg_temp.login('a1');
select is(pg_temp.squad(),'s_c1:marathon:coach s_a2:street','coach first, then teammates who are shown; never yourself');
select pg_temp.login('a3');
select is(pg_temp.squad(),'s_c1:marathon:coach','hidden yourself: you see your coach only');
select lives_ok($$select set_squad_visible(true)$$,'turning it on');
select is(pg_temp.squad(),'s_c1:marathon:coach s_a1:- s_a2:street','now both ways');
select pg_temp.login('a2');
select lives_ok($$select set_squad_visible(false)$$,'turning it off');
select pg_temp.login('a1');
select is(pg_temp.squad(),'s_c1:marathon:coach s_a3:-','a hidden runner is gone');
select is((select (export_my_data()->'coachings'->0->>'shown_to_squad')),'true','the export says so');
select pg_temp.login('a4');
select is(pg_temp.squad(),'','an ended coaching has no squad');
select throws_ok($$select set_squad_visible(true)$$,'42501',null,'and nothing to switch');
select pg_temp.login('e1');
select is(pg_temp.squad(),'s_c2:-:coach','other coaches'' runners stay apart');
select pg_temp.login('c1');
select is(pg_temp.squad(),'','a coach has no squad of their own here');
select throws_ok($$update coaching set squad_visible = true$$,'42501',null,'no side door');
set local role anon;
select throws_ok($$select * from my_squad()$$,'42501',null,'logged out sees nothing');

select * from finish();
rollback;
