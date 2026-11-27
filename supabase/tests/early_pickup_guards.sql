begin;
insert into public.rentals(rental_id,customer_id,shop_id,rental_start_date,return_date,rental_status)
select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
'bd00d552-2cfb-45b8-afce-acb8fa955f4a','20000000-0000-4000-8000-000000000001',
(current_timestamp at time zone 'Asia/Manila')::date+start_offset,
(current_timestamp at time zone 'Asia/Manila')::date+end_offset,s::public.rental_status
from (values (9970,'pending',3,5),(9971,'confirmed',3,5),(9972,'cancelled',3,5),(9973,'ready_for_pickup',-2,0),(9974,'ready_for_pickup',3,5)) v(n,s,start_offset,end_offset);
insert into public.rental_qr_codes(rental_id,token,purpose,created_at,expires_at)
select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
lpad(n::text,64,'0'),'pickup',now()-interval '20 minutes',
case when n=9974 then now()-interval '1 minute' else now()+interval '15 minutes' end
from generate_series(9970,9974) n;
select set_config('request.jwt.claim.sub','8eb39105-a4d2-4052-8c28-4df615c22e0f',true);
set local role authenticated;
do $$ declare n integer; rid uuid; begin
for n in 9970..9974 loop
rid:=('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
begin
perform public.verify_pickup_qr('20000000-0000-4000-8000-000000000001',rid,lpad(n::text,64,'0'));
raise exception 'Invalid pickup verified: %',n;
exception when invalid_parameter_value then null; end;
begin
perform public.confirm_pickup_qr('20000000-0000-4000-8000-000000000001',rid,lpad(n::text,64,'0'));
raise exception 'Invalid pickup confirmed: %',n;
exception when invalid_parameter_value then null; end;
end loop;
end $$;
rollback;
