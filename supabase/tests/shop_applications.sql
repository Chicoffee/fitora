-- Development fixture users are real Auth users; all changes roll back.
begin;
-- Isolate these fixtures inside this transaction; existing applications return on rollback.
delete from public.shop_applications where applicant_id in ('62525db1-ef56-475f-b73b-d3fdd6d49e02','bd00d552-2cfb-45b8-afce-acb8fa955f4a');
set local role authenticated;
select set_config('request.jwt.claim.sub','62525db1-ef56-475f-b73b-d3fdd6d49e02',true);
insert into public.shop_applications(shop_name,address,phone_number,email,opening_time,closing_time)
values('Application rollback test','123 Test Street, Manila','09123456789','business@example.com','10:00','18:00');
do $$ begin
 if (select count(*) from public.shop_applications)<>1 then raise exception 'Own application not readable'; end if;
 begin
   insert into public.shop_applications(shop_name,address,phone_number,email,opening_time,closing_time)
   values('Duplicate','123 Test Street','09123456789','business@example.com','10:00','18:00');
   raise exception 'Duplicate allowed';
 exception when unique_violation then null; end;
 begin
   update public.shop_applications set status='approved';
   raise exception 'Self approval allowed';
 exception when insufficient_privilege then null; end;
 begin
   update public.profiles set role='shop_owner' where id=auth.uid();
   raise exception 'Self promotion allowed';
 exception when insufficient_privilege then null; end;
 begin
   perform private.review_shop_application((select application_id from public.shop_applications limit 1),true,null);
   raise exception 'Customer can review';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','bd00d552-2cfb-45b8-afce-acb8fa955f4a',true);
do $$ begin
 if exists(select 1 from public.shop_applications) then raise exception 'Another customer can read application'; end if;
 begin
   insert into public.shop_applications(applicant_id,shop_name,address,phone_number,email,opening_time,closing_time)
   values('62525db1-ef56-475f-b73b-d3fdd6d49e02','Spoof','123 Test Street','09123456789','business@example.com','10:00','18:00');
   raise exception 'Applicant spoof allowed';
 exception when insufficient_privilege then null; end;
 begin
   insert into public.shop_applications(shop_name,address,phone_number,email,opening_time,closing_time)
   values('Invalid hours','123 Test Street','09123456789','business@example.com','18:00','10:00');
   raise exception 'Invalid hours allowed';
 exception when check_violation then null; end;
end $$;
set local role anon;
do $$ begin
 begin perform * from public.shop_applications; raise exception 'Anonymous read allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ declare a uuid; s uuid; begin
 select application_id into a from public.shop_applications where applicant_id='62525db1-ef56-475f-b73b-d3fdd6d49e02';
 s:=private.review_shop_application(a,true,'Approved in rollback test');
 if not exists(select 1 from public.shops where shop_id=s and shop_status='draft' and owner_id='62525db1-ef56-475f-b73b-d3fdd6d49e02') then raise exception 'Draft shop missing'; end if;
 if (select role from public.profiles where id='62525db1-ef56-475f-b73b-d3fdd6d49e02')<>'shop_owner' then raise exception 'Authorized promotion failed'; end if;
 begin
   perform private.review_shop_application(a,true,null);
   raise exception 'Repeated approval allowed';
 exception when raise_exception then if sqlerrm<>'This application has already been reviewed' then raise; end if; end;
 insert into public.shop_applications(applicant_id,shop_name,address,phone_number,email,opening_time,closing_time)
 values('bd00d552-2cfb-45b8-afce-acb8fa955f4a','Rejected test','123 Test Street','09123456789','business@example.com','10:00','18:00') returning application_id into a;
 perform private.review_shop_application(a,false,'Please correct address');
 if (select role from public.profiles where id='bd00d552-2cfb-45b8-afce-acb8fa955f4a')<>'customer' then raise exception 'Reject changed role'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','bd00d552-2cfb-45b8-afce-acb8fa955f4a',true);
insert into public.shop_applications(shop_name,address,phone_number,email,opening_time,closing_time)
values('Corrected resubmission','123 Correct Street','09123456789','business@example.com','10:00','18:00');
reset role;
select 'PASS: submission, duplicate protection, RLS isolation, role protection, private review, draft creation, repeated decision, rejection/resubmission' as result;
-- Dual customer/owner capabilities are tested in dual_account_modes.sql.
rollback;
