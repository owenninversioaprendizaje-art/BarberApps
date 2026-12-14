create function public.push_subscription_status(p_subscription jsonb,p_booking_token uuid default null)
returns boolean language sql stable security definer set search_path=pg_catalog,barber_push as $$
select exists(select from devices where subscription=p_subscription and (
  (p_booking_token is null and staff=auth.uid() and exists(select from public.admin_profiles where id=auth.uid() and active))
  or booking in(select id from public.bookings where confirmation_token=p_booking_token)
))
$$;
revoke all on function public.push_subscription_status(jsonb,uuid) from public;
grant execute on function public.push_subscription_status(jsonb,uuid) to anon,authenticated;
