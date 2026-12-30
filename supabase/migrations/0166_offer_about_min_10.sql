-- 0166: «Tilbyr hjelp» descriptions need 10 characters, not 20 (final 2027 design).
--
-- Both Legg ut wizards now say «Skriv minst 10 tegn. Du har {n}.» under the description. Creating an offer
-- never had a minimum on the server, but editing one (update_offer, 0076) still refused anything under
-- 20 characters, so a nabo could post a short offer and then not save a small change to it. Same function
-- and grants as 0076; only the length check and its message change.

create or replace function update_offer(
  p_listing_id uuid, p_title text, p_category_slug text, p_price_mode price_mode, p_price_minor bigint,
  p_municipality text, p_place text, p_about text, p_services text[], p_availability_text text,
  p_available_weekdays int[], p_equipment_text text, p_experience_months int, p_max_distance_km int,
  p_images text[])
returns void language plpgsql security definer set search_path = public as $$
declare l listings;
begin
  select * into l from listings where id = p_listing_id for update;
  if not found or l.owner_id <> auth.uid() or l.type <> 'SERVICE_OFFER' then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  if length(trim(p_title)) < 5 then raise exception 'Tittelen må ha minst 5 tegn.'; end if;
  if length(trim(coalesce(p_about, ''))) < 10 then raise exception 'Fortell litt mer om hva du kan hjelpe med (minst 10 tegn).'; end if;

  update listings set
    title = trim(p_title), category_slug = p_category_slug, price_mode = p_price_mode,
    price_amount_minor = p_price_minor, municipality = p_municipality, place = p_place,
    edited_at = now(), updated_at = now()
  where id = p_listing_id;

  insert into service_offer_details (listing_id, about, services, availability_text, available_weekdays,
      equipment_text, experience_months, experience_years, max_distance_km)
    values (p_listing_id, trim(p_about), coalesce(p_services, '{}'), nullif(trim(coalesce(p_availability_text, '')), ''),
      coalesce(p_available_weekdays, '{}'), nullif(trim(coalesce(p_equipment_text, '')), ''), p_experience_months, p_experience_months / 12, p_max_distance_km)
  on conflict (listing_id) do update set
    about = excluded.about, services = excluded.services, availability_text = excluded.availability_text,
    available_weekdays = excluded.available_weekdays, equipment_text = excluded.equipment_text,
    experience_months = excluded.experience_months, experience_years = excluded.experience_years,
    max_distance_km = excluded.max_distance_km;

  if p_images is not null then
    delete from listing_images where listing_id = p_listing_id and not (storage_path = any(p_images));
    update listing_images li set ord = x.ord - 1
      from unnest(p_images) with ordinality as x(path, ord)
     where li.listing_id = p_listing_id and li.storage_path = x.path;
    insert into listing_images (listing_id, storage_path, ord)
      select p_listing_id, x.path, x.ord - 1 from unnest(p_images) with ordinality as x(path, ord)
       where not exists (select 1 from listing_images li where li.listing_id = p_listing_id and li.storage_path = x.path);
  end if;
end $$;
revoke all on function update_offer(uuid, text, text, price_mode, bigint, text, text, text, text[], text, int[], text, int, int, text[]) from public, anon;
grant execute on function update_offer(uuid, text, text, price_mode, bigint, text, text, text, text[], text, int[], text, int, int, text[]) to authenticated;
