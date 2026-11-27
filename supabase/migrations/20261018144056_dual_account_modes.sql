-- Approved shop_owner is an additional capability: customer access is retained.
-- Switching views never changes roles, grants, or the authenticated user.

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
 if r.rental_status not in ('pending','confirmed') or r.rental_start_date<=(clock_timestamp() at time zone 'Asia/Manila')::date then
  raise exception 'Cancellation is allowed before the start date while pending or confirmed. Contact the shop otherwise.' using errcode='22023'; end if;
 if r.payment_status='paid' then
  if not exists(select 1 from public.payments where rental_id=p_rental_id and is_simulated and payment_status='paid') then
   raise exception 'This payment requires a refund review' using errcode='22023'; end if;
  update public.payments set payment_status='refunded',paid_at=null where rental_id=p_rental_id;
  update public.rentals set payment_status='refunded' where rental_id=p_rental_id;
 elsif r.payment_status not in ('unpaid','failed','refunded') then raise exception 'Payment requires review before cancellation' using errcode='22023';
 end if;
 update public.rentals set rental_status='cancelled' where rental_id=p_rental_id;
end $function$;


CREATE OR REPLACE FUNCTION private.customer_pickup_qr(p_rental_id uuid)
 RETURNS TABLE(token text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.rentals; q public.rental_qr_codes;
begin
 select * into r from public.rentals where rental_id=p_rental_id for update;
 if not found or r.customer_id is distinct from auth.uid() or not coalesce(private.current_app_role() in ('customer','shop_owner'), false) then
  raise exception 'Rental access denied' using errcode='42501';
 end if;
 if r.rental_status<>'ready_for_pickup' then raise exception 'The shop must mark this rental ready for pickup first' using errcode='22023'; end if;
 if r.return_date<=(clock_timestamp() at time zone 'Asia/Manila')::date then raise exception 'Pickup period has ended' using errcode='22023'; end if;
 update public.rental_qr_codes set status='expired' where rental_id=p_rental_id and status='active' and rental_qr_codes.expires_at<=clock_timestamp();
 select * into q from public.rental_qr_codes where rental_id=p_rental_id and purpose='pickup' and status='active';
 if not found then
  insert into public.rental_qr_codes(rental_id,token,purpose,expires_at)
  -- Two random v4 UUIDs provide 244 random bits, using PostgreSQL's CSPRNG.
  values(p_rental_id,replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),'pickup',
   least(clock_timestamp()+interval '15 minutes',r.return_date::timestamp at time zone 'Asia/Manila')) returning * into q;
 end if;
 return query select q.token,q.expires_at;
end $function$;


CREATE OR REPLACE FUNCTION private.rental_quote(p_variant_id uuid, p_start_date date, p_return_date date, p_quantity integer, p_fulfillment fulfillment_method)
 RETURNS TABLE(request_id uuid, available_quantity integer, rental_days integer, daily_price numeric, subtotal numeric, service_fee numeric, delivery_fee numeric, deposit_amount numeric, total_amount numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.item_variants; i public.items; s public.shops; peak integer;
begin
  if auth.uid() is null or not coalesce(private.current_app_role() in ('customer','shop_owner'), false) then
    raise exception 'CUSTOMER_REQUIRED' using errcode='42501';
  end if;
  if p_start_date is null or p_return_date is null or not isfinite(p_start_date) or not isfinite(p_return_date)
    or p_start_date<(current_timestamp at time zone 'Asia/Manila')::date
    or p_start_date>(current_timestamp at time zone 'Asia/Manila')::date+365
    or p_return_date<=p_start_date or p_return_date-p_start_date>90 then
    raise exception 'INVALID_DATES' using errcode='22023';
  end if;
  if p_quantity is null or p_quantity<1 or p_quantity>100 then
    raise exception 'INVALID_QUANTITY' using errcode='22023';
  end if;
  if p_fulfillment is null then raise exception 'INVALID_FULFILLMENT' using errcode='22023'; end if;
  select * into v from public.item_variants where variant_id=p_variant_id;
  if not found then raise exception 'INVALID_VARIANT' using errcode='22023'; end if;
  select * into i from public.items where item_id=v.item_id;
  select * into s from public.shops where shop_id=i.shop_id;
  if v.status<>'available' or i.status<>'available' or s.shop_status<>'active' then
    raise exception 'ITEM_UNAVAILABLE' using errcode='22023';
  end if;
  if p_quantity>v.quantity then raise exception 'INSUFFICIENT_QUANTITY' using errcode='22023'; end if;
  peak:=private.reserved_peak(p_variant_id,p_start_date,p_return_date);
  if peak+p_quantity>v.quantity then raise exception 'DATES_CONFLICT' using errcode='22023'; end if;
  request_id:=gen_random_uuid(); available_quantity:=v.quantity-peak;
  rental_days:=p_return_date-p_start_date; daily_price:=i.rental_price;
  subtotal:=i.rental_price*p_quantity*rental_days; service_fee:=0;
  delivery_fee:=case when p_fulfillment='delivery' then 100 else 0 end;
  deposit_amount:=i.security_deposit*p_quantity;
  total_amount:=subtotal+service_fee+delivery_fee+deposit_amount;
  if total_amount>9999999999.99 then raise exception 'AMOUNT_TOO_LARGE' using errcode='22023'; end if;
  return next;
end $function$;


CREATE OR REPLACE FUNCTION private.require_rental_customer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.profiles;
begin
 select * into p from public.profiles where id=new.customer_id for share;
 if p.id is null or p.role not in ('customer','shop_owner') or p.account_status<>'active' then
   raise exception 'An active customer account is required to book a rental';
 end if;
 return new;
end $function$;


CREATE OR REPLACE FUNCTION private.reserve_rental(p_request_id uuid, p_variant_id uuid, p_start_date date, p_return_date date, p_quantity integer, p_fulfillment fulfillment_method, p_delivery_address text, p_payment_method payment_method, p_expected_total numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); v public.item_variants; i public.items; q record; existing public.rentals;
 rid uuid; ref text; address text:=case when p_fulfillment='delivery' then btrim(p_delivery_address) else null end;
 ps public.payment_status;
begin
  if caller is null or not coalesce(private.current_app_role() in ('customer','shop_owner'), false) then
    raise exception 'CUSTOMER_REQUIRED' using errcode='42501';
  end if;
  if p_request_id is null then raise exception 'REQUEST_REQUIRED' using errcode='22023'; end if;
  -- Serialize retries before checking for an already committed request.
  perform pg_advisory_xact_lock(hashtextextended(caller::text||p_request_id::text,0));
  select * into existing from public.rentals where customer_id=caller and booking_request_id=p_request_id;
  if found then
    if (existing.rental_start_date,existing.return_date,existing.fulfillment_method,existing.delivery_address)
       is distinct from (p_start_date,p_return_date,p_fulfillment,address)
       or not exists(select 1 from public.rental_items where rental_id=existing.rental_id
         and variant_id=p_variant_id and quantity=p_quantity)
       or not exists(select 1 from public.payments where rental_id=existing.rental_id and payment_method=p_payment_method)
    then raise exception 'REQUEST_MISMATCH' using errcode='22023'; end if;
    return existing.rental_id;
  end if;
  if p_payment_method is null then raise exception 'INVALID_PAYMENT_METHOD' using errcode='22023'; end if;
  if p_fulfillment='delivery' and (address is null or length(address) not between 5 and 500) then
    raise exception 'INVALID_ADDRESS' using errcode='22023';
  end if;
  -- A row write both locks stock until commit and forces stale repeatable-read
  -- transactions to fail serialization rather than read an obsolete stock snapshot.
  update public.item_variants set updated_at=clock_timestamp() where variant_id=p_variant_id returning * into v;
  if not found then raise exception 'INVALID_VARIANT' using errcode='22023'; end if;
  select * into i from public.items where item_id=v.item_id for share;
  perform 1 from public.shops where shop_id=i.shop_id for share;
  select * into q from private.rental_quote(p_variant_id,p_start_date,p_return_date,p_quantity,p_fulfillment);
  -- The expected value is only a price-change guard, never a source of pricing.
  if p_expected_total is not null and p_expected_total is distinct from q.total_amount then
    raise exception 'PRICE_CHANGED' using errcode='22023';
  end if;
  ps:=case when p_payment_method='cash' then 'unpaid'::public.payment_status else 'paid'::public.payment_status end;
  insert into public.rentals(customer_id,shop_id,rental_start_date,return_date,subtotal,service_fee,delivery_fee,
    deposit_amount,fulfillment_method,delivery_address,booking_request_id,rental_status,payment_status)
  values(caller,i.shop_id,p_start_date,p_return_date,q.subtotal,q.service_fee,q.delivery_fee,q.deposit_amount,
    p_fulfillment,address,p_request_id,'pending',ps)
  returning rental_id,reservation_reference into rid,ref;
  insert into public.rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
  values(rid,i.item_id,v.variant_id,p_quantity,q.daily_price,q.rental_days);
  insert into public.payments(rental_id,amount,payment_method,payment_status,reference_number,paid_at)
  values(rid,q.total_amount,p_payment_method,ps,'SIM-'||ref,case when ps='paid' then clock_timestamp() else null end);
  return rid;
end $function$;


CREATE OR REPLACE FUNCTION private.review_shop_application(p_application_id uuid, p_approve boolean, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare a public.shop_applications; p public.profiles; new_shop uuid;
begin
 if p_approve is null then raise exception 'Choose approve or reject'; end if;
 select * into a from public.shop_applications where application_id=p_application_id for update;
 if not found then raise exception 'Application not found'; end if;
 if a.status<>'pending' then raise exception 'This application has already been reviewed'; end if;
 if p_approve then
   select * into p from public.profiles where id=a.applicant_id for update;
   if p.role<>'customer' or p.account_status<>'active' then raise exception 'Applicant must be an active customer'; end if;
   insert into public.shops(owner_id,shop_name,description,address,phone_number,email,opening_time,closing_time,shop_status)
   values(a.applicant_id,a.shop_name,a.description,a.address,a.phone_number,a.email,a.opening_time,a.closing_time,'draft') returning shop_id into new_shop;
   update public.profiles set role='shop_owner' where id=a.applicant_id;
 end if;
 update public.shop_applications set status=case when p_approve then 'approved' else 'rejected' end,
   decision_note=nullif(btrim(p_note),''),reviewed_at=now(),shop_id=new_shop where application_id=a.application_id;
 return new_shop;
end $function$;


alter policy favorites_read on public.favorites using(customer_id=(select auth.uid()) and (select private.current_app_role()) in ('customer','shop_owner'));
alter policy favorites_delete on public.favorites using(customer_id=(select auth.uid()) and (select private.current_app_role()) in ('customer','shop_owner'));
alter policy favorites_insert on public.favorites with check(
 customer_id=(select auth.uid()) and (select private.current_app_role()) in ('customer','shop_owner')
 and exists(select 1 from public.items i join public.shops s using(shop_id) where i.item_id=favorites.item_id and i.status='available' and s.shop_status='active'));
alter policy reviews_verified_insert on public.reviews with check(
 customer_id=(select auth.uid()) and (select private.current_app_role()) in ('customer','shop_owner')
 and exists(select 1 from public.rentals r join public.rental_items ri using(rental_id)
 where r.rental_id=reviews.rental_id and r.customer_id=(select auth.uid()) and r.rental_status='completed' and ri.item_id=reviews.item_id));
