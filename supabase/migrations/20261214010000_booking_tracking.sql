begin;
create table barber_push.proposals(
 booking uuid primary key references public.bookings on delete cascade,
 barber uuid not null, original_date date not null, original_time time not null,
 proposed_date date not null, proposed_time time not null
);
create function public.propose_my_booking_time(p_booking_id uuid,p_date date,p_time time)
returns void language plpgsql security definer set search_path=pg_catalog,public,barber_push as $$
declare b public.bookings;
begin
 select * into strict b from public.bookings where id=p_booking_id and barber_id=public.current_barber_id() and status in('reservado','confirmado') for update;
 if not exists(select from public.get_my_booking_slots(b.id,p_date) where slot_time=p_time) then raise exception 'Horario no disponible';end if;
 insert into proposals values(b.id,b.barber_id,b.booking_date,b.start_time,p_date,p_time)
 on conflict(booking) do update set barber=excluded.barber,original_date=excluded.original_date,original_time=excluded.original_time,proposed_date=excluded.proposed_date,proposed_time=excluded.proposed_time;
 insert into events(booking,barber,title) values(b.id,b.barber_id,'Nuevo horario propuesto');
end$$;
create function public.answer_booking_proposal(p_code uuid,p_date date,p_time time,p_accept bool)
returns void language plpgsql security definer set search_path=pg_catalog,public,barber_push as $$
declare b public.bookings; p proposals;
begin
 select * into strict b from public.bookings where confirmation_token=p_code and status in('reservado','confirmado') for update;
 select * into strict p from proposals where booking=b.id and barber=b.barber_id and original_date=b.booking_date and original_time=b.start_time and proposed_date=p_date and proposed_time=p_time;
 if p_accept then
  perform pg_advisory_xact_lock(hashtextextended(b.barber_id::text || $q$:$q$ || p_date::text,0));
  if not exists(select from public.get_available_slots(b.barber_id,b.service_id,p_date) where slot_time=p_time) then raise exception 'El horario ya no está disponible';end if;
  update public.bookings set booking_date=p_date,start_time=p_time,status='confirmado' where id=b.id;
 else
  insert into events(booking,barber,title) values(b.id,b.barber_id,'El cliente rechazó el horario propuesto');
 end if;
 delete from proposals where booking=b.id;
end$$;
create function barber_push.clear_proposal() returns trigger language plpgsql security definer set search_path=pg_catalog,barber_push as $$
begin
 if (new.status,new.booking_date,new.start_time,new.barber_id,new.service_id) is distinct from (old.status,old.booking_date,old.start_time,old.barber_id,old.service_id) then
  delete from proposals where booking=new.id;
 end if;
 return new;
end$$;
create trigger booking_clear_proposal after update on public.bookings for each row execute function barber_push.clear_proposal();
create function public.booking_tracking(p_code uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,public,barber_push as $$
select jsonb_build_object('service',b.service_name,'barber',r.name,'date',b.booking_date,'time',b.start_time,
 'status',b.status,'reason',b.cancellation_reason,'price',b.service_price,'proposed_date',p.proposed_date,'proposed_time',p.proposed_time,
 'events',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from (select title,created_at from events where booking=b.id order by id desc limit 25)e))
from public.bookings b join public.barbers r on r.id=b.barber_id left join proposals p on p.booking=b.id where b.confirmation_token=p_code
$$;
create function public.staff_booking_notices()
returns table(id bigint,title text,created_at timestamptz) language sql stable security definer set search_path=pg_catalog,public,barber_push as $$
select e.id,e.title,e.created_at from events e where exists(select from public.admin_profiles a where a.id=auth.uid() and a.active and (a.role in('owner','admin') or a.barber_id in(e.barber,e.previous_barber))) order by e.id desc limit 30
$$;
revoke all on function public.propose_my_booking_time(uuid,date,time),public.answer_booking_proposal(uuid,date,time,bool),public.booking_tracking(uuid),public.staff_booking_notices() from public,anon,authenticated;
grant execute on function public.propose_my_booking_time(uuid,date,time),public.staff_booking_notices() to authenticated;
grant execute on function public.answer_booking_proposal(uuid,date,time,bool),public.booking_tracking(uuid) to anon,authenticated;
commit;
