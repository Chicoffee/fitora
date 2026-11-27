-- Commit enum additions before functions/indexes use them in the next migration.
alter type public.rental_status add value if not exists 'ready_for_pickup';
alter type public.rental_status add value if not exists 'rented';
