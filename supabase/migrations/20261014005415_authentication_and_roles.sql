-- Authorization is read from protected database fields, never user metadata.
create function private.current_app_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role::text from public.profiles p
  where p.id = (select auth.uid()) and p.account_status = 'active'
$$;
revoke all on function private.current_app_role() from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.current_app_role() to anon, authenticated;

-- Trusted Auth trigger: it accepts display data only. No client-selected role/status.
create function private.create_auth_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  requested_username text := lower(btrim(new.raw_user_meta_data ->> 'username'));
begin
  if requested_username is null or requested_username !~ '^[a-z0-9_]{3,40}$' then
    requested_username := 'user_' || replace(new.id::text, '-', '');
  end if;
  begin
    insert into public.profiles(id, first_name, last_name, username, role, account_status)
    values(new.id,
      coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'first_name'),100),''),'Fitora'),
      coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'last_name'),100),''),'Customer'),
      requested_username, 'customer', 'active');
  exception when unique_violation then
    insert into public.profiles(id, first_name, last_name, username, role, account_status)
    values(new.id,
      coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'first_name'),100),''),'Fitora'),
      coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'last_name'),100),''),'Customer'),
      'user_' || replace(new.id::text, '-', ''), 'customer', 'active');
  end;
  return new;
end;
$$;
revoke all on function private.create_auth_profile() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.create_auth_profile();
-- Preserve existing, explicitly authorized owner assignments.
insert into public.profiles(id,first_name,last_name,username,role,account_status)
select id,'Fitora','Customer','user_' || replace(id::text,'-',''),'customer','active'
from auth.users u where not exists(select 1 from public.profiles p where p.id=u.id);

grant update(first_name,last_name,username,phone_number,profile_image_path)
on public.profiles to authenticated;
create policy profiles_self_update on public.profiles for update to authenticated
using(id = (select auth.uid()) and (select private.current_app_role()) is not null)
with check(id = (select auth.uid()) and (select private.current_app_role()) is not null);

drop policy shops_visible on public.shops;
create policy shops_visible on public.shops for select to anon, authenticated
using(shop_status='active' or
  (owner_id=(select auth.uid()) and (select private.current_app_role())='shop_owner'));
drop policy items_visible on public.items;
create policy items_visible on public.items for select to anon, authenticated
using(exists(select 1 from public.shops s where s.shop_id=items.shop_id and
  ((s.shop_status='active' and items.status='available') or
   (s.owner_id=(select auth.uid()) and (select private.current_app_role())='shop_owner'))));
drop policy variants_visible on public.item_variants;
create policy variants_visible on public.item_variants for select to anon, authenticated
using(exists(select 1 from public.items i join public.shops s on s.shop_id=i.shop_id
  where i.item_id=item_variants.item_id and
  (item_variants.status='available' or
   (s.owner_id=(select auth.uid()) and (select private.current_app_role())='shop_owner'))));

-- Column grants also prevent ownership/identity changes, even on authorized rows.
grant insert(shop_id,owner_id,shop_name,description,phone_number,email,address,latitude,longitude,
  logo_path,cover_image_path,opening_time,closing_time,shop_status) on public.shops to authenticated;
grant update(shop_name,description,phone_number,email,address,latitude,longitude,
  logo_path,cover_image_path,opening_time,closing_time,shop_status) on public.shops to authenticated;
grant delete on public.shops to authenticated;
create policy shops_owner_insert on public.shops for insert to authenticated
with check(owner_id=(select auth.uid()) and (select private.current_app_role())='shop_owner'
  and shop_status in ('draft','active','closed'));
create policy shops_owner_update on public.shops for update to authenticated
using(owner_id=(select auth.uid()) and (select private.current_app_role())='shop_owner' and shop_status<>'suspended')
with check(owner_id=(select auth.uid()) and (select private.current_app_role())='shop_owner' and shop_status in ('draft','active','closed'));
create policy shops_owner_delete on public.shops for delete to authenticated
using(owner_id=(select auth.uid()) and (select private.current_app_role())='shop_owner' and shop_status<>'suspended');

-- A policy helper has no arbitrary user parameter and always checks the caller.
create function private.owns_manageable_shop(target_shop uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null
    and (select private.current_app_role())='shop_owner'
    and exists(select 1 from public.shops where shop_id=target_shop
      and owner_id=(select auth.uid()) and shop_status<>'suspended')
$$;
revoke all on function private.owns_manageable_shop(uuid) from public;
grant execute on function private.owns_manageable_shop(uuid) to authenticated;
grant insert(item_id,shop_id,category_id,item_name,description,rental_price,security_deposit,condition,status),
 update(category_id,item_name,description,rental_price,security_deposit,condition,status),delete on public.items to authenticated;
create policy items_owner_insert on public.items for insert to authenticated
with check(private.owns_manageable_shop(shop_id));
create policy items_owner_update on public.items for update to authenticated
using(private.owns_manageable_shop(shop_id)) with check(private.owns_manageable_shop(shop_id));
create policy items_owner_delete on public.items for delete to authenticated using(private.owns_manageable_shop(shop_id));

grant insert(variant_id,item_id,size,color,quantity,status),update(size,color,quantity,status),delete on public.item_variants to authenticated;
grant insert(image_id,item_id,storage_path,is_primary,display_order),update(storage_path,is_primary,display_order),delete on public.item_images to authenticated;
do $$
declare t text; predicate text;
begin
  foreach t in array array['item_variants','item_images'] loop
    predicate := format('exists(select 1 from public.items i where i.item_id=%I.item_id and private.owns_manageable_shop(i.shop_id))',t);
    execute format('create policy owner_insert on public.%I for insert to authenticated with check(%s)',t,predicate);
    execute format('create policy owner_update on public.%I for update to authenticated using(%s) with check(%s)',t,predicate,predicate);
    execute format('create policy owner_delete on public.%I for delete to authenticated using(%s)',t,predicate);
  end loop;
end $$;
drop policy rentals_participant_read on public.rentals;
create policy rentals_participant_read on public.rentals for select to authenticated
using((select private.current_app_role()) is not null and
 (customer_id=(select auth.uid()) or
  ((select private.current_app_role())='shop_owner' and exists(select 1 from public.shops s
    where s.shop_id=rentals.shop_id and s.owner_id=(select auth.uid())))));

-- Atomic single-variant pickup reservation. Prices/status/customer are server-owned.
-- Serialize bookings for each variant to prevent overlapping stock oversubscription.
create function private.create_pickup_rental(p_variant_id uuid,p_start_date date,p_return_date date,p_quantity integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v public.item_variants; i public.items; s public.shops;
  new_rental uuid; reserved bigint; days integer; caller uuid := auth.uid();
begin
  if caller is null or private.current_app_role() is distinct from 'customer' then
    raise exception 'An active customer account is required' using errcode='42501';
  end if;
  if p_quantity is null or p_quantity<1 or p_quantity>100 or p_start_date is null or p_return_date is null
    or p_start_date<(current_timestamp at time zone 'Asia/Manila')::date
    or p_return_date<=p_start_date or p_return_date-p_start_date>90 then
    raise exception 'Invalid rental dates or quantity' using errcode='22023';
  end if;
  select * into v from public.item_variants where variant_id=p_variant_id for update;
  if not found or v.status<>'available' then raise exception 'Variant unavailable' using errcode='22023'; end if;
  select * into i from public.items where item_id=v.item_id for share;
  select * into s from public.shops where shop_id=i.shop_id for share;
  if i.status<>'available' or s.shop_status<>'active' then
    raise exception 'Item unavailable' using errcode='22023';
  end if;
  select coalesce(sum(ri.quantity),0) into reserved from public.rental_items ri
    join public.rentals r on r.rental_id=ri.rental_id
    where ri.variant_id=p_variant_id and r.rental_status in ('pending','confirmed','picked_up')
    and r.rental_start_date<p_return_date and r.return_date>p_start_date;
  if reserved+p_quantity>v.quantity then raise exception 'Insufficient available stock' using errcode='22023'; end if;
  days:=p_return_date-p_start_date;
  insert into public.rentals(customer_id,shop_id,rental_start_date,return_date,subtotal,deposit_amount,fulfillment_method)
  values(caller,i.shop_id,p_start_date,p_return_date,i.rental_price*p_quantity*days,i.security_deposit*p_quantity,'pickup')
  returning rental_id into new_rental;
  insert into public.rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
  values(new_rental,i.item_id,v.variant_id,p_quantity,i.rental_price,days);
  return new_rental;
end $$;
revoke all on function private.create_pickup_rental(uuid,date,date,integer) from public;
grant execute on function private.create_pickup_rental(uuid,date,date,integer) to authenticated;
create function public.create_pickup_rental(p_variant_id uuid,p_start_date date,p_return_date date,p_quantity integer default 1)
returns uuid language sql security invoker set search_path='' as $$
  select private.create_pickup_rental(p_variant_id,p_start_date,p_return_date,p_quantity)
$$;
revoke all on function public.create_pickup_rental(uuid,date,date,integer) from public,anon;
grant execute on function public.create_pickup_rental(uuid,date,date,integer) to authenticated;
comment on function public.create_pickup_rental(uuid,date,date,integer) is
  'Active customer pickup-only booking. Exclusive return date, maximum 90 days. Server-calculated price/deposit; no service or delivery fee. Pending/unpaid. Lifecycle/payment transitions are not client writable.';
