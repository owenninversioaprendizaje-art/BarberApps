-- ============================================================================
-- BARBERSHOP SCHEMA MASTER V1 (RECONSTRUCCION TOTAL)
-- ADVERTENCIA: elimina las tablas y datos actuales del esquema de la barberia.
-- Ejecutar una sola vez en Supabase SQL Editor.
-- Zona horaria comercial predeterminada: America/Tegucigalpa
-- ============================================================================

begin;

create extension if not exists pgcrypto;

-- 1. LIMPIEZA CONTROLADA DEL PROTOTIPO
drop view if exists public.client_visit_summary cascade;
drop view if exists public.monthly_income_summary cascade;
drop view if exists public.public_shop_settings cascade;
drop function if exists public.get_public_shop_settings() cascade;
drop function if exists public.claim_first_owner(text) cascade;
drop function if exists public.create_public_booking(text,text,uuid,uuid,date,time,text) cascade;
drop table if exists public.audit_logs cascade;
drop table if exists public.reminders cascade;
drop table if exists public.closures cascade;
drop table if exists public.sales cascade;
drop table if exists public.products cascade;
drop table if exists public.unavailability cascade;
drop table if exists public.bookings cascade;
drop table if exists public.clients cascade;
drop table if exists public.services cascade;
drop table if exists public.admin_profiles cascade;
drop table if exists public.barbers cascade;
drop table if exists public.settings cascade;

-- 2. TABLAS PRINCIPALES
create table public.settings (
    id integer primary key default 1 check (id = 1),
    shop_name text not null default 'La Barbería',
    currency text not null default 'L',
    timezone text not null default 'America/Tegucigalpa',
    open_time time not null default '09:00',
    close_time time not null default '17:30',
    slot_step integer not null default 30 check (slot_step between 5 and 240),
    address text,
    phone text,
    whatsapp text,
    logo_url text,
    primary_color text not null default '#111827',
    accent_color text not null default '#c9a84c',
    updated_at timestamptz not null default now(),
    check (open_time < close_time)
);

create table public.barbers (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(trim(name)) >= 2),
    phone text,
    active boolean not null default true,
    color text not null default '#c9a84c',
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.admin_profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    full_name text not null,
    role text not null default 'admin' check (role in ('owner','admin','barber')),
    barber_id uuid references public.barbers(id) on delete set null,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check ((role = 'barber' and barber_id is not null) or role <> 'barber')
);

create table public.services (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    description text,
    duration_minutes integer not null default 30 check (duration_minutes between 5 and 720),
    price numeric(12,2) not null default 0 check (price >= 0),
    active boolean not null default true,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.clients (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(trim(name)) >= 2),
    phone text not null unique check (length(trim(phone)) >= 7),
    notes text,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.bookings (
    id uuid primary key default gen_random_uuid(),
    confirmation_token uuid not null unique default gen_random_uuid(),
    client_id uuid not null references public.clients(id) on delete restrict,
    barber_id uuid not null references public.barbers(id) on delete restrict,
    service_id uuid references public.services(id) on delete set null,
    booking_date date not null,
    start_time time not null,
    end_time time not null,
    status text not null default 'reservado'
        check (status in ('reservado','confirmado','atendido','cancelado','no_llego')),
    source text not null default 'web'
        check (source in ('web','admin','llamada','presencial','importado')),
    service_name text not null,
    service_duration_minutes integer not null check (service_duration_minutes > 0),
    service_price numeric(12,2) not null check (service_price >= 0),
    discount numeric(12,2) not null default 0 check (discount >= 0),
    amount_charged numeric(12,2) check (amount_charged >= 0),
    payment_method text check (payment_method in ('efectivo','transferencia','tarjeta','otro')),
    payment_status text not null default 'pendiente'
        check (payment_status in ('pendiente','pagado','parcial','reembolsado','no_aplica')),
    paid_at timestamptz,
    notes text,
    cancellation_reason text,
    reminded boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (start_time < end_time),
    check (discount <= service_price),
    check (amount_charged is null or amount_charged <= service_price)
);

create table public.unavailability (
    id uuid primary key default gen_random_uuid(),
    barber_id uuid references public.barbers(id) on delete cascade,
    unavailable_date date not null,
    start_time time not null,
    end_time time not null,
    reason text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (start_time < end_time)
);

create table public.products (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    sale_price numeric(12,2) not null default 0 check (sale_price >= 0),
    cost numeric(12,2) not null default 0 check (cost >= 0),
    stock integer not null default 0 check (stock >= 0),
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.sales (
    id uuid primary key default gen_random_uuid(),
    product_id uuid references public.products(id) on delete set null,
    barber_id uuid references public.barbers(id) on delete set null,
    booking_id uuid references public.bookings(id) on delete set null,
    product_name text not null,
    quantity integer not null default 1 check (quantity > 0),
    unit_price numeric(12,2) not null check (unit_price >= 0),
    total numeric(12,2) generated always as (quantity * unit_price) stored,
    payment_method text not null check (payment_method in ('efectivo','transferencia','tarjeta','otro')),
    sold_at timestamptz not null default now(),
    created_by uuid references auth.users(id) on delete set null
);

create table public.closures (
    id uuid primary key default gen_random_uuid(),
    closure_date date not null unique,
    services_total numeric(12,2) not null default 0,
    products_total numeric(12,2) not null default 0,
    discounts_total numeric(12,2) not null default 0,
    cash_total numeric(12,2) not null default 0,
    transfer_total numeric(12,2) not null default 0,
    card_total numeric(12,2) not null default 0,
    other_total numeric(12,2) not null default 0,
    grand_total numeric(12,2) not null default 0,
    reservations_count integer not null default 0,
    walkins_count integer not null default 0,
    notes text,
    closed_by uuid references auth.users(id) on delete set null,
    closed_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.reminders (
    id bigint generated always as identity primary key,
    booking_id uuid not null references public.bookings(id) on delete cascade,
    channel text not null default 'whatsapp' check (channel in ('whatsapp','sms','email')),
    scheduled_at timestamptz not null,
    sent_at timestamptz,
    status text not null default 'pendiente' check (status in ('pendiente','enviado','fallido','cancelado')),
    provider_reference text,
    error_message text,
    created_at timestamptz not null default now()
);

create table public.audit_logs (
    id bigint generated always as identity primary key,
    actor_id uuid references auth.users(id) on delete set null,
    action text not null,
    entity_type text not null,
    entity_id text,
    old_data jsonb,
    new_data jsonb,
    created_at timestamptz not null default now()
);

-- 3. INDICES
create index bookings_barber_schedule_idx on public.bookings(barber_id, booking_date, start_time, end_time);
create index bookings_client_idx on public.bookings(client_id, booking_date desc);
create index bookings_status_date_idx on public.bookings(status, booking_date);
create index unavailability_schedule_idx on public.unavailability(barber_id, unavailable_date, start_time, end_time);
create index sales_sold_at_idx on public.sales(sold_at);
create index reminders_pending_idx on public.reminders(status, scheduled_at);
create index audit_logs_created_at_idx on public.audit_logs(created_at desc);

-- 4. FUNCIONES Y DISPARADORES
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
    select exists (
        select 1 from public.admin_profiles
        where id = auth.uid() and active and role in ('owner','admin')
    );
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
    select exists (
        select 1 from public.admin_profiles
        where id = auth.uid() and active
    );
$$;

-- Se ejecuta una sola vez, después de crear el primer usuario en Supabase Auth.
create or replace function public.claim_first_owner(p_full_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
    if exists (select 1 from public.admin_profiles) then
        raise exception 'El propietario inicial ya fue configurado';
    end if;
    insert into public.admin_profiles(id, full_name, role)
    values (auth.uid(), trim(p_full_name), 'owner');
end;
$$;

create or replace function public.validate_booking_schedule()
returns trigger language plpgsql set search_path = public as $$
begin
    if new.status not in ('cancelado','no_llego') and exists (
        select 1 from public.bookings b
        where b.barber_id = new.barber_id
          and b.booking_date = new.booking_date
          and b.id <> new.id
          and b.status not in ('cancelado','no_llego')
          and new.start_time < b.end_time and new.end_time > b.start_time
    ) then
        raise exception 'El barbero ya tiene una cita que se superpone con este horario';
    end if;

    if new.status not in ('cancelado','no_llego') and exists (
        select 1 from public.unavailability u
        where (u.barber_id is null or u.barber_id = new.barber_id)
          and u.unavailable_date = new.booking_date
          and new.start_time < u.end_time and new.end_time > u.start_time
    ) then
        raise exception 'El horario seleccionado no está disponible';
    end if;
    return new;
end;
$$;

create or replace function public.prepare_booking_snapshot()
returns trigger language plpgsql set search_path = public as $$
declare s public.services%rowtype;
begin
    if tg_op = 'INSERT' or new.service_id is distinct from old.service_id then
        select * into s from public.services where id = new.service_id and active;
        if not found then raise exception 'El servicio seleccionado no está disponible'; end if;
        new.service_name := s.name;
        new.service_duration_minutes := s.duration_minutes;
        new.service_price := s.price;
        new.end_time := new.start_time + make_interval(mins => s.duration_minutes);
    end if;
    if new.amount_charged is null and new.status = 'atendido' then
        new.amount_charged := greatest(new.service_price - new.discount, 0);
    end if;
    return new;
end;
$$;

create trigger settings_updated_at before update on public.settings for each row execute function public.set_updated_at();
create trigger barbers_updated_at before update on public.barbers for each row execute function public.set_updated_at();
create trigger admin_profiles_updated_at before update on public.admin_profiles for each row execute function public.set_updated_at();
create trigger services_updated_at before update on public.services for each row execute function public.set_updated_at();
create trigger clients_updated_at before update on public.clients for each row execute function public.set_updated_at();
create trigger bookings_updated_at before update on public.bookings for each row execute function public.set_updated_at();
create trigger unavailability_updated_at before update on public.unavailability for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger closures_updated_at before update on public.closures for each row execute function public.set_updated_at();
create trigger bookings_10_snapshot before insert or update of service_id, start_time, status, discount on public.bookings for each row execute function public.prepare_booking_snapshot();
create trigger bookings_20_schedule before insert or update of barber_id, booking_date, start_time, end_time, status on public.bookings for each row execute function public.validate_booking_schedule();

-- La web publica usa esta funcion; no recibe importes ni datos administrativos.
create or replace function public.create_public_booking(
    p_client_name text,
    p_phone text,
    p_barber_id uuid,
    p_service_id uuid,
    p_booking_date date,
    p_start_time time,
    p_notes text default null
) returns table (booking_id uuid, confirmation_token uuid)
language plpgsql security definer set search_path = public as $$
declare
    v_client_id uuid;
    v_booking_id uuid;
    v_token uuid;
begin
    if length(trim(p_client_name)) < 2 or length(trim(p_phone)) < 7 then
        raise exception 'Nombre o teléfono inválido';
    end if;
    if p_booking_date < current_date then raise exception 'No se permiten fechas anteriores'; end if;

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

-- 5. REPORTES (solo personal autenticado mediante RLS)
create view public.client_visit_summary with (security_invoker = true) as
select
    c.id, c.name, c.phone,
    count(b.id) filter (where b.status = 'atendido')::integer as total_visits,
    count(b.id) filter (
        where b.status = 'atendido'
          and date_trunc('month', b.booking_date::timestamp) = date_trunc('month', current_date::timestamp)
    )::integer as visits_current_month,
    max(b.booking_date) filter (where b.status = 'atendido') as last_visit,
    coalesce(sum(b.amount_charged) filter (where b.status = 'atendido'), 0)::numeric(12,2) as lifetime_revenue
from public.clients c
left join public.bookings b on b.client_id = c.id
group by c.id, c.name, c.phone;

create view public.monthly_income_summary with (security_invoker = true) as
select
    date_trunc('month', booking_date::timestamp)::date as month,
    count(*)::integer as attended_services,
    coalesce(sum(service_price), 0)::numeric(12,2) as gross_services,
    coalesce(sum(discount), 0)::numeric(12,2) as discounts,
    coalesce(sum(amount_charged), 0)::numeric(12,2) as net_services
from public.bookings
where status = 'atendido'
group by 1;

-- 6. SEGURIDAD RLS
alter table public.settings enable row level security;
alter table public.barbers enable row level security;
alter table public.admin_profiles enable row level security;
alter table public.services enable row level security;
alter table public.clients enable row level security;
alter table public.bookings enable row level security;
alter table public.unavailability enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.closures enable row level security;
alter table public.reminders enable row level security;
alter table public.audit_logs enable row level security;

create policy settings_staff_all on public.settings for all to authenticated using (public.is_staff()) with check (public.is_admin());
create policy barbers_public_read on public.barbers for select to anon, authenticated using (active or public.is_staff());
create policy barbers_admin_write on public.barbers for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy services_public_read on public.services for select to anon, authenticated using (active or public.is_staff());
create policy services_admin_write on public.services for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy profiles_self_read on public.admin_profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_admin_write on public.admin_profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy clients_staff_all on public.clients for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy bookings_staff_all on public.bookings for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy unavailability_public_read on public.unavailability for select to anon, authenticated using (true);
create policy unavailability_staff_write on public.unavailability for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy products_staff_all on public.products for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy sales_staff_all on public.sales for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy closures_staff_all on public.closures for all to authenticated using (public.is_staff()) with check (public.is_admin());
create policy reminders_staff_all on public.reminders for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());

revoke all on function public.create_public_booking(text,text,uuid,uuid,date,time,text) from public;
grant execute on function public.create_public_booking(text,text,uuid,uuid,date,time,text) to anon, authenticated;
revoke all on function public.claim_first_owner(text) from public;
grant execute on function public.claim_first_owner(text) to authenticated;

-- 7. DATOS DEMOSTRATIVOS LIMPIOS
insert into public.settings(id, shop_name, currency, timezone, open_time, close_time, slot_step)
values (1, 'La BARberia', 'L', 'America/Tegucigalpa', '09:00', '17:30', 30);

insert into public.barbers(name, color, sort_order)
values ('Barbero principal', '#c9a84c', 1);

insert into public.services(name, description, duration_minutes, price, sort_order) values
('Corte clásico', 'Corte de cabello tradicional', 30, 150, 1),
('Corte y barba', 'Corte de cabello y arreglo de barba', 60, 250, 2),
('Barba', 'Perfilado y arreglo de barba', 30, 100, 3),
('Corte infantil', 'Corte para niños', 30, 120, 4);

insert into public.products(name, sale_price, cost, stock) values
('Cera para cabello', 180, 100, 10),
('Aceite para barba', 220, 130, 10),
('Gel para cabello', 120, 70, 10),
('Shampoo', 200, 120, 10);

commit;

-- 8. VERIFICACION
select
    'schema_master_v1_completed' as status,
    (select count(*) from public.barbers) as barbers,
    (select count(*) from public.services) as services,
    (select count(*) from public.products) as products,
    (select count(*) from public.clients) as clients,
    (select count(*) from public.bookings) as bookings;
