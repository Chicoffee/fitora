-- Read-only customer foundation. Booking/owner mutations require Phase 3 RPCs.
-- No client may self-promote role, alter account_status, set totals or payment state.
do $$
declare t text;
begin
  foreach t in array array['profiles','shops','categories','items','item_variants','item_images','rentals','rental_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end;
$$;
grant usage on schema public to anon, authenticated, service_role;
grant select on public.shops, public.categories, public.items, public.item_variants, public.item_images to anon;

create policy profiles_self_read on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy shops_visible on public.shops for select to anon, authenticated
using (shop_status = 'active' or owner_id = (select auth.uid()));

create policy categories_read on public.categories for select to anon, authenticated using (true);

create policy items_visible on public.items for select to anon, authenticated
using (exists (
  select 1 from public.shops s where s.shop_id = items.shop_id
  and ((s.shop_status = 'active' and items.status = 'available') or s.owner_id = (select auth.uid()))
));

create policy variants_visible on public.item_variants for select to anon, authenticated
using (exists (
  select 1 from public.items i join public.shops s on s.shop_id = i.shop_id
  where i.item_id = item_variants.item_id
  and (item_variants.status = 'available' or s.owner_id = (select auth.uid()))
));

create policy images_visible on public.item_images for select to anon, authenticated
using (exists (select 1 from public.items i where i.item_id = item_images.item_id));

create policy rentals_participant_read on public.rentals for select to authenticated
using (customer_id = (select auth.uid()) or exists (
  select 1 from public.shops s where s.shop_id = rentals.shop_id and s.owner_id = (select auth.uid())
));

create policy rental_items_participant_read on public.rental_items for select to authenticated
using (exists (select 1 from public.rentals r where r.rental_id = rental_items.rental_id));

comment on table public.profiles is 'Role and account status are trusted server-managed fields. Auth identities must be created with Supabase Auth, never SQL inserts into auth.users.';
comment on table public.rentals is 'Phase 2: participant reads only. Server-controlled atomic booking, stock overlap checks and lifecycle/payment transitions are Phase 3.';
