-- Preserve rental history and use the same variant-first locks as checkout.
create or replace function public.owner_remove_item(p_shop_id uuid, p_item_id uuid)
returns text language plpgsql security invoker set search_path='' as $$
begin
 if not private.owns_manageable_shop(p_shop_id) then
  raise exception 'Shop access denied' using errcode='42501';
 end if;
 if not exists(select 1 from public.items where item_id=p_item_id and shop_id=p_shop_id) then
  raise exception 'Item not found in your shop' using errcode='42501';
 end if;
 perform 1 from public.item_variants where item_id=p_item_id order by variant_id for update;
 perform 1 from public.items where item_id=p_item_id and shop_id=p_shop_id for update;
 if not found then raise exception 'Item no longer exists. Refresh inventory.' using errcode='22023'; end if;
 if exists(select 1 from public.rental_items ri join public.rentals r using(rental_id)
  where ri.item_id=p_item_id and r.rental_status not in ('completed','cancelled','rejected')) then
  raise exception 'This item has unfinished bookings. Complete or resolve them before removing it.' using errcode='22023';
 end if;
 if exists(select 1 from public.rental_items where item_id=p_item_id) then
  update public.item_variants set status='archived' where item_id=p_item_id;
  update public.items set status='archived' where item_id=p_item_id and shop_id=p_shop_id;
  return 'archived';
 end if;
 delete from public.item_variants where item_id=p_item_id;
 delete from public.items where item_id=p_item_id and shop_id=p_shop_id;
 return 'deleted';
end $$;
revoke all on function public.owner_remove_item(uuid,uuid) from public,anon;
grant execute on function public.owner_remove_item(uuid,uuid) to authenticated;

