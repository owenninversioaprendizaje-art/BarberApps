-- Barbería: validación de reservas públicas v2 · Ingeniero Owenn Chavarria
-- Ejecutar completo en Supabase SQL Editor. No elimina registros.
-- Requiere las migraciones business_schedule_v1 y roles_commissions_v1.
-- Corrige la reserva por API fuera de jornada, descansos, horas pasadas o barbero inactivo.
begin;
set local lock_timeout = '10s';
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
    v_break_start time;
    v_break_end time;
    v_is_open boolean;
    v_slot_step integer;
    v_timezone text;
    v_duration integer;
begin
    if p_booking_date is null or not isfinite(p_booking_date) or p_booking_date < (now() at time zone coalesce((select timezone from public.settings where id = 1), 'America/Tegucigalpa'))::date then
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

    select slot_step, timezone
      into v_slot_step, v_timezone
      from public.settings
     where id = 1;

    if not found then
        raise exception 'La configuración de la barbería no existe';
    end if;

    select is_open, open_time, close_time, break_start, break_end
      into v_is_open, v_open_time, v_close_time, v_break_start, v_break_end
      from public.business_hours
     where day_of_week = extract(dow from p_booking_date)::smallint;

    if not found or not v_is_open then
        return;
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
    and (
        v_break_start is null
        or candidate.slot_start::time >= v_break_end
        or (candidate.slot_start + make_interval(mins => v_duration))::time <= v_break_start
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

create or replace function public.create_public_booking(
    p_client_name text,
    p_phone text,
    p_barber_id uuid,
    p_service_id uuid,
    p_booking_date date,
    p_start_time time,
    p_notes text default null
) returns table (booking_id uuid, confirmation_token uuid)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
    v_client_id uuid;
    v_booking_id uuid;
    v_token uuid;
begin
    if length(trim(coalesce(p_client_name, ''))) < 2 or length(trim(coalesce(p_phone, ''))) < 7 then
        raise exception 'Nombre o teléfono inválido';
    end if;
    if p_barber_id is null or p_service_id is null or p_booking_date is null
       or not isfinite(p_booking_date) or p_start_time is null then
        raise exception 'Selecciona servicio, barbero, fecha y hora' using errcode = '22023';
    end if;
    -- Same transaction lock used by the existing overlap trigger.
    perform pg_advisory_xact_lock(hashtextextended(p_barber_id::text || ':' || p_booking_date::text, 0));
    if not exists (select 1 from public.get_available_slots(p_barber_id, p_service_id, p_booking_date)
                   where slot_time = p_start_time) then
        raise exception 'El horario ya no está disponible. Consulta los horarios nuevamente.' using errcode = '22023';
    end if;

    insert into public.clients(name, phone)
    values (trim(p_client_name), trim(p_phone))
    on conflict (phone) do update set name = excluded.name, updated_at = now()
    returning id into v_client_id;

    insert into public.bookings(
        client_id, barber_id, service_id, booking_date, start_time,
        end_time, service_name, service_duration_minutes, service_price, notes, source
    ) values (
        v_client_id, p_barber_id, p_service_id, p_booking_date, p_start_time,
        p_start_time + interval '1 minute', '', 1, 0, nullif(trim(p_notes), ''), 'web'
    ) returning id, bookings.confirmation_token into v_booking_id, v_token;

    return query select v_booking_id, v_token;
end;
$$;

revoke all on function public.get_available_slots(uuid,uuid,date) from public;
grant execute on function public.get_available_slots(uuid,uuid,date) to anon,authenticated;
revoke all on function public.create_public_booking(text,text,uuid,uuid,date,time,text) from public;
grant execute on function public.create_public_booking(text,text,uuid,uuid,date,time,text) to anon,authenticated;
commit;
select 'public_booking_validation_v2_completed' as status;
