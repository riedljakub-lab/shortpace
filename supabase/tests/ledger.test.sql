-- Stored plans and the ledger: rewards are paid once and never change afterwards.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','one@t.test'),('00000000-0000-0000-0000-0000000000a2','two@t.test'),
 ('00000000-0000-0000-0000-0000000000c1','coach@t.test');
insert into account (id,nickname,real_name,is_coach) values
 ('00000000-0000-0000-0000-0000000000a1','l_one','Test One',false),('00000000-0000-0000-0000-0000000000a2','l_two','Test Two',false),
 ('00000000-0000-0000-0000-0000000000c1','l_coach','Test Coach',true);
insert into avatar (account_id,runner) select id,'street' from account where nickname like 'l\_%';
-- Started on a Monday three weeks ago.
insert into runner_profile (account_id,sex,birth_year,distance_class,category,has_data,run_days,long_run_day,goal_pace_s,class_chosen_on)
 select id,'men',1990,'10k','trail',true,'{tue,sat}','sat',300,date_trunc('week',current_date)::date-21 from account where nickname in ('l_one','l_two');
insert into coaching (coach_id,trainee_id,status) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active');

-- Getting-started coins have their own test: mark those steps as paid (0) so the totals here stay about running.
insert into ledger_entry (account_id,kind,coins,source_key)
 select a.id,'onboarding',0,'onboarding:'||k from account a, unnest(array['runner','goal','coach','history']) k where a.nickname like 'l\_%' and not a.is_coach;
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.mon(weeks int) returns date language sql as $$ select date_trunc('week',current_date)::date + weeks*7 $$;
create function pg_temp.week(weeks int, easy text default 'easy') returns jsonb language sql as $$
 select jsonb_build_object('week_start',pg_temp.mon(weeks),'sessions',jsonb_agg(jsonb_build_object('date',pg_temp.mon(weeks)+d,
  'kind',case d when 1 then easy when 5 then 'long' else 'rest' end,'title','S'||d,'detail','x'))) from generate_series(0,6) d $$;
create function pg_temp.log(weeks int, d int, km numeric) returns void language sql as $$
 insert into run(account_id,date,distance_km,duration_s,type,effort,source) values (auth.uid(),pg_temp.mon(weeks)+d,km,1800,'easy',4,'manual') $$;
create function pg_temp.total() returns text language sql as $$
 select coalesce(sum(xp),0)||' xp '||coalesce(sum(coins),0)||' coins' from ledger_entry where account_id=auth.uid() $$;
create function pg_temp.settle() returns text language plpgsql as $$ begin perform settle_rewards(current_date); return pg_temp.total(); end $$;

set local role anon;
select throws_ok($$select settle_rewards(current_date)$$,'42501',null,'logged out cannot settle');
select throws_ok($$select buy_runner('sprinter',current_date)$$,'42501',null,'logged out cannot buy');
select throws_ok($$select switch_distance('5k',current_date)$$,'42501',null,'logged out cannot switch');
select throws_ok($$select save_plan_weeks('[]',current_date)$$,'42501',null,'logged out cannot save a plan');

set local role authenticated;
select pg_temp.login('a1');
select lives_ok($$select save_plan_weeks(jsonb_build_array(pg_temp.week(-3),pg_temp.week(-2)),current_date)$$,'weeks are saved');
select is((select count(*)::int from plan_session),14,'seven days each');
select is((select count(*)::int from plan_session where edited_by is not null),0,'a generated plan is not signed as edited');
select lives_ok($$select save_plan_weeks(jsonb_build_array(pg_temp.week(-3,'quality')),current_date)$$,'saving again is harmless');
select is((select count(*)::int from plan_session where kind='quality'),0,'and changes nothing');
select throws_ok($$select save_plan_weeks(jsonb_build_array(pg_temp.week(-4)),current_date)$$,'23514',null,'no weeks before you started');
select throws_ok($$select save_plan_weeks(jsonb_build_array(pg_temp.week(1)),current_date)$$,'23514',null,'no future weeks');
select throws_ok($$select save_plan_weeks(jsonb_build_array(pg_temp.week(-1,'rest')),current_date)$$,'23514',null,'no all-rest weeks');

-- Week -3: 2 runs of 5 km = 40 xp/10 coins. 5 rest days = 25/10. Week complete = 25/10. Week -2: 5 rest days = 25/10.
select pg_temp.log(-3,1,5), pg_temp.log(-3,5,5);
select is(pg_temp.settle(),'115 xp 40 coins','runs, rest days and a complete week are paid');
select is(pg_temp.settle(),'115 xp 40 coins','settling twice pays once');

delete from run;
select is(pg_temp.settle(),'115 xp 40 coins','deleting runs never takes XP away');
select pg_temp.log(-3,1,8), pg_temp.log(-3,5,8);
select is(pg_temp.settle(),'115 xp 40 coins','logging them again never pays twice');
select replace_my_data('[]');
select is(pg_temp.settle(),'115 xp 40 coins','nor does importing a backup');

-- Done when: changing a plan never changes past XP.
select pg_temp.login('c1');
reset role;
update plan_session set kind='easy', title='Coach changed this', focus=null; -- even if past days were edited somehow
set local role authenticated;
select is((select count(*)::int from plan_session where edited_by is null),0,'coach edits are signed');
select is((select count(*)::int from ledger_entry),0,'the coach cannot see the ledger');
select pg_temp.login('a1');
select is(pg_temp.settle(),'115 xp 40 coins','a coach editing past weeks never changes past XP');
update runner_profile set run_days='{mon,wed,fri,sun}', long_run_day='sun';
select is(pg_temp.settle(),'115 xp 40 coins','changing your run days never changes past XP');

-- Streak: week -2 (now 7 planned runs) and -1.
select pg_temp.log(-2,d,1) from generate_series(0,6) d;
select is((select pg_temp.settle()),'224 xp 90 coins','7 runs (84/35) + second week in a row (25/10 + 5 streak)');
insert into run(account_id,date,distance_km,duration_s,type,effort,source) values
 (auth.uid(),pg_temp.mon(-4),9,1800,'easy',4,'manual'),(auth.uid(),current_date+5,9,1800,'easy',4,'manual');
select is(pg_temp.settle(),'224 xp 90 coins','runs before the start or in the future earn nothing');
select settle_rewards(current_date+300);
select is(pg_temp.total(),'224 xp 90 coins','a faked date earns nothing');

-- Shop
select throws_ok($$select buy_runner('sprinter',current_date)$$,'23514',null,'150 coins is more than 90');
select throws_ok($$select buy_runner('marathon',current_date)$$,'22023',null,'free runners are not for sale');
select throws_ok($$select buy_runner('nope',current_date)$$,'22023',null,'unknown runner');
select throws_ok($$select buy_shorts('cobalt',current_date)$$,'42883',null,'shorts are not sold any more');
reset role;
insert into ledger_entry(account_id,kind,coins,source_key) values('00000000-0000-0000-0000-0000000000a1','gift',110,'test-shop');
-- The same prices as src/config/runners.ts (ledger.test.ts checks the migration text against it).
select results_eq(
  $$select price, string_agg(id, ',' order by id) from private.shop_item group by price order by price$$,
  $$values
    (0,'couch-to-5k,gym-bro,gym-girlie,marathon,old-shirt,street,trail-runner'),
    (150,'barefoot,data-nerd,dog-runner,early-bird,retro,run-club,sprinter,triathlete,winter'),
    (300,'costume,influencer,medal-collector,super-shoe,ultra')$$,
  'runner prices: 7 free, 9 at 150, 5 at 300');
set local role authenticated;
select lives_ok($$select buy_runner('sprinter',current_date)$$,'buying works');
select is((select runner from avatar where account_id=auth.uid()),'sprinter','and puts it on');
select is(pg_temp.total(),'224 xp 50 coins','for exactly the price, and no XP is spent');
select throws_ok($$select buy_runner('sprinter',current_date)$$,'23505',null,'never charged twice');
select lives_ok($$update avatar set runner='street' where account_id=auth.uid()$$,'wearing a free runner');
select lives_ok($$update avatar set runner='sprinter' where account_id=auth.uid()$$,'wearing a bought runner');
select throws_ok($$update avatar set runner='costume' where account_id=auth.uid()$$,'23514',null,'not wearing others');
select throws_ok($$select private.pay_back_shorts()$$,'42501',null,'nobody can trigger the payback');
-- Shorts bought before pixel runners: the coins come back, once.
reset role;
insert into ledger_entry(account_id,kind,coins,source_key,item) values('00000000-0000-0000-0000-0000000000a1','shorts',-40,'shorts:cobalt','cobalt');
select private.pay_back_shorts(); select private.pay_back_shorts();
set local role authenticated;
select is(pg_temp.total(),'224 xp 50 coins','shorts are paid back in full');
select is((select count(*)::int from ledger_entry where kind='payback'),1,'and only once');
select throws_ok($$select 1 from private.shop_item$$,'42501',null,'prices are not editable or readable');
select throws_ok($$select private.balance('00000000-0000-0000-0000-0000000000a2')$$,'42501',null,'nobody reads another balance');

-- Switching distance
select throws_ok($$select switch_distance('half',current_date)$$,'23514','locked','locked for 30 days');
reset role;
update runner_profile set class_chosen_on=current_date-30 where account_id='00000000-0000-0000-0000-0000000000a1';
set local role authenticated;
select throws_ok($$select switch_distance('half',current_date)$$,'23514',null,'50 coins is not 100');
reset role;
insert into ledger_entry(account_id,kind,coins,source_key) values('00000000-0000-0000-0000-0000000000a1','gift',150,'test');
set local role authenticated;
select throws_ok($$select switch_distance('99k',current_date)$$,'23514',null,'unknown distance');
select is(pg_temp.total(),'224 xp 200 coins','and nothing was charged');
select lives_ok($$select switch_distance('half',current_date)$$,'switching works');
select is((select distance_class from runner_profile),'half','the distance changed');
select is(pg_temp.total(),'224 xp 100 coins','for 100 coins');
select throws_ok($$select switch_distance('half',current_date)$$,'23514',null,'a second click is not charged');
select replace_my_data('[]','{"distance_class":"5k","class_chosen_on":"2020-01-01"}');
select is((select distance_class||' '||(class_chosen_on=current_date-30) from runner_profile),'half true','a backup cannot change distance or start date');

select pg_temp.login('a2');
select is(pg_temp.total(),'0 xp 0 coins','the other account is untouched');
select save_plan_weeks(jsonb_build_array(pg_temp.week(0)),current_date);
select settle_rewards(current_date);
select is((select count(*) from ledger_entry where kind <> 'onboarding'),(select count(*) from plan_session s where kind='rest' and date < current_date),'a rest day is paid only once it is over');

-- Only real runs pay (V10a). Same cases as economy.test.ts.
create function pg_temp.runs_paid() returns text language sql as $$
 select coalesce(sum(xp),0)||' xp '||coalesce(sum(coins),0)||' coins' from ledger_entry where account_id=auth.uid() and kind='run' $$;
create function pg_temp.at(weeks int, d int, km numeric, minute int) returns void language sql as $$
 insert into run(account_id,date,distance_km,duration_s,type,effort,source,created_at)
 values (auth.uid(),pg_temp.mon(weeks)+d,km,1800,'easy',4,'manual',now()+minute*interval '1 minute') $$;
select save_plan_weeks(jsonb_build_array(pg_temp.week(-3),pg_temp.week(-2),pg_temp.week(-1)),current_date);
select pg_temp.at(-3,1,0.99,0); select settle_rewards(current_date);
select is(pg_temp.runs_paid(),'0 xp 0 coins','0.99 km pays nothing');
select pg_temp.at(-3,1,1,1); select settle_rewards(current_date);
select is(pg_temp.runs_paid(),'12 xp 5 coins','1 km pays, and the short jog before it took no place');
select pg_temp.at(-3,1,3,2),pg_temp.at(-3,1,40,3); select settle_rewards(current_date);
select is(pg_temp.runs_paid(),'28 xp 10 coins','the third run of a day pays nothing');
select is((select count(*)::int from ledger_entry where source_key='week:'||pg_temp.mon(-3)),0,'three runs on one day are one run day of two');
select pg_temp.at(-3,5,0.99,4); select settle_rewards(current_date);
select is((select count(*)::int from ledger_entry where source_key='week:'||pg_temp.mon(-3)),0,'and 0.99 km is no run day');
select pg_temp.at(-3,6,1,5); select settle_rewards(current_date);
select is((select count(*)::int from ledger_entry where source_key='week:'||pg_temp.mon(-3)),1,'two run days complete the week');
-- Paid under the old rules: kept, and still part of the streak.
reset role;
insert into ledger_entry(account_id,kind,xp,coins,source_key,earned_on) values
 ('00000000-0000-0000-0000-0000000000a2','run',11,5,'run:'||pg_temp.mon(-2)+1||':3',pg_temp.mon(-2)+1),
 ('00000000-0000-0000-0000-0000000000a2','week-complete',25,15,'week:'||pg_temp.mon(-2),pg_temp.mon(-2)+6);
set local role authenticated;
select pg_temp.at(-1,1,5,6),pg_temp.at(-1,5,5,7); select settle_rewards(current_date);
select is((select count(*)::int from ledger_entry where source_key like 'run:%:3'),1,'what was paid stays paid');
select is((select coins from ledger_entry where source_key='week:'||pg_temp.mon(-1)),20,'and an old paid week keeps the streak: third in a row');
select * from finish();
rollback;
