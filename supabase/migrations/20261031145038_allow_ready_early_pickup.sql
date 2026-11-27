create or replace function private.verify_pickup_qr(p_shop_id uuid,p_rental_id uuid,p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare q public.rental_qr_codes; r public.rentals; today date:=(clock_timestamp() at time zone 'Asia/Manila')::date;
begin
 if not private.owns_manageable_shop(p_shop_id) then raise exception 'Shop access denied' using errcode='42501'; end if;
 select * into q from public.rental_qr_codes where token=p_token and rental_id=p_rental_id and purpose='pickup';
 select * into r from public.rentals where rental_id=q.rental_id and shop_id=p_shop_id;
 if r.rental_id is null then raise exception 'QR does not match this booking and shop' using errcode='22023'; end if;
 if q.status<>'active' then raise exception 'QR has already been used or revoked' using errcode='22023'; end if;
 if q.expires_at<=clock_timestamp() then raise exception 'QR expired. Ask the customer to refresh it.' using errcode='22023'; end if;
 if r.rental_status<>'ready_for_pickup' then raise exception 'Rental is not ready for pickup' using errcode='22023'; end if;
 if today>=r.return_date then raise exception 'The rental return date has been reached. Pickup is no longer available.' using errcode='22023'; end if;
 if not exists(select 1 from public.shops where shop_id=r.shop_id and shop_status='active') then raise exception 'Shop is not active' using errcode='22023'; end if;
 return r.rental_id;
end $$;