-- Phase 5: authoritative single-variant reservations and simulated payments.
create sequence private.rental_reference_seq;
alter table public.rentals
  add column reservation_reference text not null default
    ('FT-' || lpad(nextval('private.rental_reference_seq')::text, 10, '0')) unique,
  add column booking_request_id uuid,
  add column delivery_address text check (delivery_address is null or length(btrim(delivery_address)) between 5 and 500),
  add constraint rentals_customer_request_unique unique(customer_id, booking_request_id);

create type public.payment_method as enum ('cash','gcash','maya','qr_ph');
create table public.payments (
  payment_id uuid primary key default gen_random_uuid(),
  rental_id uuid not null unique references public.rentals(rental_id) on delete restrict,
  amount numeric(12,2) not null check(amount between 0 and 9999999999.99),
  payment_method public.payment_method not null,
  payment_status public.payment_status not null,
  reference_number text not null unique check(length(reference_number)>0),
  is_simulated boolean not null default true check(is_simulated),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint payments_paid_at_check check((payment_status='paid')=(paid_at is not null))
);
comment on table public.payments is 'Development/demo payments only. No credentials or real payment processing. Cash unpaid; electronic methods simulated paid.';
alter table public.payments enable row level security;
revoke all on public.payments from anon,authenticated;
grant select on public.payments to authenticated;
create policy payments_participant_read on public.payments for select to authenticated
using(exists(select 1 from public.rentals r where r.rental_id=payments.rental_id));

-- A peak per-calendar_day count avoids incorrectly adding disjoint existing reservations.
-- Exclusive return dates permit same-calendar_day stock reuse.
create function private.reserved_peak(p_variant_id uuid,p_start_date date,p_return_date date)
returns integer language sql stable set search_path='' as $$
  select coalesce(max(used),0)::integer from (
    select coalesce((select sum(ri.quantity)
      from public.rental_items ri join public.rentals r using(rental_id)
      where ri.variant_id=p_variant_id and r.rental_status in ('pending','confirmed','picked_up')
        and r.rental_start_date<=p_start_date+d.calendar_day and r.return_date>p_start_date+d.calendar_day),0) as used
    from generate_series(0,p_return_date-p_start_date-1) d(calendar_day)
  ) counts
$$;
revoke all on function private.reserved_peak(uuid,date,date) from public,anon,authenticated;

create function private.rental_quote(p_variant_id uuid,p_start_date date,p_return_date date,p_quantity integer,p_fulfillment public.fulfillment_method)
returns table(request_id uuid,available_quantity integer,rental_days integer,daily_price numeric,subtotal numeric,
 service_fee numeric,delivery_fee numeric,deposit_amount numeric,total_amount numeric)
language plpgsql security definer set search_path='' as $$
declare v public.item_variants; i public.items; s public.shops; peak integer;
begin
  if auth.uid() is null or private.current_app_role() is distinct from 'customer' then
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
end $$;
revoke all on function private.rental_quote(uuid,date,date,integer,public.fulfillment_method) from public,anon;
grant execute on function private.rental_quote(uuid,date,date,integer,public.fulfillment_method) to authenticated;
create function public.rental_quote(p_variant_id uuid,p_start_date date,p_return_date date,p_quantity integer,p_fulfillment public.fulfillment_method)
returns table(request_id uuid,available_quantity integer,rental_days integer,daily_price numeric,subtotal numeric,
 service_fee numeric,delivery_fee numeric,deposit_amount numeric,total_amount numeric)
language sql security invoker set search_path='' as $$
 select * from private.rental_quote(p_variant_id,p_start_date,p_return_date,p_quantity,p_fulfillment)
$$;
revoke all on function public.rental_quote(uuid,date,date,integer,public.fulfillment_method) from public,anon;
grant execute on function public.rental_quote(uuid,date,date,integer,public.fulfillment_method) to authenticated;

create function private.reserve_rental(p_request_id uuid,p_variant_id uuid,p_start_date date,p_return_date date,
 p_quantity integer,p_fulfillment public.fulfillment_method,p_delivery_address text,p_payment_method public.payment_method,p_expected_total numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); v public.item_variants; i public.items; q record; existing public.rentals;
 rid uuid; ref text; address text:=case when p_fulfillment='delivery' then btrim(p_delivery_address) else null end;
 ps public.payment_status;
begin
  if caller is null or private.current_app_role() is distinct from 'customer' then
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
    p_fulfillment,address,p_request_id,'confirmed',ps)
  returning rental_id,reservation_reference into rid,ref;
  insert into public.rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
  values(rid,i.item_id,v.variant_id,p_quantity,q.daily_price,q.rental_days);
  insert into public.payments(rental_id,amount,payment_method,payment_status,reference_number,paid_at)
  values(rid,q.total_amount,p_payment_method,ps,'SIM-'||ref,case when ps='paid' then clock_timestamp() else null end);
  return rid;
end $$;
revoke all on function private.reserve_rental(uuid,uuid,date,date,integer,public.fulfillment_method,text,public.payment_method,numeric) from public,anon;
grant execute on function private.reserve_rental(uuid,uuid,date,date,integer,public.fulfillment_method,text,public.payment_method,numeric) to authenticated;
create function public.reserve_rental(p_request_id uuid,p_variant_id uuid,p_start_date date,p_return_date date,
 p_quantity integer,p_fulfillment public.fulfillment_method,p_delivery_address text,p_payment_method public.payment_method,p_expected_total numeric)
returns uuid language sql security invoker set search_path='' as $$
 select private.reserve_rental(p_request_id,p_variant_id,p_start_date,p_return_date,p_quantity,p_fulfillment,p_delivery_address,p_payment_method,p_expected_total)
$$;
revoke all on function public.reserve_rental(uuid,uuid,date,date,integer,public.fulfillment_method,text,public.payment_method,numeric) from public,anon;
grant execute on function public.reserve_rental(uuid,uuid,date,date,integer,public.fulfillment_method,text,public.payment_method,numeric) to authenticated;

-- Keep the old API compatible, but route all bookings through the same lock/payment path.
create or replace function private.create_pickup_rental(p_variant_id uuid,p_start_date date,p_return_date date,p_quantity integer)
returns uuid language sql security definer set search_path='' as $$
 select private.reserve_rental(gen_random_uuid(),p_variant_id,p_start_date,p_return_date,p_quantity,'pickup',null,'cash',null)
$$;
comment on function public.create_pickup_rental(uuid,date,date,integer) is 'Legacy cash/pickup wrapper; confirmed/unpaid with simulated payment record. Use reserve_rental for idempotency.';

-- Owners cannot lower physical stock below already committed future reservations.
-- Variant updates acquire the same row lock used by reserve_rental.
create function private.protect_reserved_stock() returns trigger
language plpgsql security definer set search_path='' as $$
declare peak integer; today date:=(current_timestamp at time zone 'Asia/Manila')::date;
begin
 if new.quantity>=old.quantity then return new; end if;
 select coalesce(max(used),0)::integer into peak from (
   select sum(delta) over(order by calendar_day) used from (
     select calendar_day,sum(delta) delta from (
       select greatest(r.rental_start_date,today) calendar_day,ri.quantity delta
       from public.rental_items ri join public.rentals r using(rental_id)
       where ri.variant_id=old.variant_id and r.rental_status in ('pending','confirmed','picked_up') and r.return_date>today
       union all
       select r.return_date,-ri.quantity
       from public.rental_items ri join public.rentals r using(rental_id)
       where ri.variant_id=old.variant_id and r.rental_status in ('pending','confirmed','picked_up') and r.return_date>today
     ) events group by calendar_day
   ) daily
 ) counts;
 if new.quantity<peak then raise exception 'STOCK_BELOW_RESERVATIONS' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function private.protect_reserved_stock() from public,anon,authenticated;
create trigger protect_reserved_stock before update of quantity on public.item_variants
for each row execute function private.protect_reserved_stock();
