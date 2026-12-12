-- Barbería PWA · Configuración comercial y jornadas semanales v1
-- Ejecutar una sola vez en Supabase SQL Editor.

begin;

alter table public.settings
    add column if not exists grace_minutes integer not null default 15,
    add column if not exists booking_notice text;

alter table public.settings
    drop constraint if exists settings_grace_minutes_check;

alter table public.settings
    add constraint settings_grace_minutes_check
    check (grace_minutes between 0 and 120);

create table if not exists public.business_hours (
    day_of_week smallint primary key check (day_of_week between 0 and 6),
    is_open boolean not null default true,
    open_time time not null,
    close_time time not null,
    break_start time,
    break_end time,
    updated_at timestamptz not null default now(),
    check (open_time < close_time),
    check (
        (break_start is null and break_end is null)
        or
        (break_start is not null and break_end is not null
         and break_start < break_end
         and break_start >= open_time
         and break_end <= close_time)
    )
);

insert into public.business_hours(
    day_of_week,
    is_open,
    open_time,
    close_time,
    break_start,
    break_end
)
select
    day_number,
    true,
    settings.open_time,
    settings.close_time,
    null,
    null
from generate_series(0, 6) as day_number
cross join public.settings
where settings.id = 1
on conflict (day_of_week) do nothing;

drop trigger if exists business_hours_updated_at on public.business_hours;
create trigger business_hours_updated_at
before update on public.business_hours
for each row execute function public.set_updated_at();

alter table public.business_hours enable row level security;

drop policy if exists business_hours_public_read on public.business_hours;
create policy business_hours_public_read
on public.business_hours
for select
to anon, authenticated
using (true);

drop policy if exists business_hours_admin_write on public.business_hours;
create policy business_hours_admin_write
on public.business_hours
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create or replace function public.get_public_shop_settings()
returns table (
    shop_name text,
    address text,
    phone text,
    whatsapp text,
    logo_url text,
    primary_color text,
    accent_color text,
    grace_minutes integer,
    booking_notice text
)
language sql
stable
security definer
set search_path = public
as $$
    select
        s.shop_name,
        s.address,
        s.phone,
        s.whatsapp,
        s.logo_url,
        s.primary_color,
        s.accent_color,
        s.grace_minutes,
        s.booking_notice
    from public.settings s
    where s.id = 1;
$$;

revoke all on function public.get_public_shop_settings() from public;
grant execute on function public.get_public_shop_settings() to anon, authenticated;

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

revoke all on function public.get_available_slots(uuid, uuid, date) from public;
grant execute on function public.get_available_slots(uuid, uuid, date)
to anon, authenticated;

commit;

select
    'business_schedule_v1_completed' as status,
    count(*)::integer as configured_days
from public.business_hours;
