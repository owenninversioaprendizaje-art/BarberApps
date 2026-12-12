-- Additive schema for the multi-shop application. Apply as one transaction.
begin;
create schema barber_saas;
revoke all on schema barber_saas from public, anon, authenticated;
set local search_path = barber_saas, pg_catalog;
create table shops(id uuid primary key default gen_random_uuid(), slug text unique not null check(slug ~ '^[a-z0-9][a-z0-9-]{2,49}$'), name text not null check(length(trim(name)) between 1 and 100), plan text not null default 'citas' check(plan in ('citas','completo')), logo text, cover text, opens time not null default '09:00', closes time not null default '18:00', check(opens<closes));
create table team(shop uuid references shops not null, uid uuid references auth.users not null, role text not null check(role in ('admin','barbero')), name text not null, commission numeric(5,2) not null default 0 check(commission between 0 and 100), primary key(shop,uid));
create table invites(shop uuid references shops not null, email text not null, name text not null, primary key(shop,email));
create table services(id uuid primary key default gen_random_uuid(), shop uuid references shops not null, name text not null check(trim(name)<>''), minutes int not null check(minutes between 5 and 480), price numeric(12,2) not null check(price>=0), unique(shop,id));
create table visits(id uuid primary key default gen_random_uuid(), shop uuid not null, barber uuid not null, client uuid references auth.users not null, service uuid not null, starts timestamptz not null, ends timestamptz not null, state text not null default 'reservada' check(state in ('reservada','cancelada','atendida')), foreign key(shop,barber) references team(shop,uid),foreign key(shop,service) references services(shop,id));
create index visits_agenda on visits(shop,barber,starts);
create table products(id uuid primary key default gen_random_uuid(), shop uuid references shops not null, name text not null check(trim(name)<>''), stock int not null check(stock>=0), price numeric(12,2) not null check(price>=0),unique(shop,id));
create table sales(id uuid primary key, shop uuid not null, product uuid not null, seller uuid not null, qty int not null check(qty>0), total numeric(14,2) not null, commission numeric(14,2) not null, day date not null, foreign key(shop,product) references products(shop,id), foreign key(shop,seller) references team(shop,uid));
create table closures(shop uuid references shops not null, day date not null, total numeric(14,2) not null, commission numeric(14,2) not null, primary key(shop,day));
do $$declare t text;begin foreach t in array array['shops','team','invites','services','visits','products','sales','closures'] loop execute format('alter table barber_saas.%I enable row level security',t);end loop;end$$;
create function public.barber_shop_view(p_slug text) returns jsonb language sql stable security definer set search_path=pg_catalog,barber_saas as $$
select jsonb_build_object('name',s.name,'plan',s.plan,'logo',s.logo,'cover',s.cover,'opens',s.opens,'closes',s.closes,'role',coalesce(m.role,'cliente'),
'services',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'minutes',minutes,'price',price) order by name) from services where shop=s.id),'[]'),
'barbers',coalesce((select jsonb_agg(jsonb_build_object('id',uid,'name',name) order by name) from team where shop=s.id and role='barbero'),'[]'),
'visits',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',svc.name,'barber',b.name,'starts',v.starts,'state',v.state) order by v.starts desc) from visits v join services svc on svc.id=v.service join team b on b.shop=v.shop and b.uid=v.barber where v.shop=s.id and (m.role='admin' or (m.role='barbero' and v.barber=auth.uid()) or v.client=auth.uid())),'[]'),
'products',case when s.plan='completo' and m.role is not null then coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'stock',stock,'price',price) order by name) from products where shop=s.id),'[]') else '[]'::jsonb end,
'reports',case when s.plan='completo' and m.role='admin' then coalesce((select jsonb_agg(to_jsonb(r) order by day desc) from (select a.day,sum(a.total) total,sum(a.commission) commission,exists(select from closures c where c.shop=s.id and c.day=a.day) closed from sales a where a.shop=s.id group by a.day) r),'[]') else '[]'::jsonb end)
from shops s left join team m on m.shop=s.id and m.uid=auth.uid() where s.slug=p_slug
$$;
create function public.barber_shop_create(p_slug text,p_name text) returns void language plpgsql security definer set search_path=pg_catalog,barber_saas as $$
declare sid uuid;begin
if auth.uid() is null then raise exception 'Inicia sesión';end if;
insert into shops(slug,name) values(p_slug,trim(p_name)) returning id into sid;
insert into team(shop,uid,role,name) values(sid,auth.uid(),'admin',trim(p_name));
end$$;
create function public.barber_shop_action(p_slug text,p_action text,p_data jsonb) returns void language plpgsql security definer set search_path=pg_catalog,barber_saas as $$
declare s shops; m team; svc services; v visits; pr products; start_at timestamptz; local_at timestamp; day_hn date := (now() at time zone 'America/Tegucigalpa')::date; quantity int; mail text; label text; previous sales;
begin
if auth.uid() is null then raise exception 'Inicia sesión';end if;
-- Serializes scheduling, checkout and closing within this shop only.
select * into strict s from shops where slug=p_slug for update;
select * into m from team where shop=s.id and uid=auth.uid();
if p_action='settings' and m.role='admin' then
update shops set name=trim(p_data->>'name'),logo=nullif(p_data->>'logo',''),cover=nullif(p_data->>'cover',''),opens=(p_data->>'opens')::time,closes=(p_data->>'closes')::time where id=s.id;
elsif p_action='service' and m.role='admin' then
insert into services(shop,name,minutes,price) values(s.id,p_data->>'name',(p_data->>'minutes')::int,(p_data->>'price')::numeric);
elsif p_action='invite' and m.role='admin' then
insert into invites values(s.id,lower(trim(p_data->>'email')),p_data->>'name') on conflict(shop,email) do update set name=excluded.name;
elsif p_action='accept' then
select lower(email) into mail from auth.users where id=auth.uid() and email_confirmed_at is not null;
delete from invites where shop=s.id and email=mail returning name into strict label;
insert into team(shop,uid,role,name) values(s.id,auth.uid(),'barbero',label);
elsif p_action='book' then
select * into strict svc from services where shop=s.id and id=(p_data->>'service')::uuid;
perform 1 from team where shop=s.id and role='barbero' and uid=(p_data->>'barber')::uuid;
if not found then raise exception 'Barbero no disponible';end if;
local_at:=(p_data->>'starts')::timestamp; start_at:=local_at at time zone 'America/Tegucigalpa';
if start_at<=now() or local_at<local_at::date+s.opens or local_at+make_interval(mins=>svc.minutes)>local_at::date+s.closes then raise exception 'Horario fuera de atención';end if;
if exists(select from visits where shop=s.id and barber=(p_data->>'barber')::uuid and state<>'cancelada' and starts<start_at+make_interval(mins=>svc.minutes) and ends>start_at) then raise exception 'Horario ocupado';end if;
insert into visits(shop,barber,client,service,starts,ends) values(s.id,(p_data->>'barber')::uuid,auth.uid(),svc.id,start_at,start_at+make_interval(mins=>svc.minutes));
elsif p_action in ('cancel','complete') then
select * into strict v from visits where shop=s.id and id=(p_data->>'id')::uuid and state='reservada' and (m.role='admin' or (m.role='barbero' and barber=auth.uid()) or (client=auth.uid() and p_action='cancel'));
if p_action='complete' and v.starts>now() then raise exception 'La cita aún no comenzó';end if;
update visits set state=case when p_action='cancel' then 'cancelada' else 'atendida' end where id=v.id;
elsif s.plan='completo' and m.role is not null then
case
when p_action='product' and m.role='admin' then insert into products(shop,name,stock,price) values(s.id,p_data->>'name',(p_data->>'stock')::int,(p_data->>'price')::numeric);
when p_action='commission' and m.role='admin' then update team set commission=(p_data->>'rate')::numeric where shop=s.id and uid=(p_data->>'barber')::uuid and role='barbero'; if not found then raise exception 'Barbero desconocido';end if;
when p_action='sell' then
quantity:=(p_data->>'qty')::int;
select * into previous from sales where id=(p_data->>'request')::uuid;
if found then if previous.shop=s.id and previous.seller=auth.uid() and previous.product=(p_data->>'product')::uuid and previous.qty=quantity then return;end if;raise exception 'Solicitud inválida';end if;
if exists(select from closures where shop=s.id and day=day_hn) then raise exception 'Caja cerrada';end if;
update products set stock=stock-quantity where shop=s.id and id=(p_data->>'product')::uuid and quantity>0 and stock>=quantity returning * into strict pr;
insert into sales values((p_data->>'request')::uuid,s.id,pr.id,auth.uid(),quantity,pr.price*quantity,round(pr.price*quantity*m.commission/100,2),day_hn);
when p_action='close' and m.role='admin' then insert into closures select s.id,day_hn,coalesce(sum(total),0),coalesce(sum(commission),0) from sales where shop=s.id and day=day_hn;
else raise exception 'Operación no permitida';end case;
else raise exception 'Operación no permitida';end if;
end$$;
revoke all on function public.barber_shop_create(text,text),public.barber_shop_action(text,text,jsonb),public.barber_shop_view(text) from public,anon,authenticated;
grant execute on function public.barber_shop_view(text) to anon,authenticated;
grant execute on function public.barber_shop_action(text,text,jsonb),public.barber_shop_create(text,text) to authenticated;
commit;
