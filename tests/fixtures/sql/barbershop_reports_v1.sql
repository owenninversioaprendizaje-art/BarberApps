-- Barberia PWA - Reportes administrativos v1
-- Ejecutar una sola vez en Supabase SQL Editor.
-- No elimina ni modifica reservas, clientes, ventas o cierres existentes.

begin;

-- Resumen consolidado del periodo.
create or replace function public.get_report_summary(
    p_start_date date,
    p_end_date date
)
returns table (
    start_date date,
    end_date date,
    attended_services_count integer,
    unique_clients integer,
    reservations_count integer,
    walkins_count integer,
    services_gross numeric(12,2),
    discounts_total numeric(12,2),
    services_net numeric(12,2),
    products_total numeric(12,2),
    grand_total numeric(12,2),
    cash_total numeric(12,2),
    transfer_total numeric(12,2),
    card_total numeric(12,2),
    other_total numeric(12,2)
)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_timezone text;
begin
    if auth.uid() is null or not public.is_staff() then
        raise exception 'No tienes permisos para consultar reportes'
            using errcode = '42501';
    end if;

    if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
        raise exception 'Selecciona un rango de fechas válido'
            using errcode = '22023';
    end if;

    if p_end_date - p_start_date > 366 then
        raise exception 'El rango máximo permitido es de 366 días'
            using errcode = '22023';
    end if;

    select coalesce(s.timezone, 'America/Tegucigalpa')
      into v_timezone
      from public.settings s
     where s.id = 1;

    v_timezone := coalesce(v_timezone, 'America/Tegucigalpa');

    return query
    with booking_totals as (
        select
            count(*)::integer as attended_count,
            count(distinct b.client_id)::integer as client_count,
            count(*) filter (where b.source <> 'presencial')::integer as reservation_count,
            count(*) filter (where b.source = 'presencial')::integer as walkin_count,
            coalesce(sum(b.service_price), 0)::numeric(12,2) as gross_total,
            coalesce(sum(b.discount), 0)::numeric(12,2) as discount_total,
            coalesce(sum(b.amount_charged), 0)::numeric(12,2) as net_total,
            coalesce(sum(b.amount_charged) filter (where b.payment_method = 'efectivo'), 0)::numeric(12,2) as cash_amount,
            coalesce(sum(b.amount_charged) filter (where b.payment_method = 'transferencia'), 0)::numeric(12,2) as transfer_amount,
            coalesce(sum(b.amount_charged) filter (where b.payment_method = 'tarjeta'), 0)::numeric(12,2) as card_amount,
            coalesce(sum(b.amount_charged) filter (where b.payment_method = 'otro' or b.payment_method is null), 0)::numeric(12,2) as other_amount
        from public.bookings b
        where b.booking_date between p_start_date and p_end_date
          and b.status = 'atendido'
    ),
    product_totals as (
        select
            coalesce(sum(sa.total), 0)::numeric(12,2) as product_amount,
            coalesce(sum(sa.total) filter (where sa.payment_method = 'efectivo'), 0)::numeric(12,2) as cash_amount,
            coalesce(sum(sa.total) filter (where sa.payment_method = 'transferencia'), 0)::numeric(12,2) as transfer_amount,
            coalesce(sum(sa.total) filter (where sa.payment_method = 'tarjeta'), 0)::numeric(12,2) as card_amount,
            coalesce(sum(sa.total) filter (where sa.payment_method = 'otro'), 0)::numeric(12,2) as other_amount
        from public.sales sa
        where (sa.sold_at at time zone v_timezone)::date between p_start_date and p_end_date
    )
    select
        p_start_date,
        p_end_date,
        bt.attended_count,
        bt.client_count,
        bt.reservation_count,
        bt.walkin_count,
        bt.gross_total,
        bt.discount_total,
        bt.net_total,
        pt.product_amount,
        (bt.net_total + pt.product_amount)::numeric(12,2),
        (bt.cash_amount + pt.cash_amount)::numeric(12,2),
        (bt.transfer_amount + pt.transfer_amount)::numeric(12,2),
        (bt.card_amount + pt.card_amount)::numeric(12,2),
        (bt.other_amount + pt.other_amount)::numeric(12,2)
    from booking_totals bt
    cross join product_totals pt;
end;
$$;

-- Evolución diaria, incluyendo días sin movimiento.
create or replace function public.get_report_daily(
    p_start_date date,
    p_end_date date
)
returns table (
    report_date date,
    services_total numeric(12,2),
    products_total numeric(12,2),
    discounts_total numeric(12,2),
    grand_total numeric(12,2),
    customers_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_timezone text;
begin
    if auth.uid() is null or not public.is_staff() then
        raise exception 'No tienes permisos para consultar reportes'
            using errcode = '42501';
    end if;

    if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
        raise exception 'Selecciona un rango de fechas válido'
            using errcode = '22023';
    end if;

    if p_end_date - p_start_date > 366 then
        raise exception 'El rango máximo permitido es de 366 días'
            using errcode = '22023';
    end if;

    select coalesce(s.timezone, 'America/Tegucigalpa')
      into v_timezone
      from public.settings s
     where s.id = 1;

    v_timezone := coalesce(v_timezone, 'America/Tegucigalpa');

    return query
    with days as (
        select generate_series(
            p_start_date::timestamp,
            p_end_date::timestamp,
            interval '1 day'
        )::date as day
    ),
    booking_daily as (
        select
            b.booking_date as day,
            coalesce(sum(b.amount_charged), 0)::numeric(12,2) as service_amount,
            coalesce(sum(b.discount), 0)::numeric(12,2) as discount_amount,
            count(distinct b.client_id)::integer as client_count
        from public.bookings b
        where b.booking_date between p_start_date and p_end_date
          and b.status = 'atendido'
        group by b.booking_date
    ),
    product_daily as (
        select
            (sa.sold_at at time zone v_timezone)::date as day,
            coalesce(sum(sa.total), 0)::numeric(12,2) as product_amount
        from public.sales sa
        where (sa.sold_at at time zone v_timezone)::date between p_start_date and p_end_date
        group by (sa.sold_at at time zone v_timezone)::date
    )
    select
        d.day,
        coalesce(bd.service_amount, 0)::numeric(12,2),
        coalesce(pd.product_amount, 0)::numeric(12,2),
        coalesce(bd.discount_amount, 0)::numeric(12,2),
        (coalesce(bd.service_amount, 0) + coalesce(pd.product_amount, 0))::numeric(12,2),
        coalesce(bd.client_count, 0)::integer
    from days d
    left join booking_daily bd on bd.day = d.day
    left join product_daily pd on pd.day = d.day
    order by d.day;
end;
$$;

-- Servicios atendidos y sus ingresos históricos.
create or replace function public.get_report_services(
    p_start_date date,
    p_end_date date
)
returns table (
    service_name text,
    services_count integer,
    revenue numeric(12,2),
    average_ticket numeric(12,2)
)
language plpgsql
security definer
set search_path = public
as $$
begin
    if auth.uid() is null or not public.is_staff() then
        raise exception 'No tienes permisos para consultar reportes'
            using errcode = '42501';
    end if;

    if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
        raise exception 'Selecciona un rango de fechas válido'
            using errcode = '22023';
    end if;

    if p_end_date - p_start_date > 366 then
        raise exception 'El rango máximo permitido es de 366 días'
            using errcode = '22023';
    end if;

    return query
    select
        b.service_name,
        count(*)::integer,
        coalesce(sum(b.amount_charged), 0)::numeric(12,2),
        coalesce(avg(b.amount_charged), 0)::numeric(12,2)
    from public.bookings b
    where b.booking_date between p_start_date and p_end_date
      and b.status = 'atendido'
    group by b.service_name
    order by sum(b.amount_charged) desc, b.service_name;
end;
$$;

-- Rendimiento de servicios por barbero.
create or replace function public.get_report_barbers(
    p_start_date date,
    p_end_date date
)
returns table (
    barber_id uuid,
    barber_name text,
    services_count integer,
    revenue numeric(12,2)
)
language plpgsql
security definer
set search_path = public
as $$
begin
    if auth.uid() is null or not public.is_staff() then
        raise exception 'No tienes permisos para consultar reportes'
            using errcode = '42501';
    end if;

    if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
        raise exception 'Selecciona un rango de fechas válido'
            using errcode = '22023';
    end if;

    if p_end_date - p_start_date > 366 then
        raise exception 'El rango máximo permitido es de 366 días'
            using errcode = '22023';
    end if;

    return query
    select
        br.id,
        br.name,
        count(b.id)::integer,
        coalesce(sum(b.amount_charged), 0)::numeric(12,2)
    from public.bookings b
    join public.barbers br on br.id = b.barber_id
    where b.booking_date between p_start_date and p_end_date
      and b.status = 'atendido'
    group by br.id, br.name
    order by sum(b.amount_charged) desc, br.name;
end;
$$;

-- Productos vendidos en el periodo.
create or replace function public.get_report_products(
    p_start_date date,
    p_end_date date
)
returns table (
    product_name text,
    units_sold integer,
    revenue numeric(12,2)
)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_timezone text;
begin
    if auth.uid() is null or not public.is_staff() then
        raise exception 'No tienes permisos para consultar reportes'
            using errcode = '42501';
    end if;

    if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
        raise exception 'Selecciona un rango de fechas válido'
            using errcode = '22023';
    end if;

    if p_end_date - p_start_date > 366 then
        raise exception 'El rango máximo permitido es de 366 días'
            using errcode = '22023';
    end if;

    select coalesce(s.timezone, 'America/Tegucigalpa')
      into v_timezone
      from public.settings s
     where s.id = 1;

    v_timezone := coalesce(v_timezone, 'America/Tegucigalpa');

    return query
    select
        sa.product_name,
        coalesce(sum(sa.quantity), 0)::integer,
        coalesce(sum(sa.total), 0)::numeric(12,2)
    from public.sales sa
    where (sa.sold_at at time zone v_timezone)::date between p_start_date and p_end_date
    group by sa.product_name
    order by sum(sa.total) desc, sa.product_name;
end;
$$;

revoke all on function public.get_report_summary(date, date) from public;
revoke all on function public.get_report_daily(date, date) from public;
revoke all on function public.get_report_services(date, date) from public;
revoke all on function public.get_report_barbers(date, date) from public;
revoke all on function public.get_report_products(date, date) from public;

grant execute on function public.get_report_summary(date, date) to authenticated;
grant execute on function public.get_report_daily(date, date) to authenticated;
grant execute on function public.get_report_services(date, date) to authenticated;
grant execute on function public.get_report_barbers(date, date) to authenticated;
grant execute on function public.get_report_products(date, date) to authenticated;

commit;

select
    'reports_v1_completed' as status,
    (select count(*)::integer from public.bookings) as bookings,
    (select count(*)::integer from public.sales) as sales;
