do $$
declare customer_uuid uuid; owner_uuid uuid;
begin
  select id into customer_uuid from auth.users where lower(email) = 'customer@fitora.example';
  select id into owner_uuid from auth.users where lower(email) = 'owner@fitora.example';
  if customer_uuid is null or owner_uuid is null then
    raise exception 'Create customer@fitora.example and owner@fitora.example through Supabase Auth first (Dashboard Add user or scripts/seed-auth.mjs). No seed changes were applied.';
  end if;

  insert into public.profiles(id,first_name,last_name,username,role) values
    (customer_uuid,'Mika','Santos','fitora_test_customer','customer'),
    (owner_uuid,'Rosa','Orbong','fitora_test_owner','shop_owner')
  on conflict (id) do nothing;

  if not exists (select 1 from public.profiles where id=owner_uuid and role='shop_owner') then
    raise exception 'Existing owner seed profile has a different role; inspect it instead of silently escalating privileges';
  end if;

  insert into public.shops(shop_id,owner_id,shop_name,description,email,address,latitude,longitude,opening_time,closing_time,shop_status)
  values ('20000000-0000-4000-8000-000000000001',owner_uuid,'Orbong''s Rental Shop',
    'Development sample shop offering well-maintained gowns and formal wear for proms, weddings and debuts.',
    'owner@fitora.example','123 Quirino Highway, San Jose Del Monte, Bulacan',14.813600,121.045300,'10:00','18:00','active')
  on conflict (shop_id) do nothing;

  insert into public.items(item_id,shop_id,category_id,item_name,description,rental_price,security_deposit,condition,status) values
    ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
     'Pink Flower Dress','Pink tulle and satin gown with floral appliqué, sweetheart neckline and a flowing floor-length skirt.',450.00,500.00,'excellent','available'),
    ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',
     'Formal Tuxedo','Classic black formal tuxedo with a tailored silhouette, suitable for proms, weddings and evening events.',550.00,700.00,'good','available')
  on conflict (item_id) do nothing;

  insert into public.item_variants(variant_id,item_id,size,color,quantity,status) values
    ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','XS','Pink',1,'available'),
    ('40000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','S','Pink',2,'available'),
    ('40000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001','M','Pink',2,'available'),
    ('40000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000001','L','Pink',1,'available'),
    ('40000000-0000-4000-8000-000000000005','30000000-0000-4000-8000-000000000001','XL','Pink',1,'available'),
    ('40000000-0000-4000-8000-000000000006','30000000-0000-4000-8000-000000000002','XS','Black',1,'available'),
    ('40000000-0000-4000-8000-000000000007','30000000-0000-4000-8000-000000000002','S','Black',1,'available'),
    ('40000000-0000-4000-8000-000000000008','30000000-0000-4000-8000-000000000002','M','Black',2,'available'),
    ('40000000-0000-4000-8000-000000000009','30000000-0000-4000-8000-000000000002','L','Black',2,'available'),
    ('40000000-0000-4000-8000-000000000010','30000000-0000-4000-8000-000000000002','XL','Black',1,'available')
  on conflict (variant_id) do nothing;

  -- Planned paths, not uploaded files. Provision Storage/upload assets in Phase 3.
  insert into public.item_images(image_id,item_id,storage_path,is_primary,display_order) values
    ('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','development/pink-flower-dress.png',true,0),
    ('50000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','development/formal-tuxedo.png',true,0)
  on conflict (image_id) do nothing;
end;
$$;
