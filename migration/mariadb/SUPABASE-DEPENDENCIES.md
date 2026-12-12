# Supabase dependencies to replace

Status: **VERIFIED** against the live project and the published source.

## Inventory

- PostgreSQL public tables: **14**
- Views: **2**
- Functions/RPC and trigger functions: **33**
- Database triggers: **15**
- RLS policies: **30**
- Indexes: **36**
- Storage bucket used by the app: `barberia-branding`
- Authentication: Supabase Auth with roles `owner`, `admin`, and `barber`.

## RPC/backend operations that require equivalents

- `assign_barber_user(p_user_id uuid, p_barber_id uuid)` → void — privileged
- `cancel_staff_booking(p_booking_id uuid, p_reason text)` → void — privileged
- `claim_first_owner(p_full_name text)` → void — privileged
- `close_business_day(p_closure_date date, p_notes text)` → closures — privileged
- `complete_booking_payment(p_booking_id uuid, p_payment_method text, p_discount numeric)` → TABLE(booking_id uuid, amount_charged numeric, payment_status text) — privileged
- `create_public_booking(p_client_name text, p_phone text, p_barber_id uuid, p_service_id uuid, p_booking_date date, p_start_time time without time zone, p_notes text)` → TABLE(booking_id uuid, confirmation_token uuid) — privileged
- `current_barber_id()` → uuid — privileged
- `get_available_slots(p_barber_id uuid, p_service_id uuid, p_booking_date date)` → TABLE(slot_time time without time zone) — privileged
- `get_barber_sale_products()` → TABLE(id uuid, name text, sale_price numeric, stock integer) — privileged
- `get_my_booking_slots(p_booking_id uuid, p_date date)` → TABLE(slot_time time without time zone) — privileged
- `get_my_bookings(p_start_date date, p_end_date date)` → TABLE(id uuid, booking_date date, start_time time without time zone, end_time time without time zone, service_name text, duration_minutes integer, client_name text, phone text, status text, source text, cancellation_reason text, reminded boolean) — privileged
- `get_my_sales(p_start_date date, p_end_date date)` → TABLE(id uuid, sold_at timestamp with time zone, product_name text, quantity integer, unit_price numeric, total numeric, payment_method text, sold_by_name text, commission_rate numeric, commission_amount numeric) — privileged
- `get_my_staff_profile()` → TABLE(user_id uuid, full_name text, role text, barber_id uuid, barber_name text, commission_percentage numeric) — privileged
- `get_public_shop_settings()` → TABLE(shop_name text, address text, phone text, whatsapp text, logo_url text, cover_url text, primary_color text, accent_color text, grace_minutes integer, booking_notice text) — privileged
- `get_report_barbers(p_start_date date, p_end_date date)` → TABLE(barber_id uuid, barber_name text, services_count integer, revenue numeric) — privileged
- `get_report_daily(p_start_date date, p_end_date date)` → TABLE(report_date date, services_total numeric, products_total numeric, discounts_total numeric, grand_total numeric, customers_count integer) — privileged
- `get_report_products(p_start_date date, p_end_date date)` → TABLE(product_name text, units_sold integer, revenue numeric) — privileged
- `get_report_services(p_start_date date, p_end_date date)` → TABLE(service_name text, services_count integer, revenue numeric, average_ticket numeric) — privileged
- `get_report_summary(p_start_date date, p_end_date date)` → TABLE(start_date date, end_date date, attended_services_count integer, unique_clients integer, reservations_count integer, walkins_count integer, services_gross numeric, discounts_total numeric, services_net numeric, products_total numeric, grand_total numeric, cash_total numeric, transfer_total numeric, card_total numeric, other_total numeric) — privileged
- `is_admin()` → boolean — privileged
- `is_staff()` → boolean — privileged
- `prepare_booking_snapshot()` → trigger
- `protect_sale_snapshot_v1()` → trigger
- `record_admin_product_sale(p_product_id uuid, p_quantity integer, p_payment_method text, p_request_id uuid)` → TABLE(sale_id uuid, new_stock integer, sale_total numeric) — privileged
- `record_my_product_sale(p_product_id uuid, p_quantity integer, p_payment_method text, p_request_id uuid)` → TABLE(sale_id uuid, new_stock integer, sale_total numeric) — privileged
- `record_product_sale(p_product_id uuid, p_quantity integer, p_payment_method text, p_barber_id uuid, p_booking_id uuid)` → TABLE(sale_id uuid, new_stock integer, sale_total numeric) — privileged
- `record_sale_core_v1(p_product_id uuid, p_quantity integer, p_payment_method text, p_barber_id uuid, p_booking_id uuid, p_request_id uuid)` → TABLE(sale_id uuid, new_stock integer, sale_total numeric) — privileged
- `reschedule_my_booking(p_booking_id uuid, p_date date, p_time time without time zone)` → void — privileged
- `save_staff_booking(p_booking_id uuid, p_client_name text, p_phone text, p_barber_id uuid, p_service_id uuid, p_booking_date date, p_start_time time without time zone, p_source text, p_notes text)` → TABLE(booking_id uuid) — privileged
- `set_barber_commission(p_barber_id uuid, p_percentage numeric)` → void — privileged
- `set_my_booking_status(p_booking_id uuid, p_status text, p_reason text, p_payment_method text)` → void — privileged
- `set_updated_at()` → trigger
- `validate_booking_schedule()` → trigger

## Required backend replacements

1. Authentication, password hashing, session lifecycle and account recovery.
2. Role authorization for owner, administrator and barber.
3. Public catalog and booking endpoints.
4. Transactional booking validation and schedule collision prevention.
5. Inventory decrement and idempotent product-sale registration.
6. Payment completion, daily closures and reports.
7. File upload and public delivery for logo and cover images.
8. Row-level security behavior currently enforced by PostgreSQL.
9. Audit logging and strict protection of private tables.
10. UUID generation and request-id idempotency.

## Not directly portable to MariaDB

- Supabase Auth and `auth.uid()`.
- PostgreSQL Row Level Security.
- PostgREST endpoints and Supabase RPC.
- PL/pgSQL functions.
- `security definer` behavior.
- PostgreSQL `jsonb`, filtered aggregates and partial indexes.
- Supabase Storage policies.

The MariaDB schema preserves table structure, relationships, checks and conventional
indexes where compatible. The receiving backend must implement the missing security
and transactional behavior before the migration can be considered production-ready.

