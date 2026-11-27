-- Phase 7. All mutations pass through authorized transactional functions.
-- Fail closed for suspended/deactivated accounts (their app role is NULL).
create or replace function private.owns_manageable_shop(target_shop uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select auth.uid()) is not null and (select private.current_app_role())='shop_owner'
 and exists(select 1 from public.shops where shop_id=target_shop and owner_id=(select auth.uid()) and shop_status<>'suspended'),false)
$$;
-- picked_up remains a deprecated enum label for old clients/history.
alter table public.rentals
 add column picked_up_at timestamptz,
 add column completed_at timestamptz,
 add column pickup_condition text;
update public.rentals set rental_status='rented' where rental_status='picked_up';

create table public.rental_qr_codes(
 qr_id uuid primary key default gen_random_uuid(),
 rental_id uuid not null references public.rentals(rental_id) on delete restrict,
 -- An opaque credential, never returned by table SELECT or included in logs.
 token text not null unique check(token ~ '^[0-9a-f]{64}$'),
 purpose text not null check(purpose in ('pickup','return')),
 status text not null default 'active' check(status in ('active','used','expired','revoked')),
 expires_at timestamptz not null,
 used_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 check(expires_at>created_at),
 check((status='used')=(used_at is not null))
);
create unique index rental_qr_active_idx on public.rental_qr_codes(rental_id,purpose) where status='active';
create index rental_qr_rental_idx on public.rental_qr_codes(rental_id);
alter table public.rental_qr_codes enable row level security;
revoke all on public.rental_qr_codes from public,anon,authenticated;
-- No table access, including for owners. Narrow RPCs issue/verify tokens.

create table public.returns(
 return_id uuid primary key default gen_random_uuid(),
 rental_id uuid not null unique references public.rentals(rental_id) on delete restrict,
 returned_at timestamptz not null default clock_timestamp(),
 condition_before text not null,
 condition_after text not null check(length(btrim(condition_after)) between 1 and 2000),
 late_days integer not null check(late_days>=0),
 late_daily_rate numeric(12,2) not null check(late_daily_rate between 0 and 1000000),
 late_fee numeric(12,2) not null check(late_fee between 0 and 9999999999.99),
 damage_fee numeric(12,2) not null check(damage_fee between 0 and 1000000),
 notes text not null default '' check(length(notes)<=2000),
 processed_by uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default clock_timestamp(),
 check(late_fee=late_days*late_daily_rate)
);
create index returns_processed_by_idx on public.returns(processed_by);
alter table public.returns enable row level security;
revoke all on public.returns from public,anon,authenticated;
grant select on public.returns to authenticated;
create policy returns_participant_read on public.returns for select to authenticated
using(exists(select 1 from public.rentals r where r.rental_id=returns.rental_id));

-- Private helper: same lock order as checkout/inventory (sorted variants, rental).
-- Write the variant to force stale repeatable-read transactions to serialize.
create function private.lock_owner_rental(p_rental_id uuid) returns public.rentals
language plpgsql security definer set search_path='' as $$
declare r public.rentals; v record;
begin
 select * into r from public.rentals where rental_id=p_rental_id;
 if not found or not private.owns_manageable_shop(r.shop_id) then raise exception 'Booking access denied' using errcode='42501'; end if;
 for v in select distinct variant_id from public.rental_items where rental_id=p_rental_id order by variant_id loop
  update public.item_variants set updated_at=clock_timestamp() where variant_id=v.variant_id;
 end loop;
 select * into r from public.rentals where rental_id=p_rental_id for update;
 -- Check ownership again after acquiring the locks.
 if not private.owns_manageable_shop(r.shop_id) then raise exception 'Booking access denied' using errcode='42501'; end if;
 return r;
end $$;
revoke all on function private.lock_owner_rental(uuid) from public,anon,authenticated;

create function private.owner_rental_transition(p_rental_id uuid,p_next text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rentals;
begin
 r:=private.lock_owner_rental(p_rental_id);
 if p_next is null or p_next not in ('confirmed','rejected','ready_for_pickup','completed') then
  raise exception 'Unsupported rental transition' using errcode='22023';
 end if;
 if r.rental_status::text=p_next then return; end if;
 if not ((r.rental_status='pending' and p_next in ('confirmed','rejected'))
  or (r.rental_status='confirmed' and p_next='ready_for_pickup')
  or (r.rental_status='returned' and p_next='completed')) then
  raise exception 'Invalid rental transition. Refresh this booking.' using errcode='22023';
 end if;
 if p_next in ('confirmed','ready_for_pickup') then
  if r.return_date<=(clock_timestamp() at time zone 'Asia/Manila')::date
    or not exists(select 1 from public.shops where shop_id=r.shop_id and shop_status='active')
    or exists(select 1 from public.rental_items ri join public.item_variants v using(variant_id)
     join public.items i on i.item_id=v.item_id where ri.rental_id=p_rental_id and (v.status<>'available' or i.status<>'available'))
  then raise exception 'Booking dates or inventory are no longer available' using errcode='22023'; end if;
 end if;
 if p_next='rejected' then
  -- Demo-only refund: no real payment gateway is invoked.
  if r.payment_status='paid' then
   if not exists(select 1 from public.payments where rental_id=p_rental_id and is_simulated and payment_status='paid') then
    raise exception 'Paid bookings require a refund workflow before rejection' using errcode='22023';
   end if;
   update public.payments set payment_status='refunded',paid_at=null where rental_id=p_rental_id;
   update public.rentals set payment_status='refunded' where rental_id=p_rental_id;
  elsif r.payment_status not in ('unpaid','failed','refunded') then
   raise exception 'Payment cannot be rejected in its current state' using errcode='22023';
  end if;
 end if;
 if p_next='completed' and not exists(select 1 from public.returns where rental_id=p_rental_id) then
  raise exception 'Record the return before completing this rental' using errcode='22023';
 end if;
 update public.rentals set rental_status=p_next::public.rental_status,
  completed_at=case when p_next='completed' then clock_timestamp() else completed_at end
 where rental_id=p_rental_id;
end $$;

create function private.customer_pickup_qr(p_rental_id uuid)
returns table(token text,expires_at timestamptz) language plpgsql security definer set search_path='' as $$
declare r public.rentals; q public.rental_qr_codes;
begin
 select * into r from public.rentals where rental_id=p_rental_id for update;
 if not found or r.customer_id is distinct from auth.uid() or private.current_app_role() is distinct from 'customer' then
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
end $$;

-- Preview never consumes a token. Confirmation below revalidates under locks.
create function private.verify_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare q public.rental_qr_codes; r public.rentals; today date:=(clock_timestamp() at time zone 'Asia/Manila')::date;
begin
 if not private.owns_manageable_shop(p_shop_id) then raise exception 'Shop access denied' using errcode='42501'; end if;
 select * into q from public.rental_qr_codes where token=p_token and rental_id=p_rental_id and purpose='pickup';
 select * into r from public.rentals where rental_id=q.rental_id and shop_id=p_shop_id;
 if r.rental_id is null then raise exception 'QR does not match this booking and shop' using errcode='22023'; end if;
 if q.status<>'active' then raise exception 'QR has already been used or revoked' using errcode='22023'; end if;
 if q.expires_at<=clock_timestamp() then raise exception 'QR expired. Ask the customer to refresh it.' using errcode='22023'; end if;
 if r.rental_status<>'ready_for_pickup' then raise exception 'Rental is not ready for pickup' using errcode='22023'; end if;
 if today<r.rental_start_date or today>=r.return_date then raise exception 'Pickup is only allowed during the rental period' using errcode='22023'; end if;
 if not exists(select 1 from public.shops where shop_id=r.shop_id and shop_status='active') then raise exception 'Shop is not active' using errcode='22023'; end if;
 return r.rental_id;
end $$;

create function private.confirm_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rentals; before_condition text;
begin
 r:=private.lock_owner_rental(p_rental_id);
 perform private.verify_pickup_qr(p_shop_id,p_rental_id,p_token);
 select string_agg(i.item_name||' ('||v.size||', '||v.color||'): '||i.condition::text,'; ' order by ri.rental_item_id)
 into before_condition from public.rental_items ri join public.items i using(item_id)
 join public.item_variants v on v.variant_id=ri.variant_id where ri.rental_id=p_rental_id;
 update public.rental_qr_codes set status='used',used_at=clock_timestamp()
 where rental_id=p_rental_id and token=p_token and status='active';
 if not found then raise exception 'QR already used' using errcode='22023'; end if;
 update public.rentals set rental_status='rented',picked_up_at=clock_timestamp(),pickup_condition=before_condition where rental_id=p_rental_id;
end $$;

create function private.owner_record_return(p_rental_id uuid,p_condition_after text,p_late_daily_rate numeric,p_damage_fee numeric,p_notes text)
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.rentals; result uuid; days_late integer; late numeric; now_at timestamptz:=clock_timestamp();
begin
 r:=private.lock_owner_rental(p_rental_id);
 if r.rental_status<>'rented' then raise exception 'Only rented items can be returned. Refresh this booking.' using errcode='22023'; end if;
 if p_condition_after is null or length(btrim(p_condition_after)) not between 1 and 2000
  or p_notes is null or length(p_notes)>2000
  or p_late_daily_rate is null or not (p_late_daily_rate between 0 and 1000000)
  or p_damage_fee is null or not (p_damage_fee between 0 and 1000000)
  or p_late_daily_rate<>round(p_late_daily_rate,2) or p_damage_fee<>round(p_damage_fee,2) then
  raise exception 'Provide condition and valid fees with at most two decimal places' using errcode='22023';
 end if;
 days_late:=greatest(0,(now_at at time zone 'Asia/Manila')::date-r.return_date);
 late:=days_late*p_late_daily_rate;
 if r.subtotal+r.service_fee+r.delivery_fee+r.deposit_amount+late+p_damage_fee>9999999999.99 then
  raise exception 'Return fees exceed the allowed total' using errcode='22023';
 end if;
 insert into public.returns(rental_id,returned_at,condition_before,condition_after,late_days,late_daily_rate,late_fee,damage_fee,notes,processed_by)
 values(p_rental_id,now_at,coalesce(r.pickup_condition,'Not recorded (legacy pickup)'),btrim(p_condition_after),days_late,p_late_daily_rate,late,p_damage_fee,btrim(p_notes),auth.uid())
 returning return_id into result;
 update public.rentals set rental_status='returned',penalty_amount=late+p_damage_fee where rental_id=p_rental_id;
 return result;
end $$;

-- Revoke remaining tokens whenever the rental leaves the pickup state.
create function private.revoke_rental_qr() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.rental_status is distinct from old.rental_status and new.rental_status<>'ready_for_pickup' then
  update public.rental_qr_codes set status='revoked' where rental_id=new.rental_id and status='active';
 end if;
 return new;
end $$;
revoke all on function private.revoke_rental_qr() from public,anon,authenticated;
create trigger revoke_rental_qr after update of rental_status on public.rentals for each row execute function private.revoke_rental_qr();

-- Every active reservation holds stock; overdue unreturned garments hold stock
-- for future dates too until physically returned.
create or replace function private.reserved_peak(p_variant_id uuid,p_start_date date,p_return_date date)
returns integer language sql stable set search_path='' as $$
 select coalesce(max(used),0)::integer from (
  select coalesce((select sum(ri.quantity) from public.rental_items ri join public.rentals r using(rental_id)
   where ri.variant_id=p_variant_id and r.rental_status in ('pending','confirmed','ready_for_pickup','rented','picked_up')
   and r.rental_start_date<=p_start_date+d.calendar_day
   and (r.return_date>p_start_date+d.calendar_day or
    (r.rental_status in ('rented','picked_up') and r.return_date<=(current_timestamp at time zone 'Asia/Manila')::date))),0) used
  from generate_series(0,p_return_date-p_start_date-1) d(calendar_day)
 ) counts
$$;
create or replace function private.protect_reserved_stock() returns trigger
language plpgsql security definer set search_path='' as $$
declare peak integer; overdue integer; today date:=(current_timestamp at time zone 'Asia/Manila')::date;
begin
 if new.quantity>=old.quantity then return new; end if;
 select coalesce(sum(ri.quantity),0)::integer into overdue from public.rental_items ri join public.rentals r using(rental_id)
 where ri.variant_id=old.variant_id and r.rental_status in ('rented','picked_up') and r.return_date<=today;
 select coalesce(max(used),0)::integer into peak from (
  select sum(delta) over(order by calendar_day) used from (
   select calendar_day,sum(delta) delta from (
    select greatest(r.rental_start_date,today) calendar_day,ri.quantity delta
    from public.rental_items ri join public.rentals r using(rental_id)
    where ri.variant_id=old.variant_id and r.rental_status in ('pending','confirmed','ready_for_pickup','rented','picked_up') and r.return_date>today
    union all
    select r.return_date,-ri.quantity from public.rental_items ri join public.rentals r using(rental_id)
    where ri.variant_id=old.variant_id and r.rental_status in ('pending','confirmed','ready_for_pickup','rented','picked_up') and r.return_date>today
   ) events group by calendar_day
  ) daily
 ) counts;
 if new.quantity<peak+overdue then raise exception 'STOCK_BELOW_RESERVATIONS' using errcode='23514'; end if;
 return new;
end $$;
drop index public.rentals_due_idx;
create index rentals_due_idx on public.rentals(return_date) where rental_status in ('confirmed','ready_for_pickup','rented');

-- Publish rental changes only; QR tokens never enter the realtime publication.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='rentals') then
  alter publication supabase_realtime add table public.rentals;
 end if;
end $$;

-- Public invoker wrappers keep privileged code in the unexposed private schema.
create function public.owner_rental_transition(p_rental_id uuid,p_next text) returns void
language sql security invoker set search_path='' as $$select private.owner_rental_transition(p_rental_id,p_next)$$;
create function public.customer_pickup_qr(p_rental_id uuid) returns table(token text,expires_at timestamptz)
language sql security invoker set search_path='' as $$select * from private.customer_pickup_qr(p_rental_id)$$;
create function public.verify_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns uuid
language sql security invoker set search_path='' as $$select private.verify_pickup_qr(p_shop_id,p_rental_id,p_token)$$;
create function public.confirm_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns void
language sql security invoker set search_path='' as $$select private.confirm_pickup_qr(p_shop_id,p_rental_id,p_token)$$;
create function public.owner_record_return(p_rental_id uuid,p_condition_after text,p_late_daily_rate numeric,p_damage_fee numeric,p_notes text) returns uuid
language sql security invoker set search_path='' as $$select private.owner_record_return(p_rental_id,p_condition_after,p_late_daily_rate,p_damage_fee,p_notes)$$;
do $$
declare sig text; ns text;
begin
 foreach sig in array array['owner_rental_transition(uuid,text)','customer_pickup_qr(uuid)','verify_pickup_qr(uuid,uuid,text)',
 'confirm_pickup_qr(uuid,uuid,text)','owner_record_return(uuid,text,numeric,numeric,text)'] loop
  foreach ns in array array['private','public'] loop
   execute 'revoke all on function '||ns||'.'||sig||' from public,anon,authenticated';
   execute 'grant execute on function '||ns||'.'||sig||' to authenticated';
  end loop;
 end loop;
end $$;
-- Backward-compatible Phase 6 decision API uses the same state machine.
create or replace function private.owner_booking_decision(p_rental_id uuid,p_decision text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_decision is null or p_decision not in ('confirmed','rejected') then raise exception 'Unsupported booking decision' using errcode='22023'; end if;
 perform private.owner_rental_transition(p_rental_id,p_decision);
end $$;

create or replace function private.reserve_rental(p_request_id uuid,p_variant_id uuid,p_start_date date,p_return_date date,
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
    p_fulfillment,address,p_request_id,'pending',ps)
  returning rental_id,reservation_reference into rid,ref;
  insert into public.rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
  values(rid,i.item_id,v.variant_id,p_quantity,q.daily_price,q.rental_days);
  insert into public.payments(rental_id,amount,payment_method,payment_status,reference_number,paid_at)
  values(rid,q.total_amount,p_payment_method,ps,'SIM-'||ref,case when ps='paid' then clock_timestamp() else null end);
  return rid;
end $$;
create or replace function private.owner_dashboard(p_shop_id uuid)
returns table(total_bookings bigint,active_rentals bigint,to_pick_up bigint,to_return bigint,paid_amount numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if private.owns_manageable_shop(p_shop_id) is not true then raise exception 'Shop access denied' using errcode='42501'; end if;
 return query select count(*),count(*) filter(where r.rental_status in ('confirmed','ready_for_pickup','rented')),
 coalesce(sum((select sum(ri.quantity) from public.rental_items ri where ri.rental_id=r.rental_id)) filter(where r.rental_status in ('confirmed','ready_for_pickup')),0)::bigint,
 coalesce(sum((select sum(ri.quantity) from public.rental_items ri where ri.rental_id=r.rental_id)) filter(where r.rental_status='rented'),0)::bigint,
 coalesce((select sum(p.amount) from public.payments p join public.rentals x using(rental_id) where x.shop_id=p_shop_id and p.payment_status='paid'),0)
 from public.rentals r where r.shop_id=p_shop_id;
end $$;
