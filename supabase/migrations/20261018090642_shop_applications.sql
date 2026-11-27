-- Customers apply; only a trusted server/database operator can authorize a business.
create table public.shop_applications (
 application_id uuid primary key default gen_random_uuid(),
 applicant_id uuid not null default auth.uid() references public.profiles(id),
 shop_name text not null check(length(btrim(shop_name)) between 1 and 150),
 description text not null default '' check(length(description)<=2000),
 address text not null check(length(btrim(address)) between 5 and 500),
 phone_number text not null check(phone_number ~ '^\+?[0-9]{7,15}$'),
 email text not null check(email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and length(email)<=254),
 opening_time time not null,
 closing_time time not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 decision_note text,
 shop_id uuid references public.shops(shop_id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 constraint application_hours check(closing_time>opening_time),
 constraint application_decision check(
   (status='pending' and reviewed_at is null and shop_id is null and decision_note is null) or
   (status='approved' and reviewed_at is not null and shop_id is not null) or
   (status='rejected' and reviewed_at is not null and shop_id is null))
);
create unique index shop_applications_open_unique on public.shop_applications(applicant_id) where status in ('pending','approved');
create index shop_applications_applicant_date on public.shop_applications(applicant_id,created_at desc);
create index shop_applications_shop on public.shop_applications(shop_id);
alter table public.shop_applications enable row level security;
revoke all on public.shop_applications from anon,authenticated;
grant select on public.shop_applications to authenticated;
grant insert(shop_name,description,address,phone_number,email,opening_time,closing_time) on public.shop_applications to authenticated;
grant all on public.shop_applications to service_role;
create policy application_self_read on public.shop_applications for select to authenticated
using(applicant_id=(select auth.uid()) and (select private.current_app_role()) is not null);
create policy application_customer_submit on public.shop_applications for insert to authenticated
with check(applicant_id=(select auth.uid()) and (select private.current_app_role())='customer' and status='pending');

-- Not exposed through the public API. Call from the Dashboard SQL editor or trusted server.
-- Row locks make repeated/concurrent decisions safe. No mobile role promotion endpoint.
create function private.review_shop_application(p_application_id uuid,p_approve boolean,p_note text default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare a public.shop_applications; p public.profiles; new_shop uuid;
begin
 if p_approve is null then raise exception 'Choose approve or reject'; end if;
 select * into a from public.shop_applications where application_id=p_application_id for update;
 if not found then raise exception 'Application not found'; end if;
 if a.status<>'pending' then raise exception 'This application has already been reviewed'; end if;
 if p_approve then
   select * into p from public.profiles where id=a.applicant_id for update;
   if p.role<>'customer' or p.account_status<>'active' then raise exception 'Applicant must be an active customer'; end if;
   if exists(select 1 from public.rentals where customer_id=p.id and rental_status::text not in ('completed','cancelled','rejected','expired')) then
     raise exception 'Finish existing customer rentals before switching this account to shop owner';
   end if;
   insert into public.shops(owner_id,shop_name,description,address,phone_number,email,opening_time,closing_time,shop_status)
   values(a.applicant_id,a.shop_name,a.description,a.address,a.phone_number,a.email,a.opening_time,a.closing_time,'draft') returning shop_id into new_shop;
   update public.profiles set role='shop_owner' where id=a.applicant_id;
 end if;
 update public.shop_applications set status=case when p_approve then 'approved' else 'rejected' end,
   decision_note=nullif(btrim(p_note),''),reviewed_at=now(),shop_id=new_shop where application_id=a.application_id;
 return new_shop;
end $$;
revoke all on function private.review_shop_application(uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.review_shop_application(uuid,boolean,text) to service_role;

-- Serialize a customer booking with an account conversion, including in-flight checkouts.
create function private.require_rental_customer() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.profiles;
begin
 select * into p from public.profiles where id=new.customer_id for share;
 if p.id is null or p.role<>'customer' or p.account_status<>'active' then
   raise exception 'An active customer account is required to book a rental';
 end if;
 return new;
end $$;
revoke all on function private.require_rental_customer() from public,anon,authenticated;
create trigger require_rental_customer before insert on public.rentals for each row execute function private.require_rental_customer();
