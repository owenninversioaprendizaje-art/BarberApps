-- Barbería PWA - disponibilidad pública segura v1
-- Ejecutar una sola vez en Supabase > SQL Editor > New query.

begin;

create or replace function public.get_available_slots(
    p_barber_id uuid,
    p_service_id uuid,
    p_booking_date date
)
returns table (slot_time time)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_open_time time;
    v_close_time time;
    v_slot_step integer;
    v_timezone text;
    v_duration integer;
begin
    if p_booking_date is null or p_booking_date < current_date then
        return;
    end if;

    if not exists (
        select 1
        from public.barbers
        where id = p_barber_id and active
    ) then
        raise exception 'El barbero seleccionado no está disponible';
    end if;

    select duration_minutes
    into v_duration
    from public.services
    where id = p_service_id and active;

    if v_duration is null then
        raise exception 'El servicio seleccionado no está disponible';
    end if;

    select open_time, close_time, slot_step, timezone
    into v_open_time, v_close_time, v_slot_step, v_timezone
    from public.settings
    where id = 1;

    if not found then
        raise exception 'La configuración de la barbería no existe';
    end if;

    return query
    select candidate.slot_start::time
    from generate_series(
        p_booking_date + v_open_time,
        p_booking_date + v_close_time - make_interval(mins => v_duration),
        make_interval(mins => v_slot_step)
    ) as candidate(slot_start)
    where (
        p_booking_date > (now() at time zone v_timezone)::date
        or candidate.slot_start::time > (now() at time zone v_timezone)::time
    )
    and not exists (
        select 1
        from public.bookings b
        where b.barber_id = p_barber_id
          and b.booking_date = p_booking_date
          and b.status not in ('cancelado', 'no_llego')
          and candidate.slot_start::time < b.end_time
          and (candidate.slot_start + make_interval(mins => v_duration))::time > b.start_time
    )
    and not exists (
        select 1
        from public.unavailability u
        where (u.barber_id is null or u.barber_id = p_barber_id)
          and u.unavailable_date = p_booking_date
          and candidate.slot_start::time < u.end_time
          and (candidate.slot_start + make_interval(mins => v_duration))::time > u.start_time
    )
    order by candidate.slot_start;
end;
$$;

revoke all on function public.get_available_slots(uuid, uuid, date) from public;
grant execute on function public.get_available_slots(uuid, uuid, date) to anon, authenticated;

commit;

-- Verificación: debe devolver una lista de horas o cero filas si no hay espacios.
-- Sustituye los UUID por un barbero y un servicio existentes si deseas probarla manualmente.
select 'availability_v1_completed' as status;
