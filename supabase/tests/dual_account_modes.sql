begin;
select set_config('fitora.test.customer','530b8c97-1b22-42b4-9d1d-3e626ae2eb50',true);
select set_config('fitora.test.count',(select count(*)::text from public.rentals where customer_id=current_setting('fitora.test.customer')::uuid),true);

insert into public.shop_applications(applicant_id,shop_name,address,phone_number,email,opening_time,closing_time)
values(current_setting('fitora.test.customer')::uuid,'Dual mode rollback shop','123 Test Street','09123456789','dual@example.com','10:00','18:00');
select set_config('fitora.test.shop',private.review_shop_application((select application_id from public.shop_applications where applicant_id=current_setting('fitora.test.customer')::uuid and status='pending'),true,'Test approval')::text,true);
do $$ begin
 if (select count(*) from public.rentals where customer_id=current_setting('fitora.test.customer')::uuid)<>current_setting('fitora.test.count')::int then raise exception 'Approval lost rentals'; end if;
 if (select role from public.profiles where id=current_setting('fitora.test.customer')::uuid)<>'shop_owner' then raise exception 'Shop access not granted'; end if;
end $$;

insert into public.items(item_id,shop_id,category_id,item_name,rental_price,security_deposit,condition,status)
values('f0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',(select category_id from public.categories limit 1),'Dual mode test',100,200,'good','available');
insert into public.item_variants(variant_id,item_id,size,color,quantity,status)
values('f0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000001','S','Black',3,'available');
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('fitora.test.customer'),true);
insert into public.favorites(item_id) values('f0000000-0000-4000-8000-000000000001');
do $$ declare rid uuid; affected int; begin
 if not exists(select 1 from public.favorites where item_id='f0000000-0000-4000-8000-000000000001') then raise exception 'Owner favorites missing'; end if;
 
 rid:=public.reserve_rental(gen_random_uuid(),'f0000000-0000-4000-8000-000000000002',current_date+300,current_date+302,1,'pickup',null,'cash',null);
 perform set_config('fitora.test.rental',rid::text,true);
 if not exists(select 1 from public.rentals where rental_id=rid and customer_id=auth.uid()) then raise exception 'Personal booking unreadable'; end if;
 if (select count(*) from public.rentals where customer_id=auth.uid())<>current_setting('fitora.test.count')::int+1 then raise exception 'Old customer rentals missing'; end if;
 update public.shops set description='Allowed own shop edit' where shop_id=current_setting('fitora.test.shop')::uuid;
 get diagnostics affected=row_count;
 if affected<>1 then raise exception 'Owner cannot manage own shop'; end if;
 update public.shops set description='Forbidden' where shop_id='20000000-0000-4000-8000-000000000001';
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Owner modified other shop'; end if;
 if exists(select 1 from public.profiles where id<>auth.uid()) then raise exception 'Other private profiles readable'; end if;
 begin update public.profiles set role='admin' where id=auth.uid(); raise exception 'Role escalation allowed';
 exception when insufficient_privilege then null; end;
 begin perform private.review_shop_application(gen_random_uuid(),true,null); raise exception 'Client approval allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.rentals set rental_status='ready_for_pickup' where rental_id=current_setting('fitora.test.rental')::uuid;
set local role authenticated;
select * from public.customer_pickup_qr(current_setting('fitora.test.rental')::uuid);
reset role;
update public.rentals set rental_status='completed' where rental_id=current_setting('fitora.test.rental')::uuid;
set local role authenticated;
insert into public.reviews(rental_id,item_id,rating,comment)
values(current_setting('fitora.test.rental')::uuid,'f0000000-0000-4000-8000-000000000001',5,'Completed personal rental');
do $$ declare rid uuid; begin
 rid:=public.reserve_rental(gen_random_uuid(),'f0000000-0000-4000-8000-000000000002',current_date+303,current_date+305,1,'pickup',null,'cash',null);
 perform public.customer_cancel_rental(rid);
 if (select rental_status from public.rentals where rental_id=rid)<>'cancelled' then raise exception 'Personal cancellation failed'; end if;
end $$;

select set_config('request.jwt.claim.sub','62525db1-ef56-475f-b73b-d3fdd6d49e02',true);
do $$ declare affected int; begin
 update public.items set rental_price=1 where item_id='f0000000-0000-4000-8000-000000000001';
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Customer changed inventory'; end if;
 if exists(select 1 from public.rentals where rental_id=current_setting('fitora.test.rental')::uuid) then raise exception 'Unrelated customer sees rental'; end if;
 begin insert into public.shops(owner_id,shop_name,address) values(auth.uid(),'Forbidden','123 Test Street'); raise exception 'Unapproved shop creation allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: approval with ongoing rentals, both capabilities, favorites, booking, QR, reviews, cancellation, ownership isolation and no self-promotion' as result;
rollback;
