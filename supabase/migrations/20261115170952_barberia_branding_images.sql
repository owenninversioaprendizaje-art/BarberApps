-- Barbería PWA · identidad visual administrable
alter table public.settings
  add column if not exists cover_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'barberia-branding',
  'barberia-branding',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists barberia_branding_admin_select on storage.objects;
create policy barberia_branding_admin_select
on storage.objects for select to authenticated
using (bucket_id = 'barberia-branding' and public.is_admin());

drop policy if exists barberia_branding_admin_insert on storage.objects;
create policy barberia_branding_admin_insert
on storage.objects for insert to authenticated
with check (bucket_id = 'barberia-branding' and public.is_admin());

drop policy if exists barberia_branding_admin_update on storage.objects;
create policy barberia_branding_admin_update
on storage.objects for update to authenticated
using (bucket_id = 'barberia-branding' and public.is_admin())
with check (bucket_id = 'barberia-branding' and public.is_admin());

drop function if exists public.get_public_shop_settings();

create function public.get_public_shop_settings()
returns table (
    shop_name text,
    address text,
    phone text,
    whatsapp text,
    logo_url text,
    cover_url text,
    primary_color text,
    accent_color text,
    grace_minutes integer,
    booking_notice text
)
language sql
stable
security definer
set search_path = public
as $$
    select
        s.shop_name,
        s.address,
        s.phone,
        s.whatsapp,
        s.logo_url,
        s.cover_url,
        s.primary_color,
        s.accent_color,
        s.grace_minutes,
        s.booking_notice
    from public.settings s
    where s.id = 1;
$$;

revoke all on function public.get_public_shop_settings() from public;
grant execute on function public.get_public_shop_settings() to anon, authenticated;
