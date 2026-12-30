-- 0185: Ungdom and Foresatt, final 2027 design (Ny-Ungdomskonto, Ny-UngProfil, Ny-Foresatt).
--
-- 1. The foresatt code lasts 24 hours, as the design tells the youth («Koden gjelder i 24 timer»). It was 7 days
--    (0053); a short-lived code is also safer, since anyone holding it becomes the youth's foresatt.
-- 2. Removing a link tells the other side. Both confirm sheets promise it: «Hen får beskjed om at koblingen er
--    fjernet» (Ungdom jeg følger) and «… får vite at koblingen er fjernet» (youth profile). Before, the row
--    was deleted silently. An open code (no foresatt yet) is removed without a message.
-- 3. guardian_overview carries the link's own id (linkId), so «Slutte å følge» can remove the right link.
--    The body is 0101's, with one key added.
-- 4. my_reviews_awaiting_check: the reviews I have been given that still wait for a moderator (0094). The youth
--    profile shows «1 til kontroll». Only who, which job and when: the words and stars stay hidden until a
--    moderator lets them through, which is the point of checking reviews a youth gets.

-- 1 -------------------------------------------------------------------------------------------------------
create or replace function guardian_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_code text;
begin
  if v_me is null or not is_youth(v_me) then
    raise exception 'Bare ungdomskontoer kan invitere en foresatt.';
  end if;
  delete from guardian_links where youth_id = v_me and guardian_id is null;
  loop
    -- 6 characters without the look-alikes (0/O, 1/I)
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from guardian_links where code = v_code);
  end loop;
  insert into guardian_links (youth_id, code, code_expires_at) values (v_me, v_code, now() + interval '24 hours');
  return v_code;
end $$;
revoke all on function guardian_invite_code() from public, anon;
grant execute on function guardian_invite_code() to authenticated;

-- 2 -------------------------------------------------------------------------------------------------------
create or replace function guardian_unlink(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); g guardian_links; v_name text;
begin
  if v_me is null then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  delete from guardian_links where id = p_id and v_me in (youth_id, guardian_id) returning * into g;
  -- not mine, already gone, or only an open code: nothing to tell anyone
  if not found or g.guardian_id is null then return; end if;
  if v_me = g.youth_id then
    select split_part(display_name, ' ', 1) into v_name from profiles where id = g.youth_id;
    insert into notifications (profile_id, kind, title, body, route)
      values (g.guardian_id, 'MODERATION', 'Koblingen er fjernet',
              coalesce(v_name, 'Ungdommen') || ' har fjernet koblingen. Du får ikke lenger beskjed om avtalene.', '/foresatt');
  else
    select display_name into v_name from profiles where id = g.guardian_id;
    insert into notifications (profile_id, kind, title, body, route)
      values (g.youth_id, 'MODERATION', 'Koblingen er fjernet',
              coalesce(v_name, 'Foresatt') || ' får ikke lenger beskjed om avtalene dine.', '/ung');
  end if;
end $$;
revoke all on function guardian_unlink(uuid) from public, anon;
grant execute on function guardian_unlink(uuid) to authenticated;

-- 3 -------------------------------------------------------------------------------------------------------
create or replace function guardian_overview() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'id', y.id, 'linkId', g.id, 'name', y.display_name, 'age', y.youth_age,
    'agreements', coalesce((select json_agg(json_build_object(
        'title', l.title, 'with', (select display_name from profiles where id = case when p.from_profile_id = y.id then p.to_profile_id else p.from_profile_id end),
        'scheduledAt', s.scheduled_at, 'scheduledText', p.scheduled_text, 'place', l.place)
        order by s.scheduled_at nulls last)
      from proposals p join agreement_snapshots s on s.proposal_id = p.id join listings l on l.id = p.listing_id
     where y.id in (p.from_profile_id, p.to_profile_id) and p.status::text = 'ACCEPTED' and s.cancelled_at is null
       and (s.scheduled_at is null or s.scheduled_at > now() - interval '12 hours')
       and not exists (select 1 from completion_confirmations c where c.agreement_proposal_id = p.id group by c.agreement_proposal_id having count(*) >= 2)), '[]'::json),
    'trip', (select json_build_object('startedAt', t.started_at, 'dueAt', t.due_at, 'checkedInAt', t.checked_in_at, 'alertedAt', t.alerted_at)
               from safe_trips t where t.owner_id = y.id and t.started_at > now() - interval '24 hours'
              order by t.started_at desc limit 1)
  ) order by g.linked_at), '[]'::json)
  from guardian_links g join profiles y on y.id = g.youth_id
  where g.guardian_id = auth.uid();
$$;
revoke all on function guardian_overview() from public, anon;
grant execute on function guardian_overview() to authenticated;

-- 4 -------------------------------------------------------------------------------------------------------
create or replace function my_reviews_awaiting_check() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'id', r.id, 'fromProfileId', r.from_profile_id, 'listingId', r.listing_id, 'createdAt', r.created_at)
    order by r.created_at desc), '[]'::json)
  from reviews r
  where r.to_profile_id = auth.uid() and r.approval = 'PENDING';
$$;
revoke all on function my_reviews_awaiting_check() from public, anon;
grant execute on function my_reviews_awaiting_check() to authenticated;
