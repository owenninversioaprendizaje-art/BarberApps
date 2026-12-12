begin;
create schema barber_push;
revoke all on schema barber_push from public,anon,authenticated;
create table barber_push.config(id bool primary key default true check(id), public_key text not null, private_key text not null, worker_secret text not null);
create table barber_push.devices(id uuid primary key default gen_random_uuid(), staff uuid references auth.users, booking uuid references public.bookings on delete cascade, subscription jsonb not null, created_at timestamptz not null default now(), unique(staff,subscription), unique(booking,subscription),check((staff is null)<>(booking is null)));
create table barber_push.events(id bigint generated always as identity primary key, booking uuid references public.bookings on delete cascade, barber uuid, previous_barber uuid, title text not null, created_at timestamptz not null default now());
create table barber_push.deliveries(event bigint references barber_push.events on delete cascade, device uuid references barber_push.devices on delete cascade, attempts int not null default 0, next_attempt timestamptz not null default now(), done bool not null default false,primary key(event,device));
create function public.push_public_key() returns text language sql security definer set search_path=pg_catalog,barber_push as $$ select public_key from config where id $$;
create function public.push_subscribe(p_subscription jsonb,p_booking_token uuid default null) returns void language plpgsql security definer set search_path=pg_catalog,barber_push as $$
declare bid uuid;begin
if p_subscription->>'endpoint' is null or p_subscription#>>'{keys,p256dh}' is null or p_subscription#>>'{keys,auth}' is null then raise exception 'Dispositivo inválido';end if;
if p_booking_token is not null then
select id into strict bid from public.bookings where confirmation_token=p_booking_token;
insert into devices(booking,subscription) values(bid,p_subscription) on conflict(booking,subscription) do nothing;
else
if not exists(select from public.admin_profiles where id=auth.uid() and active) then raise exception 'Acceso no autorizado';end if;
insert into devices(staff,subscription) values(auth.uid(),p_subscription) on conflict(staff,subscription) do nothing;
end if;end$$;
create function public.push_unsubscribe(p_subscription jsonb,p_booking_token uuid default null) returns void language sql security definer set search_path=pg_catalog,barber_push as $$
delete from devices where subscription=p_subscription and (staff=auth.uid() or booking in(select id from public.bookings where confirmation_token=p_booking_token))
$$;
create function barber_push.capture_booking() returns trigger language plpgsql security definer set search_path=pg_catalog,barber_push as $$
declare previous uuid;begin
if tg_op='UPDATE' then
if (new.status,new.booking_date,new.start_time,new.barber_id,new.service_id) is not distinct from (old.status,old.booking_date,old.start_time,old.barber_id,old.service_id) then return new;end if;
previous:=old.barber_id;
end if;
insert into events(booking,barber,previous_barber,title) values(new.id,new.barber_id,previous,case when tg_op='INSERT' then 'Nueva cita registrada' when new.status='confirmado' then 'Cita confirmada' when new.status='cancelado' then 'Cita cancelada' else 'Tu cita tiene cambios' end);
return new;end$$;
create trigger booking_push after insert or update on public.bookings for each row execute function barber_push.capture_booking();
create function public.push_worker_config() returns jsonb language sql security definer set search_path=pg_catalog,barber_push as $$select to_jsonb(c) from config c where id$$;
create function public.push_worker_batch() returns jsonb language plpgsql security definer set search_path=pg_catalog,barber_push as $$
declare result jsonb;begin
-- Late enrollment does not replay old events.
insert into deliveries(event,device)
select e.id,d.id from events e join devices d on
(d.booking=e.booking or exists(select from public.admin_profiles a where a.id=d.staff and a.active and (a.role in ('owner','admin') or a.barber_id in(e.barber,e.previous_barber))))
where e.created_at>=d.created_at and e.created_at>now()-interval '1 day' on conflict do nothing;
with leased as(
select x.event,x.device from deliveries x where not x.done and x.attempts<8 and x.next_attempt<=now() order by event limit 50 for update skip locked
), updated as(
update deliveries x set attempts=x.attempts+1,next_attempt=now()+interval '2 minutes' from leased l where x.event=l.event and x.device=l.device returning x.*
)
select coalesce(jsonb_agg(jsonb_build_object('event',x.event,'device',d.id,'subscription',d.subscription,'title',e.title,'url',case when d.booking is not null then '/app' when a.role='barber' then '/barbero' else '/administracion' end)),'[]') into result
from updated x join events e on e.id=x.event join devices d on d.id=x.device left join public.admin_profiles a on a.id=d.staff;
return result;end$$;
create function public.push_worker_ack(p_event bigint,p_device uuid,p_expired bool default false) returns void language plpgsql security definer set search_path=pg_catalog,barber_push as $$
begin
if p_expired then delete from devices where id=p_device;else update deliveries set done=true where event=p_event and device=p_device;end if;
end$$;
revoke all on function public.push_public_key(),public.push_subscribe(jsonb,uuid),public.push_unsubscribe(jsonb,uuid),public.push_worker_config(),public.push_worker_batch(),public.push_worker_ack(bigint,uuid,bool) from public,anon,authenticated;
grant execute on function public.push_public_key(),public.push_subscribe(jsonb,uuid),public.push_unsubscribe(jsonb,uuid) to anon,authenticated;
grant execute on function public.push_worker_config(),public.push_worker_batch(),public.push_worker_ack(bigint,uuid,bool) to service_role;
commit;
