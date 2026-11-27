-- Uncollected payments are voided, never recorded as refunds of money not paid.
alter type public.payment_status add value if not exists 'voided';
alter table public.rentals
 add column payment_closed_at timestamptz,
 add column payment_closed_by uuid references public.profiles(id) on delete restrict,
 add constraint rentals_payment_closure_audit check
   ((payment_closed_at is null) = (payment_closed_by is null));

create function private.owner_resolve_payment(p_rental_id uuid,p_action text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.rentals; p public.payments; closed boolean;
begin
 if auth.uid() is null then raise exception 'Sign in to manage this booking' using errcode='42501'; end if;
 -- Serializes with pickup, cancellation, return and other owner operations.
 r:=private.lock_owner_rental(p_rental_id);
 if p_action is null or p_action not in ('refund','void') then
   raise exception 'Unsupported payment action' using errcode='22023'; end if;
 if r.picked_up_at is not null or r.rental_status in ('rented','picked_up','returned','completed')
   or exists(select 1 from public.returns where rental_id=p_rental_id) then
   raise exception 'This action is only available before the item is picked up' using errcode='22023'; end if;
 closed:=r.rental_status in ('cancelled','rejected','expired');
 select * into p from public.payments where rental_id=p_rental_id for update;
 if p.payment_id is not null and (not p.is_simulated or p.payment_status is distinct from r.payment_status) then
   raise exception 'Payment records do not match. Refresh or request a payment review.' using errcode='22023'; end if;
 if p_action='refund' then
   if not closed then raise exception 'Only cancelled, rejected or expired bookings can be marked refunded' using errcode='22023'; end if;
   if r.payment_status='refunded' and p.payment_id is not null then return; end if;
   if r.payment_status<>'paid' or p.payment_id is null or p.paid_at is null then
     raise exception 'No paid transaction to refund. Use No payment due for an unpaid booking.' using errcode='22023'; end if;
   -- Demo bookkeeping only; this does not send money through a payment provider.
   update public.payments set payment_status='refunded',paid_at=null where payment_id=p.payment_id;
   update public.rentals set payment_status='refunded',payment_closed_at=clock_timestamp(),payment_closed_by=auth.uid()
     where rental_id=p_rental_id;
 else
   if closed and r.payment_status::text='voided' then return; end if;
   if r.rental_status not in ('pending','confirmed','ready_for_pickup','cancelled','rejected','expired')
     or r.payment_status not in ('unpaid','failed') or p.paid_at is not null then
     raise exception 'Only an unpaid booking with no pickup can be closed without payment' using errcode='22023'; end if;
   update public.payments set payment_status='voided',paid_at=null where payment_id=p.payment_id;
   update public.rentals set payment_status='voided',
     rental_status=case when closed then rental_status else 'cancelled'::public.rental_status end,
     payment_closed_at=clock_timestamp(),payment_closed_by=auth.uid() where rental_id=p_rental_id;
 end if;
end $$;
revoke all on function private.owner_resolve_payment(uuid,text) from public,anon;
grant execute on function private.owner_resolve_payment(uuid,text) to authenticated;
create function public.owner_resolve_payment(p_rental_id uuid,p_action text)
returns void language sql security invoker set search_path='' as $$
 select private.owner_resolve_payment(p_rental_id,p_action);
$$;
revoke all on function public.owner_resolve_payment(uuid,text) from public,anon;
grant execute on function public.owner_resolve_payment(uuid,text) to authenticated;

-- Both participants see the payment result; cancellation may be owner-initiated.
create or replace function private.rental_notifications() returns trigger language plpgsql security definer set search_path='' as $$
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
   perform private.notify_rental(owner,new.rental_id,'cancelled','cancelled','Booking cancelled',new.reservation_reference||' was cancelled. Reserved stock has been released.');
  end if;
 end if;
 if tg_op='UPDATE' and new.payment_status is distinct from old.payment_status then
  perform private.notify_rental(new.customer_id,new.rental_id,'payment_updated','payment:'||new.payment_status::text,'Payment status updated',new.reservation_reference||': '||case when new.payment_status::text='voided' then 'No payment due' else replace(new.payment_status::text,'_',' ') end||' (simulation).');
  perform private.notify_rental(owner,new.rental_id,'payment_updated','payment:'||new.payment_status::text,'Payment status updated',new.reservation_reference||': '||case when new.payment_status::text='voided' then 'No payment due' else replace(new.payment_status::text,'_',' ') end||' (simulation).');
 end if;
 return new;
end $$;
