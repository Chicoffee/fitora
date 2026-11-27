-- Explicit nullability for calculated money fields and generated client types.
alter table public.rentals alter column total_amount set not null;
alter table public.rental_items alter column subtotal set not null;
