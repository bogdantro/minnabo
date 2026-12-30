-- 0165_post_reach.sql
--  Final 2027 Legg ut (design/final-2027/source/Ny-LeggUt.html step 6 and Ny-Publisert.html):
--  «38 naboer i nærheten får beskjed» on Se over and on Publisert, with three faces before the number.
--
--  post_reach(type, category) counts the naboer who would hear about a new post from the caller right now,
--  with the same rules as the push in notify_kommune_new_oppdrag (0110):
--    * a profile in the caller's kommune group (Lillehammer / Øyer / Gausdal count as one, 0085)
--    * not the caller, not deleted / suspended / on holiday
--    * a youth only for an oppdrag in the youth categories, never for a «Tilbyr hjelp»
--    * for an oppdrag: «Tilgjengelig for småjobber» on, and the category among what they help with (or none chosen)
--    * neither side has blocked the other
--  People on «Én oppsummering om dagen» still hear about it (in the digest), so they count.
--  The faces are profile ids only (the app reads the public profile like every avatar stack, 0027), and only
--  for adults: a youth account never browses other helpers (product rule 5).
--  The «spør faste hjelpere først» head start (0086) doesn't change who hears in the end, so it isn't counted here.

create or replace function post_reach(p_type text, p_category_slug text) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_kommune text;
  v_offer boolean := p_type = 'SERVICE_OFFER';
  v_count int;
  v_ids uuid[];
begin
  if v_me is null then raise exception 'Logg inn først.' using errcode = 'insufficient_privilege'; end if;
  if p_type not in ('TASK_REQUEST', 'SERVICE_OFFER') then
    raise exception 'Ukjent type.' using errcode = 'invalid_parameter_value';
  end if;
  select municipality into v_kommune from profiles where id = v_me;
  if v_kommune is null or v_kommune = '' then return json_build_object('count', 0, 'ids', '[]'::json); end if;

  with reach as (
    select p.id, p.avatar_path
      from profiles p
     where p.municipality = any(kommune_group(v_kommune))
       and p.id <> v_me
       and p.deleted_at is null
       and p.suspended_at is null
       and not coalesce(p.paused, false)
       and (not is_youth(p.id) or (not v_offer and youth_offer_category(p_category_slug)))
       and (v_offer or (coalesce(p.available_for_jobs, true)
                        and (coalesce(cardinality(p.category_slugs), 0) = 0 or p_category_slug = any(p.category_slugs))))
       and not exists (select 1 from blocks b
                        where (b.by_profile_id = p.id and b.blocked_profile_id = v_me)
                           or (b.by_profile_id = v_me and b.blocked_profile_id = p.id))
  )
  select count(*)::int,
         -- faces with a photo first, then anyone; never for a youth caller
         case when is_youth(v_me) then '{}'::uuid[]
              else (select coalesce(array_agg(id), '{}') from (
                      select id from reach order by (avatar_path is null), id limit 3) f) end
    into v_count, v_ids
    from reach;

  return json_build_object('count', v_count, 'ids', to_json(v_ids));
end $$;

revoke all on function post_reach(text, text) from public, anon;
grant execute on function post_reach(text, text) to authenticated;
