-- 0125 – Feriemodus with an end date (design/final-2027 Ny-Meg-Ferie: «1 uke», «2 uker», «1 måned», «Til jeg slår av»).
--
-- profiles.paused already hides a person's oppføringer and stops new tilbud. This adds when the pause ends, so
-- someone who picks «2 uker» becomes visible again by themselves – without opening the app. Empty = until they
-- switch it off. Turning the pause off always clears the date, so an old date can never switch it on again.

alter table profiles add column if not exists paused_until timestamptz;

comment on column profiles.paused_until is
  'Feriemodus ends at this time (cron lifts it). Null with paused = true: until the person switches it off.';

-- Keep the pair consistent whichever way the row is written: no date without a pause, no date in the past.
create or replace function profiles_holiday_consistent() returns trigger
language plpgsql as $$
begin
  if not coalesce(new.paused, false) then
    new.paused_until := null;
  elsif new.paused_until is not null and new.paused_until <= now() then
    raise exception 'Velg en dato fram i tid.' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists profiles_holiday_consistent on profiles;
create trigger profiles_holiday_consistent before insert or update of paused, paused_until on profiles
  for each row execute function profiles_holiday_consistent();

-- Lifts every pause whose date has passed. Internal: only pg_cron (postgres) runs it.
create or replace function lift_expired_holidays() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update profiles set paused = false, paused_until = null
   where paused and paused_until is not null and paused_until <= now();
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.lift_expired_holidays() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron could not be enabled (%). Enable it in the dashboard.', sqlerrm;
end $$;
do $$ begin
  begin
    perform cron.unschedule('minnabo-lift-holidays');
  exception when others then null;
  end;
  perform cron.schedule('minnabo-lift-holidays', '*/10 * * * *', 'select public.lift_expired_holidays()');
exception when others then
  raise notice 'Holiday end is not scheduled (%).', sqlerrm;
end $$;
