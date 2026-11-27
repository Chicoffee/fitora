-- Hosted smoke test: uses the two real Dashboard-created Auth users.
-- All fixtures, role assignments and bookings roll back; never writes auth.users.
begin;
update public.profiles set role='shop_owner' where id='530b8c97-1b22-42b4-9d1d-3e626ae2eb50';
insert into public.shops(shop_id,owner_id,shop_name,address,shop_status) values
 ('aaaaaaaa-1111-4111-8111-111111111111','530b8c97-1b22-42b4-9d1d-3e626ae2eb50','RLS test owner B','Test only','active');
insert into public.items(item_id,shop_id,category_id,item_name,rental_price,status) values
 ('aaaaaaaa-2222-4222-8222-222222222222','aaaaaaaa-1111-4111-8111-111111111111','10000000-0000-4000-8000-000000000001','RLS test item',123,'available');
set local role authenticated;
select set_config('request.jwt.claim.sub','8eb39105-a4d2-4052-8c28-4df615c22e0f',true);
do $$
declare n integer;
begin
 update public.shops set description=description where shop_id='20000000-0000-4000-8000-000000000001';
 get diagnostics n=row_count; if n<>1 then raise exception 'Owner own-shop update failed'; end if;
 update public.shops set description='Unauthorized' where shop_id='aaaaaaaa-1111-4111-8111-111111111111';
 get diagnostics n=row_count; if n<>0 then raise exception 'Owner A modified Owner B shop'; end if;
 update public.items set rental_price=1 where item_id='aaaaaaaa-2222-4222-8222-222222222222';
 get diagnostics n=row_count; if n<>0 then raise exception 'Owner A modified Owner B item'; end if;
 if exists(select 1 from public.profiles where id='530b8c97-1b22-42b4-9d1d-3e626ae2eb50') then raise exception 'Owner accessed unrelated profile'; end if;
 begin
  update public.profiles set role='admin' where id=auth.uid();
  raise exception 'Owner promoted self';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.profiles set role='customer' where id='530b8c97-1b22-42b4-9d1d-3e626ae2eb50';
set local role authenticated;
select set_config('request.jwt.claim.sub','530b8c97-1b22-42b4-9d1d-3e626ae2eb50',true);
do $$
declare n integer; rid uuid; r public.rentals;
begin
 select count(*) into n from public.profiles;
 if n<>1 then raise exception 'Customer profile isolation failed'; end if;
 update public.profiles set first_name=first_name where id=auth.uid();
 get diagnostics n=row_count; if n<>1 then raise exception 'Customer allowed update failed'; end if;
 update public.profiles set first_name='Unauthorized' where id<>auth.uid();
 get diagnostics n=row_count; if n<>0 then raise exception 'Customer edited other profile'; end if;
 begin
  update public.profiles set role='admin' where id=auth.uid();
  raise exception 'Customer promoted self';
 exception when insufficient_privilege then null; end;
 begin
  update public.rentals set payment_status='paid';
  raise exception 'Customer set paid';
 exception when insufficient_privilege then null; end;
 begin
  update public.rentals set rental_status='completed';
  raise exception 'Customer set completed';
 exception when insufficient_privilege then null; end;
 update public.items set rental_price=1;
 get diagnostics n=row_count; if n<>0 then raise exception 'Customer modified price'; end if;
 update public.shops set shop_name='Unauthorized';
 get diagnostics n=row_count; if n<>0 then raise exception 'Customer modified shop'; end if;
 rid:=public.create_pickup_rental('40000000-0000-4000-8000-000000000001',current_date+400,current_date+402,1);
 select * into r from public.rentals where rental_id=rid;
 if r.customer_id<>auth.uid() or r.subtotal<>900 or r.deposit_amount<>500 or r.total_amount<>1400
   or r.payment_status<>'unpaid' or r.rental_status<>'pending' then raise exception 'Booking calculation/security failed'; end if;
 if (select count(*) from public.rental_items where rental_id=rid)<>1 then raise exception 'Booking not atomic'; end if;
 begin
  perform public.create_pickup_rental('40000000-0000-4000-8000-000000000001',current_date+400,current_date+402,100);
  raise exception 'Overbooking accepted';
 exception when invalid_parameter_value then null; end;
end $$;
set constraints all immediate;
reset role;
-- The second real identity temporarily acts as Customer B for private-rental isolation.
update public.profiles set role='customer' where id='8eb39105-a4d2-4052-8c28-4df615c22e0f';
set local role authenticated;
select set_config('request.jwt.claim.sub','8eb39105-a4d2-4052-8c28-4df615c22e0f',true);
do $$ begin
 if exists(select 1 from public.rentals where customer_id='530b8c97-1b22-42b4-9d1d-3e626ae2eb50') then raise exception 'Customer B saw A rental'; end if;
 if exists(select 1 from public.rental_items) then raise exception 'Customer B saw A rental lines'; end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if (select count(*) from public.items)<2 then raise exception 'Public catalog unavailable'; end if;
 begin perform 1 from public.profiles; raise exception 'Anonymous profile access'; exception when insufficient_privilege then null; end;
 begin perform 1 from public.rentals; raise exception 'Anonymous rental access'; exception when insufficient_privilege then null; end;
 begin perform 1 from public.rental_items; raise exception 'Anonymous rental line access'; exception when insufficient_privilege then null; end;
 begin
  perform public.create_pickup_rental('40000000-0000-4000-8000-000000000001',current_date+400,current_date+402,1);
  raise exception 'Anonymous booking';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: owner isolation, profile isolation/updates, role escalation, inventory writes, protected rental state, atomic booking/stock, anonymous protection; all fixtures rolled back' as result;
