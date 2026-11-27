begin;
select set_config('test.address_a', (select id::text from public.profiles order by id limit 1), true);
select set_config('test.address_b', (select id::text from public.profiles order by id offset 1 limit 1), true);
delete from public.addresses where user_id in (current_setting('test.address_a')::uuid,current_setting('test.address_b')::uuid);
select set_config('request.jwt.claim.sub',current_setting('test.address_a'),true);
set local role authenticated;
insert into public.addresses(user_id,street_address,region,province,city,barangay,phone_number)
values(auth.uid(),'12 Test Street','Region III','Bulacan','San Jose del Monte','Kaypian','09171234567');
do $$
declare field text;
begin
 if (select count(*) from public.addresses) <> 1 then raise exception 'Own read failed'; end if;
 begin
  insert into public.addresses(user_id,street_address,region,province,city,barangay,phone_number)
  values(auth.uid(),'Second','III','Bulacan','City','Barangay','09171234567');
  raise exception 'Duplicate address allowed';
 exception when unique_violation then null; end;
 begin
  insert into public.addresses(user_id,street_address,region,province,city,barangay,phone_number)
  values(current_setting('test.address_b')::uuid,'Other','III','Bulacan','City','Barangay','09171234567');
  raise exception 'Cross account insert allowed';
 exception when insufficient_privilege then null; end;
 begin
  update public.addresses set barangay='   ' where user_id=auth.uid();
  raise exception 'Blank allowed';
 exception when check_violation then null; end;
 foreach field in array array['street_address','region','province','city','barangay','phone_number'] loop
  begin
   execute format('update public.addresses set %I = %L where user_id=auth.uid()',field,'   ');
   raise exception 'Blank field allowed: %',field;
  exception when check_violation then null; end;
  begin
   execute format('update public.addresses set %I = null where user_id=auth.uid()',field);
   raise exception 'Null field allowed: %',field;
  exception when not_null_violation then null; end;
 end loop;
 begin
  update public.addresses set phone_number='abc123';
  raise exception 'Invalid phone allowed';
 exception when check_violation then null; end;
 update public.addresses set barangay='Updated barangay' where user_id=auth.uid();
 if not exists(select 1 from public.addresses where barangay='Updated barangay') then raise exception 'Own update failed'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.address_b'),true);
do $$
declare changed integer;
begin
 if exists(select 1 from public.addresses) then raise exception 'Cross account read allowed'; end if;
 update public.addresses set city='Unauthorized';
 get diagnostics changed = row_count;
 if changed <> 0 then raise exception 'Cross account update allowed'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform * from public.addresses;
  raise exception 'Anonymous read allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: own read/update, one-address limit, required fields, cross-account read/insert/update, anonymous access' as result;
rollback;
