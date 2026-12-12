-- Keep anonymous catalog policies independent from staff helper functions.
drop policy if exists services_public_read on public.services;
create policy services_anon_read on public.services
  for select to anon using (active);
create policy services_staff_read on public.services
  for select to authenticated using (active or public.is_staff());

drop policy if exists barbers_public_read on public.barbers;
create policy barbers_anon_read on public.barbers
  for select to anon using (active);
create policy barbers_staff_read on public.barbers
  for select to authenticated using (active or public.is_staff());
