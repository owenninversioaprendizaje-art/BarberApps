-- Barbería PWA · Preparación del piloto v1
-- Ingeniero Owenn Chavarria · 10 de octubre de 2026
-- No elimina datos. Requiere roles_commissions_v1, agenda_management_v1 y public_booking_validation_v2.
-- Conserva la función antigua de venta por compatibilidad. La nueva protección
-- requiere que el panel use record_admin_product_sale y conserve el mismo request_id al reintentar.
begin;
set local lock_timeout = '10s';

create or replace function public.prepare_booking_snapshot()
returns trigger
language plpgsql
set search_path = public
as $$
declare
    v_service public.services%rowtype;
begin
    if tg_op = 'INSERT'
       or (new.service_id is not null and new.service_id is distinct from old.service_id) then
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
    on conflict (phone) do update set phone = excluded.phone
    -- El formulario anónimo no puede cambiar la identidad de un cliente existente.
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


create or replace function public.record_admin_product_sale(
  p_product_id uuid, p_quantity integer, p_payment_method text, p_request_id uuid
) returns table(sale_id uuid, new_stock integer, sale_total numeric)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then
    raise exception 'Se requiere acceso administrativo' using errcode = '42501';
  end if;
  if p_request_id is null then
    raise exception 'Falta el identificador de la venta' using errcode = '22023';
  end if;
  return query select * from public.record_sale_core_v1(p_product_id, p_quantity,
    p_payment_method, null, null, p_request_id);
end;
$$;
revoke all on function public.record_admin_product_sale(uuid,integer,text,uuid) from public, anon;
grant execute on function public.record_admin_product_sale(uuid,integer,text,uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
select 'pilot_hardening_v1_completed' as status;
