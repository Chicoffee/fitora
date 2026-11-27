begin;
select set_config('test.phone_rental',r.rental_id::text,true),
 set_config('test.phone_customer',r.customer_id::text,true),
 set_config('test.phone_shop',r.shop_id::text,true),
 set_config('test.phone_owner',s.owner_id::text,true)
from public.rentals r join public.shops s using(shop_id)
join public.profiles p on p.id=s.owner_id
where p.role='shop_owner' and p.account_status='active' limit 1;
delete from public.addresses where user_id=current_setting('test.phone_customer')::uuid;
insert into public.addresses(user_id,street_address,region,province,city,barangay,phone_number)
values(current_setting('test.phone_customer')::uuid,'Test street','Region III','Bulacan','City','Barangay','09171234567');
select set_config('request.jwt.claim.sub',current_setting('test.phone_owner'),true);
set local role authenticated;
do $$ begin
 if not exists(select 1 from public.owner_booking_customers(current_setting('test.phone_shop')::uuid,array[current_setting('test.phone_rental')::uuid]) where phone_number='09171234567' and saved_address='Test street, Barangay, City, Bulacan, Region III')
 then raise exception 'Owner cannot see address and phone'; end if;
 if exists(select 1 from public.addresses where user_id=current_setting('test.phone_customer')::uuid and user_id<>auth.uid())
 then raise exception 'Owner can read private address directly'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from public.profiles where id<>current_setting('test.phone_owner')::uuid and role='shop_owner' limit 1),true);
set local role authenticated;
do $$ begin
 if exists(select 1 from public.owner_booking_customers(current_setting('test.phone_shop')::uuid,array[current_setting('test.phone_rental')::uuid]))
 then raise exception 'Unrelated owner can see address or phone'; end if;
end $$;
reset role;
select 'PASS: owning shop sees address and phone, unrelated owner denied, direct address remains private' as result;
rollback;
