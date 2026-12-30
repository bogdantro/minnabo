-- 0135 Arrangement replies «Kommer» / «Kanskje» / «Kan ikke» and «Hvor mange kommer dere?» (design 2027 final, Ny-Arrangement).
--
--   * «Kan ikke» is a real answer now: it is remembered, so the event page still says «Du har svart «Kan ikke»» the next
--     day. It lives in its own table (notice_declines), NOT in notice_signups: every older function that counts or
--     notifies the people in notice_signups (dugnad counts, reminders, the group chat, Denne uka) keeps meaning
--     «Kommer» + «Kanskje» without being rewritten.
--   * notice_signups.party_size: «Hvor mange kommer dere?» (1–8) on a «Kommer». «{n} kommer» counts people, not answers.
--   * The group chat's push now opens the chat itself (/arrangement/<id>/chat); /arrangement/<id> is the event page.

-- ---------------------------------------------------------------------------
-- 1. «Kan ikke»
-- ---------------------------------------------------------------------------
create table if not exists notice_declines (
  notice_id uuid not null references noticeboard_posts(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (notice_id, profile_id)
);
alter table notice_declines enable row level security;
-- only your own «Kan ikke» is ever read back; nobody else needs to see who can't come
drop policy if exists p_notice_declines_read on notice_declines;
create policy p_notice_declines_read on notice_declines for select to authenticated using (profile_id = auth.uid());
revoke insert, update, delete on notice_declines from anon, authenticated;

-- a «Kommer» through the older dugnad button (set_dugnad_signup) replaces an earlier «Kan ikke»
create or replace function clear_notice_decline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from notice_declines where notice_id = new.notice_id and profile_id = new.profile_id;
  return null;
end $$;
revoke all on function clear_notice_decline() from public, anon, authenticated;
drop trigger if exists t_notice_signups_clear_decline on notice_signups;
create trigger t_notice_signups_clear_decline after insert on notice_signups
  for each row execute function clear_notice_decline();

-- ---------------------------------------------------------------------------
-- 2. «Hvor mange kommer dere?»
-- ---------------------------------------------------------------------------
alter table notice_signups add column if not exists party_size int not null default 1;
alter table notice_signups drop constraint if exists notice_signups_party_size_check;
alter table notice_signups add constraint notice_signups_party_size_check check (party_size between 1 and 8);

-- ---------------------------------------------------------------------------
-- 3. set_event_rsvp: 'GOING' (Kommer) / 'MAYBE' (Kanskje) / 'NOT_GOING' (Kan ikke) / null (no answer)
--    Same signature as 0101, so older apps keep working.
-- ---------------------------------------------------------------------------
create or replace function set_event_rsvp(p_notice uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_new boolean;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into n from noticeboard_posts where id = p_notice and hidden_at is null;
  if not found or (n.event_type is null and not n.is_dugnad) then raise exception 'Fant ikke arrangementet.'; end if;
  if n.neighbourhood_id is not null and not is_nabolag_member(n.neighbourhood_id) then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('GOING','MAYBE','NOT_GOING') then raise exception 'Ugyldig svar.'; end if;
  if p_status is not null and (n.done_at is not null or (n.event_at is not null and n.event_at < now())) then
    raise exception 'Arrangementet er over.';
  end if;
  if p_status is null or p_status = 'NOT_GOING' then
    delete from notice_signups where notice_id = p_notice and profile_id = v_me;
    if p_status = 'NOT_GOING' then
      insert into notice_declines (notice_id, profile_id) values (p_notice, v_me) on conflict do nothing;
    else
      delete from notice_declines where notice_id = p_notice and profile_id = v_me;
    end if;
  else
    v_new := not exists (select 1 from notice_signups where notice_id = p_notice and profile_id = v_me);
    insert into notice_signups (notice_id, profile_id, status) values (p_notice, v_me, p_status)
      on conflict (notice_id, profile_id) do update set status = excluded.status,
        -- «Kanskje» is one person; the party size only belongs to a «Kommer»
        party_size = case when excluded.status = 'GOING' then notice_signups.party_size else 1 end;
    delete from notice_declines where notice_id = p_notice and profile_id = v_me;
    if v_new and p_status = 'GOING' and n.author_id <> v_me then
      insert into notifications (profile_id, kind, title, body, route)
        values (n.author_id, 'NOTICE_REPLY'::text::notification_kind, coalesce(first_name(v_me), 'En nabo') || ' kommer',
                '«' || n.title || '»', '/arrangement/' || n.id);
    end if;
  end if;
  return json_build_object(
    'going', (select count(*) from notice_signups where notice_id = p_notice and status = 'GOING'),
    'maybe', (select count(*) from notice_signups where notice_id = p_notice and status = 'MAYBE'),
    'people', (select coalesce(sum(party_size), 0) from notice_signups where notice_id = p_notice and status = 'GOING'));
end $$;
revoke all on function set_event_rsvp(uuid, text) from public, anon;
grant execute on function set_event_rsvp(uuid, text) to authenticated;

-- «Hvor mange kommer dere?»: only on your own «Kommer», 1–8
create or replace function set_event_party(p_notice uuid, p_size int) returns int
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if p_size is null or p_size < 1 or p_size > 8 then raise exception 'Velg mellom 1 og 8.'; end if;
  update notice_signups set party_size = p_size where notice_id = p_notice and profile_id = v_me and status = 'GOING';
  if not found then raise exception 'Svar «Kommer» først.'; end if;
  return (select coalesce(sum(party_size), 0)::int from notice_signups where notice_id = p_notice and status = 'GOING');
end $$;
revoke all on function set_event_party(uuid, int) from public, anon;
grant execute on function set_event_party(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The group chat push opens the chat (the event page has the same link, so older pushes still get there)
-- ---------------------------------------------------------------------------
create or replace function notify_event_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare n noticeboard_posts; v_route text;
begin
  select * into n from noticeboard_posts where id = new.notice_id;
  v_route := '/arrangement/' || new.notice_id || '/chat';
  insert into notifications (profile_id, kind, title, body, route)
  select x.profile_id, 'NOTICE_REPLY'::text::notification_kind, 'Ny melding · ' || n.title,
         coalesce(first_name(new.author_id), 'En nabo') || ': ' || left(new.body, 120), v_route
    from (select n.author_id as profile_id
          union select s.profile_id from notice_signups s where s.notice_id = new.notice_id) x
   where x.profile_id <> new.author_id
     and not is_youth(x.profile_id)
     and not exists (select 1 from notifications o where o.profile_id = x.profile_id and o.route = v_route
                       and o.created_at > now() - interval '20 minutes');
  return null;
end $$;
revoke all on function notify_event_message() from public, anon, authenticated;
