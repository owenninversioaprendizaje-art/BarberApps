begin;

-- Private formatter. Booking dates and start times are local shop values;
-- formatting them directly avoids shifting the appointment to another day.
create function barber_push.booking_notice_details(p_booking uuid)
returns text language sql stable security definer
set search_path = pg_catalog, public, barber_push as $$
  select concat_ws(' · ',
    'Cliente: ' || coalesce(nullif(left(c.name,80),''),'Sin nombre'),
    'Servicio: ' || coalesce(nullif(left(b.service_name,100),''),'Servicio'),
    to_char(b.booking_date,'DD/MM/YYYY') || ' ' || to_char(b.start_time,'HH24:MI'),
    'Barbero: ' || coalesce(nullif(left(r.name,80),''),'Sin asignar'),
    case when p.booking is not null then 'Horario propuesto: ' ||
      to_char(p.proposed_date,'DD/MM/YYYY') || ' ' || to_char(p.proposed_time,'HH24:MI') end)
  from public.bookings b
  left join public.clients c on c.id=b.client_id
  left join public.barbers r on r.id=b.barber_id
  left join barber_push.proposals p on p.booking=b.id
  where b.id=p_booking
$$;
revoke all on function barber_push.booking_notice_details(uuid) from public,anon,authenticated;

create or replace function public.push_worker_batch()
returns jsonb language plpgsql security definer
set search_path=pg_catalog,barber_push as $$
declare result jsonb;
begin
  -- The time limit is the EVENT's age, never the date of the appointment.
  -- Subscribing a new device does not replay events from before enrollment.
  insert into deliveries(event,device)
  select e.id,d.id from events e join devices d on
    (d.booking=e.booking or exists(
      select from public.admin_profiles a where a.id=d.staff and a.active and
        (a.role in ('owner','admin') or
          (a.role='barber' and a.barber_id in(e.barber,e.previous_barber) and
           exists(select from public.barbers r where r.id=a.barber_id and r.active)))))
  where e.created_at>=d.created_at and e.created_at>now()-interval '1 day'
  on conflict do nothing;

  with leased as (
    select x.event,x.device from deliveries x
    join events e on e.id=x.event join devices d on d.id=x.device
    where not x.done and x.attempts<8 and x.next_attempt<=now()
      -- Recheck queued recipients before retrying; revoked accounts must not
      -- receive appointment details just because they were once authorized.
      and (d.booking=e.booking or exists(
        select from public.admin_profiles a where a.id=d.staff and a.active and
          (a.role in ('owner','admin') or
           (a.role='barber' and a.barber_id in(e.barber,e.previous_barber) and
            exists(select from public.barbers r where r.id=a.barber_id and r.active)))))
    order by x.event,x.device limit 50 for update of x skip locked
  ), updated as (
    update deliveries x set attempts=x.attempts+1,next_attempt=now()+interval '2 minutes'
    from leased l where x.event=l.event and x.device=l.device returning x.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'event',x.event,'device',d.id,'subscription',d.subscription,'title',e.title,
    'body',barber_push.booking_notice_details(e.booking),
    'url',case when d.booking is not null then '/app'
               when a.role='barber' then '/barbero' else '/administracion' end)), '[]')
  into result
  from updated x join events e on e.id=x.event join devices d on d.id=x.device
  left join public.admin_profiles a on a.id=d.staff;
  return result;
end
$$;
revoke all on function public.push_worker_batch() from public,anon,authenticated;
grant execute on function public.push_worker_batch() to service_role;

-- Preserve the existing RPC response shape for installed PWAs. The inbox
-- includes the same relevant details and is independent of agenda filters.
create or replace function public.staff_booking_notices()
returns table(id bigint,title text,created_at timestamptz)
language sql stable security definer
set search_path=pg_catalog,public,barber_push as $$
  select e.id,concat_ws(' · ',e.title,barber_push.booking_notice_details(e.booking)),e.created_at
  from events e where exists(
    select from public.admin_profiles a where a.id=auth.uid() and a.active and
      (a.role in('owner','admin') or
       (a.role='barber' and a.barber_id in(e.barber,e.previous_barber) and
        exists(select from public.barbers r where r.id=a.barber_id and r.active))))
  order by e.id desc limit 30
$$;
revoke all on function public.staff_booking_notices() from public,anon,authenticated;
grant execute on function public.staff_booking_notices() to authenticated;

commit;
