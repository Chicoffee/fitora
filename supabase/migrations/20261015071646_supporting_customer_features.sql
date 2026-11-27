-- Phase 8: supporting features. No client-written transaction totals/counters.
create table public.favorites(
 customer_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 item_id uuid not null references public.items(item_id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(customer_id,item_id)
);
create index favorites_item_idx on public.favorites(item_id);
alter table public.favorites enable row level security;
revoke all on public.favorites from public,anon,authenticated;
grant select,delete on public.favorites to authenticated;
grant insert(item_id) on public.favorites to authenticated;
create policy favorites_read on public.favorites for select to authenticated
using(customer_id=(select auth.uid()) and (select private.current_app_role())='customer');
create policy favorites_delete on public.favorites for delete to authenticated
using(customer_id=(select auth.uid()) and (select private.current_app_role())='customer');
create policy favorites_insert on public.favorites for insert to authenticated
with check(customer_id=(select auth.uid()) and (select private.current_app_role())='customer'
 and exists(select 1 from public.items i join public.shops s using(shop_id)
 where i.item_id=favorites.item_id and i.status='available' and s.shop_status='active'));

create table public.reviews(
 review_id uuid primary key default gen_random_uuid(),
 customer_id uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 rental_id uuid not null references public.rentals(rental_id) on delete restrict,
 item_id uuid not null references public.items(item_id) on delete restrict,
 rating smallint not null check(rating between 1 and 5),
 comment text not null default '' check(length(btrim(comment))<=2000),
 created_at timestamptz not null default now(),
 unique(rental_id,item_id)
);
create index reviews_customer_created_idx on public.reviews(customer_id,created_at desc);
create index reviews_item_created_idx on public.reviews(item_id,created_at desc);
alter table public.reviews enable row level security;
revoke all on public.reviews from public,anon,authenticated;
grant select on public.reviews to authenticated;
grant insert(rental_id,item_id,rating,comment) on public.reviews to authenticated;
create policy reviews_participant_read on public.reviews for select to authenticated
using((select private.current_app_role()) is not null and
 (customer_id=(select auth.uid()) or exists(select 1 from public.items i where i.item_id=reviews.item_id and private.owns_manageable_shop(i.shop_id))));
create policy reviews_verified_insert on public.reviews for insert to authenticated
with check(customer_id=(select auth.uid()) and (select private.current_app_role())='customer'
 and exists(select 1 from public.rentals r join public.rental_items ri using(rental_id)
 where r.rental_id=reviews.rental_id and r.customer_id=(select auth.uid())
 and r.rental_status='completed' and ri.item_id=reviews.item_id));

-- Public catalog projections omit private customer/rental IDs.
create function private.item_review_feed(p_item_id uuid,p_offset integer default 0)
returns table(review_id uuid,rating smallint,comment text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select rv.review_id,rv.rating,rv.comment,rv.created_at from public.reviews rv
 join public.items i using(item_id) join public.shops s using(shop_id)
 where rv.item_id=p_item_id and i.status='available' and s.shop_status='active'
 order by rv.created_at desc,rv.review_id limit 25 offset greatest(0,least(coalesce(p_offset,0),10000))
$$;
create function public.item_review_feed(p_item_id uuid,p_offset integer default 0)
returns table(review_id uuid,rating smallint,comment text,created_at timestamptz)
language sql security invoker set search_path='' as $$select * from private.item_review_feed(p_item_id,p_offset)$$;
create function private.item_rating_stats(p_item_ids uuid[])
returns table(item_id uuid,rating numeric,review_count bigint)
language sql stable security definer set search_path='' as $$
 select i.item_id,round(avg(rv.rating),1),count(rv.review_id) from public.items i
 join public.shops s using(shop_id) left join public.reviews rv using(item_id)
 where i.item_id=any(p_item_ids[1:100]) and i.status='available' and s.shop_status='active'
 group by i.item_id
$$;
create function public.item_rating_stats(p_item_ids uuid[])
returns table(item_id uuid,rating numeric,review_count bigint)
language sql security invoker set search_path='' as $$select * from private.item_rating_stats(p_item_ids)$$;
do $$ declare sig text; ns text;
begin
 foreach sig in array array['item_review_feed(uuid,integer)','item_rating_stats(uuid[])'] loop
  foreach ns in array array['private','public'] loop
   execute 'revoke all on function '||ns||'.'||sig||' from public';
   execute 'grant execute on function '||ns||'.'||sig||' to anon,authenticated';
  end loop;
 end loop;
end $$;

create table public.notifications(
 notification_id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 rental_id uuid not null references public.rentals(rental_id) on delete cascade,
 kind text not null check(kind in ('new_booking','confirmed','rejected','ready_for_pickup','rented','returned','completed','cancelled','payment_updated','return_reminder','upcoming_return','overdue')),
 title text not null,
 body text not null,
 event_key text not null,
 read_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 unique(recipient_id,event_key)
);
create index notifications_recipient_created_idx on public.notifications(recipient_id,created_at desc);
create index notifications_rental_idx on public.notifications(rental_id);
alter table public.notifications enable row level security;
revoke all on public.notifications from public,anon,authenticated;
grant select on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;
create policy notifications_own_read on public.notifications for select to authenticated
using(recipient_id=(select auth.uid()) and (select private.current_app_role()) is not null);
create policy notifications_mark_read on public.notifications for update to authenticated
using(recipient_id=(select auth.uid()) and (select private.current_app_role()) is not null)
with check(recipient_id=(select auth.uid()) and (select private.current_app_role()) is not null);
create function private.notification_read_time() returns trigger language plpgsql set search_path='' as $$
begin new.read_at:=coalesce(old.read_at,clock_timestamp()); return new; end $$;
revoke all on function private.notification_read_time() from public,anon,authenticated;
create trigger notification_read_time before update on public.notifications for each row execute function private.notification_read_time();

create function private.notify_rental(p_recipient uuid,p_rental uuid,p_kind text,p_key text,p_title text,p_body text)
returns void language sql security definer set search_path='' as $$
 insert into public.notifications(recipient_id,rental_id,kind,event_key,title,body)
 select p_recipient,p_rental,p_kind,p_rental::text||':'||p_key,p_title,p_body
 where exists(select 1 from public.profiles where id=p_recipient and account_status='active')
 on conflict(recipient_id,event_key) do nothing
$$;
revoke all on function private.notify_rental(uuid,uuid,text,text,text,text) from public,anon,authenticated;
create function private.rental_notifications() returns trigger language plpgsql security definer set search_path='' as $$
declare owner uuid; status text:=new.rental_status::text; title text;
begin
 select owner_id into owner from public.shops where shop_id=new.shop_id;
 if tg_op='INSERT' then
  perform private.notify_rental(owner,new.rental_id,'new_booking','new_booking','New booking',new.reservation_reference||' is awaiting your review.');
 elsif new.rental_status is distinct from old.rental_status then
  title:=case status when 'confirmed' then 'Reservation confirmed' when 'rejected' then 'Reservation rejected'
   when 'ready_for_pickup' then 'Ready for pickup' when 'rented' then 'Rental picked up'
   when 'returned' then 'Return received' when 'completed' then 'Rental completed' when 'cancelled' then 'Reservation cancelled' else null end;
  if title is not null then
   perform private.notify_rental(new.customer_id,new.rental_id,status,'status:'||status,title,new.reservation_reference||': '||replace(status,'_',' ')||'. Open your rental for details.');
  end if;
  if status='cancelled' then
   perform private.notify_rental(owner,new.rental_id,'cancelled','cancelled','Customer cancelled a booking',new.reservation_reference||' was cancelled. Reserved stock has been released.');
  end if;
 end if;
 if tg_op='UPDATE' and new.payment_status is distinct from old.payment_status then
  perform private.notify_rental(owner,new.rental_id,'payment_updated','payment:'||new.payment_status::text,'Payment status updated',new.reservation_reference||': '||replace(new.payment_status::text,'_',' ')||' (simulation).');
 end if;
 return new;
end $$;
revoke all on function private.rental_notifications() from public,anon,authenticated;
create trigger rental_notifications after insert or update on public.rentals for each row execute function private.rental_notifications();

-- Durable reminders independent of whether a phone/app is open. One per day/event/recipient.
create function private.generate_rental_reminders() returns void
language plpgsql security definer set search_path='' as $$
declare r record; today date:=(clock_timestamp() at time zone 'Asia/Manila')::date; kind text;
begin
 for r in select x.*,s.owner_id from public.rentals x join public.shops s using(shop_id)
 where x.rental_status='rented' and x.return_date<=today+1 loop
  kind:=case when r.return_date<today then 'overdue' else 'return_reminder' end;
  perform private.notify_rental(r.customer_id,r.rental_id,kind,kind||':'||today,
   case when kind='overdue' then 'Rental overdue' else 'Return reminder' end,
   r.reservation_reference||': return date '||r.return_date||'. Check your rental for current status.');
  perform private.notify_rental(r.owner_id,r.rental_id,case when kind='overdue' then 'overdue' else 'upcoming_return' end,
   'owner:'||kind||':'||today,case when kind='overdue' then 'Overdue rental' else 'Upcoming return' end,
   r.reservation_reference||': return date '||r.return_date||'.');
 end loop;
end $$;
revoke all on function private.generate_rental_reminders() from public,anon,authenticated;

-- Cancellation is allowed only before preparation and before the rental start.
create function private.customer_cancel_rental(p_rental_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rentals; v record;
begin
 select * into r from public.rentals where rental_id=p_rental_id;
 if not found or r.customer_id is distinct from auth.uid() or private.current_app_role() is distinct from 'customer' then
  raise exception 'Rental access denied' using errcode='42501'; end if;
 for v in select distinct variant_id from public.rental_items where rental_id=p_rental_id order by variant_id loop
  update public.item_variants set updated_at=clock_timestamp() where variant_id=v.variant_id;
 end loop;
 select * into r from public.rentals where rental_id=p_rental_id for update;
 if r.rental_status='cancelled' then return; end if;
 if r.rental_status not in ('pending','confirmed') or r.rental_start_date<=(clock_timestamp() at time zone 'Asia/Manila')::date then
  raise exception 'Cancellation is allowed before the start date while pending or confirmed. Contact the shop otherwise.' using errcode='22023'; end if;
 if r.payment_status='paid' then
  if not exists(select 1 from public.payments where rental_id=p_rental_id and is_simulated and payment_status='paid') then
   raise exception 'This payment requires a refund review' using errcode='22023'; end if;
  update public.payments set payment_status='refunded',paid_at=null where rental_id=p_rental_id;
  update public.rentals set payment_status='refunded' where rental_id=p_rental_id;
 elsif r.payment_status not in ('unpaid','failed','refunded') then raise exception 'Payment requires review before cancellation' using errcode='22023';
 end if;
 update public.rentals set rental_status='cancelled' where rental_id=p_rental_id;
end $$;
create function public.customer_cancel_rental(p_rental_id uuid) returns void
language sql security invoker set search_path='' as $$select private.customer_cancel_rental(p_rental_id)$$;
revoke all on function private.customer_cancel_rental(uuid),public.customer_cancel_rental(uuid) from public,anon;
grant execute on function private.customer_cancel_rental(uuid),public.customer_cancel_rental(uuid) to authenticated;

create table public.receipts(
 receipt_id uuid primary key default gen_random_uuid(),
 rental_id uuid not null unique references public.rentals(rental_id) on delete restrict,
 receipt_reference text not null unique,
 issued_at timestamptz not null default clock_timestamp()
);
alter table public.receipts enable row level security;
revoke all on public.receipts from public,anon,authenticated;
grant select on public.receipts to authenticated;
create policy receipts_participant_read on public.receipts for select to authenticated
using(exists(select 1 from public.rentals r where r.rental_id=receipts.rental_id));
create function private.issue_receipt() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.receipts(rental_id,receipt_reference)
 select new.rental_id,'RC-'||reservation_reference from public.rentals where rental_id=new.rental_id
 on conflict(rental_id) do nothing;
 return new;
end $$;
revoke all on function private.issue_receipt() from public,anon,authenticated;
create trigger issue_receipt after insert on public.payments for each row execute function private.issue_receipt();
insert into public.receipts(rental_id,receipt_reference,issued_at)
select r.rental_id,'RC-'||r.reservation_reference,p.created_at from public.rentals r join public.payments p using(rental_id)
on conflict(rental_id) do nothing;

create function private.owner_analytics(p_shop_id uuid)
returns table(total_rentals bigint,active_rentals bigint,completed_rentals bigint,pending_rentals bigint,overdue_rentals bigint,revenue numeric,popular_items jsonb)
language plpgsql stable security definer set search_path='' as $$
begin
 if private.owns_manageable_shop(p_shop_id) is not true then raise exception 'Shop access denied' using errcode='42501'; end if;
 return query select count(*),
 count(*) filter(where r.rental_status in ('confirmed','ready_for_pickup','rented','returned')),
 count(*) filter(where r.rental_status='completed'),count(*) filter(where r.rental_status='pending'),
 count(*) filter(where r.rental_status='rented' and r.return_date<(current_timestamp at time zone 'Asia/Manila')::date),
 coalesce(sum(r.subtotal+r.service_fee+r.delivery_fee) filter(where r.rental_status='completed' and r.payment_status='paid'),0),
 coalesce((select jsonb_agg(to_jsonb(popular)) from (
  select i.item_id,i.item_name,sum(ri.quantity)::bigint units_rented,count(distinct x.rental_id)::bigint rentals
  from public.rental_items ri join public.rentals x using(rental_id) join public.items i using(item_id)
  where x.shop_id=p_shop_id and x.rental_status in ('rented','returned','completed')
  group by i.item_id,i.item_name order by units_rented desc,i.item_id limit 10
 ) popular),'[]'::jsonb)
 from public.rentals r where r.shop_id=p_shop_id;
end $$;
create function public.owner_analytics(p_shop_id uuid)
returns table(total_rentals bigint,active_rentals bigint,completed_rentals bigint,pending_rentals bigint,overdue_rentals bigint,revenue numeric,popular_items jsonb)
language sql security invoker set search_path='' as $$select * from private.owner_analytics(p_shop_id)$$;
revoke all on function private.owner_analytics(uuid),public.owner_analytics(uuid) from public,anon;
grant execute on function private.owner_analytics(uuid),public.owner_analytics(uuid) to authenticated;

-- Immutable random filenames; private avatars/receipts, public shop/item photos.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',false,6291456,array['image/jpeg','image/png','image/webp']),
 ('shop-images','shop-images',true,6291456,array['image/jpeg','image/png','image/webp']),
 ('receipts','receipts',false,10485760,array['application/pdf'])
on conflict(id) do nothing;
create policy avatar_read on storage.objects for select to authenticated
using(bucket_id='avatars' and split_part(name,'/',1)=(select auth.uid())::text and (select private.current_app_role()) is not null);
create policy avatar_insert on storage.objects for insert to authenticated
with check(bucket_id='avatars' and split_part(name,'/',1)=(select auth.uid())::text and (select private.current_app_role()) is not null
 and name not like '%..%' and array_length(string_to_array(name,'/'),1)=2);
create policy avatar_delete on storage.objects for delete to authenticated
using(bucket_id='avatars' and split_part(name,'/',1)=(select auth.uid())::text
 and (select private.current_app_role()) is not null
 and not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.profile_image_path=name));
create policy shop_photo_read on storage.objects for select to authenticated
using(bucket_id='shop-images' and private.owns_photo_folder(name));
create policy shop_photo_insert on storage.objects for insert to authenticated
with check(bucket_id='shop-images' and private.owns_photo_folder(name) and name not like '%..%' and array_length(string_to_array(name,'/'),1)=2);
create policy shop_photo_delete on storage.objects for delete to authenticated
using(bucket_id='shop-images' and private.owns_photo_folder(name)
 and not exists(select 1 from public.shops s where s.logo_path=name or s.cover_image_path=name));
-- Receipt objects, if exported by a trusted server, live at <rental UUID>/<filename>.
-- Mobile clients cannot upload or overwrite financial documents.
create policy receipt_file_read on storage.objects for select to authenticated
using(bucket_id='receipts' and exists(select 1 from public.receipts x where x.rental_id::text=split_part(name,'/',1)));

create function private.validate_profile_photo() returns trigger language plpgsql set search_path='' as $$
begin
 if new.profile_image_path is distinct from old.profile_image_path and new.profile_image_path is not null
 and (split_part(new.profile_image_path,'/',1)<>new.id::text
 or not exists(select 1 from storage.objects where bucket_id='avatars' and name=new.profile_image_path)) then
 raise exception 'Upload your own avatar first' using errcode='22023'; end if;
 return new;
end $$;
revoke all on function private.validate_profile_photo() from public,anon,authenticated;
create trigger validate_profile_photo before update of profile_image_path on public.profiles for each row execute function private.validate_profile_photo();
create function private.validate_shop_photos() returns trigger language plpgsql set search_path='' as $$
declare path text;
begin
 foreach path in array array[
 case when new.logo_path is distinct from old.logo_path then new.logo_path end,
 case when new.cover_image_path is distinct from old.cover_image_path then new.cover_image_path end] loop
  if path is not null and (split_part(path,'/',1)<>new.shop_id::text
  or not exists(select 1 from storage.objects where bucket_id='shop-images' and name=path)) then
   raise exception 'Upload a photo into this shop first' using errcode='22023'; end if;
 end loop;
 return new;
end $$;
revoke all on function private.validate_shop_photos() from public,anon,authenticated;
create trigger validate_shop_photos before update of logo_path,cover_image_path on public.shops for each row execute function private.validate_shop_photos();

-- Only rental status/booking changes and personal inbox changes require streaming.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
  alter publication supabase_realtime add table public.notifications;
 end if;
end $$;
