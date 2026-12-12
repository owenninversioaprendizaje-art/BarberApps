-- Barbería PWA · Pagos de servicios y cierres diarios v1
-- Ingeniero Owenn Chavarria
-- Ejecutar una sola vez en Supabase SQL Editor.

begin;

-- Completa una cita y registra su pago como una sola operación segura.
create or replace function public.complete_booking_payment(
    p_booking_id uuid,
    p_payment_method text,
    p_discount numeric default 0
)
returns table (
    booking_id uuid,
    amount_charged numeric,
    payment_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_booking public.bookings%rowtype;
    v_amount numeric(12,2);
begin
    if not public.is_staff() then
        raise exception 'No tienes autorización para completar citas'
            using errcode = '42501';
    end if;

    if p_payment_method is null
       or p_payment_method not in ('efectivo', 'transferencia', 'tarjeta', 'otro') then
        raise exception 'Selecciona un método de pago válido'
            using errcode = '22023';
    end if;

    if p_discount is null or p_discount < 0 then
        raise exception 'El descuento no puede ser negativo'
            using errcode = '22023';
    end if;

    select *
      into v_booking
      from public.bookings
     where id = p_booking_id
     for update;

    if not found then
        raise exception 'La cita seleccionada ya no existe'
            using errcode = 'P0002';
    end if;

    if v_booking.status = 'cancelado' then
        raise exception 'No se puede cobrar una cita cancelada'
            using errcode = 'P0001';
    end if;

    if p_discount > v_booking.service_price then
        raise exception 'El descuento no puede superar el precio del servicio'
            using errcode = '22023';
    end if;

    v_amount := greatest(v_booking.service_price - p_discount, 0);

    update public.bookings
       set status = 'atendido',
           discount = p_discount,
           amount_charged = v_amount,
           payment_method = p_payment_method,
           payment_status = 'pagado',
           paid_at = now(),
           updated_at = now()
     where id = p_booking_id;

    return query
    select p_booking_id, v_amount, 'pagado'::text;
end;
$$;

-- Calcula y guarda el cierre de una fecha. Si ya existe, lo recalcula.
create or replace function public.close_business_day(
    p_closure_date date,
    p_notes text default null
)
returns public.closures
language plpgsql
security definer
set search_path = public
as $$
declare
    v_timezone text;
    v_services_total numeric(12,2) := 0;
    v_products_total numeric(12,2) := 0;
    v_discounts_total numeric(12,2) := 0;
    v_cash_total numeric(12,2) := 0;
    v_transfer_total numeric(12,2) := 0;
    v_card_total numeric(12,2) := 0;
    v_other_total numeric(12,2) := 0;
    v_reservations_count integer := 0;
    v_walkins_count integer := 0;
    v_result public.closures%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Solo un administrador puede realizar el cierre diario'
            using errcode = '42501';
    end if;

    if p_closure_date is null or p_closure_date > current_date then
        raise exception 'Selecciona una fecha válida para el cierre'
            using errcode = '22023';
    end if;

    select coalesce(timezone, 'America/Tegucigalpa')
      into v_timezone
      from public.settings
     where id = 1;

    v_timezone := coalesce(v_timezone, 'America/Tegucigalpa');

    select
        coalesce(sum(amount_charged), 0),
        coalesce(sum(discount), 0),
        count(*) filter (where source <> 'presencial')::integer,
        count(*) filter (where source = 'presencial')::integer,
        coalesce(sum(amount_charged) filter (where payment_method = 'efectivo'), 0),
        coalesce(sum(amount_charged) filter (where payment_method = 'transferencia'), 0),
        coalesce(sum(amount_charged) filter (where payment_method = 'tarjeta'), 0),
        coalesce(sum(amount_charged) filter (where payment_method = 'otro' or payment_method is null), 0)
      into
        v_services_total,
        v_discounts_total,
        v_reservations_count,
        v_walkins_count,
        v_cash_total,
        v_transfer_total,
        v_card_total,
        v_other_total
      from public.bookings
     where booking_date = p_closure_date
       and status = 'atendido';

    select
        coalesce(sum(total), 0),
        v_cash_total + coalesce(sum(total) filter (where payment_method = 'efectivo'), 0),
        v_transfer_total + coalesce(sum(total) filter (where payment_method = 'transferencia'), 0),
        v_card_total + coalesce(sum(total) filter (where payment_method = 'tarjeta'), 0),
        v_other_total + coalesce(sum(total) filter (where payment_method = 'otro'), 0)
      into
        v_products_total,
        v_cash_total,
        v_transfer_total,
        v_card_total,
        v_other_total
      from public.sales
     where (sold_at at time zone v_timezone)::date = p_closure_date;

    insert into public.closures (
        closure_date,
        services_total,
        products_total,
        discounts_total,
        cash_total,
        transfer_total,
        card_total,
        other_total,
        grand_total,
        reservations_count,
        walkins_count,
        notes,
        closed_by,
        closed_at,
        updated_at
    ) values (
        p_closure_date,
        v_services_total,
        v_products_total,
        v_discounts_total,
        v_cash_total,
        v_transfer_total,
        v_card_total,
        v_other_total,
        v_services_total + v_products_total,
        v_reservations_count,
        v_walkins_count,
        nullif(trim(p_notes), ''),
        auth.uid(),
        now(),
        now()
    )
    on conflict (closure_date) do update
       set services_total = excluded.services_total,
           products_total = excluded.products_total,
           discounts_total = excluded.discounts_total,
           cash_total = excluded.cash_total,
           transfer_total = excluded.transfer_total,
           card_total = excluded.card_total,
           other_total = excluded.other_total,
           grand_total = excluded.grand_total,
           reservations_count = excluded.reservations_count,
           walkins_count = excluded.walkins_count,
           notes = excluded.notes,
           closed_by = excluded.closed_by,
           closed_at = excluded.closed_at,
           updated_at = now()
    returning * into v_result;

    return v_result;
end;
$$;

revoke all on function public.complete_booking_payment(uuid, text, numeric) from public;
grant execute on function public.complete_booking_payment(uuid, text, numeric) to authenticated;

revoke all on function public.close_business_day(date, text) from public;
grant execute on function public.close_business_day(date, text) to authenticated;

commit;

select
    'closures_payments_v1_completed' as status,
    (select count(*) from public.bookings) as bookings,
    (select count(*) from public.closures) as closures;
