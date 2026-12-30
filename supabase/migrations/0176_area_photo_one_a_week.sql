-- 0176 «Ukas bilde»: one photo per person a week (design 2027 final, Ny-UkasBilde: «Ett bilde per uke»).
--
--   * Was two in any 7 days (0108). The week is the same rolling 7 days area_photos_week() lists, so a photo can't
--     be sent while my last one is still in the running.

create or replace function area_photo_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from area_photos where profile_id = new.profile_id and created_at > now() - interval '7 days') then
    raise exception 'Du kan sende inn ett bilde i uka.';
  end if;
  return new;
end $$;
