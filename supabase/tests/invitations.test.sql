-- Invitations: who may create, see, accept; guessing; all or nothing; ending and inviting again.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000'||k)::uuid, k||'@t.test' from unnest(array['c1','c2','a1','a2','a3','a4','e1']) k;
insert into account (id,nickname,real_name,is_coach) select ('00000000-0000-0000-0000-0000000000'||k)::uuid,'i_'||k,'Real '||k,k like 'c%' from unnest(array['c1','c2','a1','a2','a3','a4']) k;
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s)
 select id,'men',1990,'10k','trail',true,'{tue,sat}','sat',300 from account where nickname like 'i\_%';
insert into run (account_id,date,distance_km,duration_s,type,effort,source) select id,'2026-11-24',8,2640,'easy',4,'manual' from account where nickname in ('i_a1','i_a2');
create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000'||k)::uuid $$;
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create table pg_temp.k (name text, code text, id uuid);
grant all on pg_temp.k to authenticated, anon;
create function pg_temp.make(n text) returns void language sql as $$ insert into pg_temp.k select n, code, id from create_invitation(' '||n||' ') $$;
create function pg_temp.c(n text) returns text language sql as $$ select code from pg_temp.k where name=n $$;
create function pg_temp.look(n text) returns text language sql as $$ select concat_ws(' ',status,coach_nickname,coach_real_name) from preview_invitation(pg_temp.c(n)) $$;
create function pg_temp.take(n text) returns text language sql as $$ select accept_invitation(pg_temp.c(n),1) $$;

set local role anon;
select throws_ok($$select * from create_invitation('x')$$,'42501',null,'logged out cannot invite');
select throws_ok($$select * from my_invitations()$$,'42501',null,'logged out has no invitations');
select throws_ok($$select cancel_invitation(null)$$,'42501',null,'logged out cannot cancel');
select throws_ok($$select * from preview_invitation('ABCD2345')$$,'42501',null,'logged out cannot try codes');
select throws_ok($$select accept_invitation('ABCD2345',1)$$,'42501',null,'logged out cannot accept');

set local role authenticated;
select pg_temp.login('a1');
select throws_ok($$select * from create_invitation('x')$$,'42501',null,'only coaches invite');
select throws_ok($$select * from invitation$$,'42501',null,'no direct look');
select throws_ok($$insert into coaching(coach_id,trainee_id,status) values(pg_temp.id('c1'),pg_temp.id('a1'),'active')$$,'42501',null,'no side door into coaching');
select throws_ok($$select private.new_code()$$,'42501',null,'helpers are closed');
select throws_ok($$delete from private.wrong_code$$,'42501',null,'the counter cannot be cleared');

select pg_temp.login('c1');
select pg_temp.make(n) from unnest(array['one','two','old','gone','race','mine']) n;
select ok((select bool_and(code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$') from pg_temp.k),'codes have no look-alikes');
select is((select count(distinct code)::int from pg_temp.k),6,'and differ');
select is((select string_agg(label,',' order by label) from my_invitations()),'gone,mine,old,one,race,two','the coach sees the labels, trimmed');
select throws_ok(format('select * from create_invitation(%L)',repeat('x',61)),'23514',null,'label has a limit');
reset role;
select is((select count(*)::int from invitation i join pg_temp.k on i.code_hash like '%'||k.code||'%'),0,'the code itself is not stored');
update invitation set expires_at = now() where id = (select id from pg_temp.k where name='old');
set local role authenticated; select pg_temp.login('c1');
select cancel_invitation((select id from pg_temp.k where name='gone'));
select is((select string_agg(label||':'||expired,',' order by label) from my_invitations()),'mine:false,old:true,one:false,race:false,two:false','cancelled leaves the list, expired is marked');
select is(pg_temp.look('mine'),'own','not your own runner');
select is(pg_temp.take('mine'),'own','not even by accepting');

select pg_temp.login('c2');
select is((select count(*)::int from my_invitations()),0,'another coach sees none of them');
select cancel_invitation((select id from pg_temp.k where name='one'));

select pg_temp.login('a1');
select is(pg_temp.look('one'),'ok i_c1 Real c1','the runner sees who invites, and another coach could not cancel it');
select is((select count(*)::int from coaching),0,'looking shares nothing');
select is((select status from preview_invitation(lower(left(pg_temp.c('one'),4))||' - '||right(pg_temp.c('one'),4))),'ok','small letters, spaces and dashes are fine');
select is(pg_temp.look('old'),'expired','expired, without names');
select is(pg_temp.look('gone'),'cancelled','cancelled, without names');
select is(pg_temp.take('old'),'expired','expired cannot be accepted');
select is(pg_temp.take('gone'),'cancelled','cancelled cannot be accepted');
select throws_ok($$select accept_invitation(pg_temp.c('one'),null)$$,'22023',null,'no consent, no sharing');
select throws_ok($$select accept_invitation(pg_temp.c('one'),0)$$,'22023',null,'nor a fake one');
select pg_temp.login('c1');
select is((select count(*)::int from run where account_id=pg_temp.id('a1')),0,'before accepting the coach sees nothing');
select pg_temp.login('a1');
select is(pg_temp.take('one'),'accepted','accepted');
select is(pg_temp.take('one'),'accepted','a retry after a lost reply is harmless');
select is(pg_temp.look('one'),'accepted i_c1 Real c1','and looking says so');
select is((select count(*)||' '||count(consent_at)||' '||max(consent_version) from coaching),'1 1 1','one coaching, with consent');
select is((select count(*)::int from conversation),1,'and its chat');
select is(pg_temp.look('two'),'has-coach i_c1 Real c1','a second coach is not possible');
select is(pg_temp.take('two'),'has-coach','not even by accepting');
select pg_temp.login('c1');
select is((select count(*)::int from run where account_id=pg_temp.id('a1')),1,'now the coach sees the runs, old ones too');
select is((select count(*)::int from my_invitations() where label='one'),0,'a used invitation leaves the list');
select pg_temp.login('a2');
select is(pg_temp.look('one'),'used','someone else finds it used, without names');
select is(pg_temp.take('one'),'used','and cannot take it');
select is((select count(*)::int from coaching),0,'nothing was made');

select pg_temp.login('c1'); select pg_temp.make('three');
select pg_temp.login('a4'); 
reset role; update invitation set used_at=now(), accepted_by=pg_temp.id('a2') where id=(select id from pg_temp.k where name='three');
set local role authenticated; select pg_temp.login('a1');
select is(pg_temp.look('three'),'used','a code used by someone else is not yours, even with the same coach');
reset role; delete from invitation where id=(select id from pg_temp.k where name='three');
delete from runner_profile where account_id=pg_temp.id('a4');
set local role authenticated; select pg_temp.login('a4');
select is(pg_temp.look('two'),'no-account','an account without a runner profile cannot be coached');
reset role;
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s)
 values (pg_temp.id('a4'),'men',1990,'10k','trail',true,'{tue,sat}','sat',300);
set local role authenticated;

-- guessing
select pg_temp.login('a3');
select is((select string_agg(distinct (select status from preview_invitation('WRONG'||n)),',') from generate_series(1,9) n),'not-found','nine wrong codes');
select is(pg_temp.look('race'),'ok i_c1 Real c1','a right code still works');
select is(accept_invitation('WRONG10X',1),'not-found','the tenth, by accepting');
select is(pg_temp.look('race'),'too-many','then even a right code is refused');
select is(pg_temp.take('race'),'too-many','and cannot be accepted');
reset role;
select is((select count(*)::int from private.wrong_code where account_id=pg_temp.id('a3')),10,'refusals did not undo the count');
update private.wrong_code set at = now() - interval '61 minutes' where account_id=pg_temp.id('a3');
set local role authenticated; select pg_temp.login('a3');
select is(pg_temp.look('race'),'ok i_c1 Real c1','an hour later it works again');
select pg_temp.login('a4');
select is(pg_temp.look('race'),'ok i_c1 Real c1','other people were never blocked');

-- a login without an account
select pg_temp.login('e1');
select is((select status from preview_invitation('ABCD2345')),'no-account','finish your account first');
select is(pg_temp.take('race'),'no-account','cannot accept without one');

-- all or nothing
reset role;
create function pg_temp.boom() returns trigger language plpgsql as $$ begin raise exception 'boom' using errcode='P0001'; end $$;
create trigger boom before insert on conversation for each row execute function pg_temp.boom();
set local role authenticated; select pg_temp.login('a4');
select throws_ok($$select pg_temp.take('race')$$,'P0001',null,'if the chat cannot be made');
select is((select count(*)::int from coaching),0,'there is no coaching');
reset role; drop trigger boom on conversation;
set local role authenticated; select pg_temp.login('a4');
select is(pg_temp.take('race'),'accepted','and the code was not used up');

-- someone who stopped being a coach
reset role;
update account set is_coach=false where nickname='i_c2';
set local role authenticated; select pg_temp.login('c2');
select throws_ok($$select pg_temp.make('late')$$,'42501',null,'no longer a coach, no more invitations');
reset role; update account set is_coach=true where nickname='i_c2';
set local role authenticated; select pg_temp.login('c2'); select pg_temp.make('c2');
reset role; update account set is_coach=false where nickname='i_c2';
set local role authenticated; select pg_temp.login('a2');
select is(pg_temp.look('c2'),'cancelled','their open invitations are dead');

-- limit of open invitations (two, mine are open: 2)
select pg_temp.login('c1');
select pg_temp.make('m'||n) from generate_series(1,18) n;
select throws_ok($$select pg_temp.make('m19')$$,'54000',null,'20 open at most');
select cancel_invitation((select id from pg_temp.k where name='m1'));
select lives_ok($$select pg_temp.make('m19')$$,'cancelling makes room');

-- ending and inviting again
select pg_temp.login('a1');
select send_message((select id from conversation),gen_random_uuid(),'first time');
select end_coaching((select id from coaching where status='active'));
select is(pg_temp.look('one'),'used','an ended coaching does not come back with the old code');
select is(pg_temp.take('one'),'used','however you try');
select pg_temp.login('c1');
select is((select count(*)::int from run where account_id=pg_temp.id('a1')),0,'after ending the coach sees nothing');
select is((select count(*)::int from message),0,'and no chat');
select pg_temp.login('a1');
select is(pg_temp.take('two'),'accepted','a new invitation starts again');
select is((select count(*)::int from conversation),2,'with a new chat');
select is((select count(*)::int from message),1,'the runner keeps the old one');
select pg_temp.login('c1');
select is((select count(*)::int from message),0,'the coach does not get the old chat back');
reset role;
select * from finish();
rollback;
