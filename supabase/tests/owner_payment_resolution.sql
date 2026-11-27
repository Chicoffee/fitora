-- Hosted smoke test using existing Auth-created accounts, with no persistent changes.
begin;
do $$ declare s public.shops; customer uuid; item uuid; variant uuid;
begin
 select shops.* into s from public.shops join public.profiles p on p.id=shops.owner_id
 where shops.shop_status='active' and p.account_status='active' and p.role='shop_owner' limit 1;
 select id into customer from public.profiles where role='customer' and account_status='active' limit 1;
 if s.shop_id is null or customer is null then raise exception 'Test requires an active owner shop and customer'; end if;
 insert into public.items(shop_id,category_id,item_name,rental_price,security_deposit,status)
 values(s.shop_id,(select category_id from public.categories limit 1),'Rollback-only payment QA',100,0,'available') returning item_id into item;
 insert into public.item_variants(item_id,size,color,quantity,status)
 values(item,'QA','Temporary',1,'available') returning variant_id into variant;
 perform set_config('fitora.test_owner',s.owner_id::text,true);
 perform set_config('fitora.test_customer',customer::text,true);
 perform set_config('fitora.test_variant',variant::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fitora.test_customer'),true);
do $$ declare rid uuid; variant uuid:=current_setting('fitora.test_variant')::uuid;
 today date:=(now() at time zone 'Asia/Manila')::date; audit timestamptz;
begin
 rid:=public.reserve_rental(gen_random_uuid(),variant,today+10,today+12,1,'pickup',null,'cash',200);
 begin perform public.owner_resolve_payment(rid,'void'); raise exception 'FAIL: customer accepted'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',current_setting('fitora.test_owner'),true);
 perform public.owner_resolve_payment(rid,'void');
 assert (select rental_status='cancelled' and payment_status::text='voided' and payment_closed_by=auth.uid() from public.rentals where rental_id=rid),'Unpaid booking not closed';
 assert (select payment_status::text='voided' and amount=200 and paid_at is null from public.payments where rental_id=rid),'Wrong payment outcome';
 select payment_closed_at into audit from public.rentals where rental_id=rid;
 perform public.owner_resolve_payment(rid,'void');
 assert (select payment_closed_at=audit from public.rentals where rental_id=rid),'Retry changed audit';
 perform set_config('request.jwt.claim.sub',current_setting('fitora.test_customer'),true);
 assert (select available_quantity=1 from public.rental_quote(variant,today+10,today+12,1,'pickup')),'Stock not released';
 rid:=public.reserve_rental(gen_random_uuid(),variant,today+10,today+12,1,'pickup',null,'gcash',200);
 perform set_config('fitora.test_paid_rental',rid::text,true);
 perform set_config('request.jwt.claim.sub',current_setting('fitora.test_owner'),true);
 begin perform public.owner_resolve_payment(rid,'void'); raise exception 'FAIL: paid transaction voided'; exception when invalid_parameter_value then null; end;
 begin perform public.owner_resolve_payment(rid,'refund'); raise exception 'FAIL: active paid booking refunded'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
-- Simulate an older cancelled booking whose recorded payment has not been refunded.
update public.rentals set rental_status='cancelled' where rental_id=current_setting('fitora.test_paid_rental')::uuid;
set local role authenticated;
do $$ declare rid uuid:=current_setting('fitora.test_paid_rental')::uuid;
begin
 perform public.owner_resolve_payment(rid,'refund');
 perform public.owner_resolve_payment(rid,'refund');
 assert (select payment_status='refunded' and payment_closed_by=auth.uid() from public.rentals where rental_id=rid),'Refund not recorded';
 assert (select payment_status='refunded' and amount=200 from public.payments where rental_id=rid),'Payment/header out of sync';
 perform set_config('request.jwt.claim.sub',current_setting('fitora.test_customer'),true);
 assert (select payment_status='refunded' from public.rentals where rental_id=rid),'Customer cannot see refund';
end $$;
set local role anon;
do $$ begin
 begin perform public.owner_resolve_payment(current_setting('fitora.test_paid_rental')::uuid,'refund'); raise exception 'FAIL: anonymous accepted'; exception when insufficient_privilege then null; end;
end $$;
rollback;
select 'PASS: owner void/refund, idempotency, stock release, pricing and access checks; all fixtures rolled back' result;
