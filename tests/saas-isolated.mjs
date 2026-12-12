import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE);
const db=new PGlite();
const q=async(sql,args=[]) => (await db.query(sql,args)).rows;
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
await db.exec(await readFile(new URL('../database/saas/001_negocios.sql',import.meta.url),'utf8'));
const users=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-00000000000'+i);
for(const [i,id] of users.entries())await q("insert into auth.users values($1,$2,now())",[id,'test'+i+'@example.invalid']);
async function login(i){await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[users[i]]);await db.exec('set role authenticated')}
const act=(slug,action,data={})=>q('select public.barber_shop_action($1,$2,$3)',[slug,action,JSON.stringify(data)]);
const view=async slug=>(await q('select public.barber_shop_view($1) data',[slug]))[0].data;
for(const [i,slug] of ['uno','dos'].entries()){
 await login(i);await q('select public.barber_shop_create($1,$1)',[slug]);
 await act(slug,'service',{name:'Corte',minutes:30,price:150});await act(slug,'invite',{email:'test2@example.invalid',name:'Alex'});
 await login(2);await act(slug,'accept');
}
await login(0);await assert.rejects(act('dos','service',{name:'Ajeno',minutes:30,price:150}));
await assert.rejects(act('uno','product',{name:'Cera',stock:4,price:100}));
await assert.rejects(q("update barber_saas.shops set plan='completo'"));
await db.exec("reset role;update barber_saas.shops set plan='completo' where slug='dos'");
await login(1);await act('dos','product',{name:'Cera',stock:4,price:100});await act('dos','commission',{barber:users[2],rate:10});
await login(2);const product=(await view('dos')).products[0].id;
const sale={product,qty:2,request:'00000000-0000-4000-8000-000000000010'};
await act('dos','sell',sale);await act('dos','sell',sale);assert.equal((await view('dos')).products[0].stock,2);
await login(1);assert.equal((await view('dos')).reports[0].commission,20);await act('dos','close');
await assert.rejects(act('dos','sell',{...sale,request:users[4]}));
await login(3);
const service=(await view('dos')).services[0].id;
const reservation={service,barber:users[2],starts:'2090-01-04T10:00'};
await act('dos','book',reservation);await assert.rejects(act('dos','book',reservation));await assert.rejects(act('uno','book',reservation));
const visit=(await view('dos')).visits[0];assert.ok(visit);assert.equal((await view('dos')).products.length,0);
await login(4);assert.deepEqual((await view('dos')).visits,[]);await assert.rejects(act('dos','cancel',{id:visit.id}));
await login(2);assert.equal((await view('dos')).visits.length,1);assert.equal((await view('uno')).visits.length,0);
await login(3);await act('dos','cancel',{id:visit.id});assert.equal((await view('dos')).visits[0].state,'cancelada');
await db.exec('reset role;set role anon');await assert.rejects(act('dos','book',reservation));await assert.rejects(q('select * from barber_saas.visits'));
await db.close();console.log('PASS: two shops, plan gates, customer privacy, scoped team, booking, collisions, inventory, retry, commissions and closing');
