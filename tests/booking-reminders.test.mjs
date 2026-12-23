import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const {PGlite}=await import(process.env.PGLITE_MODULE||"@electric-sql/pglite");

test("server reminders preserve schedules, roles, delivery truth and appointment isolation",async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.admin_profiles(id uuid primary key,active bool,role text,barber_id uuid);
 create table public.clients(id uuid primary key,name text,phone text);
 create table public.barbers(id uuid primary key,name text,active bool);
 create table public.bookings(id uuid primary key,confirmation_token uuid,barber_id uuid,service_id uuid,status text,
  booking_date date,start_time time,client_id uuid,service_name text,reminded bool default false);
 create table public.reminders(id bigint generated always as identity primary key,booking_id uuid references bookings on delete cascade,
  channel text default 'whatsapp' constraint reminders_channel_check check(channel in('whatsapp','sms','email')),
  scheduled_at timestamptz,sent_at timestamptz,status text default 'pendiente' check(status in('pendiente','enviado','fallido','cancelado')),
  provider_reference text,error_message text,created_at timestamptz default now());`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261212_booking_push.sql',import.meta.url),'utf8'));
 await db.exec('create table barber_push.proposals(booking uuid primary key,proposed_date date,proposed_time time)');
 for(const file of ['20261222231103_booking_notification_details.sql','20261222234234_booking_app_reminders.sql'])
  await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 const ids=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
 for(const id of ids)await db.query('insert into auth.users values($1)',[id]);
 await db.query("insert into admin_profiles values($1,true,'owner',null),($2,true,'barber',$2),($3,true,'barber',$3)",ids.slice(0,3));
 await db.query("insert into barbers values($1,'Sergio QA',true),($2,'Otro QA',true)",[ids[1],ids[2]]);
 await db.query("insert into clients values($1,'Cliente QA','9999-9999')",[ids[4]]);
 for(const id of ids.slice(0,3))await db.query('insert into barber_push.devices(staff,subscription) values($1,$2)',[id,JSON.stringify({endpoint:'https://fcm.googleapis.com/'+id})]);
 let sequence=100;
 async function booking(minutes,status='confirmado'){
  const id='00000000-0000-4000-8000-'+String(sequence++).padStart(12,'0');
  await db.query(`insert into bookings(id,confirmation_token,barber_id,service_id,status,booking_date,start_time,client_id,service_name)
   values($1,$1,$2,$2,$3,((now()+$4::int*interval '1 minute') at time zone 'America/Tegucigalpa')::date,
   ((now()+$4::int*interval '1 minute') at time zone 'America/Tegucigalpa')::time,$5,'Corte QA')`,[id,ids[1],status,minutes,ids[4]]);
  return id;
 }
 const client=async id=>db.query('insert into barber_push.devices(booking,subscription) values($1,$2)',[id,JSON.stringify({endpoint:'https://fcm.googleapis.com/client-'+id})]);
 const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 const request=async id=>(await db.query('select public.request_booking_reminder($1) result',[id])).rows[0].result;
 const batch=async()=>(await db.query('select public.push_worker_batch() result')).rows[0].result;
 const event=async id=>(await db.query('select e.id from barber_push.events e join reminders r on r.id=e.reminder_id where r.booking_id=$1 order by e.id desc limit 1',[id])).rows[0].id;
 const ack=async job=>db.query('select public.push_worker_ack($1,$2)',[job.event,job.device]);
 const can=async job=>(await db.query('select public.push_worker_can_deliver($1,$2) ok',[job.event,job.device])).rows[0].ok;

 await t.test('manual reminder targets only its client and duplicate clicks share a cooldown',async()=>{
  const id=await booking(120);await client(id);await as(ids[0]);
  assert.equal((await request(id)).status,'queued');
  await as(ids[1]);assert.equal((await request(id)).status,'cooldown');
  const eid=await event(id),jobs=await batch(),target=jobs.filter(j=>j.event===eid);
  assert.equal(target.length,1);assert.equal(target[0].url,'/app?cita='+id);
  assert.match(target[0].body,/Corte QA/);assert.ok(target[0].ttl<=3600&&target[0].ttl>0);
  let state=(await db.query('select status,sent_at from reminders where booking_id=$1',[id])).rows[0];
  assert.equal(state.status,'pendiente');assert.equal(state.sent_at,null);
  for(const job of jobs)await ack(job);
  state=(await db.query('select status,sent_at is not null accepted from reminders where booking_id=$1',[id])).rows[0];
  assert.equal(state.status,'enviado');assert.equal(state.accepted,true);
  const notices=(await db.query('select * from public.staff_booking_notices()')).rows;
  assert.equal(notices.some(n=>n.id===eid),false);
 });

 await t.test('roles restrict manual sends; clients without push receive an honest in-app result',async()=>{
  const id=await booking(90);await as(ids[2]);await assert.rejects(request(id),e=>e.code==='42501');
  await as(ids[3]);await assert.rejects(request(id),e=>e.code==='42501');
  await as(ids[1]);const result=await request(id);
  assert.equal(result.status,'queued');assert.equal(result.push_devices,0);assert.equal(result.in_app,true);
  const eid=await event(id);assert.equal((await batch()).some(j=>j.event===eid),false);
  await client(id);assert.equal((await batch()).filter(j=>j.event===eid).length,1);
  await db.exec('set role anon');await assert.rejects(request(id));await db.exec('reset role');
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select public.push_worker_can_deliver(1,$1)',[ids[0]]));
  await assert.rejects(db.query('select barber_push.prepare_booking_reminders()'));
  await db.exec('reset role');
 });

 await t.test('reserved and confirmed appointments each receive one automatic reminder',async()=>{
  for(const status of ['reservado','confirmado']){
   const id=await booking(14,status);await client(id);
   await db.query('update bookings set reminded=true where id=$1',[id]);
   const jobs=await batch(),eid=await event(id),target=jobs.filter(j=>j.event===eid);
   assert.equal(target.length,1);assert.ok(target[0].ttl>0&&target[0].ttl<=840);
   if(status==='reservado')assert.match(target[0].body,/pendiente de aceptación/);
   assert.equal(await can(target[0]),true);
   for(const job of jobs)await ack(job);
   await batch();
   const count=(await db.query("select count(*)::int n from reminders where booking_id=$1 and kind='auto_15min'",[id])).rows[0].n;
   assert.equal(count,1);
  }
 });

 await t.test('cancellation and rescheduling invalidate leased reminders before sending',async()=>{
  const id=await booking(13);await client(id);let jobs=await batch(),eid=await event(id),target=jobs.find(j=>j.event===eid);
  assert.ok(target);for(const job of jobs.filter(j=>j.event!==eid))await ack(job);
  await db.query("update bookings set status='cancelado' where id=$1",[id]);
  assert.equal(await can(target),false);
  assert.equal((await batch()).some(j=>j.event===eid),false);
  const state=(await db.query('select status from reminders where booking_id=$1',[id])).rows[0].status;
  assert.equal(state,'cancelado');
  const moved=await booking(12);await client(moved);jobs=await batch();eid=await event(moved);target=jobs.find(j=>j.event===eid);
  for(const job of jobs.filter(j=>j.event!==eid))await ack(job);
  await db.query("update bookings set booking_date=((now()+interval '2 hours') at time zone 'America/Tegucigalpa')::date,start_time=((now()+interval '2 hours') at time zone 'America/Tegucigalpa')::time where id=$1",[moved]);
  assert.equal(await can(target),false);assert.equal((await batch()).some(j=>j.event===eid),false);
 });

 await t.test('completed, cancelled and past appointments cannot get new manual reminders',async()=>{
  await as(ids[0]);
  for(const [minutes,status] of [[10,'cancelado'],[10,'atendido'],[10,'no_llego'],[-5,'confirmado']]){
   const id=await booking(minutes,status);await assert.rejects(request(id),e=>e.code==='22023');
   await db.query('select barber_push.prepare_booking_reminders()');
   assert.equal((await db.query('select count(*)::int n from reminders where booking_id=$1',[id])).rows[0].n,0);
  }
 });

 await t.test('the exact fifteen-minute boundary and Honduras midnight are scheduled correctly',async()=>{
  const clock='2027-01-02T05:50:00Z'; // 23:50 in Honduras; appointment is next day at 00:05.
  const id=await booking(60);
  await db.query("update bookings set booking_date='2027-01-02',start_time='00:05' where id=$1",[id]);
  await db.query("select barber_push.prepare_booking_reminders($1::timestamptz-interval '1 second')",[clock]);
  assert.equal((await db.query('select count(*)::int n from reminders where booking_id=$1',[id])).rows[0].n,0);
  await db.query('select barber_push.prepare_booking_reminders($1)',[clock]);
  const row=(await db.query("select kind,scheduled_at=$2::timestamptz correct_time,booking_start='2027-01-02T06:05:00Z'::timestamptz correct_start from reminders where booking_id=$1",[id,clock])).rows[0];
  assert.equal(row.kind,'auto_15min');assert.equal(row.correct_time,true);assert.equal(row.correct_start,true);
  await db.query('select barber_push.prepare_booking_reminders($1)',[clock]);
  assert.equal((await db.query('select count(*)::int n from reminders where booking_id=$1',[id])).rows[0].n,1);
 });
});
