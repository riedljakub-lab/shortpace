-- Garmin link: only the server functions touch it, a login state works once for its own
-- account, and one Garmin account can feed only one ShortPace account.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','one@t.test'),('00000000-0000-0000-0000-0000000000a2','two@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000a1','g_one','Test One',false),('00000000-0000-0000-0000-0000000000a2','g_two','Test Two',false);
insert into private.garmin_allow values ('00000000-0000-0000-0000-0000000000a1');

create function pg_temp.id(who text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000'||who)::uuid $$;
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub',pg_temp.id(who),'role','authenticated')::text, true) $$;
-- Made-up values in the right shapes.
create function pg_temp.st(n int) returns text language sql as $$ select rpad('state'||n, 43, 'x') $$;
create function pg_temp.ver() returns text language sql as $$ select repeat('v', 43) $$;
create function pg_temp.sealed() returns text language sql as $$ select repeat('s', 40) $$;
create function pg_temp.save(who text, garmin text) returns text language sql as $$
 select garmin_save_link(pg_temp.id(who), garmin, pg_temp.sealed(), pg_temp.sealed(), now()+interval '1 day',
   now()+interval '90 days', array['ACTIVITY_EXPORT']) $$;

-- The browser can't reach any of it.
set local role authenticated;
select pg_temp.login('a1');
select throws_ok($$select * from private.garmin_link$$,'42501',null,'the browser cannot read links');
select throws_ok($$select * from private.garmin_oauth_state$$,'42501',null,'nor login states');
select throws_ok($$select * from private.garmin_allow$$,'42501',null,'nor the allow-list');
select throws_ok($$select garmin_begin(pg_temp.id('a1'),pg_temp.st(1),pg_temp.ver())$$,'42501',null,'nor start a login');
select throws_ok($$select garmin_take_state(pg_temp.id('a1'),pg_temp.st(1))$$,'42501',null,'nor take a state');
select throws_ok($$select pg_temp.save('a1','garminuser1')$$,'42501',null,'nor save a link');
select throws_ok($$select * from garmin_link_of(pg_temp.id('a1'))$$,'42501',null,'nor read tokens');
select throws_ok($$select garmin_forget(pg_temp.id('a2'))$$,'42501',null,'nor remove a link');
select is(garmin_allowed(),true,'an allowed runner may connect');
select pg_temp.login('a2');
select is(garmin_allowed(),false,'another may not');
set local role anon;
select throws_ok($$select garmin_allowed()$$,'42501',null,'logged out: no answer at all');
select throws_ok($$select * from my_garmin()$$,'42501',null,'nor about links');

-- The server functions.
set local role service_role;
select is(garmin_begin(pg_temp.id('a2'),pg_temp.st(1),pg_temp.ver()),'not-allowed','only the allow-list can start');
select throws_ok($$select garmin_begin(pg_temp.id('a1'),'short',pg_temp.ver())$$,'23514',null,'a state must be 43 safe characters');
select is(garmin_begin(pg_temp.id('a1'),pg_temp.st(n),pg_temp.ver()),'ok','a start is stored') from generate_series(1,5) n;
select is(garmin_begin(pg_temp.id('a1'),pg_temp.st(6),pg_temp.ver()),'too-many','the sixth in 10 minutes is refused');

select is(garmin_take_state(pg_temp.id('a2'),pg_temp.st(1)),null,'another account cannot use the state');
select is(garmin_take_state(pg_temp.id('a1'),pg_temp.st(1)),pg_temp.ver(),'its own account gets the verifier');
select is(garmin_take_state(pg_temp.id('a1'),pg_temp.st(1)),null,'but only once');
reset role;
update private.garmin_oauth_state set created_at = now() - interval '11 minutes' where state = pg_temp.st(2);
set local role service_role;
select is(garmin_take_state(pg_temp.id('a1'),pg_temp.st(2)),null,'and only for 10 minutes');

select is(pg_temp.save('a1','garminuser1'),'saved','a link is saved');
select is(pg_temp.save('a2','garminuser1'),'taken','the same Garmin account cannot feed a second account');
select is(pg_temp.save('a1','garminuser1'),'saved','reconnecting the same account is fine');
select is((select count(*)::int from garmin_link_of(pg_temp.id('a1'))),1,'the tokens can be read for disconnecting');
select throws_ok($$select pg_temp.save('a2','not a valid id!')$$,'23514',null,'a Garmin id is checked');

-- What the browser sees.
set local role authenticated;
select pg_temp.login('a1');
select is((select activity_export from my_garmin()),true,'the runner sees the link');
select is((select count(*)::int from my_garmin()),1,'one row');
select pg_temp.login('a2');
select is((select count(*)::int from my_garmin()),0,'another runner sees nothing');

set local role service_role;
select lives_ok($$select garmin_forget(pg_temp.id('a1'))$$,'disconnecting');
select is((select count(*)::int from garmin_link_of(pg_temp.id('a1'))),0,'removes the link');
reset role;
select is((select count(*)::int from private.garmin_oauth_state where account_id = pg_temp.id('a1')),0,'and open logins');
set local role service_role;

select pg_temp.save('a1','garminuser1');
reset role;
delete from auth.users where id = pg_temp.id('a1');
select is((select count(*)::int from private.garmin_link),0,'deleting the account removes the link');

select * from finish();
rollback;
