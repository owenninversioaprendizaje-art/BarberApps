-- Barbería PWA · Agenda administrativa v1
-- Ejecutar una sola vez en Supabase SQL Editor.

begin;

-- Mantiene sincronizada la hora de finalización cuando se cambia
-- el servicio o la hora de inicio de una cita.
create or replace function public.prepare_booking_snapshot()
returns trigger
language plpgsql
set search_path = public
as $$
declare
    v_service public.services%rowtype;
begin
    if tg_op = 'INSERT'
       or new.service_id is distinct from old.service_id then
        select *
          into v_service
          from public.services
         where id = new.service_id
           and active;

        if not found then
            raise exception 'El servicio seleccionado no está disponible';
        end if;

        new.service_name := v_service.name;
        new.service_duration_minutes := v_service.duration_minutes;
        new.service_price := v_service.price;
    end if;

    if tg_op = 'INSERT'
       or new.service_id is distinct from old.service_id
       or new.start_time is distinct from old.start_time then
        new.end_time := new.start_time
            + make_interval(mins => new.service_duration_minutes);
    end if;

    if new.amount_charged is null and new.status = 'atendido' then
        new.amount_charged := greatest(new.service_price - new.discount, 0);
    end if;

    return new;
end;
$$;

drop function if exists public.save_staff_booking(
    uuid, text, text, uuid, uuid, date, time, text, text
);

create function public.save_staff_booking(
    p_booking_id uuid,
    p_client_name text,
    p_phone text,
    p_barber_id uuid,
    p_service_id uuid,
    p_booking_date date,
    p_start_time time,
    p_source text default 'admin',
    p_notes text default null
)
returns table (booking_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_client_id uuid;
    v_booking public.bookings%rowtype;
    v_booking_id uuid;
begin
    if auth.uid() is null or not public.is_staff() then
        raise exception 'No tienes permiso para administrar citas';
    end if;

    if length(trim(coalesce(p_client_name, ''))) < 2
       or length(trim(coalesce(p_phone, ''))) < 7 then
        raise exception 'Nombre o teléfono inválido';
    end if;

    if p_source not in ('admin', 'llamada', 'presencial') then
        raise exception 'El origen de la cita no es válido';
    end if;

    if p_booking_date < current_date then
        raise exception 'No se permiten fechas anteriores';
    end if;

    insert into public.clients(name, phone)
    values (trim(p_client_name), trim(p_phone))
    on conflict (phone) do update
       set name = excluded.name,
           active = true,
           updated_at = now()
    returning id into v_client_id;

    if p_booking_id is null then
        insert into public.bookings(
            client_id,
            barber_id,
            service_id,
            booking_date,
            start_time,
            end_time,
            status,
            source,
            service_name,
            service_duration_minutes,
            service_price,
            notes
        ) values (
            v_client_id,
            p_barber_id,
            p_service_id,
            p_booking_date,
            p_start_time,
            p_start_time + interval '1 minute',
            'reservado',
            p_source,
            '',
            1,
            0,
            nullif(trim(coalesce(p_notes, '')), '')
        )
        returning id into v_booking_id;
    else
        select *
          into v_booking
          from public.bookings
         where id = p_booking_id
         for update;

        if not found then
            raise exception 'La cita ya no existe';
        end if;

        if v_booking.status = 'atendido'
           or v_booking.payment_status = 'pagado' then
            raise exception 'Una cita atendida o pagada no puede reprogramarse';
        end if;

        update public.bookings
           set client_id = v_client_id,
               barber_id = p_barber_id,
               service_id = p_service_id,
               booking_date = p_booking_date,
               start_time = p_start_time,
               source = p_source,
               notes = nullif(trim(coalesce(p_notes, '')), ''),
               cancellation_reason = null,
               status = case
                   when status = 'cancelado' then 'reservado'
                   else status
               end
         where id = p_booking_id
        returning id into v_booking_id;
    end if;

    return query select v_booking_id;
end;
$$;

drop function if exists public.cancel_staff_booking(uuid, text);

create function public.cancel_staff_booking(
    p_booking_id uuid,
    p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if auth.uid() is null or not public.is_staff() then
        raise exception 'No tienes permiso para cancelar citas';
    end if;

    if length(trim(coalesce(p_reason, ''))) < 3 then
        raise exception 'Escribe el motivo de la cancelación';
    end if;

    update public.bookings
       set status = 'cancelado',
           cancellation_reason = trim(p_reason),
           payment_status = case
               when payment_status = 'pendiente' then 'no_aplica'
               else payment_status
           end
     where id = p_booking_id
       and status <> 'atendido'
       and payment_status <> 'pagado';

    if not found then
        raise exception 'La cita no existe o ya fue atendida y pagada';
    end if;
end;
$$;

revoke all on function public.save_staff_booking(
    uuid, text, text, uuid, uuid, date, time, text, text
) from public;
grant execute on function public.save_staff_booking(
    uuid, text, text, uuid, uuid, date, time, text, text
) to authenticated;

revoke all on function public.cancel_staff_booking(uuid, text) from public;
grant execute on function public.cancel_staff_booking(uuid, text) to authenticated;

commit;

select
    'agenda_management_v1_completed' as status,
    count(*)::integer as bookings
from public.bookings;
