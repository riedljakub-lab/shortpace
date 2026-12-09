-- Voice messages: who may upload, hear, and until when.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000'||k)::uuid, k||'@t.test' from unnest(array['c1','a1','a2','e1']) k;
insert into account (id,nickname,real_name,is_coach) select ('00000000-0000-0000-0000-0000000000'||k)::uuid,'v_'||k,'Test '||k,k like 'c%' from unnest(array['c1','a1','a2','e1']) k;
insert into coaching (id,coach_id,trainee_id,status) values
 ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','active'),
 ('00000000-0000-0000-0000-00000000f002','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a2','active');
insert into conversation select ('00000000-0000-0000-0000-00000000900'||n)::uuid, ('00000000-0000-0000-0000-00000000f00'||n)::uuid from generate_series(1,2) n;
create function pg_temp.login(who text) returns void language sql as $$
 select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000000'||who,'role','authenticated')::text, true) $$;
create function pg_temp.mid(k int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000b0'||lpad(k::text,2,'0'))::uuid $$;
create function pg_temp.path(n int, k int) returns text language sql as $$ select '00000000-0000-0000-0000-00000000900'||n||'/'||pg_temp.mid(k) $$;
create function pg_temp.up(p text, bucket text default 'voice') returns void language sql as $$
 insert into storage.objects (bucket_id,name,owner_id) values (bucket,p,auth.uid()::text) $$;
create function pg_temp.say(n int, k int, s int default 12) returns void language sql as $$
 select send_voice(('00000000-0000-0000-0000-00000000900'||n)::uuid, pg_temp.mid(k), s) $$;
create function pg_temp.heard() returns text language sql as $$ select coalesce(string_agg(right(name,2),',' order by name),'nothing') from storage.objects where bucket_id='voice' $$;
create function pg_temp.affected(q text) returns int language plpgsql as $$
 declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;

select is((select public from storage.buckets where id='voice'),false,'the bucket is private');
select is((select file_size_limit::int from storage.buckets where id='voice'),2097152,'2 MB at most');
set local role anon;
select is(pg_temp.heard(),'nothing','logged out hears nothing');
select throws_ok(format('select pg_temp.up(%L)',pg_temp.path(1,1)),'42501',null,'logged out cannot upload');
select throws_ok($$select pg_temp.say(1,1)$$,'42501',null,'logged out cannot send');
select throws_ok($$select * from voice_to_delete()$$,'42501',null,'logged out cannot list expired ones');

set local role authenticated;
select pg_temp.login('a1');
select throws_ok($$select pg_temp.say(1,1)$$,'22023',null,'no message without a recording');
select lives_ok(format('select pg_temp.up(%L)',pg_temp.path(1,1)),'runner uploads');
select is(pg_temp.heard(),'nothing','not a message yet: nobody hears it');
select throws_ok($$select pg_temp.say(1,1,121)$$,'23514',null,'over two minutes');
select throws_ok($$select pg_temp.say(1,1,0)$$,'23514',null,'no length');
select throws_ok($$select pg_temp.say(1,1,null)$$,'23514',null,'unknown length');
select lives_ok($$select pg_temp.say(1,1,120)$$,'two minutes are fine');
select lives_ok($$select pg_temp.say(1,1,5)$$,'a retry is harmless');
select is((select string_agg(voice_seconds||' '||kind,'|') from message),'120 voice','sent once');
select is((select last_kind||coalesce(last_body,'-') from my_chats()),'voice-','the list says voice');
select is(pg_temp.heard(),'01','the sender hears it');
select throws_ok(format('select pg_temp.up(%L)',pg_temp.path(2,2)),'42501',null,'not into a stranger''s chat');
select throws_ok($$select pg_temp.up('hello.mp3')$$,'42501',null,'not outside a chat');
select throws_ok(format('select pg_temp.up(%L)',pg_temp.path(1,3)||'/x'),'42501',null,'not deeper');
select throws_ok(format('select pg_temp.up(%L)','../'||pg_temp.path(1,3)),'42501',null,'no tricks with the path');
select throws_ok(format('select pg_temp.up(%L,%L)',pg_temp.path(1,3),'other'),'42501',null,'not into another bucket');
select is(pg_temp.affected($$update storage.objects set metadata='{}' where bucket_id='voice'$$),0,'a recording cannot be swapped');
select throws_ok($$update message set voice_path='x'$$,'42501',null,'nor pointed elsewhere');
select throws_ok($$select * from voice_to_delete()$$,'42501',null,'people cannot run the cleanup');
select throws_ok($$select voice_deleted('{}')$$,'42501',null,'or pretend it ran');

select pg_temp.login('c1');
select is(pg_temp.heard(),'01','the coach hears it');
select pg_temp.up(pg_temp.path(1,4));
select pg_temp.login('a1');
select throws_ok($$select pg_temp.say(1,4)$$,'22023',null,'someone else''s upload is not yours to send');
select pg_temp.login('a2');
select is(pg_temp.heard(),'nothing','another trainee of the same coach hears nothing');
select pg_temp.login('e1');
select is(pg_temp.heard(),'nothing','a stranger hears nothing');
select throws_ok($$select pg_temp.say(1,9)$$,'42501',null,'and sends nothing');

-- limits
select pg_temp.login('a2');
select pg_temp.up(pg_temp.path(2,n)) from generate_series(20,79) n;
select throws_ok(format('select pg_temp.up(%L)',pg_temp.path(2,80)),'42501',null,'60 uploads an hour');
select pg_temp.say(2,n) from generate_series(20,34) n;
select send_message('00000000-0000-0000-0000-000000009002',gen_random_uuid(),'t'||n) from generate_series(1,15) n;
select throws_ok($$select pg_temp.say(2,35)$$,'54000',null,'30 a minute, text and voice together');

-- 90 days
reset role;
update message set created_at = now() - interval '90 days' + interval '1 minute' where id = pg_temp.mid(1);
set local role authenticated; select pg_temp.login('a1');
select is(pg_temp.heard(),'01','on the last day it still plays');
reset role;
update message set created_at = now() - interval '90 days' where id = pg_temp.mid(1);
set local role authenticated; select pg_temp.login('a1');
select is(pg_temp.heard(),'nothing','then it is closed, even before the cleanup ran');
select is((select count(*)::int from message where id = pg_temp.mid(1)),1,'the message itself stays');
reset role;
update storage.objects set created_at = now() - interval '2 days' where name = pg_temp.path(1,4);
select is((select string_agg(path,',' order by path) from voice_to_delete()),pg_temp.path(1,1)||','||pg_temp.path(1,4),'cleanup finds the expired one and the abandoned upload, nothing else');
select voice_deleted(array[pg_temp.path(1,1)]);
select is((select voice_deleted_at from message where id = pg_temp.mid(1)),null,'not marked while the file still exists');

-- ending
update message set created_at = now() where id = pg_temp.mid(1);
set local role authenticated; select pg_temp.login('a1');
select end_coaching('00000000-0000-0000-0000-00000000f001');
select is(pg_temp.heard(),'01','after ending, the runner keeps listening');
select throws_ok(format('select pg_temp.up(%L)',pg_temp.path(1,5)),'42501',null,'but cannot record more');
select pg_temp.login('c1');
select is((select count(*)::int from storage.objects where name like '%9001/%'),0,'the coach hears nothing of that chat any more');
reset role;
select * from finish();
rollback;
