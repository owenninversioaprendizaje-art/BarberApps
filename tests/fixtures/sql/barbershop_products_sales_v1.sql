-- Barbería PWA · Productos, inventario y ventas v1
-- Ingeniero Owenn Chavarria
-- Ejecutar una sola vez en Supabase SQL Editor.

begin;

create or replace function public.record_product_sale(
    p_product_id uuid,
    p_quantity integer,
    p_payment_method text,
    p_barber_id uuid default null,
    p_booking_id uuid default null
)
returns table (
    sale_id uuid,
    new_stock integer,
    sale_total numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_product public.products%rowtype;
    v_sale_id uuid;
    v_new_stock integer;
begin
    if not public.is_staff() then
        raise exception 'No tienes autorización para registrar ventas'
            using errcode = '42501';
    end if;

    if p_quantity is null or p_quantity <= 0 then
        raise exception 'La cantidad debe ser mayor que cero'
            using errcode = '22023';
    end if;

    if p_payment_method is null
       or p_payment_method not in ('efectivo', 'transferencia', 'tarjeta', 'otro') then
        raise exception 'Selecciona un método de pago válido'
            using errcode = '22023';
    end if;

    select *
      into v_product
      from public.products
     where id = p_product_id
     for update;

    if not found then
        raise exception 'El producto seleccionado ya no existe'
            using errcode = 'P0002';
    end if;

    if not v_product.active then
        raise exception 'El producto seleccionado está inactivo'
            using errcode = 'P0001';
    end if;

    if v_product.stock < p_quantity then
        raise exception 'Existencias insuficientes. Disponibles: %', v_product.stock
            using errcode = 'P0001';
    end if;

    update public.products
       set stock = stock - p_quantity,
           updated_at = now()
     where id = v_product.id
     returning stock into v_new_stock;

    insert into public.sales (
        product_id,
        barber_id,
        booking_id,
        product_name,
        quantity,
        unit_price,
        payment_method,
        created_by
    ) values (
        v_product.id,
        p_barber_id,
        p_booking_id,
        v_product.name,
        p_quantity,
        v_product.sale_price,
        p_payment_method,
        auth.uid()
    )
    returning id into v_sale_id;

    return query
    select
        v_sale_id,
        v_new_stock,
        (p_quantity * v_product.sale_price)::numeric(12,2);
end;
$$;

revoke all on function public.record_product_sale(uuid, integer, text, uuid, uuid) from public;
grant execute on function public.record_product_sale(uuid, integer, text, uuid, uuid) to authenticated;

commit;

select
    'products_sales_v1_completed' as status,
    (select count(*) from public.products) as products,
    (select count(*) from public.sales) as sales;
