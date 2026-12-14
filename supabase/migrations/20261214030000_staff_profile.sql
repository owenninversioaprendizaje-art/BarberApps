begin;
alter table public.admin_profiles add column if not exists avatar_url text;
create function public.get_staff_preferences() returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
select jsonb_build_object('name',full_name,'avatar',avatar_url) from admin_profiles where id=auth.uid() and active
$$;
create function public.save_staff_preferences(p_name text,p_avatar text) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
if length(trim(p_name)) not between 2 and 100 or (p_avatar is not null and (length(p_avatar)>2048 or p_avatar !~ '^https://')) then raise exception 'Nombre o imagen inválidos';end if;
update admin_profiles set full_name=trim(p_name),avatar_url=nullif(p_avatar,'') where id=auth.uid() and active;
if not found then raise exception 'Inicia sesión';end if;
end$$;
revoke all on function public.get_staff_preferences(),public.save_staff_preferences(text,text) from public,anon;
grant execute on function public.get_staff_preferences(),public.save_staff_preferences(text,text) to authenticated;
commit;
