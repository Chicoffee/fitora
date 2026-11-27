create table public.addresses (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  street_address text not null check (char_length(btrim(street_address)) between 1 and 200),
  region text not null check (char_length(btrim(region)) between 1 and 100),
  province text not null check (char_length(btrim(province)) between 1 and 100),
  city text not null check (char_length(btrim(city)) between 1 and 100),
  barangay text not null check (char_length(btrim(barangay)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_timestamps before update on public.addresses
for each row execute function private.set_timestamps();
alter table public.addresses enable row level security;
revoke all on public.addresses from public, anon, authenticated;
grant select on public.addresses to authenticated;
grant insert(user_id,street_address,region,province,city,barangay) on public.addresses to authenticated;
grant update(street_address,region,province,city,barangay) on public.addresses to authenticated;
create policy own_address_read on public.addresses for select to authenticated using ((select auth.uid())=user_id);
create policy own_address_insert on public.addresses for insert to authenticated with check ((select auth.uid())=user_id);
create policy own_address_update on public.addresses for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
comment on table public.addresses is 'One private saved address per account. Rental delivery_address remains a historical snapshot.';
