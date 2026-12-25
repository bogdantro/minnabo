-- 0114_security_review.sql
--  Fixes from the security review of 2026-12-25. Each one closes a way round the rules
--  that the app itself never takes, so nothing changes for people using the app normally.
--
--    1. send_proposal: the tilbud must be on the conversation's own listing. Before, a tilbud
--       could name any open oppdrag, and accepting it marked a stranger's oppdrag as taken.
--       It was also a way for a youth account to unlock chatting with an adult who offers help.
--    2. start_conversation_for_listing: a new chat only on a listing the person may see
--       (not removed, hidden, waiting for review, a draft, sent to someone else, or in the
--       followers' head start), never with someone who blocked you or whom you blocked, and
--       a youth account never on another person's «Tilbyr hjelp».
--    3. instant_book: no screen uses it, and it made an accepted avtale on someone's offer
--       without them saying yes. Closed for app users.
--    4. public_listings: an old view that skipped row security and was readable without
--       logging in (removed and hidden listings included). Nothing reads it. Dropped.
--    5. New accounts only through Vipps: Supabase Auth may only create users with the internal
--       Vipps address, so an e-mail or phone sign-up can't skip the Vipps age check.
--    6. Chat attachments: a message can only carry a file from the author's own folder, so a
--       known file name from someone else's chat can't be attached and then read.
--    7. Upload limits on avatars, listing-images and chat-attachments (size + file types).
--    8. Youth accounts see oppdrag, never other people's «Tilbyr hjelp» (rule 5).

-- ---------------------------------------------------------------------------
-- 1. A tilbud belongs to the conversation's listing
-- ---------------------------------------------------------------------------
create or replace function send_proposal(
  p_conversation_id uuid, p_listing_id uuid, p_price_minor bigint,
  p_message text, p_scheduled_text text, p_caveats text, p_client_token text)
returns proposals language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_owner uuid; v_type listing_type; v_to uuid; v_prop proposals; v_recent int;
        v_conv_listing uuid;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;

  -- a retry of the same send returns the first one; only your own, never someone else's
  select * into v_prop from proposals where client_token = p_client_token and from_profile_id = v_me;
  if found then return v_prop; end if;

  if not is_participant(p_conversation_id) then
    raise exception 'Du er ikke deltaker i denne samtalen.'; end if;

  -- the listing comes from the conversation; a different id from the client is refused
  select listing_id into v_conv_listing from conversations where id = p_conversation_id;
  if v_conv_listing is null or v_conv_listing <> p_listing_id then
    raise exception 'Tilbudet må gjelde oppføringen samtalen handler om.' using errcode = '42501';
  end if;

  select owner_id, type into v_owner, v_type from listings where id = p_listing_id;
  select profile_id into v_to from conversation_participants
   where conversation_id = p_conversation_id and profile_id <> v_me limit 1;

  if v_type = 'SERVICE_OFFER' then
    if v_me <> v_owner then
      raise exception 'Det er den som tilbyr hjelpen som sender tilbud her. Skriv en melding om hva du trenger.';
    end if;
  elsif v_me = v_owner then
    raise exception 'Eieren av oppføringen kan ikke sende tilbud på den.';
  end if;

  select count(*) into v_recent from proposals
   where from_profile_id = v_me and created_at > now() - interval '1 minute';
  perform rate_check(v_recent, 5, 'tilbud');

  insert into proposals (listing_id, conversation_id, from_profile_id, to_profile_id,
      price_amount_minor, message, scheduled_text, caveats, status, client_token)
    values (p_listing_id, p_conversation_id, v_me, v_to,
      p_price_minor, nullif(p_message,''), nullif(p_scheduled_text,''),
      nullif(p_caveats,''), 'SENT', p_client_token)
    returning * into v_prop;

  insert into messages (conversation_id, author_id, kind, proposal_id, text)
    values (p_conversation_id, v_me, 'PROPOSAL', v_prop.id, '');

  perform notify(v_to, 'NEW_OFFER', 'Nytt tilbud',
    'Du har fått et nytt tilbud.', '/tilbud/' || v_prop.id);
  return v_prop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. A new chat only where the person may be
-- ---------------------------------------------------------------------------
create or replace function start_conversation_for_listing(p_listing_id uuid)
returns conversations language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); l listings; v_conv conversations;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  select * into l from listings where id = p_listing_id;
  if not found then raise exception 'Fant ikke oppføringen.'; end if;
  if l.owner_id = v_me then raise exception 'Du kan ikke kontakte deg selv.'; end if;

  -- an existing chat always opens again (old avtaler, a listing that has since closed)
  select c.* into v_conv from conversations c
    join conversation_participants a on a.conversation_id = c.id and a.profile_id = v_me
    join conversation_participants b on b.conversation_id = c.id and b.profile_id = l.owner_id
   where c.listing_id = p_listing_id limit 1;
  if found then return v_conv; end if;

  -- the same rules as reading the listing (p_listings_read, 0086): what you can't see,
  -- you can't start a chat on – and the answer doesn't tell whether it exists
  if l.status::text in ('DRAFT', 'REMOVED') or coalesce(l.admin_hidden, false) or coalesce(l.pending_review, false)
     or (l.invited_profile_id is not null and l.invited_profile_id <> v_me)
     or (l.first_to_followed_until is not null and l.first_to_followed_until > now() and not is_followed_by(l.owner_id)) then
    raise exception 'Fant ikke oppføringen.';
  end if;

  if exists (select 1 from blocks
              where (by_profile_id = v_me and blocked_profile_id = l.owner_id)
                 or (by_profile_id = l.owner_id and blocked_profile_id = v_me)) then
    raise exception 'Du kan ikke kontakte denne naboen.' using errcode = '42501';
  end if;

  if l.type::text = 'SERVICE_OFFER' and is_youth(v_me) then
    raise exception 'Med ungdomskonto kan du gi tilbud på oppdrag, men ikke kontakte andre som tilbyr hjelp.'
      using errcode = '42501';
  end if;

  insert into conversations (listing_id) values (p_listing_id) returning * into v_conv;
  insert into conversation_participants (conversation_id, profile_id)
    values (v_conv.id, v_me), (v_conv.id, l.owner_id);
  return v_conv;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Direktebooking: not used by the app, and it accepted on the helper's behalf
-- ---------------------------------------------------------------------------
revoke all on function instant_book(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. The old public_listings view
-- ---------------------------------------------------------------------------
drop view if exists public_listings;

-- ---------------------------------------------------------------------------
-- 5. New accounts only through vipps-login
-- ---------------------------------------------------------------------------
-- vipps-login creates every user with an internal «<uuid>@vipps.minnabo.invalid» address after
-- the age check. Supabase Auth (role supabase_auth_admin) creating anything else means someone
-- used e-mail/phone sign-up with the public key. Inserts by the website or the dashboard's SQL
-- editor (as postgres) are not touched.
create or replace function only_vipps_signups() returns trigger
language plpgsql as $$
begin
  if current_user::text = 'supabase_auth_admin'
     and coalesce(new.email, '') not like '%@vipps.minnabo.invalid' then
    raise exception 'MinNabo-kontoer opprettes bare med Vipps.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists t_only_vipps_signups on auth.users;
create trigger t_only_vipps_signups before insert on auth.users
  for each row execute function only_vipps_signups();

-- ---------------------------------------------------------------------------
-- 6. A chat attachment must come from the author's own folder
-- ---------------------------------------------------------------------------
-- Uploads go to chat-attachments/<own id>/… (storage policy, 0004). can_read_chat_attachment
-- lets everyone in a conversation read what is attached there, so the path must be the author's.
create or replace function messages_attachment_owner() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and new.attachment_path is not null
     and split_part(chat_attachment_path(new.attachment_path), '/', 1) <> new.author_id::text then
    raise exception 'Vedlegget må være lastet opp av deg.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists t_messages_attachment_owner on messages;
create trigger t_messages_attachment_owner before insert or update of attachment_path on messages
  for each row execute function messages_attachment_owner();

-- ---------------------------------------------------------------------------
-- 7. Upload limits – the same as the app's (src/lib/uploads.ts) with some room
-- ---------------------------------------------------------------------------
-- Photos are made JPEG in the app before upload; png/webp are allowed for the website.
update storage.buckets
   set file_size_limit = 10 * 1024 * 1024,  -- 10 MB
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id in ('avatars', 'listing-images');

-- Chat: photos, talemeldinger (m4a, aac, webm, caf), 15-second videos (40 MB) and PDFs (10 MB).
update storage.buckets
   set file_size_limit = 40 * 1024 * 1024,  -- 40 MB, the video limit
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/*',
                                  'video/mp4', 'video/quicktime', 'application/pdf']
 where id = 'chat-attachments';

-- ---------------------------------------------------------------------------
-- 8. Youth accounts read oppdrag, not other people's «Tilbyr hjelp»
-- ---------------------------------------------------------------------------
-- (select …) so the youth check runs once per query, not once per row
drop policy if exists p_listings_read on listings;
create policy p_listings_read on listings for select to authenticated
  using (
    ((status <> 'REMOVED' and not admin_hidden)
      and (invited_profile_id is null or invited_profile_id = auth.uid())
      and (first_to_followed_until is null or first_to_followed_until <= now() or is_followed_by(owner_id))
      and (type::text <> 'SERVICE_OFFER' or not (select is_youth(auth.uid()))))
    or owner_id = auth.uid()
    or is_admin()
  );
