begin;
select set_config('request.jwt.claim.sub','8eb39105-a4d2-4052-8c28-4df615c22e0f',true);
set local role authenticated;
do $$
declare i public.items; vs jsonb; ims jsonb; g jsonb; saved jsonb;
begin
 select * into i from public.items where item_id='30000000-0000-4000-8000-000000000001';
 select jsonb_agg(to_jsonb(v)) into vs from public.item_variants v where item_id=i.item_id;
 select jsonb_agg(to_jsonb(m) order by display_order) into ims from public.item_images m where item_id=i.item_id;
 g:=jsonb_build_object('unit','cm','basis','body','rows',jsonb_build_array(jsonb_build_object('size',vs->0->>'size','measurements',jsonb_build_object('waist',70))),'image_path',null);
 perform public.owner_save_item(i.shop_id,i.item_id,to_jsonb(i)||jsonb_build_object('size_guide',g),vs,coalesce(ims,'[]'));
 select size_guide into saved from public.items where item_id=i.item_id;
 if saved is distinct from g then raise exception 'Guide save failed'; end if;
 begin
   update public.items set size_guide='{"unit":null,"basis":"body","rows":[],"image_path":null}' where item_id=i.item_id;
   raise exception 'Invalid guide accepted';
 exception when check_violation then null; end;
 begin
   perform public.owner_save_item(i.shop_id,i.item_id,to_jsonb(i)||jsonb_build_object('size_guide',jsonb_set(g,'{rows,0,size}','"NO_SUCH_SIZE"')),vs,coalesce(ims,'[]'));
   raise exception 'Unknown size accepted';
 exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claim.sub','bd00d552-2cfb-45b8-afce-acb8fa955f4a',true);
do $$
declare n integer;
begin
 if not exists(select 1 from public.items where item_id='30000000-0000-4000-8000-000000000001' and size_guide->>'unit'='cm') then raise exception 'Customer cannot read guide'; end if;
 update public.items set size_guide=null where item_id='30000000-0000-4000-8000-000000000001';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Customer edited guide'; end if;
end $$;
select set_config('request.jwt.claim.sub','530b8c97-1b22-42b4-9d1d-3e626ae2eb50',true);
do $$
declare n integer;
begin
 update public.items set size_guide=null where item_id='30000000-0000-4000-8000-000000000001';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Other owner edited guide'; end if;
end $$;
set local role anon;
do $$ begin
 if not exists(select 1 from public.items where item_id='30000000-0000-4000-8000-000000000001' and size_guide is not null) then raise exception 'Public guide missing'; end if;
end $$;
rollback;
