-- Size guides inherit items RLS; writes remain restricted to the owning shop.
create function private.valid_size_guide(g jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare r jsonb; k text; v jsonb; seen text[] := '{}';
begin
 if g is null then return true; end if;
 if jsonb_typeof(g)<>'object' or not (g ?& array['unit','basis','rows','image_path']) or
   g->>'unit' not in ('cm','in') or g->>'basis' not in ('body','garment') or
   jsonb_typeof(g->'rows')<>'array' then return false; end if;
 if jsonb_array_length(g->'rows')>50 or octet_length(g::text)>32768 then return false; end if;
 if g->'image_path'<>'null'::jsonb and (jsonb_typeof(g->'image_path')<>'string' or length(g->>'image_path')>300) then return false; end if;
 for r in select value from jsonb_array_elements(g->'rows') loop
   if jsonb_typeof(r)<>'object' or not (r ?& array['size','measurements']) or jsonb_typeof(r->'size')<>'string'
     or length(btrim(r->>'size')) not between 1 and 40 or (r->>'size')=any(seen)
     or jsonb_typeof(r->'measurements')<>'object' or r->'measurements'='{}'::jsonb then return false; end if;
   seen:=array_append(seen,r->>'size');
   for k,v in select * from jsonb_each(r->'measurements') loop
     if k not in ('bust','chest','waist','hips','shoulder','sleeve','inseam','length') or jsonb_typeof(v)<>'number' then return false; end if;
     if (v::text)::numeric<=0 or (v::text)::numeric>1000 then return false; end if;
   end loop;
 end loop;
 return true;
end $$;
revoke all on function private.valid_size_guide(jsonb) from public;
grant execute on function private.valid_size_guide(jsonb) to anon,authenticated,service_role;
alter table public.items add column size_guide jsonb;
alter table public.items add constraint items_size_guide_valid check (private.valid_size_guide(size_guide));
alter table public.items add constraint items_size_guide_image_path check (
 size_guide->>'image_path' is null or
 (split_part(size_guide->>'image_path','/',1)=shop_id::text and size_guide->>'image_path' not like '%..%')
);
CREATE OR REPLACE FUNCTION public.owner_save_item(p_shop_id uuid, p_item_id uuid, p_item jsonb, p_variants jsonb, p_images jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v jsonb; vid uuid; existing public.item_variants; previous_paths text[]; image_position integer:=0; image_path text;
begin
 if not private.owns_manageable_shop(p_shop_id) then raise exception 'Shop access denied' using errcode='42501'; end if;
 if p_item_id is null or p_item is null or jsonb_typeof(p_variants) is distinct from 'array' or jsonb_typeof(p_images) is distinct from 'array'
 then raise exception 'Invalid item data' using errcode='22023'; end if;
 if jsonb_array_length(p_variants)<1 or jsonb_array_length(p_variants)>50 or jsonb_array_length(p_images)>8 then
   raise exception 'Use 1-50 variants and at most 8 photos' using errcode='22023';
 end if;
 -- Lock existing variants before updating the item, matching rental creation.
 perform 1 from public.item_variants where item_id=p_item_id order by variant_id for update;
 if exists(select 1 from public.items where item_id=p_item_id and shop_id<>p_shop_id) then raise exception 'Item access denied' using errcode='42501'; end if;
 insert into public.items(item_id,shop_id,category_id,item_name,description,rental_price,security_deposit,condition,status)
 values(p_item_id,p_shop_id,(p_item->>'category_id')::uuid,btrim(p_item->>'item_name'),coalesce(p_item->>'description',''),
 (p_item->>'rental_price')::numeric,(p_item->>'security_deposit')::numeric,(p_item->>'condition')::public.item_condition,(p_item->>'status')::public.item_status)
 on conflict(item_id) do update set category_id=excluded.category_id,item_name=excluded.item_name,description=excluded.description,
 rental_price=excluded.rental_price,security_deposit=excluded.security_deposit,condition=excluded.condition,status=excluded.status
 where public.items.shop_id=p_shop_id;
 if not found then raise exception 'Item access denied' using errcode='42501'; end if;
 for v in select value from jsonb_array_elements(p_variants) loop
   vid:=(v->>'variant_id')::uuid;
   select * into existing from public.item_variants where variant_id=vid;
   if found and (existing.item_id<>p_item_id or (existing.size,existing.color) is distinct from (btrim(v->>'size'),btrim(v->>'color'))) then
     raise exception 'Existing variant size/color cannot be reassigned; archive it and add a new variant' using errcode='22023';
   end if;
   insert into public.item_variants(variant_id,item_id,size,color,quantity,status)
   values(vid,p_item_id,btrim(v->>'size'),btrim(v->>'color'),(v->>'quantity')::integer,(v->>'status')::public.variant_status)
   on conflict(variant_id) do update set quantity=excluded.quantity,status=excluded.status where public.item_variants.item_id=p_item_id;
   if not found then raise exception 'Variant access denied' using errcode='42501'; end if;
 end loop;
 update public.item_variants set status='archived' where item_id=p_item_id
   and variant_id not in(select (value->>'variant_id')::uuid from jsonb_array_elements(p_variants));
 select array_agg(storage_path) into previous_paths from public.item_images where item_id=p_item_id;
 -- Validate before replacing image rows. Existing seed paths can be retained.
 for v in select value from jsonb_array_elements(p_images) loop
   image_path:=v->>'storage_path';
   if image_path is null or (not coalesce(image_path=any(previous_paths),false)
     and (split_part(image_path,'/',1)<>p_shop_id::text or image_path like '%..%' or
       not exists(select 1 from storage.objects where bucket_id='item-images' and name=image_path)))
   then raise exception 'Invalid item photo path' using errcode='22023'; end if;
 end loop;
 delete from public.item_images where item_id=p_item_id;
 for v in select value from jsonb_array_elements(p_images) loop
   insert into public.item_images(image_id,item_id,storage_path,is_primary,display_order)
   values((v->>'image_id')::uuid,p_item_id,v->>'storage_path',image_position=0,image_position);
   image_position:=image_position+1;
 end loop;
 if p_item ? 'size_guide' then
   if p_item->'size_guide'<>'null'::jsonb then
     if not private.valid_size_guide(p_item->'size_guide') then raise exception 'Invalid size guide' using errcode='22023'; end if;
     if exists(select 1 from jsonb_array_elements(p_item->'size_guide'->'rows') r
       where not exists(select 1 from jsonb_array_elements(p_variants) v where btrim(v->>'size')=r->>'size'))
       then raise exception 'Size guide must use this item''s sizes' using errcode='22023'; end if;
     image_path:=p_item->'size_guide'->>'image_path';
     if image_path is not null and not exists(select 1 from storage.objects where bucket_id='item-images' and name=image_path)
       then raise exception 'Upload the size guide image before saving' using errcode='22023'; end if;
   end if;
   update public.items set size_guide=nullif(p_item->'size_guide','null'::jsonb) where item_id=p_item_id and shop_id=p_shop_id;
 end if;
 return p_item_id;
end $function$
;

