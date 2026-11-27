create function private.rental_calendar(p_variant_id uuid,p_from date,p_to date)
returns table(calendar_date date,available_quantity integer)
language plpgsql security definer set search_path='' as $$
declare stock integer;
begin
 if not coalesce(private.current_app_role() in ('customer','shop_owner'),false) then
  raise exception 'Sign in to check availability' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>455 then
  raise exception 'Invalid calendar range' using errcode='22023'; end if;
 select v.quantity into stock from public.item_variants v
 join public.items i using(item_id) join public.shops s using(shop_id)
 where v.variant_id=p_variant_id and v.status='available' and i.status='available' and s.shop_status='active';
 if not found then raise exception 'This size or item is unavailable' using errcode='22023'; end if;
 return query select p_from+d, greatest(0,stock-private.reserved_peak(p_variant_id,p_from+d,p_from+d+1))
 from generate_series(0,p_to-p_from) d;
end $$;
revoke all on function private.rental_calendar(uuid,date,date) from public,anon;
grant execute on function private.rental_calendar(uuid,date,date) to authenticated;
create function public.rental_calendar(p_variant_id uuid,p_from date,p_to date)
returns table(calendar_date date,available_quantity integer)
language sql security invoker set search_path='' as $$
 select * from private.rental_calendar(p_variant_id,p_from,p_to);
$$;
revoke all on function public.rental_calendar(uuid,date,date) from public,anon;
grant execute on function public.rental_calendar(uuid,date,date) to authenticated;

