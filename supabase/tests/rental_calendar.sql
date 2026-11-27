begin;
set local timezone='Asia/Manila';
insert into public.items(item_id,shop_id,category_id,item_name,rental_price,security_deposit,condition,status)
select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
'20000000-0000-4000-8000-000000000001',(select category_id from public.categories limit 1),'Removal test',100,0,'good','available'
from generate_series(9901,9903) n;
insert into public.item_variants(variant_id,item_id,size,color,quantity)
select ('00000000-0000-4000-8000-'||lpad((n+10)::text,12,'0'))::uuid,
('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'S','Black',2 from generate_series(9901,9903) n;
insert into public.rentals(rental_id,customer_id,shop_id,rental_start_date,return_date,subtotal,rental_status)
select ('00000000-0000-4000-8000-'||lpad((n+20)::text,12,'0'))::uuid,
'bd00d552-2cfb-45b8-afce-acb8fa955f4a','20000000-0000-4000-8000-000000000001',current_date+1,current_date+2,100,
case when n=9902 then 'completed' else 'pending' end::public.rental_status
from generate_series(9902,9903) n;
insert into public.rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
select ('00000000-0000-4000-8000-'||lpad((n+20)::text,12,'0'))::uuid,
('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
('00000000-0000-4000-8000-'||lpad((n+10)::text,12,'0'))::uuid,1,100,1 from generate_series(9902,9903) n;
set constraints all immediate;
select set_config('request.jwt.claim.sub','bd00d552-2cfb-45b8-afce-acb8fa955f4a',true);
set local role authenticated;
do $$ declare day record; begin
for day in select * from public.rental_calendar('00000000-0000-4000-8000-000000009913',current_date,current_date+3) loop
 if day.available_quantity <> (case when day.calendar_date between current_date+1 and current_date+3 then 1 else 2 end) then raise exception 'Incorrect daily capacity'; end if;
end loop;
for day in select * from public.rental_calendar('00000000-0000-4000-8000-000000009912',current_date,current_date+4) loop
 if day.available_quantity <> (case when day.calendar_date between current_date+1 and current_date+3 then 1 else 2 end) then raise exception 'Completed rental cleaning hold incorrect'; end if;
end loop;
begin perform public.rental_calendar('00000000-0000-4000-8000-000000009913',current_date,current_date+456); raise exception 'Unbounded calendar accepted'; exception when invalid_parameter_value then null; end;
end $$;
set local role anon;
do $$ begin
begin perform public.rental_calendar('00000000-0000-4000-8000-000000009913',current_date,current_date+3); raise exception 'Anonymous accepted'; exception when insufficient_privilege then null; end;
end $$;
rollback;
