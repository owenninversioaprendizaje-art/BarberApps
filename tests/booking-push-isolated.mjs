import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE);
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.admin_profiles(id uuid primary key,active bool,role text,barber_id uuid);
create table public.clients(id uuid primary key,name text,phone text);
create table public.barbers(id uuid primary key,name text,active bool);
create table public.bookings(id uuid primary key,confirmation_token uuid,barber_id uuid,service_id uuid,status text,booking_date date,start_time time,client_id uuid,service_name text);`);
await db.exec(await readFile(new URL('../supabase/migrations/20261212_booking_push.sql',import.meta.url),'utf8'));
await db.exec('create table barber_push.proposals(booking uuid primary key,proposed_date date,proposed_time time)');
await db.exec(await readFile(new URL('../supabase/migrations/20261222231103_booking_notification_details.sql',import.meta.url),'utf8'));
const ids=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-00000000000'+i);
for(let i=0;i<4;i++)await db.query('insert into auth.users values($1)',[ids[i]]);
await db.query("insert into admin_profiles values($1,true,'owner',null),($2,true,'barber',$2),($3,true,'barber',$3)",ids.slice(0,3));
await db.query("insert into public.barbers values($1,'Barbero QA',true),($2,'Otro barbero QA',true)",[ids[1],ids[2]]);
await db.query("insert into public.clients values($1,'Cliente QA','9999-9999')",[ids[3]]);
await db.query("insert into bookings values($1,$2,$3,$3,'reservado',current_date,'10:00',$2,'Corte QA')",[ids[4],ids[3],ids[1]]);
await db.exec('truncate barber_push.events cascade');
for(let i=0;i<3;i++)await db.query("insert into barber_push.devices(staff,subscription,created_at) values($1,$2,now()-interval '1 second')",[ids[i],JSON.stringify({endpoint:'https://fcm.googleapis.com/test'+i})]);
await db.query("insert into barber_push.devices(booking,subscription,created_at) values($1,$2,now()-interval '1 second')",[ids[4],JSON.stringify({endpoint:'https://fcm.googleapis.com/client'})]);
await db.query("update bookings set status='confirmado' where id=$1",[ids[4]]);
let jobs=(await db.query('select public.push_worker_batch() jobs')).rows[0].jobs;
assert.equal(jobs.length,3);
assert.equal(jobs.filter(x=>x.url==='/app').length,1);
assert.equal(jobs.filter(x=>x.url==='/barbero').length,1);
assert.equal(jobs.filter(x=>x.url==='/administracion').length,1);
for(const job of jobs){
 assert.match(job.body,/Cliente: Cliente QA/);
 assert.match(job.body,/Servicio: Corte QA/);
 assert.match(job.body,/10:00/);
 assert.match(job.body,/Barbero: Barbero QA/);
 assert.doesNotMatch(job.body,/9999/);
}
assert.equal((await db.query('select public.push_worker_batch() jobs')).rows[0].jobs.length,0);
for(const j of jobs)await db.query('select public.push_worker_ack($1,$2)',[j.event,j.device]);
await db.query('update bookings set start_time=start_time');
assert.equal((await db.query('select count(*)::int n from barber_push.events')).rows[0].n,1);
await db.query("update bookings set barber_id=$1",[ids[2]]);
assert.equal((await db.query('select public.push_worker_batch() jobs')).rows[0].jobs.length,4);

// Creation events are delivered today for every appointment date, including
// far-future appointments, to the owner and the assigned barber only.
let futureBooking;
for(const days of [0,1,30,365]){
 const booking='00000000-0000-4000-8000-'+String(100+days).padStart(12,'0');
 await db.query("insert into bookings values($1,$1,$2,$2,'reservado',current_date+$3::int,'14:30',$4,'Corte futuro QA')",[booking,ids[1],days,ids[3]]);
 const batch=(await db.query('select public.push_worker_batch() jobs')).rows[0].jobs;
 assert.equal(batch.length,2);
 assert.equal(batch.filter(x=>x.url==='/barbero').length,1);
 assert.equal(batch.filter(x=>x.url==='/administracion').length,1);
 const expectedDate=(await db.query("select to_char(booking_date,'DD/MM/YYYY') label from bookings where id=$1",[booking])).rows[0].label;
 for(const job of batch){assert.ok(job.body.includes(expectedDate));assert.match(job.body,/14:30/);}
 for(const job of batch)await db.query('select public.push_worker_ack($1,$2)',[job.event,job.device]);
 assert.equal((await db.query('select public.push_worker_batch() jobs')).rows[0].jobs.length,0);
 futureBooking=booking;
}

// The in-app inbox is also independent of the date selected in the agenda.
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[1]]);
await db.exec('set role authenticated');
const notices=(await db.query('select * from public.staff_booking_notices()')).rows;
assert.ok(notices.some(x=>x.title.includes('Corte futuro QA')));
assert.ok(notices.some(x=>x.title.includes('Cliente QA')));
assert.equal(notices.filter(x=>x.title.includes('Nueva cita registrada')).length,4);
await db.exec('reset role');

// A queued retry must not disclose details after the staff account or barber
// is deactivated. No artificial production event is needed for this test.
await db.query("update bookings set start_time='15:00' where id=$1",[futureBooking]);
const retryBatch=(await db.query('select public.push_worker_batch() jobs')).rows[0].jobs;
const queued=retryBatch.find(x=>x.url==='/barbero');
for(const job of retryBatch.filter(x=>x.url!=='/barbero'))await db.query('select public.push_worker_ack($1,$2)',[job.event,job.device]);
await db.query('update barber_push.deliveries set next_attempt=now() where event=$1 and device=$2',[queued.event,queued.device]);
await db.query('update admin_profiles set active=false where id=$1',[ids[1]]);
assert.equal((await db.query('select public.push_worker_batch() jobs')).rows[0].jobs.length,0);
await db.query('update admin_profiles set active=true where id=$1',[ids[1]]);
await db.query('update public.barbers set active=false where id=$1',[ids[1]]);
assert.equal((await db.query('select public.push_worker_batch() jobs')).rows[0].jobs.length,0);
await db.query('update public.barbers set active=true where id=$1',[ids[1]]);

// Enrollment after the creation event does not unexpectedly replay history.
await db.query("insert into admin_profiles values($1,true,'admin',null)",[ids[3]]);
const late=(await db.query("insert into barber_push.devices(staff,subscription,created_at) values($1,$2,now()+interval '1 second') returning id",[ids[3],JSON.stringify({endpoint:'https://fcm.googleapis.com/late'})])).rows[0].id;
await db.query('select public.push_worker_batch()');
assert.equal((await db.query('select count(*)::int n from barber_push.deliveries where device=$1',[late])).rows[0].n,0);
await db.exec('set role anon');
await assert.rejects(db.query('select public.push_worker_config()'));
await assert.rejects(db.query('select public.push_worker_batch()'));
await assert.rejects(db.query('select public.staff_booking_notices()'));
await assert.rejects(db.query('select barber_push.booking_notice_details($1)',[ids[4]]));
await assert.rejects(db.query("select public.push_subscribe($1,$2)",[JSON.stringify({endpoint:'https://fcm.googleapis.com/test',keys:{p256dh:'abc',auth:'abc'}}),ids[0]]));
await db.close();
console.log('PASS today/tomorrow/30-day/365-day creation, detailed push and inbox, recipient scope, retry revocation, deduplication, late enrollment and private permissions');
