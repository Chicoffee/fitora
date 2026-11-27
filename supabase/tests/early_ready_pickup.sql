begin;
insert into public.rentals(rental_id,customer_id,shop_id,rental_start_date,return_date,rental_status) values('00000000-0000-4000-8000-000000009955','bd00d552-2cfb-45b8-afce-acb8fa955f4a','20000000-0000-4000-8000-000000000001',(now() at time zone 'Asia/Manila')::date+3,(now() at time zone 'Asia/Manila')::date+5,'ready_for_pickup');
update public.rental_qr_codes set status='revoked' where rental_id='00000000-0000-4000-8000-000000009955' and status='active';
insert into public.rental_qr_codes(rental_id,token,purpose,expires_at) values('00000000-0000-4000-8000-000000009955',repeat('a',64),'pickup',now()+interval '15 minutes');
select set_config('request.jwt.claim.sub','8eb39105-a4d2-4052-8c28-4df615c22e0f',true);
set local role authenticated;
do $$
begin
 if public.verify_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','7330 0775 1850') <> '00000000-0000-4000-8000-000000009955'::uuid then raise exception 'Code verification failed'; end if;
 perform public.verify_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955',repeat('a',64));
 begin perform public.verify_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','000000000001'); raise exception 'Wrong code accepted'; exception when invalid_parameter_value then null; end;
 begin perform private.resolve_pickup_input('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','733007751850'); raise exception 'Resolver exposed'; exception when insufficient_privilege then null; end;
end $$;
select public.confirm_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','7330 0775 1850');
do $$ begin
 if (select rental_status from public.rentals where rental_id='00000000-0000-4000-8000-000000009955') <> 'rented' then raise exception 'Pickup did not update rental'; end if;
 begin perform public.confirm_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','733007751850'); raise exception 'Reuse accepted'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
update public.rental_qr_codes set created_at=now()-interval '20 minutes',expires_at=now()-interval '1 second' where token=repeat('a',64);
set local role authenticated;
do $$ begin
 begin perform public.verify_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','733007751850'); raise exception 'Expired accepted'; exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claim.sub','530b8c97-1b22-42b4-9d1d-3e626ae2eb50',true);
do $$ begin
 begin perform public.verify_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','733007751850'); raise exception 'Wrong owner accepted'; exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$ begin
 begin perform public.verify_pickup_qr('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000009955','733007751850'); raise exception 'Anonymous accepted'; exception when insufficient_privilege then null; end;
end $$;
rollback;
