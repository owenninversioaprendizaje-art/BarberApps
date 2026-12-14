begin;
create function public.link_new_barber_account(p_actor uuid, p_user uuid, p_barber uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare barber_name text;
begin
  if not exists(select 1 from public.admin_profiles where id=p_actor and active and role in ('owner','admin')) then
    raise exception 'Se requiere acceso administrativo' using errcode = '42501';
  end if;
  select name into barber_name from public.barbers where id=p_barber and active for update;
  if not found then
    raise exception 'El barbero no está activo' using errcode = '22023';
  end if;
  if exists(select 1 from public.admin_profiles where barber_id=p_barber and role='barber' and active) then
    raise exception 'El barbero ya tiene una cuenta activa' using errcode = '23505';
  end if;

  insert into public.admin_profiles(id, full_name, role, barber_id, active)
  values(p_user, barber_name, 'barber', p_barber, true);
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, new_data)
  values(p_actor, 'create_barber_account', 'profile', p_user::text, jsonb_build_object('barber_id', p_barber));
end;
$$;
revoke all on function public.link_new_barber_account(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.link_new_barber_account(uuid,uuid,uuid) to service_role;
commit;
