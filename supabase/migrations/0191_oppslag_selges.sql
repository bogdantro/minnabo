-- 0191_oppslag_selges.sql
--  Asked 2027-01-01 (TestFlight): people already sell things on Oppslagstavla as plain posts.
--    1. A «Selges» oppslag, like a small Finn ad: a price in kr or «Gis bort», «Prisen kan diskuteres»,
--       condition, what kind of thing it is, and pickup or delivery. The seller marks it «Solgt».
--       Youth may sell too (the user's decision), so a youth can also start the chat about a sale.
--    2. «Send melding» on a sale opens a private chat with the seller (start_conversation_for_notice); the chat
--       shows the item at the top from the oppslag it belongs to.
--    3. A reply to someone's comment tells that person by name: «X svarte på kommentaren din».
--    4. Notices about an oppslag open its own page, /oppslag/<id>.
--  No payment: MinNabo shows the price only; the app shows the payment note next to it (product rule 4).

-- Stored as a GENERAL oppslag marked is_sale, like an arrangement is GENERAL + event_type (0101): the app in the
-- stores today looks up every kind it gets, and would crash on a kind it has never heard of.
alter table noticeboard_posts add column if not exists is_sale boolean not null default false;
alter table noticeboard_posts add column if not exists sale_price int;
alter table noticeboard_posts add column if not exists sale_free boolean not null default false;
alter table noticeboard_posts add column if not exists sale_negotiable boolean not null default false;
alter table noticeboard_posts add column if not exists sale_condition text;
alter table noticeboard_posts add column if not exists sale_category text;
alter table noticeboard_posts add column if not exists sale_delivery text;
alter table noticeboard_posts add column if not exists sold_at timestamptz;

alter table noticeboard_posts drop constraint if exists noticeboard_sale_price_ok;
-- 10 million kr is far above anything sold between neighbours; stops a typo of many zeros
alter table noticeboard_posts add constraint noticeboard_sale_price_ok check (sale_price is null or sale_price between 0 and 10000000);
alter table noticeboard_posts drop constraint if exists noticeboard_sale_condition_ok;
alter table noticeboard_posts add constraint noticeboard_sale_condition_ok
  check (sale_condition is null or sale_condition in ('NEW', 'LIKE_NEW', 'GOOD', 'USED', 'NEEDS_FIX'));
alter table noticeboard_posts drop constraint if exists noticeboard_sale_category_ok;
alter table noticeboard_posts add constraint noticeboard_sale_category_ok
  check (sale_category is null or sale_category in ('FURNITURE', 'CLOTHES', 'ELECTRONICS', 'SPORT', 'KIDS', 'HOME', 'GARDEN', 'TOOLS', 'VEHICLE', 'OTHER'));
alter table noticeboard_posts drop constraint if exists noticeboard_sale_delivery_ok;
alter table noticeboard_posts add constraint noticeboard_sale_delivery_ok
  check (sale_delivery is null or sale_delivery in ('PICKUP', 'DELIVERY', 'BOTH'));

-- A sale needs a price or «Gis bort»; other kinds carry no sale fields, so an old post never shows a price.
create or replace function noticeboard_sale_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.is_sale then
    new.kind := 'GENERAL';
    new.topic := null;
    if new.sale_free then
      new.sale_price := null;
      new.sale_negotiable := false;
    elsif new.sale_price is null then
      raise exception 'Skriv en pris, eller velg «Gis bort».' using errcode = '23514';
    end if;
  else
    new.sale_price := null;
    new.sale_free := false;
    new.sale_negotiable := false;
    new.sale_condition := null;
    new.sale_category := null;
    new.sale_delivery := null;
    new.sold_at := null;
  end if;
  return new;
end $$;
drop trigger if exists noticeboard_posts_sale_fields on noticeboard_posts;
create trigger noticeboard_posts_sale_fields before insert or update on noticeboard_posts
  for each row execute function noticeboard_sale_fields();

-- «Merk som solgt» / «Ikke solgt likevel»: only the seller.
create or replace function set_notice_sold(p_notice_id uuid, p_sold boolean)
returns noticeboard_posts language plpgsql security definer set search_path = public as $$
declare n noticeboard_posts;
begin
  select * into n from noticeboard_posts where id = p_notice_id and hidden_at is null;
  if not found then raise exception 'Fant ikke oppslaget.'; end if;
  if n.author_id is distinct from auth.uid() then
    raise exception 'Bare den som selger kan endre dette.' using errcode = '42501';
  end if;
  if not n.is_sale then raise exception 'Oppslaget selger ikke noe.'; end if;
  update noticeboard_posts set sold_at = case when p_sold then coalesce(sold_at, now()) else null end
   where id = p_notice_id returning * into n;
  return n;
end $$;
revoke all on function set_notice_sold(uuid, boolean) from public;
grant execute on function set_notice_sold(uuid, boolean) to authenticated;

-- «Send melding»: a youth may ask about a sale (the user's decision 2027-01-01); other oppslag stay adult-only
-- for private chats, as before (0041/0065).
create or replace function start_conversation_for_notice(p_notice_id uuid)
returns conversations language plpgsql security definer set search_path = public as $$
declare n noticeboard_posts; v_me uuid := auth.uid(); v_conv conversations;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  select * into n from noticeboard_posts where id = p_notice_id and hidden_at is null;
  if not found then raise exception 'Fant ikke oppslaget.'; end if;
  if is_youth(v_me) and not n.is_sale then
    raise exception 'Dette er ikke tilgjengelig for ungdomskontoer.' using errcode = '42501';
  end if;
  if n.neighbourhood_id is not null and n.author_id <> v_me and not is_nabolag_member(n.neighbourhood_id) then
    raise exception 'Fant ikke oppslaget.';
  end if;
  if n.author_id = v_me then raise exception 'Du kan ikke svare på ditt eget oppslag.'; end if;
  if exists (select 1 from blocks b
              where (b.by_profile_id = v_me and b.blocked_profile_id = n.author_id)
                 or (b.by_profile_id = n.author_id and b.blocked_profile_id = v_me)) then
    raise exception 'Du kan ikke kontakte denne personen.' using errcode = '42501';
  end if;

  select c.* into v_conv from conversations c
    join conversation_participants a on a.conversation_id = c.id and a.profile_id = v_me
    join conversation_participants b on b.conversation_id = c.id and b.profile_id = n.author_id
   where c.notice_id = p_notice_id limit 1;
  if found then return v_conv; end if;

  insert into conversations (notice_id, notice_title, notice_place)
    values (n.id, n.title, n.place) returning * into v_conv;
  insert into conversation_participants (conversation_id, profile_id)
    values (v_conv.id, v_me), (v_conv.id, n.author_id);
  return v_conv;
end $$;
grant execute on function start_conversation_for_notice(uuid) to authenticated;

-- 3 + 4: the answer trigger from 0110, now naming a reply to a comment, and every notice opens /oppslag/<id>.
create or replace function notice_comment_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare n noticeboard_posts; v_name text; v_recent int; v_parent_author uuid; v_route text;
begin
  select * into n from noticeboard_posts where id = new.notice_id;
  if not found or n.hidden_at is not null then raise exception 'Fant ikke oppslaget.'; end if;
  if n.done_at is not null then raise exception 'Oppslaget er avsluttet.'; end if;
  if exists (select 1 from blocks b
              where (b.by_profile_id = n.author_id and b.blocked_profile_id = new.author_id)
                 or (b.by_profile_id = new.author_id and b.blocked_profile_id = n.author_id)) then
    raise exception 'Du kan ikke svare på dette oppslaget.' using errcode = '42501';
  end if;
  select count(*) into v_recent from notice_comments
   where author_id = new.author_id and created_at > now() - interval '1 minute';
  if v_recent >= 6 then raise exception 'For mange svar. Vent litt og prøv igjen.'; end if;

  select display_name into v_name from profiles where id = new.author_id;
  v_route := '/oppslag/' || n.id || '?svar=1';
  if new.parent_id is not null then
    select c.author_id into v_parent_author from notice_comments c where c.id = new.parent_id;
  end if;

  -- the person whose comment was answered hears it by name – the oppslag's author too, if it was their comment
  if v_parent_author is not null and v_parent_author <> new.author_id
     and exists (select 1 from profiles p where p.id = v_parent_author and p.deleted_at is null and p.suspended_at is null)
     and not exists (select 1 from blocks b
                      where (b.by_profile_id = v_parent_author and b.blocked_profile_id = new.author_id)
                         or (b.by_profile_id = new.author_id and b.blocked_profile_id = v_parent_author)) then
    insert into notifications (profile_id, kind, title, body, route)
      values (v_parent_author, 'NOTICE_REPLY'::text::notification_kind,
              coalesce(v_name, 'En nabo') || ' svarte på kommentaren din',
              '«' || left(n.title, 60) || '»: ' || left(new.body, 100), v_route);
  end if;

  if n.author_id <> new.author_id and n.author_id is distinct from v_parent_author then
    insert into notifications (profile_id, kind, title, body, route)
      values (n.author_id, 'NOTICE_REPLY'::text::notification_kind,
              coalesce(v_name, 'En nabo') || ' svarte på oppslaget ditt',
              '«' || n.title || '»: ' || left(new.body, 100), v_route);
  end if;
  -- everyone else who has answered under the same oppslag hears about the new answer too (0097),
  -- once per oppslag until they have opened it: no new notice while an unread one is waiting
  insert into notifications (profile_id, kind, title, body, route)
  select distinct c.author_id, 'NOTICE_REPLY'::text::notification_kind,
         coalesce(v_name, 'En nabo') || ' svarte også på «' || left(n.title, 60) || '»',
         left(new.body, 120), v_route
    from notice_comments c
    join profiles p on p.id = c.author_id and p.deleted_at is null and p.suspended_at is null
   where c.notice_id = n.id
     and c.author_id <> new.author_id
     and c.author_id <> n.author_id
     and c.author_id is distinct from v_parent_author
     and not exists (select 1 from blocks b
                      where (b.by_profile_id = c.author_id and b.blocked_profile_id = new.author_id)
                         or (b.by_profile_id = new.author_id and b.blocked_profile_id = c.author_id))
     and not exists (select 1 from notifications x
                      where x.profile_id = c.author_id
                        and x.route in (v_route, '/oppslagstavle?oppslag=' || n.id || '&svar=1')
                        and not x.read and x.created_at > now() - interval '7 days');
  return new;
end $$;
