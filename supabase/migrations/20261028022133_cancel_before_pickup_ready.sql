-- Calendar dates do not restrict cancellation. Recheck state under the same
-- variant/rental lock order as owner transitions, so readiness wins atomically.
CREATE OR REPLACE FUNCTION private.customer_cancel_rental(p_rental_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.rentals; v record;
begin
 select * into r from public.rentals where rental_id=p_rental_id;
 if not found or r.customer_id is distinct from auth.uid() or not coalesce(private.current_app_role() in ('customer','shop_owner'), false) then
  raise exception 'Rental access denied' using errcode='42501'; end if;
 for v in select distinct variant_id from public.rental_items where rental_id=p_rental_id order by variant_id loop
  update public.item_variants set updated_at=clock_timestamp() where variant_id=v.variant_id;
 end loop;
 select * into r from public.rentals where rental_id=p_rental_id for update;
 if r.rental_status='cancelled' then return; end if;
 if r.rental_status not in ('pending','confirmed') then
  raise exception 'This rental can no longer be cancelled because it is ready for pickup or has already progressed. Contact the shop for help.' using errcode='22023'; end if;
 if r.payment_status='paid' then
  if not exists(select 1 from public.payments where rental_id=p_rental_id and is_simulated and payment_status='paid') then
   raise exception 'This payment requires a refund review' using errcode='22023'; end if;
  update public.payments set payment_status='refunded',paid_at=null where rental_id=p_rental_id;
  update public.rentals set payment_status='refunded' where rental_id=p_rental_id;
 elsif r.payment_status not in ('unpaid','failed','refunded') then raise exception 'Payment requires review before cancellation' using errcode='22023';
 end if;
 update public.rentals set rental_status='cancelled' where rental_id=p_rental_id;
end $function$;


