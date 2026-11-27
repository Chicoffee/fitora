begin;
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
do $$ begin
begin perform public.owner_remove_item('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009901'); raise exception 'Customer allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','530b8c97-1b22-42b4-9d1d-3e626ae2eb50',true);
do $$ begin
begin perform public.owner_remove_item('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009901'); raise exception 'Wrong owner allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','8eb39105-a4d2-4052-8c28-4df615c22e0f',true);
do $$ begin
if public.owner_remove_item('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009901') <> 'deleted' then raise exception 'Delete failed'; end if;
if public.owner_remove_item('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009902') <> 'archived' then raise exception 'Archive failed'; end if;
if not exists(select 1 from public.rental_items where item_id='00000000-0000-4000-8000-000000009902') then raise exception 'History lost'; end if;
begin perform public.owner_remove_item('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009903'); raise exception 'Active booking removal allowed'; exception when invalid_parameter_value then null; end;
end $$;
set local role anon;
do $$ begin
begin perform public.owner_remove_item('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009903'); raise exception 'Anonymous allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;
