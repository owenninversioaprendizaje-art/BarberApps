begin;

alter table public.reminders drop constraint reminders_channel_check;
alter table public.reminders add constraint reminders_channel_check
  check(channel in('whatsapp','sms','email','push'));
alter table public.reminders
  add column kind text not null default 'manual' check(kind in('manual','auto_15min')),
  add column booking_start timestamptz,
  add column requested_by uuid references auth.users(id);
create unique index reminders_one_automatic_per_start
  on public.reminders(booking_id,booking_start) where channel='push' and kind='auto_15min';
create index reminders_push_pending on public.reminders(scheduled_at,booking_id)
  where channel='push' and status='pendiente';
create index reminders_requested_by on public.reminders(requested_by) where requested_by is not null;

alter table barber_push.events
  add column audience text not null default 'all' check(audience in('all','client')),
  add column reminder_id bigint unique references public.reminders(id) on delete cascade,
  add column booking_start timestamptz,
  add column expires_at timestamptz;

-- Private server clock parameter enables deterministic isolated tests. Clients
-- cannot call this scheduler or choose the time used by the worker.
create function barber_push.prepare_booking_reminders(p_now timestamptz default now())
returns void language plpgsql security definer set search_path=pg_catalog,public,barber_push as $$
declare reminder_row public.reminders%rowtype;
begin
  update public.reminders r set status='cancelado',error_message='La cita cambió de horario o dejó de estar activa.'
  from public.bookings b where r.booking_id=b.id and r.channel='push' and r.status='pendiente'
    and (b.status not in('reservado','confirmado') or
         r.booking_start is distinct from ((b.booking_date+b.start_time) at time zone 'America/Tegucigalpa'));
  update public.reminders r set status='fallido',error_message='Terminó el plazo de entrega del recordatorio.'
  where r.channel='push' and r.status='pendiente' and
    (r.booking_start<=p_now or exists(select from barber_push.events e
      where e.reminder_id=r.id and e.expires_at<=p_now));

  insert into public.reminders(booking_id,channel,kind,booking_start,scheduled_at,status)
  select b.id,'push','auto_15min',
    (b.booking_date+b.start_time) at time zone 'America/Tegucigalpa',
    ((b.booking_date+b.start_time) at time zone 'America/Tegucigalpa')-interval '15 minutes','pendiente'
  from public.bookings b
  where b.status in('reservado','confirmado')
    and b.booking_date between (p_now at time zone 'America/Tegucigalpa')::date
                          and (p_now at time zone 'America/Tegucigalpa')::date+1
    and ((b.booking_date+b.start_time) at time zone 'America/Tegucigalpa')>p_now
    and ((b.booking_date+b.start_time) at time zone 'America/Tegucigalpa')<=p_now+interval '15 minutes'
  on conflict(booking_id,booking_start) where channel='push' and kind='auto_15min'
  do update set status='pendiente',error_message=null
    where reminders.status='cancelado' and reminders.sent_at is null;

  for reminder_row in select * from public.reminders r where r.channel='push' and r.status='pendiente'
    and r.scheduled_at<=p_now and r.booking_start>p_now
    and not exists(select from barber_push.events e where e.reminder_id=r.id)
    order by r.scheduled_at,r.id limit 100 for update skip locked
  loop
    insert into barber_push.events(booking,barber,title,audience,reminder_id,booking_start,expires_at,created_at)
    select b.id,b.barber_id,
      case when reminder_row.kind='auto_15min' and b.status='reservado' then 'Tu cita se acerca · pendiente de aceptación'
           when reminder_row.kind='auto_15min' then 'Tu cita está por comenzar'
           else 'Recordatorio de tu cita' end,
      'client',reminder_row.id,reminder_row.booking_start,
      case when reminder_row.kind='auto_15min' then reminder_row.booking_start else least(reminder_row.booking_start,p_now+interval '1 hour') end,p_now
    from public.bookings b where b.id=reminder_row.booking_id and b.status in('reservado','confirmado')
      and ((b.booking_date+b.start_time) at time zone 'America/Tegucigalpa')=reminder_row.booking_start
    on conflict(reminder_id) do nothing;
  end loop;
end
$$;
revoke all on function barber_push.prepare_booking_reminders(timestamptz) from public,anon,authenticated;

create function public.request_booking_reminder(p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,barber_push as $$
declare b public.bookings%rowtype; starts timestamptz; rid bigint; device_count int;
begin
  select * into b from public.bookings where id=p_booking_id for update;
  if not found or not exists(select from public.admin_profiles a where a.id=auth.uid() and a.active and
      (a.role in('owner','admin') or (a.role='barber' and a.barber_id=b.barber_id and
       exists(select from public.barbers br where br.id=a.barber_id and br.active)))) then
    raise exception 'No tienes acceso a esta cita.' using errcode='42501';
  end if;
  starts:=(b.booking_date+b.start_time) at time zone 'America/Tegucigalpa';
  if b.status not in('reservado','confirmado') or starts<=now() then
    raise exception 'Solo se pueden recordar citas activas que todavía no han comenzado.' using errcode='22023';
  end if;
  if exists(select from public.reminders where booking_id=b.id and channel='push' and kind='manual'
      and booking_start=starts and created_at>now()-interval '5 minutes') then
    return jsonb_build_object('status','cooldown');
  end if;
  insert into public.reminders(booking_id,channel,kind,booking_start,scheduled_at,status,requested_by)
  values(b.id,'push','manual',starts,now(),'pendiente',auth.uid()) returning id into rid;
  insert into barber_push.events(booking,barber,title,audience,reminder_id,booking_start,expires_at)
  values(b.id,b.barber_id,'Recordatorio de tu cita','client',rid,starts,least(starts,now()+interval '1 hour'));
  select count(*) into device_count from barber_push.devices where booking=b.id;
  return jsonb_build_object('status','queued','push_devices',device_count,'in_app',true);
end
$$;
revoke all on function public.request_booking_reminder(uuid) from public,anon,authenticated;
grant execute on function public.request_booking_reminder(uuid) to authenticated;

create function barber_push.can_receive_event(p_event bigint,p_device uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public,barber_push as $$
  select exists(select from barber_push.events e join barber_push.devices d on d.id=p_device
    join public.bookings b on b.id=e.booking left join public.reminders r on r.id=e.reminder_id
    where e.id=p_event and (
      d.booking=e.booking or (e.audience='all' and exists(select from public.admin_profiles a
        where a.id=d.staff and a.active and (a.role in('owner','admin') or
          (a.role='barber' and a.barber_id in(e.barber,e.previous_barber) and
           exists(select from public.barbers br where br.id=a.barber_id and br.active)))))
    ) and (e.reminder_id is null or (
      r.status in('pendiente','enviado') and b.status in('reservado','confirmado') and e.expires_at>now()
      and e.booking_start=((b.booking_date+b.start_time) at time zone 'America/Tegucigalpa'))))
$$;
revoke all on function barber_push.can_receive_event(bigint,uuid) from public,anon,authenticated;

create function public.push_worker_can_deliver(p_event bigint,p_device uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,barber_push as $$
  select barber_push.can_receive_event(p_event,p_device)
$$;
revoke all on function public.push_worker_can_deliver(bigint,uuid) from public,anon,authenticated;
grant execute on function public.push_worker_can_deliver(bigint,uuid) to service_role;

create or replace function public.push_worker_batch()
returns jsonb language plpgsql security definer set search_path=pg_catalog,barber_push as $$
declare result jsonb;
begin
  perform barber_push.prepare_booking_reminders();
  insert into deliveries(event,device)
  select e.id,d.id from events e join devices d on d.booking=e.booking or (e.audience='all' and d.staff is not null)
  where (e.created_at>=d.created_at or e.reminder_id is not null)
    and e.created_at>now()-interval '1 day' and barber_push.can_receive_event(e.id,d.id)
  on conflict do nothing;
  with leased as (
    select x.event,x.device from deliveries x where not x.done and x.attempts<8 and x.next_attempt<=now()
      and barber_push.can_receive_event(x.event,x.device)
    order by x.event,x.device limit 50 for update skip locked
  ), updated as (
    update deliveries x set attempts=x.attempts+1,next_attempt=now()+interval '2 minutes'
    from leased l where x.event=l.event and x.device=l.device returning x.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'event',x.event,'device',d.id,'subscription',d.subscription,'title',e.title,'preflight',true,
    'body',case when e.reminder_id is not null and b.status='reservado' then 'Cita pendiente de aceptación. ' else '' end
      || coalesce(barber_push.booking_notice_details(e.booking),''),
    'ttl',case when e.expires_at is not null then greatest(0,floor(extract(epoch from(e.expires_at-now())))) else 3600 end,
    'expiresAt',e.expires_at,
    'url',case when d.booking is not null then '/app?cita='||b.confirmation_token::text
               when a.role='barber' then '/barbero' else '/administracion' end)), '[]') into result
  from updated x join events e on e.id=x.event join devices d on d.id=x.device
  join public.bookings b on b.id=e.booking left join public.admin_profiles a on a.id=d.staff;
  return result;
end
$$;
revoke all on function public.push_worker_batch() from public,anon,authenticated;
grant execute on function public.push_worker_batch() to service_role;

create or replace function public.push_worker_ack(p_event bigint,p_device uuid,p_expired bool default false)
returns void language plpgsql security definer set search_path=pg_catalog,barber_push as $$
begin
  if p_expired then delete from devices where id=p_device;
  else
    update deliveries set done=true where event=p_event and device=p_device;
    if found then
      update public.reminders r set sent_at=coalesce(r.sent_at,now()),
        status=case when r.status='pendiente' then 'enviado' else r.status end,
        provider_reference=p_event::text,error_message=case when r.status='pendiente' then null else r.error_message end
      from events e where e.id=p_event and e.reminder_id=r.id;
    end if;
  end if;
end
$$;
revoke all on function public.push_worker_ack(bigint,uuid,bool) from public,anon,authenticated;
grant execute on function public.push_worker_ack(bigint,uuid,bool) to service_role;

create or replace function public.staff_booking_notices()
returns table(id bigint,title text,created_at timestamptz)
language sql stable security definer set search_path=pg_catalog,public,barber_push as $$
  select e.id,concat_ws(' · ',e.title,barber_push.booking_notice_details(e.booking)),e.created_at
  from events e where e.audience='all' and exists(select from public.admin_profiles a where a.id=auth.uid() and a.active and
    (a.role in('owner','admin') or (a.role='barber' and a.barber_id in(e.barber,e.previous_barber) and
     exists(select from public.barbers br where br.id=a.barber_id and br.active))))
  order by e.id desc limit 30
$$;
revoke all on function public.staff_booking_notices() from public,anon,authenticated;
grant execute on function public.staff_booking_notices() to authenticated;

commit;
