-- Barbería PWA · Roles y comisiones sobre ventas v1
-- Ingeniero Owenn Chavarria
-- Ejecutar COMPLETO en Supabase SQL Editor, usando el rol postgres.
-- No ejecutar nuevamente schema_master: ese archivo sí borra datos.
-- Este archivo conserva registros e importes existentes. No crea usuarios.
-- Requiere las migraciones de agenda, caja, jornadas y reportes v1.
-- Etapa de base de datos: la interfaz exclusiva del barbero se publica después.
-- Comisión = redondear(precio histórico unitario × cantidad × porcentaje / 100, 2).
-- No se asigna un porcentaje arbitrario: el administrador debe configurarlo.
-- Una comisión registrada es ganada, NO significa que ya haya sido pagada.

begin;
set local lock_timeout = '10s';

-- 1. Comprobar dependencias antes de cambiar permisos.
do $$
declare sig text;
begin
  foreach sig in array array[
    'public.is_admin()', 'public.is_staff()',
    'public.save_staff_booking(uuid,text,text,uuid,uuid,date,time without time zone,text,text)',
    'public.cancel_staff_booking(uuid,text)',
    'public.complete_booking_payment(uuid,text,numeric)',
    'public.close_business_day(date,text)',
    'public.get_report_summary(date,date)', 'public.get_report_daily(date,date)',
    'public.get_report_services(date,date)', 'public.get_report_barbers(date,date)',
    'public.get_report_products(date,date)'
  ] loop
    if to_regprocedure(sig) is null then
      raise exception 'Falta la función requerida %. No se aplicaron cambios.', sig;
    end if;
  end loop;
  if to_regclass('public.business_hours') is null then
    raise exception 'Primero instala business_schedule_v1';
  end if;
end;
$$;

-- 2. Configuración privada y fotografías históricas de cada venta.
create table if not exists public.barber_commission_settings (
  barber_id uuid primary key references public.barbers(id) on delete cascade,
  percentage numeric(5,2) not null check (percentage between 0 and 100),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.barber_commission_settings enable row level security;
drop policy if exists commission_admin_all on public.barber_commission_settings;
create policy commission_admin_all on public.barber_commission_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.barber_commission_settings from public, anon, authenticated;
grant select on public.barber_commission_settings to authenticated;

alter table public.sales
  add column if not exists sold_by_name text,
  add column if not exists commission_rate numeric(5,2)
    check (commission_rate between 0 and 100),
  add column if not exists commission_amount numeric(12,2)
    generated always as (round(quantity * unit_price * commission_rate / 100, 2)) stored,
  add column if not exists request_id uuid;
-- NULL en ventas antiguas significa "sin comisión histórica registrada".
-- Las ventas nuevas del administrador sin barbero llevan tasa 0.
create unique index if not exists sales_actor_request_unique
  on public.sales(created_by, request_id) where request_id is not null;
create index if not exists sales_barber_date_idx on public.sales(barber_id, sold_at desc);

-- No permitir que cambios posteriores alteren los importes/nombres de una venta nueva.
-- Sí permite SET NULL en las claves externas al borrar producto/barbero/usuario.
create or replace function public.protect_sale_snapshot_v1()
returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if old.sold_by_name is not null and (
    new.sold_by_name is distinct from old.sold_by_name or
    new.product_name is distinct from old.product_name or
    new.quantity is distinct from old.quantity or
    new.unit_price is distinct from old.unit_price or
    new.commission_rate is distinct from old.commission_rate or
    new.sold_at is distinct from old.sold_at or
    new.payment_method is distinct from old.payment_method or
    new.request_id is distinct from old.request_id or
    (new.barber_id is distinct from old.barber_id and new.barber_id is not null) or
    (new.created_by is distinct from old.created_by and new.created_by is not null)
  ) then
    raise exception 'No se puede sobrescribir el historial de una venta' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists sales_snapshot_guard_v1 on public.sales;
create trigger sales_snapshot_guard_v1 before update on public.sales
  for each row execute function public.protect_sale_snapshot_v1();

-- 3. Identidad determinada por Auth; el navegador no elige su rol ni su barbero.
create or replace function public.current_barber_id()
returns uuid language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  select ap.barber_id from public.admin_profiles ap
  join public.barbers br on br.id = ap.barber_id and br.active
  where ap.id = auth.uid() and ap.active and ap.role = 'barber';
$$;

create or replace function public.get_my_staff_profile()
returns table (user_id uuid, full_name text, role text, barber_id uuid,
               barber_name text, commission_percentage numeric)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select ap.id, ap.full_name, ap.role, ap.barber_id, br.name, cs.percentage
  from public.admin_profiles ap
  left join public.barbers br on br.id = ap.barber_id
  left join public.barber_commission_settings cs on cs.barber_id = ap.barber_id
  where ap.id = auth.uid() and ap.active
    and (ap.role in ('owner','admin') or (ap.role = 'barber' and br.active));
$$;

create or replace function public.set_barber_commission(p_barber_id uuid, p_percentage numeric)
returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then
    raise exception 'Solo administración puede configurar comisiones' using errcode = '42501';
  end if;
  if p_percentage is null or not (p_percentage between 0 and 100)
     or p_percentage <> round(p_percentage, 2) then
    raise exception 'Indica un porcentaje entre 0 y 100 con hasta dos decimales' using errcode = '22023';
  end if;
  insert into public.barber_commission_settings(barber_id, percentage, updated_by)
  values(p_barber_id, p_percentage, auth.uid())
  on conflict (barber_id) do update
    set percentage = excluded.percentage, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, new_data)
  values(auth.uid(), 'set_commission', 'barber', p_barber_id::text,
         jsonb_build_object('percentage', p_percentage, 'basis', 'sale_total'));
end;
$$;

-- Vincula una cuenta YA CREADA en Auth. No convierte propietarios/admins en barberos.
create or replace function public.assign_barber_user(p_user_id uuid, p_barber_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare v_name text;
begin
  if not exists (select 1 from public.admin_profiles
                 where id = auth.uid() and active and role = 'owner') then
    raise exception 'Solo el propietario puede vincular cuentas' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = auth.uid() then
    raise exception 'Selecciona otra cuenta para el barbero' using errcode = '22023';
  end if;
  if exists(select 1 from public.admin_profiles where id = p_user_id and role <> 'barber') then
    raise exception 'Esta cuenta ya tiene un rol administrativo' using errcode = '42501';
  end if;
  select name into v_name from public.barbers where id = p_barber_id and active;
  if not found then raise exception 'Barbero inexistente o inactivo'; end if;
  insert into public.admin_profiles(id, full_name, role, barber_id, active)
  values(p_user_id, v_name, 'barber', p_barber_id, true)
  on conflict(id) do update set full_name = excluded.full_name,
    barber_id = excluded.barber_id, active = true
    where admin_profiles.role = 'barber';
  if not found then raise exception 'La cuenta cambió de rol; revisa su asignación'; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, new_data)
  values(auth.uid(), 'assign_barber_user', 'profile', p_user_id::text,
         jsonb_build_object('barber_id', p_barber_id));
end;
$$;

-- 4. Cerrar acceso directo central, sin borrar políticas ajenas.
-- RESTRICTIVE se combina con AND incluso si queda una política antigua permisiva.
do $$
declare tbl text;
begin
  foreach tbl in array array['settings','clients','bookings','products','sales',
                            'closures','reminders','audit_logs','unavailability'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists central_admin_fence_v1 on public.%I', tbl);
    execute format('create policy central_admin_fence_v1 on public.%I as restrictive
      for all to public using (public.is_admin()) with check (public.is_admin())', tbl);
  end loop;
end;
$$;
-- Las vistas de estadísticas existentes son security_invoker y quedan sujetas
-- a la misma protección. La disponibilidad pública continúa mediante su RPC.

-- Las RPC SECURITY DEFINER no dependen de RLS: endurecer sus controles internos.
-- Modificación delimitada a estas ocho funciones conocidas, preservando sus firmas.
do $$
declare sig text; definition text;
begin
  foreach sig in array array[
    'public.save_staff_booking(uuid,text,text,uuid,uuid,date,time without time zone,text,text)',
    'public.cancel_staff_booking(uuid,text)',
    'public.complete_booking_payment(uuid,text,numeric)',
    'public.get_report_summary(date,date)', 'public.get_report_daily(date,date)',
    'public.get_report_services(date,date)', 'public.get_report_barbers(date,date)',
    'public.get_report_products(date,date)'
  ] loop
    select pg_get_functiondef(to_regprocedure(sig)) into definition;
    if position('not public.is_staff()' in definition) > 0 then
      execute replace(definition, 'not public.is_staff()', 'not public.is_admin()');
    elsif position('not public.is_admin()' in definition) = 0 then
      raise exception 'Control de permisos inesperado en %. Revisión necesaria.', sig;
    end if;
  end loop;
end;
$$;

-- 5. Operaciones propias: nunca aceptan un barber_id elegido por el navegador.
create or replace function public.get_my_bookings(p_start_date date, p_end_date date)
returns table (id uuid, booking_date date, start_time time, end_time time,
  service_name text, duration_minutes integer, client_name text, phone text,
  status text, source text, cancellation_reason text, reminded boolean)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_barber uuid := public.current_barber_id();
begin
  if v_barber is null then raise exception 'Se requiere una cuenta de barbero activa' using errcode = '42501'; end if;
  if p_start_date is null or p_end_date is null or not isfinite(p_start_date)
     or not isfinite(p_end_date) or p_end_date < p_start_date
     or p_end_date - p_start_date > 365 then
    raise exception 'Selecciona un período de hasta 366 días' using errcode = '22023';
  end if;
  return query select b.id, b.booking_date, b.start_time, b.end_time,
    b.service_name, b.service_duration_minutes, c.name, c.phone,
    b.status, b.source, b.cancellation_reason, b.reminded
  from public.bookings b join public.clients c on c.id = b.client_id
  where b.barber_id = v_barber and b.booking_date between p_start_date and p_end_date
  order by b.booking_date, b.start_time;
end;
$$;

create or replace function public.get_my_booking_slots(p_booking_id uuid, p_date date)
returns table(slot_time time)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_barber uuid := public.current_barber_id();
  v_booking public.bookings%rowtype;
  v_hours public.business_hours%rowtype;
  v_timezone text; v_step integer;
begin
  if v_barber is null then raise exception 'Se requiere una cuenta de barbero activa' using errcode = '42501'; end if;
  select * into v_booking from public.bookings where id = p_booking_id and barber_id = v_barber;
  if not found then raise exception 'Cita no disponible para tu cuenta' using errcode = '42501'; end if;
  if v_booking.status not in ('reservado','confirmado') or v_booking.payment_status <> 'pendiente' then
    raise exception 'Esta cita ya no puede reprogramarse';
  end if;
  select timezone, slot_step into v_timezone, v_step from public.settings where id = 1;
  if p_date is null or not isfinite(p_date) or p_date < (now() at time zone v_timezone)::date then return; end if;
  select * into v_hours from public.business_hours where day_of_week = extract(dow from p_date)::smallint;
  if not found or not v_hours.is_open then return; end if;
  return query
  select slot.t::time
  from generate_series(p_date + v_hours.open_time,
    p_date + v_hours.close_time - make_interval(mins => v_booking.service_duration_minutes),
    make_interval(mins => v_step)) slot(t)
  where slot.t > now() at time zone v_timezone
    and (v_hours.break_start is null or slot.t::time >= v_hours.break_end
         or slot.t + make_interval(mins => v_booking.service_duration_minutes) <= p_date + v_hours.break_start)
    and not exists(select 1 from public.bookings b
      where b.id <> p_booking_id and b.barber_id = v_barber and b.booking_date = p_date
      and b.status not in ('cancelado','no_llego')
      and slot.t::time < b.end_time
      and slot.t + make_interval(mins => v_booking.service_duration_minutes) > p_date + b.start_time)
    and not exists(select 1 from public.unavailability u
      where (u.barber_id is null or u.barber_id = v_barber) and u.unavailable_date = p_date
      and slot.t::time < u.end_time
      and slot.t + make_interval(mins => v_booking.service_duration_minutes) > p_date + u.start_time)
  order by slot.t;
end;
$$;

create or replace function public.reschedule_my_booking(p_booking_id uuid, p_date date, p_time time)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_barber uuid := public.current_barber_id(); v_booking public.bookings%rowtype;
begin
  if v_barber is null then raise exception 'Se requiere una cuenta de barbero activa' using errcode = '42501'; end if;
  select * into v_booking from public.bookings where id = p_booking_id and barber_id = v_barber for update;
  if not found then raise exception 'Cita no disponible para tu cuenta' using errcode = '42501'; end if;
  if not exists(select 1 from public.get_my_booking_slots(p_booking_id, p_date) s where s.slot_time = p_time) then
    raise exception 'El horario ya no está disponible. Actualiza las horas libres.';
  end if;
  update public.bookings set booking_date = p_date, start_time = p_time where id = p_booking_id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, old_data, new_data)
  values(auth.uid(), 'barber_reschedule', 'booking', p_booking_id::text,
    jsonb_build_object('date', v_booking.booking_date, 'time', v_booking.start_time),
    jsonb_build_object('date', p_date, 'time', p_time));
end;
$$;

-- La atención conserva el flujo actual de cobro: requiere método de pago.
-- El barbero no modifica precios, descuentos, cliente, servicio ni responsable.
create or replace function public.set_my_booking_status(
  p_booking_id uuid, p_status text, p_reason text default null, p_payment_method text default null
)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_barber uuid := public.current_barber_id(); v_booking public.bookings%rowtype; v_timezone text;
begin
  if v_barber is null then raise exception 'Se requiere una cuenta de barbero activa' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('confirmado','atendido','cancelado','no_llego') then
    raise exception 'Estado no permitido' using errcode = '22023';
  end if;
  select * into v_booking from public.bookings where id = p_booking_id and barber_id = v_barber for update;
  if not found then raise exception 'Cita no disponible para tu cuenta' using errcode = '42501'; end if;
  if v_booking.status = p_status then return; end if;
  if v_booking.status not in ('reservado','confirmado') or v_booking.payment_status <> 'pendiente' then
    raise exception 'La cita está finalizada; solicita una corrección al administrador';
  end if;
  if p_status = 'cancelado' and length(trim(coalesce(p_reason,''))) < 3 then
    raise exception 'Escribe el motivo de la cancelación' using errcode = '22023';
  end if;
  select timezone into v_timezone from public.settings where id = 1;
  if p_status in ('atendido','no_llego') and v_booking.booking_date > (now() at time zone v_timezone)::date then
    raise exception 'No puedes finalizar una cita de un día futuro';
  end if;
  if p_status = 'atendido' and (p_payment_method is null or
      p_payment_method not in ('efectivo','transferencia','tarjeta','otro')) then
    raise exception 'Selecciona el método de pago recibido' using errcode = '22023';
  end if;
  update public.bookings set status = p_status,
    cancellation_reason = case when p_status = 'cancelado' then trim(p_reason) else null end,
    amount_charged = case when p_status = 'atendido' then service_price - discount else amount_charged end,
    payment_method = case when p_status = 'atendido' then p_payment_method else payment_method end,
    payment_status = case when p_status = 'atendido' then 'pagado'
                          when p_status in ('cancelado','no_llego') then 'no_aplica' else payment_status end,
    paid_at = case when p_status = 'atendido' then now() else paid_at end
  where id = p_booking_id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, new_data)
  values(auth.uid(), 'barber_booking_status', 'booking', p_booking_id::text,
    jsonb_build_object('status', p_status, 'reason', p_reason));
end;
$$;

-- Catálogo de venta SIN costo del producto ni existencias de productos inactivos.
create or replace function public.get_barber_sale_products()
returns table(id uuid, name text, sale_price numeric, stock integer)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if public.current_barber_id() is null then
    raise exception 'Se requiere una cuenta de barbero activa' using errcode = '42501';
  end if;
  return query select p.id, p.name, p.sale_price, p.stock
    from public.products p where p.active order by p.name;
end;
$$;

-- 6. Venta atómica y con reintentos seguros para la nueva interfaz.
-- Núcleo NO expuesto a anon/authenticated. Solo lo llaman los envoltorios de abajo.
create or replace function public.record_sale_core_v1(
  p_product_id uuid, p_quantity integer, p_payment_method text,
  p_barber_id uuid, p_booking_id uuid, p_request_id uuid
)
returns table(sale_id uuid, new_stock integer, sale_total numeric)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_actor uuid := auth.uid(); v_barber uuid; v_admin boolean := public.is_admin();
  v_name text; v_rate numeric; v_product public.products%rowtype;
  v_existing public.sales%rowtype; v_sale uuid; v_stock integer;
begin
  if v_actor is null then raise exception 'Inicia sesión para vender' using errcode = '42501'; end if;
  if v_admin then
    v_barber := p_barber_id;
  else
    v_barber := public.current_barber_id();
    if v_barber is null or (p_barber_id is not null and p_barber_id <> v_barber) then
      raise exception 'No puedes registrar ventas para otro barbero' using errcode = '42501';
    end if;
  end if;
  if p_quantity is null or p_quantity <= 0 or p_payment_method is null
     or p_payment_method not in ('efectivo','transferencia','tarjeta','otro') then
    raise exception 'Revisa cantidad y método de pago' using errcode = '22023';
  end if;
  if p_request_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_actor::text || ':' || p_request_id::text, 0));
    select * into v_existing from public.sales where created_by = v_actor and request_id = p_request_id;
    if found then
      if v_existing.product_id is distinct from p_product_id or v_existing.quantity <> p_quantity
         or v_existing.payment_method <> p_payment_method or v_existing.barber_id is distinct from v_barber
         or v_existing.booking_id is distinct from p_booking_id then
        raise exception 'Esta solicitud ya pertenece a otra venta' using errcode = '22023';
      end if;
      return query select v_existing.id, p.stock, v_existing.total::numeric
        from public.products p where p.id = p_product_id;
      return;
    end if;
  end if;
  if v_barber is not null then
    select br.name, cs.percentage into v_name, v_rate
    from public.barbers br left join public.barber_commission_settings cs on cs.barber_id = br.id
    where br.id = v_barber and br.active;
    if not found then raise exception 'El barbero está inactivo o no existe'; end if;
    if v_rate is null then raise exception 'El administrador debe configurar primero la comisión del barbero'; end if;
  else
    select full_name into v_name from public.admin_profiles where id = v_actor;
    v_rate := 0;
  end if;
  if p_booking_id is not null and not exists(select 1 from public.bookings b where b.id = p_booking_id
      and (v_admin or b.barber_id = v_barber)) then
    raise exception 'No puedes vincular esa cita a la venta' using errcode = '42501';
  end if;
  select * into v_product from public.products where id = p_product_id for update;
  if not found or not v_product.active then raise exception 'Producto no disponible'; end if;
  if v_product.stock < p_quantity then raise exception 'Existencias insuficientes. Disponibles: %', v_product.stock; end if;
  update public.products set stock = stock - p_quantity where id = p_product_id returning stock into v_stock;
  insert into public.sales(product_id, barber_id, booking_id, product_name, quantity, unit_price,
    payment_method, created_by, sold_by_name, commission_rate, request_id)
  values(p_product_id, v_barber, p_booking_id, v_product.name, p_quantity, v_product.sale_price,
    p_payment_method, v_actor, v_name, v_rate, p_request_id) returning id into v_sale;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, new_data)
  values(v_actor, 'product_sale', 'sale', v_sale::text,
    jsonb_build_object('barber_id', v_barber, 'quantity', p_quantity, 'commission_rate', v_rate));
  return query select v_sale, v_stock, (p_quantity * v_product.sale_price)::numeric;
end;
$$;

-- Firma anterior compatible con la PWA 1.8.0; ahora impide suplantar al vendedor.
create or replace function public.record_product_sale(
  p_product_id uuid, p_quantity integer, p_payment_method text,
  p_barber_id uuid default null, p_booking_id uuid default null
)
returns table(sale_id uuid, new_stock integer, sale_total numeric)
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  select * from public.record_sale_core_v1(p_product_id, p_quantity, p_payment_method,
    p_barber_id, p_booking_id, null);
$$;

create or replace function public.record_my_product_sale(
  p_product_id uuid, p_quantity integer, p_payment_method text, p_request_id uuid
)
returns table(sale_id uuid, new_stock integer, sale_total numeric)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if public.current_barber_id() is null then
    raise exception 'Se requiere una cuenta de barbero activa' using errcode = '42501';
  end if;
  if p_request_id is null then raise exception 'Falta el identificador de la venta' using errcode = '22023'; end if;
  return query select * from public.record_sale_core_v1(p_product_id, p_quantity,
    p_payment_method, null, null, p_request_id);
end;
$$;

create or replace function public.get_my_sales(p_start_date date, p_end_date date)
returns table(id uuid, sold_at timestamptz, product_name text, quantity integer,
  unit_price numeric, total numeric, payment_method text, sold_by_name text,
  commission_rate numeric, commission_amount numeric)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_barber uuid := public.current_barber_id(); v_timezone text;
begin
  if v_barber is null then raise exception 'Se requiere una cuenta de barbero activa' using errcode = '42501'; end if;
  if p_start_date is null or p_end_date is null or not isfinite(p_start_date)
     or not isfinite(p_end_date) or p_end_date < p_start_date or p_end_date - p_start_date > 365 then
    raise exception 'Selecciona un período de hasta 366 días' using errcode = '22023';
  end if;
  select timezone into v_timezone from public.settings where settings.id = 1;
  return query select s.id, s.sold_at, s.product_name, s.quantity, s.unit_price, s.total,
    s.payment_method, s.sold_by_name, s.commission_rate, s.commission_amount
  from public.sales s where s.barber_id = v_barber
    and s.sold_at >= p_start_date::timestamp at time zone v_timezone
    and s.sold_at < (p_end_date + 1)::timestamp at time zone v_timezone
  order by s.sold_at desc, s.id;
end;
$$;

-- 7. Serializar la validación de agenda para todas las altas/reprogramaciones.
-- La llamada está DENTRO del disparador existente; tanto web como admin y barbero
-- usan el mismo bloqueo por barbero/día antes de revisar solapamientos.
do $$
declare definition text;
begin
  select pg_get_functiondef('public.validate_booking_schedule()'::regprocedure) into definition;
  if position('hashtextextended' in definition) = 0 then
    if position('begin' in definition) = 0 then raise exception 'Disparador de agenda no reconocido'; end if;
    definition := replace(definition, 'begin', E'begin\n    perform pg_advisory_xact_lock(hashtextextended(new.barber_id::text || '':'' || new.booking_date::text, 0));');
    execute definition;
  end if;
end;
$$;

-- 8. Permisos explícitos: núcleo privado y API autenticada con guardas por rol.
revoke all on function public.record_sale_core_v1(uuid,integer,text,uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.protect_sale_snapshot_v1() from public, anon, authenticated;
revoke all on function public.current_barber_id() from public, anon, authenticated;
grant execute on function public.current_barber_id() to authenticated;
do $$
declare sig text;
begin
  foreach sig in array array[
    'public.get_my_staff_profile()', 'public.set_barber_commission(uuid,numeric)',
    'public.assign_barber_user(uuid,uuid)', 'public.get_my_bookings(date,date)',
    'public.get_my_booking_slots(uuid,date)', 'public.reschedule_my_booking(uuid,date,time without time zone)',
    'public.set_my_booking_status(uuid,text,text,text)', 'public.get_barber_sale_products()',
    'public.record_product_sale(uuid,integer,text,uuid,uuid)',
    'public.record_my_product_sale(uuid,integer,text,uuid)', 'public.get_my_sales(date,date)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', sig);
    execute format('grant execute on function %s to authenticated', sig);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
commit;
select 'roles_commissions_v1_completed' as status,
  (select count(*) from public.bookings) as bookings,
  (select count(*) from public.sales) as sales,
  (select count(*) from public.barber_commission_settings) as commissions_configured;
