-- Return day plus the following full cleaning day are stock holds, not billed days.
-- For a November 10 return, the next pickup is November 12.
-- Derive holds from authoritative rentals/returns; never persist duplicate counters.
create function private.rental_stock_holds(p_variant_id uuid)
returns table(rental_id uuid,quantity integer,hold_start date,hold_end date)
language sql stable set search_path='' as $$
 select r.rental_id,ri.quantity,
   least(r.rental_start_date,(r.picked_up_at at time zone 'Asia/Manila')::date),
   case when r.rental_status in ('rented','picked_up')
     and r.return_date<=(current_timestamp at time zone 'Asia/Manila')::date
     then 'infinity'::date
     else greatest(r.return_date,(ret.returned_at at time zone 'Asia/Manila')::date)+2 end
 from public.rental_items ri join public.rentals r using(rental_id)
 left join public.returns ret on ret.rental_id=r.rental_id
 where ri.variant_id=p_variant_id
   and r.rental_status in ('pending','confirmed','ready_for_pickup','rented','picked_up','returned','completed');
$$;
revoke all on function private.rental_stock_holds(uuid) from public,anon,authenticated;

-- Parameters describe the actual stock-occupancy interval, with an exclusive end.
-- Calendar calls this for one day; quotes pass return_date+2 to include their buffer.
create or replace function private.reserved_peak(p_variant_id uuid,p_start_date date,p_return_date date)
returns integer language sql stable set search_path='' as $$
 with holds as materialized (
   select * from private.rental_stock_holds(p_variant_id)
   where hold_start<p_return_date and hold_end>p_start_date
 ), events as (
   select greatest(hold_start,p_start_date) calendar_day,quantity delta from holds
   union all
   select least(hold_end,p_return_date),-quantity from holds
 ), daily as (select calendar_day,sum(delta) delta from events group by calendar_day),
 counts as (select sum(delta) over(order by calendar_day) used from daily)
 select coalesce(max(used),0)::integer from counts;
$$;

create or replace function private.protect_reserved_stock() returns trigger
language plpgsql security definer set search_path='' as $$
declare peak integer; today date:=(current_timestamp at time zone 'Asia/Manila')::date;
begin
 if new.quantity>=old.quantity then return new; end if;
 peak:=private.reserved_peak(old.variant_id,today,'infinity'::date);
 if new.quantity<peak then raise exception 'STOCK_BELOW_RESERVATIONS' using errcode='23514'; end if;
 return new;
end $$;

-- Handover uses the same variant locks as booking and return processing.
-- Ready rentals can still be picked up early, but cannot take stock held by
-- another reservation, an overdue rental, or a return's cleaning period.
create or replace function private.confirm_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rentals; before_condition text; line record; peak integer;
 today date:=(current_timestamp at time zone 'Asia/Manila')::date;
begin
 r:=private.lock_owner_rental(p_rental_id);
 perform private.verify_pickup_qr(p_shop_id,p_rental_id,p_token);
 for line in select ri.variant_id,ri.quantity,v.quantity stock,v.status variant_status,i.status item_status
   from public.rental_items ri join public.item_variants v using(variant_id)
   join public.items i on i.item_id=v.item_id where ri.rental_id=p_rental_id loop
   with holds as materialized (
     select * from private.rental_stock_holds(line.variant_id)
     where rental_id<>p_rental_id and hold_start<r.return_date+2 and hold_end>today
   ), events as (
     select greatest(hold_start,today) calendar_day,quantity delta from holds
     union all select least(hold_end,r.return_date+2),-quantity from holds
   ), daily as (select calendar_day,sum(delta) delta from events group by calendar_day),
   counts as (select sum(delta) over(order by calendar_day) used from daily)
   select coalesce(max(used),0)::integer into peak from counts;
   if line.variant_status<>'available' or line.item_status<>'available' or line.quantity+peak>line.stock then
     raise exception 'Garments are unavailable, reserved, still rented out, or awaiting cleaning. Try pickup after the stock is available.' using errcode='22023';
   end if;
 end loop;
 select string_agg(i.item_name||' ('||v.size||', '||v.color||'): '||i.condition::text,'; ' order by ri.rental_item_id)
 into before_condition from public.rental_items ri join public.items i using(item_id)
 join public.item_variants v on v.variant_id=ri.variant_id where ri.rental_id=p_rental_id;
 update public.rental_qr_codes set status='used',used_at=clock_timestamp()
 where rental_id=p_rental_id and token=p_token and status='active';
 if not found then raise exception 'QR already used' using errcode='22023'; end if;
 update public.rentals set rental_status='rented',picked_up_at=clock_timestamp(),pickup_condition=before_condition where rental_id=p_rental_id;
end $$;

-- Existing locked reserve_rental calls this validator inside its transaction.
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
    or p_start_date<=(current_timestamp at time zone 'Asia/Manila')::date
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
  peak:=private.reserved_peak(p_variant_id,p_start_date,p_return_date+2);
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
