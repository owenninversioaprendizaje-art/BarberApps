-- Pre-deployment least-privilege pass for the public API surface.
-- Public booking intentionally keeps only the three RPCs required by the client.

revoke all on all tables in schema public from anon;
grant select (id, name, description, duration_minutes, price, active, sort_order)
  on table public.services to anon;
grant select (id, name, color, active, sort_order)
  on table public.barbers to anon;

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.create_public_booking(text, text, uuid, uuid, date, time without time zone, text) to anon, authenticated;
grant execute on function public.get_available_slots(uuid, uuid, date) to anon, authenticated;
grant execute on function public.get_public_shop_settings() to anon, authenticated;

grant execute on function public.assign_barber_user(uuid, uuid) to authenticated;
grant execute on function public.cancel_staff_booking(uuid, text) to authenticated;
grant execute on function public.claim_first_owner(text) to authenticated;
grant execute on function public.close_business_day(date, text) to authenticated;
grant execute on function public.complete_booking_payment(uuid, text, numeric) to authenticated;
grant execute on function public.current_barber_id() to authenticated;
grant execute on function public.get_barber_sale_products() to authenticated;
grant execute on function public.get_my_booking_slots(uuid, date) to authenticated;
grant execute on function public.get_my_bookings(date, date) to authenticated;
grant execute on function public.get_my_sales(date, date) to authenticated;
grant execute on function public.get_my_staff_profile() to authenticated;
grant execute on function public.get_report_barbers(date, date) to authenticated;
grant execute on function public.get_report_daily(date, date) to authenticated;
grant execute on function public.get_report_products(date, date) to authenticated;
grant execute on function public.get_report_services(date, date) to authenticated;
grant execute on function public.get_report_summary(date, date) to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.record_admin_product_sale(uuid, integer, text, uuid) to authenticated;
grant execute on function public.record_my_product_sale(uuid, integer, text, uuid) to authenticated;
grant execute on function public.reschedule_my_booking(uuid, date, time without time zone) to authenticated;
grant execute on function public.save_staff_booking(uuid, text, text, uuid, uuid, date, time without time zone, text, text) to authenticated;
grant execute on function public.set_barber_commission(uuid, numeric) to authenticated;
grant execute on function public.set_my_booking_status(uuid, text, text, text) to authenticated;

-- The legacy sale entry point accepted a caller-selected barber and is replaced by
-- role-scoped record_admin_product_sale / record_my_product_sale.
revoke execute on function public.record_product_sale(uuid, integer, text, uuid, uuid)
  from public, anon, authenticated;

-- Pin name resolution for every function currently exposed from public.
do $hardening$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as identity
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('alter function %s set search_path = public, pg_temp', fn.identity);
  end loop;
end
$hardening$;

alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon;
