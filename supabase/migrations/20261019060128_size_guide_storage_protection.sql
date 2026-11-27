create index items_size_guide_image_idx on public.items ((size_guide->>'image_path')) where size_guide->>'image_path' is not null;
alter policy owner_photo_delete on storage.objects using (
 bucket_id='item-images' and private.owns_photo_folder(name)
 and not exists(select 1 from public.item_images where storage_path=objects.name)
 and not exists(select 1 from public.items where size_guide->>'image_path'=objects.name)
);

