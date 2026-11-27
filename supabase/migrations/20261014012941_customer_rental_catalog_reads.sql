-- Preserve the catalog relations needed to display a customer's own rental history.
-- This helper avoids recursive shops -> rentals -> shops policy evaluation.
create function private.customer_rental_catalog_ids(entity text) returns setof uuid
language sql stable security definer set search_path='' as $$
  select r.shop_id from public.rentals r
  where entity='shop' and (select auth.uid()) is not null
    and (select private.current_app_role()) is not null and r.customer_id=(select auth.uid())
  union
  select ri.item_id from public.rental_items ri join public.rentals r on r.rental_id=ri.rental_id
  where entity='item' and (select auth.uid()) is not null
    and (select private.current_app_role()) is not null and r.customer_id=(select auth.uid())
  union
  select ri.variant_id from public.rental_items ri join public.rentals r on r.rental_id=ri.rental_id
  where entity='variant' and (select auth.uid()) is not null
    and (select private.current_app_role()) is not null and r.customer_id=(select auth.uid())
$$;
revoke all on function private.customer_rental_catalog_ids(text) from public,anon;
grant execute on function private.customer_rental_catalog_ids(text) to authenticated;
create policy shops_customer_history on public.shops for select to authenticated
using(shop_id in (select private.customer_rental_catalog_ids('shop')));
create policy items_customer_history on public.items for select to authenticated
using(item_id in (select private.customer_rental_catalog_ids('item')));
create policy variants_customer_history on public.item_variants for select to authenticated
using(variant_id in (select private.customer_rental_catalog_ids('variant')));
-- Existing item_images SELECT policy follows readable items, including these historical items.
-- No new write grants. Browsing queries must still explicitly filter active shops/available items.
