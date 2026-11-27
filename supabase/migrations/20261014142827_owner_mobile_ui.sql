-- Minimal owner APIs; no pickup/return/QR transitions.
create function private.owner_booking_customers(p_shop_id uuid,p_rental_ids uuid[] default null)
returns table(rental_id uuid,first_name text,last_name text,phone_number text)
language sql stable security definer set search_path='' as $$
 select r.rental_id,p.first_name,p.last_name,p.phone_number
 from public.rentals r join public.shops s using(shop_id) join public.profiles p on p.id=r.customer_id
 where r.shop_id=p_shop_id and s.owner_id=(select auth.uid())
 and (select private.current_app_role())='shop_owner'
 and (p_rental_ids is null or r.rental_id=any(p_rental_ids))
$$;
revoke all on function private.owner_booking_customers(uuid,uuid[]) from public,anon;
grant execute on function private.owner_booking_customers(uuid,uuid[]) to authenticated;
create function public.owner_booking_customers(p_shop_id uuid,p_rental_ids uuid[] default null)
returns table(rental_id uuid,first_name text,last_name text,phone_number text)
language sql security invoker set search_path='' as $$select * from private.owner_booking_customers(p_shop_id,p_rental_ids)$$;
revoke all on function public.owner_booking_customers(uuid,uuid[]) from public,anon;
grant execute on function public.owner_booking_customers(uuid,uuid[]) to authenticated;

create function private.owner_dashboard(p_shop_id uuid)
returns table(total_bookings bigint,active_rentals bigint,to_pick_up bigint,to_return bigint,paid_amount numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.owns_manageable_shop(p_shop_id) then raise exception 'Shop access denied' using errcode='42501'; end if;
 return query select count(*),count(*) filter(where r.rental_status in ('confirmed','picked_up')),
 coalesce(sum((select sum(ri.quantity) from public.rental_items ri where ri.rental_id=r.rental_id)) filter(where r.rental_status='confirmed'),0)::bigint,
 coalesce(sum((select sum(ri.quantity) from public.rental_items ri where ri.rental_id=r.rental_id)) filter(where r.rental_status='picked_up'),0)::bigint,
 coalesce((select sum(p.amount) from public.payments p join public.rentals x using(rental_id) where x.shop_id=p_shop_id and p.payment_status='paid'),0)
 from public.rentals r where r.shop_id=p_shop_id;
end $$;
revoke all on function private.owner_dashboard(uuid) from public,anon;
grant execute on function private.owner_dashboard(uuid) to authenticated;
create function public.owner_dashboard(p_shop_id uuid)
returns table(total_bookings bigint,active_rentals bigint,to_pick_up bigint,to_return bigint,paid_amount numeric)
language sql security invoker set search_path='' as $$select * from private.owner_dashboard(p_shop_id)$$;
revoke all on function public.owner_dashboard(uuid) from public,anon;
grant execute on function public.owner_dashboard(uuid) to authenticated;

create function private.owner_booking_decision(p_rental_id uuid,p_decision text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rentals; v record;
begin
 select * into r from public.rentals where rental_id=p_rental_id;
 if not found or not private.owns_manageable_shop(r.shop_id) then raise exception 'Booking access denied' using errcode='42501'; end if;
 if p_decision is null or p_decision not in ('confirmed','rejected') then raise exception 'Unsupported booking decision' using errcode='22023'; end if;
 -- Match checkout lock order: variant(s), then rental. Pending bookings already hold stock.
 for v in select variant_id from public.rental_items where rental_id=p_rental_id order by variant_id loop
   perform 1 from public.item_variants where variant_id=v.variant_id for update;
 end loop;
 select * into r from public.rentals where rental_id=p_rental_id for update;
 if r.rental_status::text=p_decision then return; end if;
 if r.rental_status<>'pending' then raise exception 'Only pending bookings can be confirmed or rejected' using errcode='22023'; end if;
 if p_decision='rejected' and r.payment_status not in ('unpaid','failed') then
   raise exception 'Paid bookings require a refund workflow before rejection' using errcode='22023';
 end if;
 if p_decision='confirmed' then
   if r.rental_start_date<(current_timestamp at time zone 'Asia/Manila')::date
     or not exists(select 1 from public.shops where shop_id=r.shop_id and shop_status='active')
     or exists(select 1 from public.rental_items ri join public.item_variants iv using(variant_id)
       join public.items i on i.item_id=iv.item_id where ri.rental_id=p_rental_id and (iv.status<>'available' or i.status<>'available'))
   then raise exception 'Booking dates or inventory are no longer available' using errcode='22023'; end if;
 end if;
 update public.rentals set rental_status=p_decision::public.rental_status where rental_id=p_rental_id;
end $$;
revoke all on function private.owner_booking_decision(uuid,text) from public,anon;
grant execute on function private.owner_booking_decision(uuid,text) to authenticated;
create function public.owner_booking_decision(p_rental_id uuid,p_decision text) returns void
language sql security invoker set search_path='' as $$select private.owner_booking_decision(p_rental_id,p_decision)$$;
revoke all on function public.owner_booking_decision(uuid,text) from public,anon;
grant execute on function public.owner_booking_decision(uuid,text) to authenticated;

create function public.owner_save_item(p_shop_id uuid,p_item_id uuid,p_item jsonb,p_variants jsonb,p_images jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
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
 return p_item_id;
end $$;
revoke all on function public.owner_save_item(uuid,uuid,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.owner_save_item(uuid,uuid,jsonb,jsonb,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('item-images','item-images',true,6291456,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
-- Immutable object names under <authorized shop UUID>/<random UUID>.<extension>.
create function private.owns_photo_folder(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select (select private.current_app_role())='shop_owner' and exists(
 select 1 from public.shops where shop_id::text=split_part(object_name,'/',1)
 and owner_id=(select auth.uid()) and shop_status<>'suspended')
$$;
revoke all on function private.owns_photo_folder(text) from public,anon;
grant execute on function private.owns_photo_folder(text) to authenticated;
create policy owner_photo_insert on storage.objects for insert to authenticated
with check(bucket_id='item-images' and private.owns_photo_folder(name));
create policy owner_photo_select on storage.objects for select to authenticated
using(bucket_id='item-images' and private.owns_photo_folder(name));
create policy owner_photo_delete on storage.objects for delete to authenticated
using(bucket_id='item-images' and private.owns_photo_folder(name)
 and not exists(select 1 from public.item_images where storage_path=storage.objects.name));
