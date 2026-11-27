-- Extend the booking-scoped contact lookup; direct address-table RLS stays private.
drop function public.owner_booking_customers(uuid,uuid[]);
drop function private.owner_booking_customers(uuid,uuid[]);
create function private.owner_booking_customers(p_shop_id uuid,p_rental_ids uuid[] default null)
returns table(rental_id uuid,first_name text,last_name text,phone_number text,saved_address text)
language sql stable security definer set search_path=''
as $$
 select r.rental_id,p.first_name,p.last_name,coalesce(a.phone_number,p.phone_number),
 case when a.user_id is not null then concat_ws(', ',a.street_address,a.barangay,a.city,a.province,a.region) end
 from public.rentals r join public.shops s using(shop_id)
 join public.profiles p on p.id=r.customer_id
 left join public.addresses a on a.user_id=r.customer_id
 where r.shop_id=p_shop_id and s.owner_id=(select auth.uid())
 and (select private.current_app_role())='shop_owner'
 and (p_rental_ids is null or r.rental_id=any(p_rental_ids))
$$;
revoke all on function private.owner_booking_customers(uuid,uuid[]) from public,anon;
grant execute on function private.owner_booking_customers(uuid,uuid[]) to authenticated;
create function public.owner_booking_customers(p_shop_id uuid,p_rental_ids uuid[] default null)
returns table(rental_id uuid,first_name text,last_name text,phone_number text,saved_address text)
language sql security invoker set search_path=''
as $$select * from private.owner_booking_customers(p_shop_id,p_rental_ids)$$;
revoke all on function public.owner_booking_customers(uuid,uuid[]) from public,anon;
grant execute on function public.owner_booking_customers(uuid,uuid[]) to authenticated;
