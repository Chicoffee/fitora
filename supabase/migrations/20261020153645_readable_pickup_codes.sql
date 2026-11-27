-- Numeric manual alternative; the original high-entropy QR and lifecycle stay intact.
create function private.pickup_display_code(p_token text) returns text
language sql immutable strict set search_path='' as $$
 select lpad(((('x'||substr(p_token,1,10))::bit(40)::bigint)%1000000000000)::text,12,'0')
$$;
create function private.resolve_pickup_input(p_shop_id uuid,p_rental_id uuid,p_input text) returns text
language plpgsql security definer set search_path='' as $$
declare v text; normalized text:=replace(replace(trim(p_input),' ',''),'-','');
begin
 if not private.owns_manageable_shop(p_shop_id) then raise exception 'Shop access denied' using errcode='42501'; end if;
 if normalized ~ '^[0-9a-f]{64}$' then return normalized; end if;
 if normalized !~ '^[0-9]{12}$' then raise exception 'Enter the 12-digit pickup code shown below the customer QR.' using errcode='22023'; end if;
 select q.token into v from public.rental_qr_codes q join public.rentals r using(rental_id)
 where q.rental_id=p_rental_id and r.shop_id=p_shop_id and q.purpose='pickup'
 and q.status='active' and q.expires_at>clock_timestamp()
 and private.pickup_display_code(q.token)=normalized;
 if v is null then raise exception 'Pickup code is incorrect or expired. Ask the customer to refresh their QR.' using errcode='22023'; end if;
 return v;
end $$;
-- Do not expose the resolver: owners may verify a supplied code, never fetch it.
revoke all on function private.pickup_display_code(text),private.resolve_pickup_input(uuid,uuid,text) from public,anon,authenticated;
create function private.verify_pickup_input(p_shop_id uuid,p_rental_id uuid,p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 return private.verify_pickup_qr(p_shop_id,p_rental_id,private.resolve_pickup_input(p_shop_id,p_rental_id,p_token));
end $$;
create function private.confirm_pickup_input(p_shop_id uuid,p_rental_id uuid,p_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform private.confirm_pickup_qr(p_shop_id,p_rental_id,private.resolve_pickup_input(p_shop_id,p_rental_id,p_token));
end $$;
revoke all on function private.verify_pickup_input(uuid,uuid,text),private.confirm_pickup_input(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.verify_pickup_input(uuid,uuid,text),private.confirm_pickup_input(uuid,uuid,text) to authenticated;
create or replace function public.verify_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns uuid
language sql security invoker set search_path='' as $$ select private.verify_pickup_input(p_shop_id,p_rental_id,p_token) $$;
create or replace function public.confirm_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns void
language sql security invoker set search_path='' as $$ select private.confirm_pickup_input(p_shop_id,p_rental_id,p_token) $$;
