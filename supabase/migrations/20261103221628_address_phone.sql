alter table public.addresses add column phone_number text not null
 constraint address_phone_valid check (phone_number ~ '^\+?[0-9]{7,15}$');
grant insert(phone_number), update(phone_number) on public.addresses to authenticated;
create or replace function private.owner_booking_customers(p_shop_id uuid,p_rental_ids uuid[] default null::uuid[])
returns table(rental_id uuid,first_name text,last_name text,phone_number text)
language sql stable security definer set search_path=''
as $$
 select r.rental_id,p.first_name,p.last_name,coalesce(a.phone_number,p.phone_number)
 from public.rentals r join public.shops s using(shop_id)
 join public.profiles p on p.id=r.customer_id
 left join public.addresses a on a.user_id=r.customer_id
 where r.shop_id=p_shop_id and s.owner_id=(select auth.uid())
 and (select private.current_app_role())='shop_owner'
 and (p_rental_ids is null or r.rental_id=any(p_rental_ids))
$$;
