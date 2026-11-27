-- Hosted Supabase provides pg_cron. The portable SQL test runtime does not.
do $outer$
begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') then
  create extension if not exists pg_cron;
  perform cron.schedule('fitora-rental-reminders','*/15 * * * *','select private.generate_rental_reminders()');
 end if;
end
$outer$;
