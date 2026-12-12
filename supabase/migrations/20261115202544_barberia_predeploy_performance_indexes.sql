create index if not exists admin_profiles_barber_id_idx on public.admin_profiles (barber_id);
create index if not exists audit_logs_actor_id_idx on public.audit_logs (actor_id);
create index if not exists barber_commission_settings_updated_by_idx on public.barber_commission_settings (updated_by);
create index if not exists bookings_service_id_idx on public.bookings (service_id);
create index if not exists closures_closed_by_idx on public.closures (closed_by);
create index if not exists reminders_booking_id_idx on public.reminders (booking_id);
create index if not exists sales_booking_id_idx on public.sales (booking_id);
create index if not exists sales_product_id_idx on public.sales (product_id);

drop policy if exists profiles_self_read on public.admin_profiles;
create policy profiles_self_read on public.admin_profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
