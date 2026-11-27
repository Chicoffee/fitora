begin;
select set_config('request.jwt.claim.sub','8eb39105-a4d2-4052-8c28-4df615c22e0f',true);
set local role authenticated;
insert into storage.objects(bucket_id,name) values('item-images','20000000-0000-4000-8000-000000000001/size-guide-rls-test.png');
update public.items set size_guide='{"unit":"cm","basis":"garment","rows":[],"image_path":"20000000-0000-4000-8000-000000000001/size-guide-rls-test.png"}' where item_id='30000000-0000-4000-8000-000000000001';
set local storage.allow_delete_query='true';
do $$
declare n integer;
begin
 delete from storage.objects where bucket_id='item-images' and name='20000000-0000-4000-8000-000000000001/size-guide-rls-test.png';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Referenced guide image deleted'; end if;
 update public.items set size_guide=null where item_id='30000000-0000-4000-8000-000000000001';
 delete from storage.objects where bucket_id='item-images' and name='20000000-0000-4000-8000-000000000001/size-guide-rls-test.png';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Detached image cleanup failed'; end if;
end $$;
rollback;
