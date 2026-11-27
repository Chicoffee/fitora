-- FITORA Phase 2. Exactly eight core application tables; no booking API yet.
-- Monetary values are PHP NUMERIC(12,2). Dates use an exclusive return boundary.
create schema if not exists private;
revoke all on schema private from public;

create type public.profile_role as enum ('customer', 'shop_owner', 'admin');
create type public.account_status as enum ('active', 'suspended', 'deactivated');
create type public.shop_status as enum ('draft', 'active', 'suspended', 'closed');
create type public.item_condition as enum ('new', 'excellent', 'good', 'fair');
create type public.item_status as enum ('draft', 'available', 'unavailable', 'archived');
create type public.variant_status as enum ('available', 'unavailable', 'archived');
create type public.rental_status as enum ('pending', 'confirmed', 'picked_up', 'returned', 'completed', 'cancelled', 'rejected', 'expired');
create type public.payment_status as enum ('unpaid', 'pending', 'paid', 'partially_refunded', 'refunded', 'failed');
create type public.fulfillment_method as enum ('pickup', 'delivery');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  first_name text not null check (length(btrim(first_name)) between 1 and 100),
  last_name text not null check (length(btrim(last_name)) between 1 and 100),
  username text not null unique check (username ~ '^[a-z0-9_]{3,40}$'),
  phone_number text check (phone_number ~ '^\+?[0-9]{7,15}$'),
  profile_image_path text check (length(btrim(profile_image_path)) > 0),
  role public.profile_role not null default 'customer',
  account_status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.shops (
  shop_id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  shop_name text not null check (length(btrim(shop_name)) between 1 and 150),
  description text not null default '',
  phone_number text check (phone_number ~ '^\+?[0-9]{7,15}$'),
  email text check (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  address text not null check (length(btrim(address)) > 0),
  latitude numeric(9,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  logo_path text check (length(btrim(logo_path)) > 0),
  cover_image_path text check (length(btrim(cover_image_path)) > 0),
  opening_time time not null default '10:00',
  closing_time time not null default '18:00',
  shop_status public.shop_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shops_coordinates_pair check ((latitude is null) = (longitude is null)),
  constraint shops_hours_order check (closing_time > opening_time)
);

create table public.categories (
  category_id uuid primary key default gen_random_uuid(),
  category_name text not null check (length(btrim(category_name)) between 1 and 80),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index categories_name_unique on public.categories (lower(btrim(category_name)));

create table public.items (
  item_id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(shop_id) on delete restrict,
  category_id uuid not null references public.categories(category_id) on delete restrict,
  item_name text not null check (length(btrim(item_name)) between 1 and 150),
  description text not null default '',
  rental_price numeric(12,2) not null check (rental_price between 0 and 9999999999.99),
  security_deposit numeric(12,2) not null default 0 check (security_deposit between 0 and 9999999999.99),
  condition public.item_condition not null default 'good',
  status public.item_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.item_variants (
  variant_id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(item_id) on delete restrict,
  size text not null check (length(btrim(size)) between 1 and 30),
  color text not null check (length(btrim(color)) between 1 and 60),
  quantity integer not null default 0 check (quantity >= 0),
  status public.variant_status not null default 'available',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint item_variants_identity unique (variant_id, item_id)
);
create unique index item_variants_size_color_unique
  on public.item_variants (item_id, lower(btrim(size)), lower(btrim(color)));

create table public.item_images (
  image_id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(item_id) on delete cascade,
  storage_path text not null check (length(btrim(storage_path)) > 0),
  is_primary boolean not null default false,
  display_order integer not null default 0 check (display_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint item_images_path_unique unique (item_id, storage_path),
  constraint item_images_order_unique unique (item_id, display_order)
);
create unique index item_images_one_primary on public.item_images(item_id) where is_primary;

create table public.rentals (
  rental_id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  shop_id uuid not null references public.shops(shop_id) on delete restrict,
  rental_start_date date not null,
  return_date date not null,
  subtotal numeric(12,2) not null default 0 check (subtotal between 0 and 9999999999.99),
  service_fee numeric(12,2) not null default 0 check (service_fee between 0 and 9999999999.99),
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee between 0 and 9999999999.99),
  deposit_amount numeric(12,2) not null default 0 check (deposit_amount between 0 and 9999999999.99),
  penalty_amount numeric(12,2) not null default 0 check (penalty_amount between 0 and 9999999999.99),
  total_amount numeric(12,2) generated always as
    (subtotal + service_fee + delivery_fee + deposit_amount + penalty_amount) stored,
  rental_status public.rental_status not null default 'pending',
  payment_status public.payment_status not null default 'unpaid',
  fulfillment_method public.fulfillment_method not null default 'pickup',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rentals_dates_order check (return_date > rental_start_date),
  constraint rentals_pickup_delivery_fee check (fulfillment_method <> 'pickup' or delivery_fee = 0)
);

create table public.rental_items (
  rental_item_id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals(rental_id) on delete restrict,
  item_id uuid not null references public.items(item_id) on delete restrict,
  variant_id uuid not null,
  quantity integer not null check (quantity > 0),
  agreed_rental_price numeric(12,2) not null check (agreed_rental_price between 0 and 9999999999.99),
  rental_days integer not null check (rental_days > 0),
  subtotal numeric(12,2) generated always as (quantity * agreed_rental_price * rental_days) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rental_items_variant_item_fk foreign key (variant_id, item_id)
    references public.item_variants(variant_id, item_id) on delete restrict,
  constraint rental_items_one_variant unique (rental_id, variant_id)
);

comment on column public.items.rental_price is 'Current daily PHP rate. Never used to recalculate existing rental lines.';
comment on column public.rental_items.agreed_rental_price is 'Immutable agreed daily PHP rate captured at booking; independent of items.rental_price.';
comment on column public.rentals.return_date is 'Exclusive calendar boundary: rental_days = return_date - rental_start_date. Asia/Manila business dates.';
comment on column public.item_variants.quantity is 'Physical stock count, not date-specific available stock. Atomic availability is Phase 3.';
comment on column public.item_images.storage_path is 'Object path in the future item-images bucket, not a signed URL. Bucket provisioning is deferred.';

create index shops_owner_idx on public.shops(owner_id);
create index shops_status_idx on public.shops(shop_status);
create index items_shop_status_idx on public.items(shop_id, status);
create index items_category_status_idx on public.items(category_id, status);
create index rentals_customer_created_idx on public.rentals(customer_id, created_at desc);
create index rentals_shop_status_start_idx on public.rentals(shop_id, rental_status, rental_start_date);
create index rentals_due_idx on public.rentals(return_date) where rental_status in ('confirmed', 'picked_up');
create index rental_items_item_idx on public.rental_items(item_id);
create index rental_items_variant_idx on public.rental_items(variant_id, item_id);

create function private.set_timestamps() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := old.created_at;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','shops','categories','items','item_variants','item_images','rentals','rental_items'] loop
    execute format('create trigger set_timestamps before update on public.%I for each row execute function private.set_timestamps()', t);
  end loop;
end;
$$;

-- Do not move existing catalog records between shops/items: archive and recreate.
create function private.protect_catalog_parent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_table_name = 'items' and to_jsonb(new)->'shop_id' is distinct from to_jsonb(old)->'shop_id')
     or (tg_table_name = 'item_variants' and to_jsonb(new)->'item_id' is distinct from to_jsonb(old)->'item_id') then
    raise exception 'Catalog parent is immutable; archive and create a new record' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger protect_item_shop before update on public.items for each row execute function private.protect_catalog_parent();
create trigger protect_variant_item before update on public.item_variants for each row execute function private.protect_catalog_parent();

create function private.protect_rental_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.customer_id, new.shop_id, new.rental_start_date, new.return_date)
     is distinct from (old.customer_id, old.shop_id, old.rental_start_date, old.return_date) then
    raise exception 'Rental customer, shop and calendar dates are immutable; cancel and rebook' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger protect_rental_identity before update on public.rentals for each row execute function private.protect_rental_identity();

create function private.validate_rental_item() returns trigger
language plpgsql set search_path = '' as $$
declare r public.rentals; item_shop uuid;
begin
  if tg_op = 'UPDATE' and (new.rental_id, new.item_id, new.variant_id, new.quantity, new.agreed_rental_price, new.rental_days)
      is distinct from (old.rental_id, old.item_id, old.variant_id, old.quantity, old.agreed_rental_price, old.rental_days) then
    raise exception 'Booked rental line and agreed price are immutable; cancel and rebook' using errcode = '23514';
  end if;
  select * into r from public.rentals where rental_id = new.rental_id for share;
  select shop_id into item_shop from public.items where item_id = new.item_id;
  if item_shop is distinct from r.shop_id then
    raise exception 'Rental item must belong to the rental shop' using errcode = '23514';
  end if;
  if new.rental_days <> r.return_date - r.rental_start_date then
    raise exception 'Rental days must match the rental calendar period' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validate_rental_item before insert or update on public.rental_items
for each row execute function private.validate_rental_item();

-- Deferred so the future booking transaction may insert the header and lines together.
create function private.check_rental_subtotal() returns trigger
language plpgsql set search_path = '' as $$
declare rid uuid; expected numeric; actual numeric;
begin
  rid := coalesce(new.rental_id, old.rental_id);
  select subtotal into expected from public.rentals where rental_id = rid;
  if not found then return null; end if;
  select coalesce(sum(subtotal), 0) into actual from public.rental_items where rental_id = rid;
  if expected <> actual then
    raise exception 'Rental subtotal must equal the sum of rental line subtotals' using errcode = '23514';
  end if;
  return null;
end;
$$;
create constraint trigger rental_header_subtotal after insert or update on public.rentals
deferrable initially deferred for each row execute function private.check_rental_subtotal();
create constraint trigger rental_lines_subtotal after insert or update or delete on public.rental_items
deferrable initially deferred for each row execute function private.check_rental_subtotal();

revoke all on all functions in schema private from public, anon, authenticated;
