-- Recheck physical availability at handover, under variant locks.
create or replace function private.confirm_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rentals; before_condition text;
begin
 r:=private.lock_owner_rental(p_rental_id);
 perform private.verify_pickup_qr(p_shop_id,p_rental_id,p_token);
 -- Existing future reservations may meet an overdue rental at handover. Check
 -- physical garments out now, while holding the same stock lock as returns.
 if exists(select 1 from public.rental_items line join public.item_variants v using(variant_id)
  join public.items i on i.item_id=v.item_id where line.rental_id=p_rental_id
  and (v.status<>'available' or i.status<>'available' or line.quantity+coalesce((
    select sum(used.quantity) from public.rental_items used join public.rentals other using(rental_id)
    where used.variant_id=line.variant_id and other.rental_status in ('rented','picked_up')
    and other.rental_id<>p_rental_id),0)>v.quantity)) then
  raise exception 'Garments are unavailable or still rented out. Record the previous return before pickup.' using errcode='22023';
 end if;
 select string_agg(i.item_name||' ('||v.size||', '||v.color||'): '||i.condition::text,'; ' order by ri.rental_item_id)
 into before_condition from public.rental_items ri join public.items i using(item_id)
 join public.item_variants v on v.variant_id=ri.variant_id where ri.rental_id=p_rental_id;
 update public.rental_qr_codes set status='used',used_at=clock_timestamp()
 where rental_id=p_rental_id and token=p_token and status='active';
 if not found then raise exception 'QR already used' using errcode='22023'; end if;
 update public.rentals set rental_status='rented',picked_up_at=clock_timestamp(),pickup_condition=before_condition where rental_id=p_rental_id;
end $$;
