-- =============================================================================
-- MinNabo – complete Supabase database schema (reference)
-- =============================================================================
--
-- What this is
--   The state of the database after every migration in supabase/migrations
--   (0001_schema.sql … 0114_security_review.sql) has run, in one file.
--   Produced by replaying all 114 migrations, in order, on a scratch Postgres with the
--   Supabase stand-ins (the same setup as scripts/test-migrations.sh) and dumping the
--   result (pg_dump --schema-only --schema=public), plus the parts outside `public`
--   read from the same database: auth triggers, storage buckets + policies, realtime
--   publication, pg_cron jobs and the category seed rows. Regenerated 2026-12-25.
--
-- What this is NOT
--   Not a migration. Do not run it against the live project – change the
--   database with a new file in supabase/migrations instead, then regenerate
--   this file. supabase/migrations stays the source of truth. Which migrations are
--   applied on the hosted project is tracked in docs/LEFT_OUT.md.
--   0054_website.sql and 0062_website.sql come from the website repo (minnaboweb);
--   the website's own schema `web` is not dumped here – only `public`.
--
-- Supabase-managed parts this schema relies on (not defined here)
--   * schemas auth, storage, extensions, net, cron, realtime
--   * roles anon, authenticated, service_role, supabase_auth_admin
--   * auth.uid(), auth.users, storage.buckets, storage.objects, storage.foldername()
--   * extensions: pgcrypto, pg_net (push via net.http_post), pg_cron (scheduled jobs)
--   * app_secrets rows 'functions_url' and 'push_secret' (set by hand, see 0039)
--
-- Contents
--   1. public schema: 13 enums, 121 tables, 6 views, 373 functions,
--      108 triggers, 57 indexes (plus primary/unique keys),
--      foreign keys, row level security + 111 policies
--   2. Triggers on auth.users
--   3. Storage buckets and storage.objects policies
--   4. Realtime publication
--   5. Scheduled jobs (pg_cron)
--   6. Seed data: categories
-- =============================================================================

-- =============================================================================
-- 1. public schema
-- =============================================================================

--
-- PostgreSQL database dump
--

-- Dumped from database version 17.2
-- Dumped by pg_dump version 17.2


--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: business_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.business_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED'
);


--
-- Name: listing_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.listing_status AS ENUM (
    'DRAFT',
    'PUBLISHED',
    'RECEIVING_OFFERS',
    'OFFER_ACCEPTED',
    'AGREED',
    'IN_PROGRESS',
    'COMPLETION_SENT',
    'COMPLETED',
    'REVIEWED',
    'CANCELLED',
    'EXPIRED',
    'REMOVED',
    'ACTIVE',
    'PAUSED',
    'ARCHIVED'
);


--
-- Name: listing_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.listing_type AS ENUM (
    'TASK_REQUEST',
    'SERVICE_OFFER'
);


--
-- Name: message_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.message_kind AS ENUM (
    'TEXT',
    'PROPOSAL',
    'SYSTEM',
    'IMAGE',
    'AUDIO'
);


--
-- Name: notice_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.notice_kind AS ENUM (
    'GIVEAWAY',
    'LOST_FOUND',
    'TOOL_LEND',
    'GENERAL'
);


--
-- Name: notification_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.notification_kind AS ENUM (
    'NEW_MESSAGE',
    'NEW_OFFER',
    'OFFER_CHANGED',
    'OFFER_WITHDRAWN',
    'OFFER_ACCEPTED',
    'OFFER_DECLINED',
    'AGREED_TIME',
    'COMPLETION_REQUESTED',
    'REVIEW_RECEIVED',
    'MODERATION',
    'AGREEMENT_CANCELLED',
    'NEW_MATCH',
    'NOTICE_REPLY',
    'NABOLAG_POST',
    'JOB_DAY',
    'NO_SHOW'
);


--
-- Name: price_mode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.price_mode AS ENUM (
    'FIXED',
    'BUDGET',
    'FROM',
    'BY_AGREEMENT',
    'HOURLY'
);


--
-- Name: proposal_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.proposal_status AS ENUM (
    'DRAFT',
    'SENT',
    'WITHDRAWN',
    'DECLINED',
    'ACCEPTED',
    'REVISION_PENDING',
    'CANCELLED'
);


--
-- Name: purpose; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.purpose AS ENUM (
    'NEED_HELP',
    'WANT_JOBS',
    'BOTH'
);


--
-- Name: report_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.report_status AS ENUM (
    'OPEN',
    'RESOLVED'
);


--
-- Name: report_target; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.report_target AS ENUM (
    'USER',
    'LISTING',
    'PROPOSAL',
    'MESSAGE',
    'REVIEW',
    'NOTICE',
    'COMMENT'
);


--
-- Name: task_recurrence; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.task_recurrence AS ENUM (
    'WEEKLY',
    'BIWEEKLY',
    'MONTHLY'
);


--
-- Name: verification_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.verification_kind AS ENUM (
    'PHONE',
    'EMAIL',
    'BUSINESS'
);


--
-- Name: account_last_active(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.account_last_active(p_profile uuid) RETURNS timestamp with time zone
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select greatest(
    u.created_at,
    u.last_sign_in_at,
    (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'utc'))
       from auth.sessions s where s.user_id = u.id))
    from auth.users u where u.id = p_profile;
$$;


--
-- Name: accounts_awaiting_auth_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.accounts_awaiting_auth_delete() RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.id from profiles p join auth.users u on u.id = p.id
   where p.deleted_at is not null and u.deleted_at is null
   limit 200;
$$;


--
-- Name: add_event_item(uuid, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_event_item(p_notice uuid, p_label text, p_needed integer DEFAULT NULL::integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_id uuid;
begin
  select * into n from noticeboard_posts where id = p_notice;
  if not found or n.event_type is null or not can_see_notice(p_notice) then raise exception 'Fant ikke arrangementet.'; end if;
  if p_needed is not null and n.author_id <> v_me then raise exception 'Bare arrangøren kan legge til frivillige oppgaver.' using errcode = '42501'; end if;
  if (select count(*) from event_items where notice_id = p_notice) >= 30 then raise exception 'Listen er full.'; end if;
  insert into event_items (notice_id, label, needed, created_by) values (p_notice, trim(p_label), p_needed, v_me) returning id into v_id;
  return v_id;
end $$;


--
-- Name: add_event_photo(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_event_photo(p_notice uuid, p_path text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_id uuid;
begin
  select * into n from noticeboard_posts where id = p_notice;
  if not found or n.event_type is null or not can_see_notice(p_notice) then raise exception 'Fant ikke arrangementet.'; end if;
  if n.event_at is null or n.event_at > now() then raise exception 'Bilder kan legges til når arrangementet har startet.'; end if;
  if n.author_id <> v_me and not exists (select 1 from notice_signups r where r.notice_id = p_notice and r.profile_id = v_me and r.status = 'GOING') then
    raise exception 'Bare de som kom kan legge til bilder.' using errcode = '42501';
  end if;
  if (select count(*) from event_photos where notice_id = p_notice and profile_id = v_me) >= 20 then raise exception 'Du kan legge til 20 bilder.'; end if;
  insert into event_photos (notice_id, profile_id, path) values (p_notice, v_me, p_path) returning id into v_id;
  return v_id;
end $$;


--
-- Name: admin_businesses(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_businesses() RETURNS TABLE(profile_id uuid, org_nr text, company_name text, contact_person text, email text, phone text, category_slugs text[], status text, created_at timestamp with time zone, decided_at timestamp with time zone)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  return query
    select b.profile_id, b.org_nr, b.company_name, b.contact_person, b.email, b.phone,
           b.category_slugs, b.status::text, b.created_at, b.decided_at
      from business_profiles b
     where b.status = 'PENDING' or b.decided_at > now() - interval '30 days'
     order by b.created_at;
end $$;


--
-- Name: admin_decide_business(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_decide_business(p_profile_id uuid, p_approve boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  perform moderation_decide_business(p_profile_id, p_approve);
end $$;


--
-- Name: admin_decide_report(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_decide_report(p_report_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  perform moderation_decide_report(p_report_id, p_outcome, auth.uid());
end $$;


--
-- Name: admin_flagged_listings(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_flagged_listings() RETURNS TABLE(id uuid, title text, category_slug text, report_count integer, last_reason text, hidden boolean)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  return query
    select l.id, l.title, l.category_slug, count(r.id)::int,
           (select r2.reason from reports r2 where r2.target_type = 'LISTING' and r2.target_id = l.id::text
             order by r2.created_at desc limit 1),
           l.admin_hidden
      from listings l
      join reports r on r.target_type = 'LISTING' and r.target_id = l.id::text
     group by l.id
     order by max(r.created_at) desc
     limit 100;
end $$;


--
-- Name: admin_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_guard() RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not is_admin() then raise exception 'Kun administratorer.' using errcode = '42501'; end if;
end $$;


--
-- Name: admin_overview(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_overview() RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  return json_build_object(
    'open_reports', (select count(*) from reports where status = 'OPEN'),
    'pending_businesses', (select count(*) from business_profiles where status = 'PENDING'),
    'new_users_today', (select count(*) from profiles
        where deleted_at is null and created_at >= date_trunc('day', now() at time zone 'Europe/Oslo') at time zone 'Europe/Oslo'),
    'active_listings', (select count(*) from listings
        where not admin_hidden and status in ('PUBLISHED','RECEIVING_OFFERS','ACTIVE'))
  );
end $$;


--
-- Name: admin_partners(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_partners() RETURNS TABLE(id uuid, name text, blurb text, municipality text, main boolean, active boolean, hero boolean)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  return query
    select p.id, p.name, p.blurb, p.municipality,
           exists (select 1 from partner_placements pp
                    where pp.partner_id = p.id and pp.surface = 'fellesskap' and pp.active),
           p.active,
           p.local_hero
      from partners p order by p.name;
end $$;


--
-- Name: admin_reopen_report(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_reopen_report(p_report_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  perform moderation_reopen_report(p_report_id);
end $$;


--
-- Name: admin_report_attachments(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_report_attachments() RETURNS TABLE(report_id uuid, path text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  return query select r.id, r.attachment_path from reports r where r.attachment_path is not null;
end $$;


--
-- Name: admin_reports(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_reports() RETURNS TABLE(id uuid, target_type text, target_id text, reason text, details text, target_text text, by_name text, created_at timestamp with time zone, status text, outcome text, resolved_at timestamp with time zone)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  return query
    select r.id, r.target_type::text, r.target_id, r.reason, r.details,
           report_target_text(r.target_type, r.target_id),
           coalesce(p.display_name, 'Slettet bruker'), r.created_at, r.status::text, r.outcome, r.resolved_at
      from reports r left join profiles p on p.id = r.by_profile_id
     where r.status = 'OPEN' or r.resolved_at > now() - interval '14 days'
     order by r.created_at desc
     limit 200;
end $$;


--
-- Name: admin_set_listing_hidden(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_listing_hidden(p_listing_id uuid, p_hidden boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  perform moderation_set_listing_hidden(p_listing_id, p_hidden);
end $$;


--
-- Name: admin_set_main_partner(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_main_partner(p_partner_id uuid, p_main boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  if p_main then
    perform pg_advisory_xact_lock(hashtext('minnabo.hovedpartner_slots'));
    if hovedpartner_taken(p_partner_id) >= setting_int('partners.max_hovedpartnere', 4) then
      raise exception 'Maks % hovedpartnere.', setting_int('partners.max_hovedpartnere', 4);
    end if;
    update partner_placements set active = true where partner_id = p_partner_id and surface = 'fellesskap';
    if not found then
      insert into partner_placements (partner_id, surface, headline, active)
        values (p_partner_id, 'fellesskap', 'Hovedpartner', true);
    end if;
    -- a hovedpartner is not also a lokal helt
    update partners set active = true, local_hero = false where id = p_partner_id;
  else
    update partner_placements set active = false where partner_id = p_partner_id and surface = 'fellesskap';
  end if;
end $$;


--
-- Name: admin_set_partner_active(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_partner_active(p_partner_id uuid, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  update partners set active = p_active where id = p_partner_id;
end $$;


--
-- Name: admin_set_partner_hero(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_partner_hero(p_partner_id uuid, p_hero boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  update partners set local_hero = p_hero, active = active or p_hero where id = p_partner_id;
end $$;


--
-- Name: admin_set_suspended(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_suspended(p_profile_id uuid, p_suspended boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  if p_profile_id = auth.uid() then raise exception 'Du kan ikke suspendere deg selv.'; end if;
  perform moderation_set_suspended(p_profile_id, p_suspended);
end $$;


--
-- Name: admin_users(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_users(p_q text DEFAULT ''::text) RETURNS TABLE(id uuid, display_name text, initials text, avatar_path text, place text, municipality text, member_since text, rating numeric, rating_count integer, suspended boolean, role text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_q text := '%' || lower(trim(coalesce(p_q, ''))) || '%';
begin
  perform admin_guard();
  return query
    select p.id, p.display_name, p.initials, p.avatar_path, p.place, p.municipality,
           p.member_since, pr.average, coalesce(pr.count, 0), p.suspended_at is not null, p.role
      from profiles p left join profile_ratings pr on pr.profile_id = p.id
     where p.deleted_at is null
       and lower(p.display_name || ' ' || coalesce(p.place, '') || ' ' || coalesce(p.municipality, '')) like v_q
     order by p.suspended_at desc nulls last, p.created_at desc
     limit 100;
end $$;


--
-- Name: admin_waitlist(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_waitlist() RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not is_admin() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  return coalesce((select json_agg(json_build_object('kommune', kommune, 'count', n) order by n desc, kommune)
                     from (select kommune, count(*) as n from kommune_waitlist group by kommune) x), '[]'::json);
end $$;


--
-- Name: admin_week_stats(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_week_stats(p_day date DEFAULT NULL::date) RETURNS TABLE(stat_day date, n_listings integer, n_offers integer, n_completed integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_mon date := date_trunc('week', coalesce(p_day, (now() at time zone 'Europe/Oslo')::date))::date;
begin
  perform admin_guard();
  return query
    select d::date,
      (select count(*)::int from listings l
        where l.type = 'TASK_REQUEST' and l.status <> 'DRAFT'
          and (l.created_at at time zone 'Europe/Oslo')::date = d::date),
      (select count(*)::int from proposals p
        where p.status <> 'DRAFT' and (p.created_at at time zone 'Europe/Oslo')::date = d::date),
      (select count(*)::int from (
          select c.agreement_proposal_id, max(c.confirmed_at) as at
            from completion_confirmations c group by c.agreement_proposal_id having count(*) >= 2
        ) done where (done.at at time zone 'Europe/Oslo')::date = d::date)
    from generate_series(v_mon, v_mon + 6, interval '1 day') d
    order by 1;
end $$;


--
-- Name: agreement_cancelled_by(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.agreement_cancelled_by() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.cancelled_at is not null and old.cancelled_at is null then
    new.cancelled_by := auth.uid();
  end if;
  return new;
end $$;


--
-- Name: agreement_copy_schedule(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.agreement_copy_schedule() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  select p.scheduled_at, p.duration_text into new.scheduled_at, new.duration_text
    from proposals p where p.id = new.proposal_id;
  return new;
end $$;




--
-- Name: listing_questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    listing_id uuid NOT NULL,
    author_id uuid NOT NULL,
    body text NOT NULL,
    answer text,
    answered_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listing_questions_answer_check CHECK (((answer IS NULL) OR ((char_length(btrim(answer)) >= 1) AND (char_length(btrim(answer)) <= 500)))),
    CONSTRAINT listing_questions_body_check CHECK (((char_length(btrim(body)) >= 3) AND (char_length(btrim(body)) <= 300)))
);


--
-- Name: answer_listing_question(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.answer_listing_question(p_id uuid, p_answer text) RETURNS public.listing_questions
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); q listing_questions; l listings; v_answer text := btrim(coalesce(p_answer, ''));
begin
  select * into q from listing_questions where id = p_id for update;
  if not found then raise exception 'Fant ikke spørsmålet.'; end if;
  select * into l from listings where id = q.listing_id;
  if l.owner_id is distinct from v_me then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if char_length(v_answer) = 0 then raise exception 'Skriv et svar.'; end if;
  if char_length(v_answer) > 500 then raise exception 'Svaret kan være på maks 500 tegn.'; end if;
  if has_banned_word(v_answer) then raise exception 'Teksten inneholder ord som ikke er tillatt.'; end if;

  update listing_questions set answer = v_answer, answered_at = now() where id = p_id returning * into q;
  perform notify(q.author_id, 'NEW_MESSAGE', 'Spørsmålet ditt er besvart',
    '«' || l.title || '»: ' || left(v_answer, 120), '/oppdrag/' || l.id || '?sporsmal=1');
  return q;
end $$;


--
-- Name: area_photo_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.area_photo_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if (select count(*) from area_photos where profile_id = new.profile_id and created_at > now() - interval '7 days') >= 2 then
    raise exception 'Du kan sende inn 2 bilder i uka.';
  end if;
  return new;
end $$;


--
-- Name: area_photos_week(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.area_photos_week(p_municipality text) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(x order by x.likes desc, x."createdAt"), '[]'::json) from (
    select a.id, a.path, a.caption, first_name(a.profile_id) as "by", a.profile_id as "profileId", a.created_at as "createdAt",
           (select count(*) from area_photo_likes l where l.photo_id = a.id)::int as likes,
           exists (select 1 from area_photo_likes l where l.photo_id = a.id and l.profile_id = auth.uid()) as mine
      from area_photos a
     where a.municipality = p_municipality and a.hidden_at is null and a.created_at > now() - interval '7 days') x;
$$;


--
-- Name: ask_listing_question(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ask_listing_question(p_listing_id uuid, p_body text) RETURNS public.listing_questions
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); l listings; v_body text := btrim(coalesce(p_body, '')); v_recent int; v_row listing_questions;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if is_youth(v_me) then raise exception 'Ungdomskontoer kan ikke stille spørsmål her.' using errcode = '42501'; end if;
  select * into l from listings where id = p_listing_id;
  if not found or not is_open_listing(p_listing_id) then
    raise exception 'Oppføringen tar ikke imot spørsmål nå.';
  end if;
  if l.type::text <> 'SERVICE_OFFER' then raise exception 'Spørsmål kan bare stilles på «Tilbyr hjelp».'; end if;
  if l.owner_id = v_me then raise exception 'Du kan ikke stille spørsmål på din egen oppføring.'; end if;
  if char_length(v_body) < 3 then raise exception 'Skriv litt mer.'; end if;
  if char_length(v_body) > 300 then raise exception 'Spørsmålet kan være på maks 300 tegn.'; end if;
  if has_banned_word(v_body) then raise exception 'Teksten inneholder ord som ikke er tillatt.'; end if;
  if exists (select 1 from blocks b where (b.by_profile_id = l.owner_id and b.blocked_profile_id = v_me)
                                       or (b.by_profile_id = v_me and b.blocked_profile_id = l.owner_id)) then
    raise exception 'Du kan ikke stille spørsmål her.' using errcode = '42501';
  end if;
  select count(*) into v_recent from listing_questions
   where author_id = v_me and created_at > now() - interval '1 hour';
  perform rate_check(v_recent, 8, 'spørsmål');

  insert into listing_questions (listing_id, author_id, body) values (p_listing_id, v_me, v_body)
    returning * into v_row;
  perform notify(l.owner_id, 'NEW_MESSAGE', 'Nytt spørsmål til deg',
    '«' || l.title || '»: ' || left(v_body, 120), '/oppdrag/' || l.id || '?sporsmal=1');
  return v_row;
end $$;


--
-- Name: ask_other_offers(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ask_other_offers(p_from uuid, p_listing uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare o record; v_title text; v_type listing_type; v_n int := 0;
begin
  select title, type into v_title, v_type from listings where id = p_listing;
  if v_type = 'SERVICE_OFFER' then return 0; end if;
  for o in
    select id, from_profile_id from proposals
     where listing_id = p_listing and id <> p_from and status in ('SENT','REVISION_PENDING')
  loop
    update proposals set rescue_from = p_from, rescue_asked_at = now(), available_today_at = null where id = o.id;
    perform notify(o.from_profile_id, 'OFFER_CHANGED', 'Oppdraget er ledig igjen',
      '«' || coalesce(v_title, 'Oppdraget') || '» trengs i dag. Gjelder tilbudet ditt fortsatt?',
      '/tilbud/' || o.id || '?ledig=1');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;


--
-- Name: auto_archive_conversations(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.auto_archive_conversations() RETURNS integer
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with x as (
    update conversation_participants cp set archived_at = now()
      from conversations c, listings l
     where cp.conversation_id = c.id and l.id = c.listing_id and cp.archived_at is null
       and l.status::text in ('COMPLETED', 'REVIEWED', 'CANCELLED', 'EXPIRED', 'REMOVED', 'ARCHIVED')
       and c.last_message_at < now() - interval '30 days'
       and coalesce((select auto_archive from profile_settings s where s.profile_id = cp.profile_id), true)
     returning 1)
  select count(*)::int from x;
$$;


--
-- Name: badge_count(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.badge_count(p_profile uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select (
    (select count(*) from notifications n where n.profile_id = p_profile and not n.read)
    +
    (select count(*) from conversation_participants cp
      where cp.profile_id = p_profile
        and exists (select 1 from messages m
                     where m.conversation_id = cp.conversation_id
                       and m.author_id <> p_profile and m.kind <> 'SYSTEM'
                       and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)))
  )::int;
$$;


--
-- Name: block_banned_words(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.block_banned_words() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_row jsonb := to_jsonb(new);
begin
  -- tg_argv starts at 0
  for i in 0 .. tg_nargs - 1 loop
    if has_banned_word(v_row ->> tg_argv[i]) then
      raise exception 'Teksten inneholder ord som ikke er tillatt på MinNabo.';
    end if;
  end loop;
  return new;
end $$;


--
-- Name: block_suspended_writes(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.block_suspended_writes() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is not null and exists (
    select 1 from profiles where id = auth.uid() and suspended_at is not null
  ) then
    raise exception 'Kontoen din er suspendert. Kontakt MinNabo.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: block_youth_listing_insert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.block_youth_listing_insert() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is null or not is_youth(auth.uid()) then return new; end if;
  if new.type::text <> 'SERVICE_OFFER' then
    raise exception 'Med ungdomskonto kan du fortelle hva du kan hjelpe med, men ikke legge ut oppdrag.'
      using errcode = '42501';
  end if;
  if not youth_offer_category(new.category_slug) then
    raise exception 'Velg hage, dyrepass, datahjelp eller snømåking.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: block_youth_listing_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.block_youth_listing_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is not null and new.owner_id = auth.uid() and is_youth(auth.uid()) then
    if old.type::text <> 'SERVICE_OFFER' or new.type::text <> 'SERVICE_OFFER' then
      raise exception 'Dette er ikke tilgjengelig for ungdomskontoer.' using errcode = '42501';
    end if;
    if new.category_slug is distinct from old.category_slug and not youth_offer_category(new.category_slug) then
      raise exception 'Velg hage, dyrepass, datahjelp eller snømåking.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;


--
-- Name: block_youth_writes(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.block_youth_writes() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is not null and is_youth(auth.uid()) then
    raise exception 'Dette er ikke tilgjengelig for ungdomskontoer.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: buddy_signup(text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.buddy_signup(p_program text, p_role text, p_note text DEFAULT ''::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if p_program = 'VENNETJENESTE' and is_youth(v_me) then
    raise exception 'Vennetjenesten er for voksne.' using errcode = '42501';
  end if;
  insert into buddy_signups (profile_id, program, role, note) values (v_me, p_program, p_role, left(coalesce(p_note, ''), 300))
    on conflict (profile_id, program) do update set role = excluded.role, note = excluded.note, created_at = now(), paired_at = null;
  -- MinNabo pairs people by hand: a short note in the MinNabo thread tells the person what happens next
  insert into notifications (profile_id, kind, title, body, route)
    values (v_me, 'NABOLAG_POST'::text::notification_kind,
            case p_program when 'SPRAKVENN' then 'Du er påmeldt Språkvenn' else 'Du er påmeldt Vennetjenesten' end,
            'MinNabo finner en nabo som passer og tar kontakt med deg i MinNabo-tråden.', '/minnabo');
end $$;


--
-- Name: bump_completed_counter(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bump_completed_counter() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_from uuid; v_to uuid;
begin
  -- exactly when the second party confirms (both have confirmed now)
  if (select count(*) from completion_confirmations
       where agreement_proposal_id = new.agreement_proposal_id) <> 2 then
    return new;
  end if;
  select from_profile_id, to_profile_id into v_from, v_to
    from proposals where id = new.agreement_proposal_id;
  update profiles set reliability_completed = reliability_completed + 1
   where id in (v_from, v_to);
  return new;
end $$;


--
-- Name: bump_conversation(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bump_conversation() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update conversations set
    last_message_at = new.created_at,
    last_message_preview = case new.kind::text
      when 'TEXT' then left(new.text, 120)
      when 'IMAGE' then '📷 Bilde'
      when 'AUDIO' then '🎤 Talemelding'
      when 'PROPOSAL' then 'Sendte et tilbud'
      else left(coalesce(new.text, ''), 120) end
  where id = new.conversation_id
    -- an older message arriving late (offline outbox) must not replace a newer preview
    and last_message_at <= new.created_at;
  return new;
end $$;


--
-- Name: bump_no_show_counter(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bump_no_show_counter() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update profiles
     set reliability_no_shows = reliability_no_shows + 1
   where id = new.reported_id;
  return new;
end;
$$;


--
-- Name: bump_partners_version(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bump_partners_version() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into app_settings(key, value, updated_at) values ('partners.version', to_jsonb(now()::text), now())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
  return null;
end $$;


--
-- Name: call_send_push(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.call_send_push(p_body jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'extensions'
    AS $$
declare v_url text; v_secret text;
begin
  select value into v_url from app_secrets where key = 'functions_url';
  select value into v_secret from app_secrets where key = 'push_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/send-push',
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret));
exception when others then
  -- a push that can't be queued must never block the write that caused it
  null;
end $$;


--
-- Name: call_snow_alert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.call_snow_alert() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'extensions'
    AS $$
declare v_url text; v_secret text;
begin
  select value into v_url from app_secrets where key = 'functions_url';
  select value into v_secret from app_secrets where key = 'push_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/snow-alert',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret));
exception when others then
  null;
end $$;


--
-- Name: can_read_chat_attachment(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_read_chat_attachment(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select auth.uid() is not null and (
    split_part(p_name, '/', 1) = auth.uid()::text
    or exists (select 1 from messages m
                where m.attachment_path = p_name
                  and is_participant(m.conversation_id))
  );
$$;


--
-- Name: can_see_notice(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_see_notice(p_notice uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from noticeboard_posts n where n.id = p_notice and n.hidden_at is null
                   and (n.neighbourhood_id is null or n.author_id = auth.uid() or is_nabolag_member(n.neighbourhood_id)));
$$;


--
-- Name: can_use_event_chat(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_use_event_chat(p_notice uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select auth.uid() is not null and not is_youth(auth.uid()) and exists (
    select 1 from noticeboard_posts n
     where n.id = p_notice and n.hidden_at is null and (n.event_type is not null or n.is_dugnad)
       and (n.event_at is null or n.event_at > now() - interval '7 days')
       and (n.author_id = auth.uid() or exists (select 1 from notice_signups s where s.notice_id = n.id and s.profile_id = auth.uid())));
$$;


--
-- Name: proposals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proposals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    listing_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    from_profile_id uuid NOT NULL,
    to_profile_id uuid NOT NULL,
    price_amount_minor bigint NOT NULL,
    price_currency text DEFAULT 'NOK'::text NOT NULL,
    message text,
    scheduled_text text,
    caveats text,
    status public.proposal_status DEFAULT 'SENT'::public.proposal_status NOT NULL,
    client_token text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    edited_at timestamp with time zone,
    scheduled_at timestamp with time zone,
    duration_text text,
    responded_at timestamp with time zone,
    seen_at timestamp with time zone,
    expires_at timestamp with time zone,
    rescue_from uuid,
    rescue_asked_at timestamp with time zone,
    available_today_at timestamp with time zone
);


--
-- Name: cancel_agreement(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_agreement(p_proposal_id uuid, p_reason text DEFAULT NULL::text) RETURNS public.proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; v_actor text; v_other uuid; v_reason text; s agreement_snapshots;
        v_late boolean;
begin
  select * into p from proposals where id = p_proposal_id;
  if not found then raise exception 'Fant ikke tilbudet.'; end if;
  if not is_participant(p.conversation_id) then raise exception 'Ikke tilgang.'; end if;

  if v_me = p.from_profile_id then v_actor := 'PROPOSER'; v_other := p.to_profile_id;
  elsif v_me = p.to_profile_id then v_actor := 'RECIPIENT'; v_other := p.from_profile_id;
  else raise exception 'Feil rolle for denne handlingen.';
  end if;

  select * into s from agreement_snapshots where proposal_id = p.id;
  -- the helper calls it off close to the job: the owner needs someone else, fast
  v_late := v_actor = 'PROPOSER' and s.scheduled_at is not null and s.scheduled_at < now() + interval '24 hours';
  -- close to the job the other tilbud get «trengs i dag» (below) instead of "åpent igjen" (0052)
  if v_late then perform set_config('minnabo.rescue', p.id::text, true); end if;

  update proposals set status = proposal_next(p.status, 'CANCEL', v_actor)
   where id = p.id returning * into p;

  v_reason := nullif(btrim(coalesce(p_reason, '')), '');
  update agreement_snapshots set cancelled_at = now(), cancel_reason = v_reason
   where proposal_id = p.id;

  -- the oppdrag is open for offers again
  update listings set status = 'RECEIVING_OFFERS' where id = p.listing_id;

  insert into messages (conversation_id, author_id, kind, text)
    values (p.conversation_id, v_me, 'SYSTEM',
            'Avtalen er avlyst' || coalesce(' · ' || v_reason, ''));

  if v_actor = 'PROPOSER' then
    if v_late then
      -- counts half, and the helper's own reason is the explanation
      insert into no_show_reports (agreement_proposal_id, reporter_id, reported_id, reason, weight, status,
                                   counts_at, explanation, explained_at, decided_at)
        values (p.id, v_other, v_me, 'HELPER_CANCELLED', 0.5, 'COUNTED', now(), v_reason, now(), now())
      on conflict (agreement_proposal_id, reporter_id) do nothing;
    end if;
    perform notify(v_other, 'AGREEMENT_CANCELLED', first_name(v_me) || ' kan ikke likevel',
      coalesce('Grunn: ' || lower(v_reason) || '. ', '') || 'Velg en annen nabo, eller gjør det til et hasteoppdrag.',
      '/avtale/' || p.id || '?redning=1');
    if v_late then perform ask_other_offers(p.id, p.listing_id); end if;
  else
    perform notify(v_other, 'AGREEMENT_CANCELLED', 'Avtalen er avlyst',
      coalesce('Grunn: ' || lower(v_reason) || '.', 'Den andre parten har avlyst avtalen.'),
      '/avtale/' || p.id);
  end if;
  return p;
end $$;


--
-- Name: cancel_scheduled_message(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_scheduled_message(p_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update scheduled_messages set cancelled_at = now() where id = p_id and author_id = auth.uid() and sent_at is null;
$$;


--
-- Name: chat_attachment_path(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.chat_attachment_path(p text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$
  select case
    when p is null then null
    when position('/storage/v1/object/public/chat-attachments/' in p) > 0
      then substring(p from position('/storage/v1/object/public/chat-attachments/' in p)
                            + length('/storage/v1/object/public/chat-attachments/'))
    else p
  end;
$$;


--
-- Name: chat_status(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.chat_status(p_profile uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'awayUntil', case when s.away_until >= (now() at time zone 'Europe/Oslo')::date then s.away_until end,
    'hideOnline', coalesce(s.hide_online, false),
    'readReceipts', coalesce(s.read_receipts, true))
  from (select 1) x left join profile_settings s on s.profile_id = p_profile;
$$;


--
-- Name: clear_arrival_places(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clear_arrival_places() RETURNS integer
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with cleared as (
    update agreement_snapshots set helper_status_place = null
     where helper_status_place is not null and helper_status_at < now() - interval '12 hours'
    returning 1
  )
  select count(*)::int from cleared;
$$;


--
-- Name: close_expired_notices(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.close_expired_notices() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_n int;
begin
  update noticeboard_posts
     set event_at = event_at + make_interval(days => 7 * ceil(extract(epoch from (now() - interval '2 hours' - event_at)) / (7 * 86400.0))::int)
   where repeat_weekly and event_at is not null and event_at < now() - interval '2 hours' and done_at is null and hidden_at is null;
  with x as (update noticeboard_posts set done_at = now(), auto_closed = true
              where expires_at is not null and expires_at < now() and done_at is null returning 1)
  select count(*)::int into v_n from x;
  return v_n;
end $$;


--
-- Name: close_helper_slots(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.close_helper_slots(p_listing_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare l listings; v_taken int;
begin
  select * into l from listings where id = p_listing_id for update;
  if not found or l.owner_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  v_taken := listing_accepted_count(p_listing_id);
  if v_taken = 0 then raise exception 'Godta et tilbud først.'; end if;
  update listings set helpers_needed = v_taken where id = p_listing_id;
  update listings set status = 'AGREED'
   where id = p_listing_id and status::text in ('PUBLISHED','RECEIVING_OFFERS','ACTIVE');
end $$;


--
-- Name: community_badges(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.community_badges(p_profile uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'lent', (select count(*) from lend_requests r join lend_items i on i.id = r.item_id where i.owner_id = p_profile and r.status::text = 'ACCEPTED'),
    'dugnads', (select count(*) from notice_signups s join noticeboard_posts n on n.id = s.notice_id
                 where s.profile_id = p_profile and n.event_at < now()),
    'arranged', (select count(*) from noticeboard_posts where author_id = p_profile and event_type is not null and event_at < now() and hidden_at is null));
$$;


--
-- Name: community_summary(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.community_summary(p_municipality text) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'weekJobs', (select count(*) from proposals p join listings l on l.id = p.listing_id
                  where l.municipality = p_municipality
                    and (select max(confirmed_at) from completion_confirmations c where c.agreement_proposal_id = p.id) > now() - interval '7 days'
                    and (select count(*) from completion_confirmations c where c.agreement_proposal_id = p.id) >= 2),
    'weekNotices', (select count(*) from noticeboard_posts where municipality = p_municipality and hidden_at is null
                      and event_type is null and created_at > now() - interval '7 days'),
    'weekEvents', (select count(*) from noticeboard_posts where municipality = p_municipality and hidden_at is null
                     and event_type is not null and created_at > now() - interval '7 days'),
    'monthHelped', (select count(*) from proposals p join listings l on l.id = p.listing_id
                     where l.municipality = p_municipality
                       and (select count(*) from completion_confirmations c where c.agreement_proposal_id = p.id) >= 2
                       and (select max(confirmed_at) from completion_confirmations c where c.agreement_proposal_id = p.id)
                             >= date_trunc('month', now() at time zone 'Europe/Oslo') at time zone 'Europe/Oslo'));
$$;


--
-- Name: confirm_attendance(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.confirm_attendance(p_proposal_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals := helper_agreement(p_proposal_id); s agreement_snapshots;
begin
  select * into s from agreement_snapshots where proposal_id = p.id for update;
  if s.helper_confirmed_at is not null then return; end if;
  update agreement_snapshots set helper_confirmed_at = now() where proposal_id = p.id;
  insert into messages (conversation_id, author_id, kind, text)
    values (p.conversation_id, p.from_profile_id, 'SYSTEM', first_name(p.from_profile_id) || ' har bekreftet at avtalen står');
  perform notify(p.to_profile_id, 'JOB_DAY', first_name(p.from_profile_id) || ' kommer',
    first_name(p.from_profile_id) || ' har bekreftet avtalen' || coalesce(' kl. ' || oslo_hhmm(s.scheduled_at), '') || '.',
    '/avtale/' || p.id);
end $$;


--
-- Name: completion_confirmations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.completion_confirmations (
    agreement_proposal_id uuid NOT NULL,
    by_profile_id uuid NOT NULL,
    confirmed_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: confirm_completion(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.confirm_completion(p_agreement_proposal_id uuid) RETURNS SETOF public.completion_confirmations
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; v_both int; v_party uuid; v_new int;
begin
  select * into p from proposals where id = p_agreement_proposal_id;
  if not found then raise exception 'Fant ikke avtalen.'; end if;
  if v_me not in (p.from_profile_id, p.to_profile_id) then raise exception 'Ikke tilgang.'; end if;

  insert into completion_confirmations (agreement_proposal_id, by_profile_id)
    values (p_agreement_proposal_id, v_me)
  on conflict do nothing;
  get diagnostics v_new = row_count;

  -- confirming twice changes nothing and sends nothing again
  if v_new = 0 then
    return query select * from completion_confirmations
      where agreement_proposal_id = p_agreement_proposal_id;
    return;
  end if;

  select count(*) into v_both from completion_confirmations
   where agreement_proposal_id = p_agreement_proposal_id;
  if v_both >= 2 then
    update listings set status = 'COMPLETED' where id = p.listing_id;
    foreach v_party in array array[p.from_profile_id, p.to_profile_id] loop
      if is_youth(v_party) then
        -- a youth may review too (0094), but is never required to
        perform notify(v_party,'REVIEW_RECEIVED','Oppdrag fullført',
          'Bra jobbet! Du kan gi en vurdering hvis du vil.','/vurder/' || p_agreement_proposal_id);
      else
        perform notify(v_party,'REVIEW_RECEIVED','Oppdrag fullført – gi en vurdering',
          'Velg antall stjerner for å fullføre. Du må gi vurderingen før du kan legge ut eller gi tilbud igjen.','/vurder/'||p.id);
      end if;
    end loop;
  else
    perform notify(case when v_me = p.from_profile_id then p.to_profile_id else p.from_profile_id end,
      'COMPLETION_REQUESTED','Bekreft fullføring',
      'Den andre parten markerte oppdraget som fullført.','/fullfor/'||p.id);
  end if;

  return query select * from completion_confirmations
    where agreement_proposal_id = p_agreement_proposal_id;
end $$;


--
-- Name: confirm_still_available(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.confirm_still_available(p_proposal_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals; v_title text; v_owner uuid;
begin
  select * into p from proposals where id = p_proposal_id for update;
  if not found or p.from_profile_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p.status::text not in ('SENT', 'REVISION_PENDING') then raise exception 'Tilbudet er ikke åpent lenger.'; end if;
  select title, owner_id into v_title, v_owner from listings
   where id = p.listing_id and status in ('PUBLISHED', 'RECEIVING_OFFERS', 'ACTIVE');
  if not found then raise exception 'Oppdraget har allerede fått hjelp.'; end if;
  if p.available_today_at is not null then return; end if;
  update proposals set available_today_at = now() where id = p.id;
  perform notify(v_owner, 'OFFER_CHANGED', first_name(p.from_profile_id) || ' kan i dag',
    first_name(p.from_profile_id) || ' kan ta «' || coalesce(v_title, 'oppdraget') || '» i dag. Godta tilbudet hvis det passer.',
    coalesce('/avtale/' || p.rescue_from || '?redning=1', '/tilbud/' || p.id));
end $$;


--
-- Name: conversation_addresses(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.conversation_addresses(p_conversation uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not is_participant(p_conversation) then '[]'::json else coalesce((
    select json_agg(json_build_object('id', a.id, 'fromId', a.from_profile_id, 'address', a.address, 'note', a.note, 'createdAt', a.created_at))
      from shared_addresses a
     where a.conversation_id = p_conversation and a.revoked_at is null
       and conversation_agreement(p_conversation) is not null
       and not exists (select 1 from completion_confirmations c where c.agreement_proposal_id = conversation_agreement(p_conversation)
                        group by c.agreement_proposal_id having count(*) >= 2 and max(c.confirmed_at) < now() - interval '1 day')), '[]'::json) end;
$$;


--
-- Name: conversation_agreement(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.conversation_agreement(p_conversation uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.id from proposals p join agreement_snapshots s on s.proposal_id = p.id
   where p.conversation_id = p_conversation and p.status::text = 'ACCEPTED' and s.cancelled_at is null
   order by p.created_at desc limit 1;
$$;


--
-- Name: decide_no_show(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decide_no_show(p_id uuid, p_counts boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform admin_guard();
  perform moderation_decide_no_show(p_id, p_counts);
end $$;


--
-- Name: delete_listing_question(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_listing_question(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from listing_questions q
   where q.id = p_id
     and (q.author_id = auth.uid()
          or exists (select 1 from listings l where l.id = q.listing_id and l.owner_id = auth.uid()));
  if not found then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
end $$;


--
-- Name: delete_my_account(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_my_account(p_reason text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_me uuid := auth.uid();
  p proposals;
begin
  if v_me is null then
    raise exception 'Ikke innlogget.';
  end if;

  insert into account_deletions (reason) values (nullif(btrim(coalesce(p_reason, '')), ''));

  -- Active agreements are cancelled, and the other party is told.
  for p in
    select pr.* from proposals pr
    where pr.status = 'ACCEPTED' and (pr.from_profile_id = v_me or pr.to_profile_id = v_me)
      and (select count(*) from completion_confirmations c where c.agreement_proposal_id = pr.id) < 2
      and not exists (select 1 from agreement_snapshots a where a.proposal_id = pr.id and a.cancelled_at is not null)
  loop
    perform cancel_agreement(p.id, 'Kontoen er slettet');
  end loop;

  -- Open offers I sent are withdrawn.
  update proposals set status = 'WITHDRAWN'
   where from_profile_id = v_me and status in ('SENT', 'REVISION_PENDING');

  -- My oppdrag disappear for everyone (soft delete keeps the others' chats).
  update listings set status = 'REMOVED' where owner_id = v_me;

  -- Private and personal data.
  delete from noticeboard_posts where author_id = v_me;
  delete from neighbourhood_members where profile_id = v_me;
  delete from saved_listings where profile_id = v_me;
  delete from saved_searches where profile_id = v_me;
  delete from follows where follower_id = v_me or followed_id = v_me;
  delete from skill_endorsements where endorser_id = v_me or target_id = v_me;
  delete from trusted_contacts where owner_id = v_me;
  delete from safe_trips where owner_id = v_me;
  delete from profile_settings where profile_id = v_me;
  delete from push_tokens where profile_id = v_me;
  delete from blocks where by_profile_id = v_me;
  delete from verifications where profile_id = v_me;

  -- What others still see in old chats and reviews.
  update profiles set
    display_name = 'Slettet bruker',
    initials = '?',
    avatar_path = null,
    presentation = null,
    place = null,
    home_notes = null,
    portfolio = '{}',
    phone = null,
    paused = true,
    deleted_at = now(),
    updated_at = now()
  where id = v_me;
end;
$$;


--
-- Name: delete_my_message(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_my_message(p_message_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m messages; v_last uuid;
begin
  select * into m from messages where id = p_message_id for update;
  if not found or m.author_id is distinct from auth.uid() then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  if m.deleted_at is not null then return; end if;
  if m.kind::text not in ('TEXT', 'IMAGE', 'AUDIO') then
    raise exception 'Denne meldingen kan ikke slettes.';
  end if;
  if m.created_at < now() - interval '15 minutes' then
    raise exception 'Du kan bare slette en melding de første 15 minuttene.';
  end if;

  perform queue_file_purge('chat-attachments', m.attachment_path);
  update messages
     set text = '', attachment_path = null, transcript = null, audio_ms = null,
         reactions = '{}'::jsonb, pinned = false, deleted_at = now()
   where id = m.id;

  -- Innboks must not keep showing a message that is gone
  select id into v_last from messages where conversation_id = m.conversation_id
   order by created_at desc limit 1;
  if v_last = m.id then
    update conversations set last_message_preview = 'Meldingen ble slettet' where id = m.conversation_id;
  end if;
end $$;


--
-- Name: display_name_options(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.display_name_options(p_full_name text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    AS $$
  select case
    when n is null or n < 1 then '{}'::text[]
    when n = 1 then array[parts[1]]
    else array[array_to_string(parts, ' '), parts[1] || ' ' || left(parts[n], 1) || '.', parts[1]]
  end
  from (select parts, array_length(parts, 1) as n
          from (select case when btrim(coalesce(p_full_name, '')) = '' then '{}'::text[]
                            else regexp_split_to_array(btrim(p_full_name), '\s+') end as parts) s) t;
$$;


--
-- Name: drop_notes_on_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.drop_notes_on_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from profile_home_notes where profile_id = new.id;
  end if;
  return new;
end $$;


--
-- Name: edit_message(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.edit_message(p_message uuid, p_text text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m messages;
begin
  select * into m from messages where id = p_message;
  if not found or m.author_id is distinct from auth.uid() then raise exception 'Fant ikke meldingen.'; end if;
  if m.kind::text <> 'TEXT' or m.deleted_at is not null or m.attachment_path is not null then raise exception 'Denne meldingen kan ikke endres.'; end if;
  if m.created_at < now() - interval '15 minutes' then raise exception 'Meldinger kan bare endres de første 15 minuttene.'; end if;
  if char_length(trim(coalesce(p_text, ''))) = 0 then raise exception 'Skriv noe, eller slett meldingen.'; end if;
  update messages set text = left(trim(p_text), 4000), edited_at = now() where id = p_message;
  update conversations set last_message_preview = left(trim(p_text), 120)
   where id = m.conversation_id and last_message_at = m.created_at;
end $$;


--
-- Name: edit_proposal(uuid, bigint, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.edit_proposal(p_proposal_id uuid, p_price_minor bigint, p_scheduled_text text, p_message text, p_caveats text) RETURNS public.proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals; v_title text;
begin
  select * into p from proposals where id = p_proposal_id for update;
  if not found or p.from_profile_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p.status not in ('SENT','REVISION_PENDING') then
    raise exception 'Tilbudet kan ikke endres nå.';
  end if;
  if p_price_minor is not null and p_price_minor <= 0 then raise exception 'Prisen må være over 0.'; end if;

  update proposals set
    price_amount_minor = coalesce(p_price_minor, price_amount_minor),
    scheduled_text = nullif(p_scheduled_text, ''),
    message = nullif(p_message, ''),
    caveats = nullif(p_caveats, ''),
    status = 'SENT',
    edited_at = now(),
    updated_at = now()
  where id = p.id
  returning * into p;

  insert into proposal_revisions (proposal_id, actor_id, note, price_amount_minor, scheduled_text, caveats)
    values (p.id, auth.uid(), nullif(p_message,''), p.price_amount_minor, p.scheduled_text, p.caveats);
  insert into messages (conversation_id, author_id, kind, proposal_id, text)
    values (p.conversation_id, auth.uid(), 'PROPOSAL', p.id, '');
  update conversations set last_message_at = now(), last_message_preview = 'Tilbudet er endret'
   where id = p.conversation_id;

  select title into v_title from listings where id = p.listing_id;
  perform notify(p.to_profile_id, 'OFFER_CHANGED', 'Tilbudet er endret',
    'Et tilbud på «' || coalesce(v_title, 'oppdraget ditt') || '» er oppdatert.', '/tilbud/' || p.id);
  return p;
end $$;


--
-- Name: end_agreement_repeat(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.end_agreement_repeat(p_proposal uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; v_other uuid; v_title text;
begin
  select * into p from proposals where id = p_proposal;
  if not found or v_me is null or v_me not in (p.from_profile_id, p.to_profile_id) then raise exception 'Fant ikke avtalen.'; end if;
  update agreement_snapshots set repeat_ended_at = now()
   where proposal_id = p_proposal and repeat_every_days is not null and repeat_ended_at is null;
  if not found then return; end if;
  v_other := case when v_me = p.from_profile_id then p.to_profile_id else p.from_profile_id end;
  select title into v_title from listings where id = p.listing_id;
  insert into notifications (profile_id, kind, title, body, route)
    values (v_other, 'AGREED_TIME', 'Den faste avtalen er avsluttet',
            '«' || coalesce(v_title, 'Oppdrag') || '». Fullfør og gi en vurdering når siste gang er gjort.', '/avtale/' || p_proposal);
end $$;


--
-- Name: end_away_periods(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.end_away_periods() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r record; v_n int := 0;
begin
  for r in select profile_id from profile_settings where away_until is not null and away_until < (now() at time zone 'Europe/Oslo')::date loop
    perform restore_away_listings(r.profile_id);
    update profile_settings set away_until = null where profile_id = r.profile_id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;


--
-- Name: end_of_oslo_day(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.end_of_oslo_day() RETURNS timestamp with time zone
    LANGUAGE sql STABLE
    AS $$
  select (date_trunc('day', now() at time zone 'Europe/Oslo') + interval '1 day' - interval '1 millisecond') at time zone 'Europe/Oslo'
$$;


--
-- Name: enforce_offer_audience(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_offer_audience() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if exists (select 1 from listings where id = new.listing_id and offer_audience = 'VERIFIED')
     and not exists (select 1 from verifications where profile_id = new.from_profile_id and verified) then
    raise exception 'Bare verifiserte naboer kan gi tilbud på dette oppdraget.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: enforce_profile_kommune(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_profile_kommune() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'UPDATE'
     and new.onboarded_at is not distinct from old.onboarded_at
     and new.municipality is not distinct from old.municipality then
    return new;
  end if;
  if new.onboarded_at is not null and coalesce(trim(new.municipality), '') = '' then
    raise exception 'Velg kommunen din for å fortsette.';
  end if;
  -- an empty place means the whole kommune
  if coalesce(trim(new.place), '') = '' and coalesce(trim(new.municipality), '') <> '' then
    new.place := new.municipality;
  end if;
  return new;
end $$;


--
-- Name: enforce_review_before_listing(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_review_before_listing() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform raise_if_review_pending(new.owner_id);
  return new;
end $$;


--
-- Name: enforce_review_before_proposal(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_review_before_proposal() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' then
    perform raise_if_review_pending(new.from_profile_id);
  elsif new.status::text = 'ACCEPTED' and old.status::text <> 'ACCEPTED' then
    -- the one accepting is the recipient of the tilbud
    perform raise_if_review_pending(new.to_profile_id);
  end if;
  return new;
end $$;


--
-- Name: enforce_tilbud_pause(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_tilbud_pause() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_until timestamptz := tilbud_pause_until(new.from_profile_id);
begin
  if v_until is not null then
    raise exception 'Du kan gi tilbud igjen %. Du har uteblitt fra to avtaler de siste 90 dagene.',
      to_char(v_until at time zone 'Europe/Oslo', 'DD.MM.YYYY');
  end if;
  return new;
end $$;


--
-- Name: enforce_urgent_listing(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_urgent_listing() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.urgent_until is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.urgent_until is not distinct from old.urgent_until then return new; end if;
    -- already urgent: keep the earlier deadline (re-saving the wizard computes a new one).
    -- Exception: «Hjelperen kom ikke» (0074) makes it urgent again for today.
    if old.urgent_until is not null and coalesce(current_setting('minnabo.rescue', true), '') = '' then
      new.urgent_until := least(new.urgent_until, old.urgent_until);
      return new;
    end if;
  end if;

  if new.type <> 'TASK_REQUEST' then
    raise exception 'Bare oppdrag kan merkes «Det haster».';
  end if;
  if new.urgent_until <= now() then
    raise exception 'Fristen for et hasteoppdrag må være fram i tid.';
  end if;
  if new.urgent_until > now() + interval '4 days' then
    raise exception 'Et hasteoppdrag kan ha frist på maks tre dager.';
  end if;
  if exists (
    select 1 from listings o
     where o.owner_id = new.owner_id and o.id <> new.id
       and o.urgent_until > now()
       and o.status in ('PUBLISHED','RECEIVING_OFFERS','ACTIVE')
  ) then
    raise exception 'Du har allerede et hasteoppdrag ute. Du kan ha ett om gangen – vent til fristen er ute, eller fjern «Det haster» på det andre oppdraget.';
  end if;
  return new;
end $$;


--
-- Name: event_items_for(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.event_items_for(p_notice uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when can_see_notice(p_notice) then coalesce(json_agg(json_build_object(
           'id', i.id, 'label', i.label, 'needed', i.needed, 'createdBy', i.created_by,
           'takers', coalesce((select json_agg(json_build_object('id', t.profile_id, 'name', first_name(t.profile_id)) order by t.created_at)
                                 from event_item_takers t where t.item_id = i.id), '[]'::json)) order by i.needed nulls first, i.created_at), '[]'::json)
         else '[]'::json end
    from event_items i where i.notice_id = p_notice;
$$;


--
-- Name: event_photos_for(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.event_photos_for(p_notice uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when can_see_notice(p_notice) then coalesce(json_agg(json_build_object('id', id, 'path', path, 'profileId', profile_id, 'createdAt', created_at)
           order by created_at), '[]'::json) else '[]'::json end
    from event_photos where notice_id = p_notice and hidden_at is null;
$$;


--
-- Name: explain_no_show(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.explain_no_show(p_id uuid, p_text text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n no_show_reports; v_text text := btrim(coalesce(p_text, ''));
begin
  select * into n from no_show_reports where id = p_id for update;
  if not found or n.reported_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if n.status <> 'PENDING' then raise exception 'Du har allerede svart på denne.'; end if;
  if n.counts_at <= now() then raise exception 'Fristen på 48 timer er ute.'; end if;
  if length(v_text) < 10 then raise exception 'Skriv litt mer om hva som skjedde.'; end if;
  update no_show_reports set status = 'DISPUTED', explanation = left(v_text, 600), explained_at = now() where id = n.id;
  perform notify(n.reporter_id, 'NO_SHOW', first_name(n.reported_id) || ' har forklart seg',
    'MinNabo ser på saken. Til da teller den bare halvt.', '/uteblitt/' || n.id);
end $$;


--
-- Name: fast_responders(uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fast_responders(p_ids uuid[]) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(id), '[]'::json) from (
    select distinct unnest(p_ids[1:60]) as id) x
   where profile_reply_minutes(x.id) <= 60;
$$;


--
-- Name: finished_jobs(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.finished_jobs(p_me uuid, p_year integer) RETURNS TABLE(proposal_id uuid, helper uuid, client uuid, amount_minor bigint, category text, done_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.id, p.from_profile_id, p.to_profile_id, p.price_amount_minor, l.category_slug, max(c.confirmed_at)
    from proposals p
    join listings l on l.id = p.listing_id
    join completion_confirmations c on c.agreement_proposal_id = p.id
   where p.status = 'ACCEPTED' and p_me in (p.from_profile_id, p.to_profile_id)
   group by p.id, p.from_profile_id, p.to_profile_id, p.price_amount_minor, l.category_slug
  having count(*) >= 2
     and extract(year from max(c.confirmed_at) at time zone 'Europe/Oslo') = p_year;
$$;


--
-- Name: first_name(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.first_name(p_profile uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(nullif(split_part(display_name, ' ', 1), ''), 'Naboen') from profiles where id = p_profile
$$;


--
-- Name: guard_display_name(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_display_name() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare v_full text;
begin
  if current_user <> 'authenticated' or is_admin() then return new; end if;
  if new.display_name is not distinct from old.display_name then return new; end if;
  select full_name into v_full from profile_private where profile_id = new.id;
  if v_full is null then return new; end if;
  if not (new.display_name = any (display_name_options(v_full))) then
    raise exception 'Visningsnavnet må være navnet ditt fra Vipps eller en kortform av det.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: guard_first_refusal(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_first_refusal() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.first_to_followed_until is not null then
    if tg_op = 'UPDATE' and old.first_to_followed_until is null then
      new.first_to_followed_until := null;
    elsif new.first_to_followed_until > now() + interval '2 hours 5 minutes' then
      new.first_to_followed_until := now() + interval '2 hours';
    end if;
  end if;
  return new;
end $$;


--
-- Name: guard_listing_hidden(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_listing_hidden() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if not is_admin() and current_user = 'authenticated' then
    new.admin_hidden   := old.admin_hidden;
    new.hidden_reason  := old.hidden_reason;
    new.hidden_at      := old.hidden_at;
    new.hidden_by      := old.hidden_by;
    new.pending_review := old.pending_review;
  end if;
  return new;
end $$;


--
-- Name: guard_moderation_columns(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_moderation_columns() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if not is_admin() and current_user = 'authenticated' then
    new.suspended_at := old.suspended_at;
    new.role := old.role;
    new.is_business := old.is_business;
    new.youth_age := old.youth_age;
    new.reliability_completed := old.reliability_completed;
    new.reliability_no_shows := old.reliability_no_shows;
  end if;
  if current_user = 'authenticated' then
    new.home_notes := old.home_notes;
    new.phone := old.phone;
  end if;
  return new;
end $$;


--
-- Name: guard_notice_hidden(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_notice_hidden() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if not is_admin() and current_user = 'authenticated' then
    new.hidden_at := old.hidden_at;
  end if;
  return new;
end $$;


--
-- Name: guardian_invite_code(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guardian_invite_code() RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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
  insert into guardian_links (youth_id, code, code_expires_at) values (v_me, v_code, now() + interval '7 days');
  return v_code;
end $$;


--
-- Name: guardian_link(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guardian_link(p_code text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); g guardian_links; v_name text; v_mine text;
begin
  if v_me is null then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if is_youth(v_me) then raise exception 'En foresatt må være over 18 år.'; end if;
  select * into g from guardian_links
   where code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')) and guardian_id is null for update;
  if not found or g.code_expires_at < now() then
    raise exception 'Koden er feil eller har utløpt. Be om en ny kode.';
  end if;
  if g.youth_id = v_me then raise exception 'Du kan ikke være foresatt for deg selv.'; end if;
  if exists (select 1 from guardian_links where youth_id = g.youth_id and guardian_id = v_me) then
    delete from guardian_links where id = g.id;
  else
    update guardian_links set guardian_id = v_me, linked_at = now(), code = null, code_expires_at = null where id = g.id;
  end if;
  select display_name into v_name from profiles where id = g.youth_id;
  select display_name into v_mine from profiles where id = v_me;
  insert into notifications (profile_id, kind, title, body, route)
    values (g.youth_id, 'MODERATION', 'Foresatt koblet til',
            coalesce(v_mine, 'En foresatt') || ' får nå beskjed når du får en avtale.', '/ung');
  return v_name;
end $$;


--
-- Name: guardian_overview(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guardian_overview() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(json_build_object(
    'id', y.id, 'name', y.display_name, 'age', y.youth_age,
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


--
-- Name: guardian_unlink(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guardian_unlink(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from guardian_links where id = p_id and auth.uid() in (youth_id, guardian_id);
end $$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare nm text; ini text;
begin
  nm := coalesce(new.raw_user_meta_data->>'display_name',
                 split_part(new.email,'@',1), 'Nabo');
  ini := upper(left(regexp_replace(nm,'[^A-Za-zÆØÅæøå]','','g'), 2));
  insert into public.profiles (id, display_name, initials)
    values (new.id, nm, coalesce(nullif(ini,''),'N'));
  -- only a real, confirmed address counts (not the test login, not Vipps' internal address)
  if new.email is not null
     and new.email not like '%@vipps.minnabo.invalid'
     and coalesce(new.is_anonymous, false) = false then
    insert into public.verifications (profile_id, kind, verified, explanation, verified_at)
      values (new.id,'EMAIL', true,
              'E-postadressen din er bekreftet ved innlogging.', now());
  end if;
  return new;
end $$;


--
-- Name: has_banned_word(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_banned_word(p_text text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
  select p_text is not null and exists (
    select 1 from banned_words b
     where lower(p_text) ~ ('(^|[^a-zæøå0-9])' || b.word || '($|[^a-zæøå0-9])'));
$_$;


--
-- Name: has_completed_agreement(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_completed_agreement(p_a uuid, p_b uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from proposals p
     where ((p.from_profile_id = p_a and p.to_profile_id = p_b)
         or (p.from_profile_id = p_b and p.to_profile_id = p_a))
       and (select count(*) from completion_confirmations c where c.agreement_proposal_id = p.id) >= 2
  );
$$;


--
-- Name: has_police_certificate(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_police_certificate(p_profile uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from police_certificates c where c.profile_id = p_profile and c.status = 'APPROVED');
$$;


--
-- Name: helper_agreement(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.helper_agreement(p_proposal_id uuid) RETURNS public.proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals;
begin
  select * into p from proposals where id = p_proposal_id;
  if not found or p.from_profile_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p.status::text <> 'ACCEPTED'
     or exists (select 1 from agreement_snapshots where proposal_id = p.id and cancelled_at is not null) then
    raise exception 'Avtalen er ikke aktiv lenger.';
  end if;
  return p;
end $$;


--
-- Name: helpers_available_today(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.helpers_available_today(p_municipality text) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'count', count(*),
    'mine', bool_or(p.id = auth.uid()),
    'people', coalesce(json_agg(json_build_object('id', p.id, 'name', first_name(p.id))) filter (where p.id <> auth.uid()), '[]'::json))
    from profiles p
   where p.municipality = p_municipality and p.available_on = (now() at time zone 'Europe/Oslo')::date
     and p.deleted_at is null and p.suspended_at is null and not is_youth(p.id)
     and not exists (select 1 from blocks b where (b.by_profile_id = auth.uid() and b.blocked_profile_id = p.id)
                                               or (b.by_profile_id = p.id and b.blocked_profile_id = auth.uid()));
$$;


--
-- Name: household_invite_code(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.household_invite_code() RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_house uuid; v_code text;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if is_youth(v_me) then raise exception 'Husstand er ikke tilgjengelig for ungdomskontoer.' using errcode = '42501'; end if;
  select household_id into v_house from household_members where profile_id = v_me;
  if v_house is null then
    insert into households default values returning id into v_house;
    insert into household_members (household_id, profile_id) values (v_house, v_me);
  end if;
  if (select count(*) from household_members where household_id = v_house) >= 2 then
    raise exception 'Husstanden har allerede to personer.';
  end if;
  delete from household_invites where household_id = v_house;
  loop
    v_code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from household_invites where code = v_code);
  end loop;
  insert into household_invites (code, household_id, created_by, expires_at) values (v_code, v_house, v_me, now() + interval '7 days');
  return v_code;
end $$;


--
-- Name: household_join(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.household_join(p_code text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); i household_invites;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if is_youth(v_me) then raise exception 'Husstand er ikke tilgjengelig for ungdomskontoer.' using errcode = '42501'; end if;
  select * into i from household_invites where code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')) and expires_at > now();
  if not found then raise exception 'Koden er feil eller utløpt.'; end if;
  if i.created_by = v_me then raise exception 'Det er din egen kode. Gi den til den du bor med.'; end if;
  if exists (select 1 from household_members where profile_id = v_me) then raise exception 'Du er allerede i en husstand. Forlat den først.'; end if;
  if (select count(*) from household_members where household_id = i.household_id) >= 2 then raise exception 'Husstanden har allerede to personer.'; end if;
  insert into household_members (household_id, profile_id) values (i.household_id, v_me);
  delete from household_invites where household_id = i.household_id;
  insert into notifications (profile_id, kind, title, body, route)
    values (i.created_by, 'NOTICE_REPLY'::text::notification_kind, coalesce(first_name(v_me), 'Naboen') || ' er med i husstanden din',
            'Dere ser nå hverandres oppdrag og avtaler.', '/husstand');
end $$;


--
-- Name: household_leave(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.household_leave() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_house uuid; v_other uuid;
begin
  select household_id into v_house from household_members where profile_id = v_me;
  if v_house is null then return; end if;
  select profile_id into v_other from household_members where household_id = v_house and profile_id <> v_me;
  delete from household_members where profile_id = v_me;
  if v_other is null then
    -- alone with an open code: the household and the code go away together
    delete from households where id = v_house;
  else
    insert into notifications (profile_id, kind, title, body, route)
      values (v_other, 'NOTICE_REPLY'::text::notification_kind, coalesce(first_name(v_me), 'Naboen') || ' gikk ut av husstanden',
              'Dere ser ikke lenger hverandres oppdrag og avtaler.', '/husstand');
  end if;
end $$;


--
-- Name: hovedpartner_slots(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.hovedpartner_slots() RETURNS TABLE(max_slots integer, taken integer, free integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select setting_int('partners.max_hovedpartnere', 4), hovedpartner_taken(),
         greatest(setting_int('partners.max_hovedpartnere', 4) - hovedpartner_taken(), 0)
$$;


--
-- Name: hovedpartner_taken(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.hovedpartner_taken(p_exclude uuid DEFAULT NULL::uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select ((select count(*) from partner_accounts a
            where a.package = 'hoved' and a.partner_id is distinct from p_exclude
              and (a.status in ('pending_approval','active','paused')
                   or (a.status = 'pending_payment' and a.hold_expires_at > now())))
        + (select count(distinct pp.partner_id) from partner_placements pp
            where pp.surface = 'fellesskap' and pp.active and pp.partner_id is distinct from p_exclude
              and not exists (select 1 from partner_accounts a where a.partner_id = pp.partner_id)))::int
$$;


--
-- Name: inbox_flags(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inbox_flags() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'written', coalesce((select json_agg(distinct m.conversation_id) from messages m
                          join conversation_participants cp on cp.conversation_id = m.conversation_id and cp.profile_id = auth.uid()
                         where m.author_id = auth.uid()), '[]'::json),
    'media', coalesce((select json_agg(distinct m.conversation_id) from messages m
                        join conversation_participants cp on cp.conversation_id = m.conversation_id and cp.profile_id = auth.uid()
                       where m.deleted_at is null and (m.kind::text = 'IMAGE' or m.attachment_kind = 'VIDEO')), '[]'::json));
$$;


--
-- Name: instant_book(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.instant_book(p_listing_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_owner uuid;
  v_price_minor bigint;
  v_price_currency text;
  v_conversation uuid;
  v_proposal uuid;
begin
  select l.owner_id, l.price_amount_minor, l.price_currency
    into v_owner, v_price_minor, v_price_currency
  from listings l
  join service_offer_details s on s.listing_id = l.id and s.instant_book
  where l.id = p_listing_id;

  if v_owner is null then
    raise exception 'Direktebooking er ikke tilgjengelig.';
  end if;
  if v_owner = auth.uid() then
    raise exception 'Du kan ikke booke deg selv.';
  end if;

  -- reuse or create the conversation
  select c.id into v_conversation
  from conversations c where c.listing_id = p_listing_id
  and exists (select 1 from conversation_participants p
              where p.conversation_id = c.id and p.profile_id = auth.uid());

  if v_conversation is null then
    insert into conversations (listing_id) values (p_listing_id) returning id into v_conversation;
    insert into conversation_participants (conversation_id, profile_id)
    values (v_conversation, auth.uid()), (v_conversation, v_owner);
  end if;

  insert into proposals (listing_id, conversation_id, from_profile_id, to_profile_id,
    price_amount_minor, price_currency, status)
  values (p_listing_id, v_conversation, v_owner, auth.uid(),
    coalesce(v_price_minor, 0), coalesce(v_price_currency, 'NOK'), 'ACCEPTED')
  returning id into v_proposal;

  insert into agreement_snapshots (proposal_id, listing_id, price_amount_minor, price_currency, description, agreed_at)
  values (v_proposal, p_listing_id, coalesce(v_price_minor, 0), coalesce(v_price_currency, 'NOK'), '', now());

  return v_proposal;
end;
$$;


--
-- Name: invite_count(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.invite_count(p_profile uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select count(*)::int from invites i join profiles p on p.id = i.invitee_id and p.deleted_at is null
   where i.inviter_id = p_profile;
$$;


--
-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;


--
-- Name: is_followed_by(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_followed_by(p_follower uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from follows where follower_id = p_follower and followed_id = auth.uid());
$$;


--
-- Name: is_nabolag_host(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_nabolag_host(p_nabolag uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from neighbourhood_hosts where neighbourhood_id = p_nabolag and profile_id = auth.uid());
$$;


--
-- Name: is_nabolag_member(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_nabolag_member(p_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from neighbourhood_members m where m.neighbourhood_id = p_id and m.profile_id = auth.uid());
$$;


--
-- Name: is_open_listing(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_open_listing(p_listing_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from listings
                  where id = p_listing_id
                    and status::text in ('PUBLISHED','RECEIVING_OFFERS','ACTIVE')
                    and not admin_hidden);
$$;


--
-- Name: is_participant(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_participant(conv uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from conversation_participants
    where conversation_id = conv and profile_id = auth.uid()
  );
$$;


--
-- Name: is_youth(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_youth(p_profile uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select birth_date + interval '18 years' > now()
                     from profile_private where profile_id = p_profile), false);
$$;


--
-- Name: job_day_start(timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.job_day_start(p_at timestamp with time zone) RETURNS timestamp with time zone
    LANGUAGE sql IMMUTABLE
    AS $$
  select date_trunc('day', p_at at time zone 'Europe/Oslo') at time zone 'Europe/Oslo'
$$;


--
-- Name: join_nabolag(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.join_nabolag(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  if not exists (select 1 from neighbourhoods where id = p_id and active) then
    raise exception 'Fant ikke nabolaget.';
  end if;
  if exists (select 1 from neighbourhood_members where neighbourhood_id = p_id and profile_id = v_me) then return; end if;
  if (select count(*) from neighbourhood_members m join neighbourhoods n on n.id = m.neighbourhood_id
       where m.profile_id = v_me and n.active) >= 3 then
    raise exception 'Du kan være med i høyst 3 nabolag. Forlat ett for å bli med i et nytt.';
  end if;
  insert into neighbourhood_members (neighbourhood_id, profile_id) values (p_id, v_me);
end $$;


--
-- Name: join_neighbourhood(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.join_neighbourhood(p_municipality text, p_place text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id uuid;
begin
  select id into v_id from neighbourhoods where municipality = p_municipality and place = p_place and active;
  if v_id is null then raise exception 'Fant ikke nabolaget.'; end if;
  perform join_nabolag(v_id);
  return v_id;
end $$;


--
-- Name: join_shared_listing(uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.join_shared_listing(p_listing uuid, p_join boolean, p_note text DEFAULT ''::text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); l listings; v_n int;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into l from listings where id = p_listing;
  if not found or not l.shared_street then raise exception 'Dette oppdraget kan ikke deles.'; end if;
  if p_join then
    if l.owner_id = v_me then raise exception 'Dette er ditt eget oppdrag.'; end if;
    if l.status::text not in ('PUBLISHED', 'RECEIVING_OFFERS') then raise exception 'Oppdraget er ikke åpent lenger.'; end if;
    if is_youth(v_me) then raise exception 'Ungdomskontoer kan ikke bli med på et oppdrag.' using errcode = '42501'; end if;
    if (select municipality from profiles where id = v_me) is distinct from l.municipality then
      raise exception 'Du kan bare bli med på oppdrag i din egen kommune.';
    end if;
    insert into listing_joiners (listing_id, profile_id, note) values (p_listing, v_me, left(coalesce(p_note, ''), 120))
      on conflict (listing_id, profile_id) do update set note = excluded.note;
    insert into notifications (profile_id, kind, title, body, route)
      values (l.owner_id, 'NEW_OFFER'::text::notification_kind,
              first_name(v_me) || ' vil være med på oppdraget',
              '«' || l.title || '». Hjelperen får vite at det gjelder flere innkjørsler.', '/oppdrag/' || l.id);
  else
    delete from listing_joiners where listing_id = p_listing and profile_id = v_me;
  end if;
  select count(*) into v_n from listing_joiners where listing_id = p_listing;
  return v_n;
end $$;


--
-- Name: keep_notice(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.keep_notice(p_notice uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update noticeboard_posts set kept_at = now(), still_asked_at = null, auto_closed = false, done_at = null
   where id = p_notice and author_id = auth.uid();
  if not found then raise exception 'Fant ikke oppslaget.'; end if;
end $$;


--
-- Name: keep_offer_open(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.keep_offer_open() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.type = 'SERVICE_OFFER'
     and new.status::text in ('AGREED','OFFER_ACCEPTED','IN_PROGRESS','COMPLETION_SENT','COMPLETED','REVIEWED','RECEIVING_OFFERS') then
    -- the job states belong to the avtale, not to the post; pausing / archiving still works
    new.status := old.status;
  elsif new.type = 'TASK_REQUEST'
     and new.helpers_needed > 1
     and new.status::text in ('AGREED','OFFER_ACCEPTED','IN_PROGRESS','COMPLETION_SENT','COMPLETED','REVIEWED')
     and old.status::text in ('PUBLISHED','RECEIVING_OFFERS','ACTIVE')
     and listing_accepted_count(new.id) < new.helpers_needed then
    -- room for one more helper: the post stays open, the avtale itself lives on the proposal
    new.status := old.status;
  end if;
  return new;
end $$;


--
-- Name: kommune_group(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.kommune_group(p_kommune text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    AS $$
  select case
    when p_kommune in ('Lillehammer', 'Øyer', 'Gausdal') then array['Lillehammer', 'Øyer', 'Gausdal']
    when p_kommune in ('Hamar', 'Ringsaker', 'Stange') then array['Hamar', 'Ringsaker', 'Stange']
    else array[p_kommune]
  end;
$$;


--
-- Name: leave_neighbourhood(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.leave_neighbourhood(p_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  delete from neighbourhood_members where neighbourhood_id = p_id and profile_id = auth.uid();
$$;


--
-- Name: lend_busy_days(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lend_busy_days(p_item uuid) RETURNS TABLE(from_date date, to_date date)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select r.from_date, r.to_date
    from lend_requests r join lend_items i on i.id = r.item_id
   where r.item_id = p_item and r.status = 'ACCEPTED' and r.to_date >= current_date
     and auth.uid() is not null and (i.active or i.owner_id = auth.uid())
   order by r.from_date;
$$;


--
-- Name: lend_item_to_notice(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lend_item_to_notice() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_notice uuid; pr profiles;
begin
  if lend_syncing() then return coalesce(new, old); end if;
  perform set_config('minnabo.lend_sync', 'on', true);
  if tg_op = 'INSERT' and new.notice_id is null then
    select * into pr from profiles where id = new.owner_id;
    insert into noticeboard_posts (kind, title, body, author_id, place, municipality, neighbourhood_id, image_paths)
      values ('TOOL_LEND', new.title, coalesce(new.note, ''), new.owner_id, coalesce(pr.place, new.municipality),
              new.municipality, new.neighbourhood_id, case when new.image_path is null then '{}' else array[new.image_path] end)
      returning id into v_notice;
    update lend_items set notice_id = v_notice where id = new.id;
  elsif tg_op = 'UPDATE' and new.notice_id is not null then
    update noticeboard_posts n
       set title = new.title,
           body = coalesce(new.note, ''),
           image_paths = case when new.image_path is distinct from old.image_path
                              then lend_photos(n.image_paths, old.image_path, new.image_path) else n.image_paths end,
           -- hidden on Utlån = «Avsluttet» on the board, and back
           done_at = case when new.active = old.active then n.done_at when new.active then null else now() end
     where n.id = new.notice_id
       and (new.title, coalesce(new.note, ''), new.image_path, new.active)
           is distinct from (old.title, coalesce(old.note, ''), old.image_path, old.active);
  elsif tg_op = 'DELETE' and old.notice_id is not null then
    delete from noticeboard_posts where id = old.notice_id;
  end if;
  perform set_config('minnabo.lend_sync', '', true);
  return coalesce(new, old);
end $$;


--
-- Name: lend_items_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lend_items_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n neighbourhoods;
begin
  if tg_op = 'INSERT' and (select count(*) from lend_items where owner_id = new.owner_id) >= 30 then
    raise exception 'Du kan ha opptil 30 ting i utlånslisten.';
  end if;
  if new.image_path is not null and new.image_path not like new.owner_id::text || '/%' then raise exception 'Ugyldig bilde.'; end if;
  if new.neighbourhood_id is not null then
    -- an oppslag's nabolag is checked by the oppslag's own policy; a lend item checks it here
    if tg_op = 'INSERT' or new.neighbourhood_id is distinct from old.neighbourhood_id then
      if not lend_syncing() and auth.uid() is not null and not is_nabolag_member(new.neighbourhood_id) then
        raise exception 'Du er ikke med i det nabolaget.' using errcode = '42501';
      end if;
    end if;
    select * into n from neighbourhoods where id = new.neighbourhood_id;
    new.municipality := coalesce(n.municipality, '');
  else
    new.municipality := coalesce((select municipality from profiles where id = new.owner_id), '');
  end if;
  return new;
end $$;


--
-- Name: lend_photos(text[], text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lend_photos(p_paths text[], p_old text, p_new text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    AS $$
  select case
    when p_new is null then array_remove(coalesce(p_paths, '{}'), p_old)
    when p_old is not null and p_old = any (coalesce(p_paths, '{}')) then array_replace(p_paths, p_old, p_new)
    when p_new = any (coalesce(p_paths, '{}')) then p_paths
    else array[p_new] || coalesce(p_paths, '{}')
  end
$$;


--
-- Name: lend_syncing(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lend_syncing() RETURNS boolean
    LANGUAGE sql STABLE
    AS $$ select coalesce(current_setting('minnabo.lend_sync', true), '') = 'on' $$;


--
-- Name: lift_expired_suspensions(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lift_expired_suspensions() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id uuid; v_n int := 0;
begin
  for v_id in
    select m.profile_id from profile_moderation m join profiles p on p.id = m.profile_id
     where p.suspended_at is not null and m.suspended_until is not null and m.suspended_until <= now()
  loop
    perform moderation_set_suspended(v_id, false, null, null, 'system');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;


--
-- Name: listing_accepted_count(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_accepted_count(p_listing uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select count(*)::int from proposals where listing_id = p_listing and status = 'ACCEPTED';
$$;


--
-- Name: listing_details_touch_search(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_details_touch_search() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update listings l
     set search = to_tsvector('simple', listing_search_text(l.id, l.title, l.place, l.municipality, l.category_slug))
   where l.id = new.listing_id;
  return new;
end $$;


--
-- Name: listing_helper_slots(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_helper_slots(p_listing_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select jsonb_build_object('needed', l.helpers_needed, 'taken', listing_accepted_count(l.id))
    from listings l where l.id = p_listing_id;
$$;


--
-- Name: listing_offer_count(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_offer_count(p_listing_id uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'count', count(distinct from_profile_id),
    'mine', coalesce(bool_or(from_profile_id = auth.uid()), false))
    from proposals
   where listing_id = p_listing_id and status in ('SENT','REVISION_PENDING','ACCEPTED');
$$;


--
-- Name: listing_offer_counts(uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_offer_counts(p_ids uuid[]) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_object_agg(l.id, (select count(*) from proposals p
                                          where p.listing_id = l.id and p.status::text in ('SENT', 'REVISION_PENDING', 'ACCEPTED'))), '{}'::json)
    from listings l where l.id = any(p_ids[1:100]) and listing_publicly_visible(l);
$$;


--
-- Name: listings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    type public.listing_type NOT NULL,
    owner_id uuid NOT NULL,
    title text NOT NULL,
    category_slug text NOT NULL,
    price_amount_minor bigint,
    price_currency text DEFAULT 'NOK'::text NOT NULL,
    price_mode public.price_mode NOT NULL,
    municipality text NOT NULL,
    place text NOT NULL,
    status public.listing_status DEFAULT 'PUBLISHED'::public.listing_status NOT NULL,
    search tsvector,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    admin_hidden boolean DEFAULT false NOT NULL,
    offer_audience text DEFAULT 'ALL'::text NOT NULL,
    max_distance_km integer,
    estimated_minutes integer,
    edited_at timestamp with time zone,
    invited_profile_id uuid,
    repeat_of uuid,
    hidden_reason text,
    hidden_at timestamp with time zone,
    hidden_by text,
    pending_review boolean DEFAULT false NOT NULL,
    urgent_until timestamp with time zone,
    helpers_needed integer DEFAULT 1 NOT NULL,
    first_to_followed_until timestamp with time zone,
    shared_street boolean DEFAULT false NOT NULL,
    from_senior boolean DEFAULT false NOT NULL,
    CONSTRAINT listings_estimated_minutes_check CHECK ((estimated_minutes > 0)),
    CONSTRAINT listings_helpers_needed_range CHECK (((helpers_needed >= 1) AND (helpers_needed <= 20))),
    CONSTRAINT listings_max_distance_km_check CHECK (((max_distance_km >= 1) AND (max_distance_km <= 200))),
    CONSTRAINT listings_offer_audience_check CHECK ((offer_audience = ANY (ARRAY['ALL'::text, 'VERIFIED'::text])))
);


--
-- Name: listing_publicly_visible(public.listings); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_publicly_visible(l public.listings) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
  select l.type::text in ('TASK_REQUEST', 'SERVICE_OFFER')
     and l.status::text in ('PUBLISHED', 'RECEIVING_OFFERS')
     and not coalesce(l.pending_review, false)
     and not coalesce(l.admin_hidden, false)
     and l.invited_profile_id is null
     and (l.first_to_followed_until is null or l.first_to_followed_until <= now());
$$;


--
-- Name: listing_search_text(uuid, text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_search_text(p_id uuid, p_title text, p_place text, p_municipality text, p_category text) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select concat_ws(' ', p_title, p_place, p_municipality, p_category,
    (select c.label from categories c where c.slug = p_category),
    (select td.description from task_details td where td.listing_id = p_id),
    (select concat_ws(' ', so.about, array_to_string(so.services, ' '), so.equipment_text)
       from service_offer_details so where so.listing_id = p_id));
$$;


--
-- Name: listing_view_count(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listing_view_count(p_listing uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when exists (select 1 from listings where id = p_listing and owner_id = auth.uid())
              then (select count(*)::int from listing_views where listing_id = p_listing) end;
$$;


--
-- Name: listings_first_review(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listings_first_review() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.type = 'TASK_REQUEST' and setting_bool('moderation.review_first_listing', false)
     and not exists (select 1 from listings where owner_id = new.owner_id and type = 'TASK_REQUEST') then
    new.pending_review := true;
    new.admin_hidden   := true;
    new.hidden_reason  := 'Venter på godkjenning';
    new.hidden_at      := now();
    new.hidden_by      := 'system';
  end if;
  return new;
end $$;


--
-- Name: listings_guard_agreement(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listings_guard_agreement() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.status is not distinct from old.status then return new; end if;

  -- the owner (a direct update from the app) can't remove, archive, pause or reopen
  -- an oppdrag that has an avtale; the avtale has to be called off first
  if current_user = 'authenticated'
     and old.status::text in ('OFFER_ACCEPTED','AGREED','IN_PROGRESS','COMPLETION_SENT') then
    raise exception 'Oppdraget har en avtale. Avlys avtalen før du endrer oppdraget.' using errcode = '42501';
  end if;

  -- calling an avtale off reopens the oppdrag – but never one the owner has removed or archived
  if current_user <> 'authenticated'
     and new.status::text = 'RECEIVING_OFFERS'
     and old.status::text in ('REMOVED','ARCHIVED','PAUSED') then
    new.status := old.status;
  end if;
  return new;
end $$;


--
-- Name: listings_rate_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listings_rate_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_short int; v_day int;
begin
  if auth.uid() is null or is_admin() then return new; end if;
  select count(*) filter (where created_at > now() - interval '10 minutes'),
         count(*) filter (where created_at > now() - interval '24 hours')
    into v_short, v_day from listings where owner_id = new.owner_id;
  if v_short >= 3 then raise exception 'For mange oppdrag på kort tid. Vent litt og prøv igjen.'; end if;
  if v_day >= 8 then raise exception 'Du har lagt ut mange oppdrag i dag. Prøv igjen i morgen.'; end if;
  return new;
end $$;


--
-- Name: listings_search_tsv(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.listings_search_tsv() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  new.search := to_tsvector('simple', listing_search_text(new.id, new.title, new.place, new.municipality, new.category_slug));
  return new;
end $$;


--
-- Name: log_news_view(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.log_news_view(p_article uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_viewer text := md5(coalesce(auth.uid()::text, ''));
begin
  if auth.uid() is null then return; end if;
  if not exists (select 1 from news_articles where id = p_article and status = 'published' and show_in_app) then
    return;
  end if;
  if exists (select 1 from news_views where article_id = p_article and viewer = v_viewer
               and viewed_at > now() - interval '30 minutes') then
    return;
  end if;
  insert into news_views(article_id, source, viewer) values (p_article, 'app', v_viewer);
  update news_articles set views = views + 1 where id = p_article;
end $$;


--
-- Name: log_partner_event(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.log_partner_event(p_partner uuid, p_kind text, p_kommune text DEFAULT NULL::text) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  insert into partner_events(partner_id, kind, source, kommune)
  select p_partner, p_kind, 'app', p_kommune
   where p_kind in ('impression','click') and partner_is_visible(p_partner)
$$;


--
-- Name: log_search_term(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.log_search_term(p_municipality text, p_term text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare v text := lower(trim(p_term));
begin
  -- only plain words: no numbers, no addresses, no e-mail or phone numbers end up in the log
  if auth.uid() is null or v !~ '^[a-zæøåé ]{2,40}$' then return; end if;
  insert into search_terms (municipality, term) values (coalesce(p_municipality, ''), v)
    on conflict (municipality, term, searched_on) do update set n = search_terms.n + 1;
end $_$;


--
-- Name: make_rescue_urgent(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.make_rescue_urgent(p_proposal_id uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals;
begin
  select * into p from proposals where id = p_proposal_id;
  if not found or p.to_profile_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p.status::text <> 'CANCELLED' then raise exception 'Avtalen er ikke avlyst.'; end if;
  if not exists (select 1 from listings where id = p.listing_id and status in ('PUBLISHED', 'RECEIVING_OFFERS', 'ACTIVE')) then
    raise exception 'Oppdraget har allerede fått hjelp.';
  end if;
  perform set_config('minnabo.rescue', p.id::text, true);
  update listings set urgent_until = end_of_oslo_day() where id = p.listing_id;
  return true;
end $$;


--
-- Name: mark_agreement_visit(uuid, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_agreement_visit(p_proposal uuid, p_visit_at timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; s agreement_snapshots;
begin
  select * into p from proposals where id = p_proposal;
  if not found or v_me is null or v_me not in (p.from_profile_id, p.to_profile_id) then raise exception 'Fant ikke avtalen.'; end if;
  select * into s from agreement_snapshots where proposal_id = p_proposal;
  if s.repeat_every_days is null then raise exception 'Dette er ikke en fast avtale.'; end if;
  if p_visit_at > now() + interval '12 hours' then raise exception 'Den gangen har ikke vært ennå.'; end if;
  insert into agreement_visits (proposal_id, visit_at, done_by) values (p_proposal, p_visit_at, v_me) on conflict do nothing;
end $$;


--
-- Name: mark_conversation_read(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_conversation_read(p_conversation_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not is_participant(p_conversation_id) then raise exception 'Ikke tilgang.'; end if;
  update conversation_participants set last_read_at = now()
   where conversation_id = p_conversation_id and profile_id = auth.uid();
  insert into message_reads (conversation_id, profile_id, last_read_at)
    values (p_conversation_id, auth.uid(), now())
  on conflict (conversation_id, profile_id) do update set last_read_at = now();
end $$;


--
-- Name: mark_conversations_delivered(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_conversations_delivered() RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update conversation_participants cp set last_delivered_at = now()
   where cp.profile_id = auth.uid()
     and exists (select 1 from messages m
                  where m.conversation_id = cp.conversation_id
                    and m.author_id <> auth.uid()
                    and m.created_at > cp.last_delivered_at);
$$;


--
-- Name: mark_proposal_seen(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_proposal_seen(p_proposal_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update proposals set seen_at = now()
   where id = p_proposal_id and to_profile_id = auth.uid() and seen_at is null;
$$;


--
-- Name: mark_saved_search_run(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_saved_search_run(p_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update saved_searches set last_run_at = now() where id = p_id and profile_id = auth.uid();
$$;


--
-- Name: message_author_read(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.message_author_read() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update conversation_participants set last_read_at = greatest(last_read_at, new.created_at)
   where conversation_id = new.conversation_id and profile_id = new.author_id;
  insert into message_reads (conversation_id, profile_id, last_read_at)
    values (new.conversation_id, new.author_id, new.created_at)
  on conflict (conversation_id, profile_id) do update
    set last_read_at = greatest(message_reads.last_read_at, excluded.last_read_at);
  return new;
end $$;


--
-- Name: message_rate_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.message_rate_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare v_recent int;
begin
  if new.kind::text in ('TEXT', 'IMAGE', 'AUDIO') then
    select count(*) into v_recent from messages
     where author_id = new.author_id and created_at > now() - interval '10 seconds';
    perform rate_check(v_recent, 10, 'meldinger');
  end if;
  return new;
end $$;


--
-- Name: messages_attachment_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.messages_attachment_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $_$
begin
  if new.attachment_kind is not null then
    if new.kind::text <> 'TEXT' or new.attachment_path is null then raise exception 'Vedlegget mangler.'; end if;
    if new.attachment_kind = 'FILE' and lower(coalesce(new.file_name, new.attachment_path)) !~ '\.pdf$' then
      raise exception 'Bare PDF-filer kan sendes.';
    end if;
  end if;
  return new;
end $_$;


--
-- Name: messages_attachment_owner(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.messages_attachment_owner() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if auth.uid() is not null and new.attachment_path is not null
     and split_part(chat_attachment_path(new.attachment_path), '/', 1) <> new.author_id::text then
    raise exception 'Vedlegget må være lastet opp av deg.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: messages_away_reply(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.messages_away_reply() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r record;
begin
  if new.kind::text not in ('TEXT', 'IMAGE', 'AUDIO') or coalesce(new.text, '') like '🌴 %' then return new; end if;
  for r in
    select cp.profile_id, s.away_until, s.away_message from conversation_participants cp
      join profile_settings s on s.profile_id = cp.profile_id
     where cp.conversation_id = new.conversation_id and cp.profile_id <> new.author_id
       and s.away_until >= (now() at time zone 'Europe/Oslo')::date
  loop
    insert into away_replies (conversation_id, profile_id, away_until) values (new.conversation_id, r.profile_id, r.away_until)
      on conflict do nothing;
    if found then
      insert into messages (conversation_id, author_id, kind, text)
        values (new.conversation_id, r.profile_id, 'TEXT',
                '🌴 ' || coalesce(nullif(trim(r.away_message), ''), 'Jeg er borte en stund') ||
                ' (borte til ' || to_char(r.away_until, 'DD.MM') || ')');
    end if;
  end loop;
  return new;
end $$;


--
-- Name: messages_check_reply(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.messages_check_reply() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.reply_to_id is not null and not exists (
    select 1 from messages m where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
  ) then
    raise exception 'Fant ikke meldingen du svarer på.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: messages_end_snooze(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.messages_end_snooze() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update conversation_participants set snoozed_until = null
   where conversation_id = new.conversation_id and profile_id <> new.author_id and snoozed_until is not null;
  return new;
end $$;


--
-- Name: messages_respect_blocks(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.messages_respect_blocks() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.kind::text = 'SYSTEM' then return new; end if;
  if exists (
    select 1 from conversation_participants cp
      join blocks b on (b.by_profile_id = cp.profile_id and b.blocked_profile_id = new.author_id)
                    or (b.by_profile_id = new.author_id and b.blocked_profile_id = cp.profile_id)
     where cp.conversation_id = new.conversation_id and cp.profile_id <> new.author_id
  ) then
    raise exception 'Du kan ikke sende meldinger til denne personen.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: messages_unarchive(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.messages_unarchive() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update conversation_participants set archived_at = null
   where conversation_id = new.conversation_id and archived_at is not null;
  return new;
end $$;


--
-- Name: minnabo_audience(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_audience(p_audience jsonb) RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with f as (
    select coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p_audience->'municipalities', '[]'::jsonb)) x), '{}') as kommuner,
           coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(coalesce(p_audience->'nabolag', '[]'::jsonb)) x), '{}') as nabolag,
           coalesce(nullif(p_audience->>'account', ''), 'all') as account,
           coalesce((p_audience->>'no_kommune')::boolean, false) as no_kommune,
           coalesce(nullif(p_audience->>'posts', ''), 'any') as posts,
           coalesce((p_audience->>'no_avatar')::boolean, false) as no_avatar,
           nullif(p_audience->>'joined_days', '')::int as joined_days,
           nullif(p_audience->>'inactive_days', '')::int as inactive_days
  )
  select p.id from profiles p, f
   where p.deleted_at is null and p.role <> 'admin'
     and (cardinality(f.kommuner) = 0 or p.municipality = any(f.kommuner))
     and (cardinality(f.nabolag) = 0
          or exists (select 1 from neighbourhood_members m where m.profile_id = p.id and m.neighbourhood_id = any(f.nabolag)))
     and (f.account = 'all' or (f.account = 'youth') = is_youth(p.id))
     and (not f.no_kommune or coalesce(btrim(p.municipality), '') = '')
     and (not f.no_avatar or coalesce(btrim(p.avatar_path), '') = '')
     and (f.joined_days is null or p.created_at >= now() - make_interval(days => f.joined_days))
     and (f.inactive_days is null or coalesce(account_last_active(p.id), p.created_at) < now() - make_interval(days => f.inactive_days))
     and case f.posts
           when 'no_task' then not exists (select 1 from listings l where l.owner_id = p.id and l.type::text = 'TASK_REQUEST')
           when 'no_offer' then not exists (select 1 from listings l where l.owner_id = p.id and l.type::text = 'SERVICE_OFFER')
           when 'nothing' then not exists (select 1 from listings l where l.owner_id = p.id)
           when 'no_tilbud' then not exists (select 1 from proposals pr where pr.from_profile_id = p.id)
           when 'has_offer' then exists (select 1 from listings l where l.owner_id = p.id and l.type::text = 'SERVICE_OFFER'
                                            and l.status::text in ('PUBLISHED', 'RECEIVING_OFFERS'))
           else true
         end;
$$;


--
-- Name: minnabo_audience_count(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_audience_count(p_audience jsonb) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select count(*)::int from minnabo_audience(p_audience);
$$;


--
-- Name: minnabo_clean_actions(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_clean_actions(p_actions jsonb) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare e jsonb; out jsonb := '[]'::jsonb; v_type text; v_label text; v_id uuid; v_key text;
begin
  if p_actions is null or p_actions = 'null'::jsonb then return out; end if;
  if jsonb_typeof(p_actions) <> 'array' then raise exception 'Vedleggene har feil format.'; end if;
  if jsonb_array_length(p_actions) > 3 then raise exception 'En melding kan ha høyst 3 vedlegg.'; end if;
  for e in select * from jsonb_array_elements(p_actions) loop
    v_type := e->>'type';
    v_label := nullif(btrim(coalesce(e->>'label', '')), '');
    if v_label is not null and char_length(v_label) > 40 then raise exception 'Teksten på en knapp kan ha høyst 40 tegn.'; end if;
    if v_type = 'route' then
      v_key := e->>'key';
      if v_key is null or v_key !~ '^[a-z_]{2,30}$' then raise exception 'Ukjent sted i appen.'; end if;
      e := jsonb_build_object('type', 'route', 'key', v_key);
    elsif v_type in ('partner', 'nabolag', 'lag') then
      begin
        v_id := (e->>'id')::uuid;
      exception when others then
        raise exception 'Vedlegget mangler en gyldig id.';
      end;
      if v_type = 'partner' and not exists (select 1 from partners where id = v_id) then raise exception 'Fant ikke bedriften.'; end if;
      if v_type = 'nabolag' and not exists (select 1 from neighbourhoods where id = v_id) then raise exception 'Fant ikke nabolaget.'; end if;
      if v_type = 'lag' and not exists (select 1 from organisations where id = v_id) then raise exception 'Fant ikke laget.'; end if;
      e := jsonb_build_object('type', v_type, 'id', v_id);
    else
      raise exception 'Ukjent type vedlegg.';
    end if;
    if v_label is not null then e := e || jsonb_build_object('label', v_label); end if;
    if exists (select 1 from jsonb_array_elements(out) o where o - 'label' = e - 'label') then
      raise exception 'Det samme vedlegget er med to ganger.';
    end if;
    out := out || jsonb_build_array(e);
  end loop;
  return out;
end $_$;


--
-- Name: minnabo_drop_on_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_drop_on_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from minnabo_messages where profile_id = new.id;
    delete from minnabo_poll_votes where profile_id = new.id;
  end if;
  return new;
end $$;


--
-- Name: minnabo_mark_read(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_mark_read() RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update minnabo_messages set read_at = now() where profile_id = auth.uid() and from_admin and read_at is null;
$$;


--
-- Name: minnabo_purge_old(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_purge_old() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_n int;
begin
  delete from minnabo_messages where created_at < now() - interval '24 months';
  get diagnostics v_n = row_count;
  delete from minnabo_broadcasts b where b.created_at < now() - interval '24 months'
     and not exists (select 1 from minnabo_messages m where m.broadcast_id = b.id);
  return v_n;
end $$;


--
-- Name: minnabo_reply(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_reply(p_body text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_id uuid; v_body text := btrim(coalesce(p_body, '')); v_last uuid;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  if exists (select 1 from profiles where id = v_me and deleted_at is not null) then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if char_length(v_body) < 1 then raise exception 'Skriv en melding.'; end if;
  if char_length(v_body) > 2000 then raise exception 'Meldingen kan ha høyst 2000 tegn.'; end if;
  if (select count(*) from minnabo_messages
       where profile_id = v_me and not from_admin and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'Du har sendt mange meldinger i dag. Prøv igjen i morgen.';
  end if;
  select broadcast_id into v_last from minnabo_messages
   where profile_id = v_me and from_admin order by created_at desc limit 1;
  insert into minnabo_messages (profile_id, from_admin, body, reply_to_broadcast_id)
    values (v_me, false, v_body, v_last) returning id into v_id;
  return v_id;
end $$;


--
-- Name: minnabo_report_problem(text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_report_problem(p_body text, p_image_path text DEFAULT NULL::text, p_context text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  if exists (select 1 from profiles where id = v_me and deleted_at is not null) then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if char_length(v_body) < 3 then raise exception 'Skriv litt om hva som skjedde.'; end if;
  if char_length(v_body) > 1500 then raise exception 'Meldingen kan ha høyst 1500 tegn.'; end if;
  if p_image_path is not null and p_image_path not like v_me::text || '/%' then raise exception 'Ugyldig bilde.'; end if;
  if (select count(*) from minnabo_messages
       where profile_id = v_me and is_problem_report and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Du har meldt fra mange ganger i dag. Takk! Prøv igjen i morgen.';
  end if;
  insert into minnabo_messages (profile_id, from_admin, body, image_path, is_problem_report)
    values (v_me, false,
            'Feilmelding fra appen' || case when p_context is not null then ' (' || left(p_context, 120) || ')' else '' end
              || E'\n' || v_body,
            p_image_path, true)
    returning id into v_id;
  return v_id;
end $$;


--
-- Name: minnabo_resolve_actions(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_resolve_actions(p_actions jsonb) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(jsonb_agg(r.v order by r.i), '[]'::jsonb) from (
    select a.i, case a.e->>'type'
      when 'route' then a.e
      when 'partner' then (select a.e || jsonb_build_object('name', p.name, 'sub', p.blurb, 'logo', p.logo_path)
                             from partners_public p where p.id = (a.e->>'id')::uuid)
      when 'nabolag' then (select a.e || jsonb_build_object('name', n.name, 'place', coalesce(n.place, n.name), 'sub', n.municipality)
                             from neighbourhoods n where n.id = (a.e->>'id')::uuid and n.active)
      when 'lag' then (select a.e || jsonb_build_object('name', o.name, 'sub', o.municipality, 'logo', o.logo_path)
                         from organisations o where o.id = (a.e->>'id')::uuid and o.active)
    end as v
      from jsonb_array_elements(coalesce(p_actions, '[]'::jsonb)) with ordinality as a(e, i)
  ) r where r.v is not null;
$$;


--
-- Name: minnabo_send_broadcast(text, text, text, text[], jsonb, text, timestamp with time zone, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_send_broadcast(p_kind text, p_title text, p_body text, p_options text[] DEFAULT NULL::text[], p_audience jsonb DEFAULT '{}'::jsonb, p_staff text DEFAULT NULL::text, p_closes_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_actions jsonb DEFAULT NULL::jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id uuid; v_n int; v_body text := btrim(coalesce(p_body, '')); v_title text := nullif(btrim(coalesce(p_title, '')), '');
        v_actions jsonb := minnabo_clean_actions(p_actions);
begin
  if p_kind = 'NEWS' and v_title is null then raise exception 'En nyhet må ha en tittel.'; end if;
  insert into minnabo_broadcasts (kind, title, body, poll_options, poll_closes_at, audience, created_by, actions)
    values (p_kind, v_title, v_body, case when p_kind = 'POLL' then p_options end,
            case when p_kind = 'POLL' then p_closes_at end, coalesce(p_audience, '{}'::jsonb), p_staff, v_actions)
    returning id into v_id;

  insert into minnabo_messages (profile_id, from_admin, staff, body, broadcast_id, actions)
    select a, true, p_staff, v_body, v_id, v_actions from minnabo_audience(p_audience) a;
  get diagnostics v_n = row_count;
  update minnabo_broadcasts set recipients = v_n where id = v_id;

  insert into notifications (profile_id, kind, title, body, route)
    select m.profile_id, 'MODERATION',
           case p_kind when 'POLL' then 'Spørsmål fra MinNabo' when 'NEWS' then coalesce(v_title, 'Nytt fra MinNabo') else 'Melding fra MinNabo' end,
           left(v_body, 140), '/minnabo'
      from minnabo_messages m where m.broadcast_id = v_id;
  return v_id;
end $$;


--
-- Name: minnabo_send_message(uuid, text, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_send_message(p_profile uuid, p_body text, p_staff text DEFAULT NULL::text, p_actions jsonb DEFAULT NULL::jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if not exists (select 1 from profiles where id = p_profile and deleted_at is null) then
    raise exception 'Fant ikke brukeren.';
  end if;
  insert into minnabo_messages (profile_id, from_admin, staff, body, actions)
    values (p_profile, true, p_staff, v_body, minnabo_clean_actions(p_actions)) returning id into v_id;
  perform notify_moderation(p_profile, 'Melding fra MinNabo', left(v_body, 140), '/minnabo');
  return v_id;
end $$;


--
-- Name: minnabo_thread(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_thread() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(t order by t."createdAt"), '[]'::json) from (
    select m.id, m.from_admin as "fromAdmin", m.body, m.created_at as "createdAt", m.read_at as "readAt",
           b.id as "broadcastId", coalesce(b.kind, 'MESSAGE') as kind, b.title,
           b.poll_options as "pollOptions",
           (b.poll_closes_at is not null and b.poll_closes_at <= now()) as "pollClosed",
           v.option as "myVote",
           case when b.kind = 'POLL' and (v.option is not null or (b.poll_closes_at is not null and b.poll_closes_at <= now())) then
             (select array_agg((select count(*)::int from minnabo_poll_votes x where x.broadcast_id = b.id and x.option = o.i) order by o.i)
                from generate_series(1, array_length(b.poll_options, 1)) as o(i))
           end as "pollCounts",
           minnabo_resolve_actions(m.actions) as attachments
      from minnabo_messages m
      left join minnabo_broadcasts b on b.id = m.broadcast_id
      left join minnabo_poll_votes v on v.broadcast_id = b.id and v.profile_id = m.profile_id
     where m.profile_id = auth.uid()
  ) t;
$$;


--
-- Name: minnabo_unread(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_unread() RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select count(*)::int from minnabo_messages where profile_id = auth.uid() and from_admin and read_at is null;
$$;


--
-- Name: minnabo_vote(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.minnabo_vote(p_broadcast uuid, p_option integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); b minnabo_broadcasts;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  select * into b from minnabo_broadcasts where id = p_broadcast and kind = 'POLL';
  if not found or not exists (select 1 from minnabo_messages where broadcast_id = p_broadcast and profile_id = v_me) then
    raise exception 'Fant ikke spørsmålet.';
  end if;
  if b.poll_closes_at is not null and b.poll_closes_at <= now() then raise exception 'Avstemningen er avsluttet.'; end if;
  if p_option is null or p_option < 1 or p_option > array_length(b.poll_options, 1) then raise exception 'Ugyldig valg.'; end if;
  insert into minnabo_poll_votes (broadcast_id, profile_id, option) values (p_broadcast, v_me, p_option)
  on conflict (broadcast_id, profile_id) do update set option = excluded.option, created_at = now();
end $$;


--
-- Name: moderation_decide_business(uuid, boolean, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_decide_business(p_profile_id uuid, p_approve boolean, p_reason text DEFAULT NULL::text, p_by text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare b business_profiles;
begin
  update business_profiles
     set status = case when p_approve then 'APPROVED' else 'REJECTED' end::business_status,
         decided_at = now(),
         rejection_reason = case when p_approve then null else p_reason end,
         decided_by_staff = p_by
   where profile_id = p_profile_id returning * into b;
  if not found then raise exception 'Fant ikke bedriften.'; end if;
  update profiles set is_business = p_approve where id = p_profile_id;
  insert into verifications (profile_id, kind, verified, explanation, verified_at)
    values (p_profile_id, 'BUSINESS', p_approve,
      case when p_approve then 'Organisasjonsnummeret er sjekket mot Enhetsregisteret.'
           else 'Bedriften ble ikke godkjent.' end,
      case when p_approve then now() end)
  on conflict (profile_id, kind) do update
    set verified = excluded.verified, explanation = excluded.explanation, verified_at = excluded.verified_at;
  if p_approve then
    perform notify_moderation(p_profile_id, 'Bedriften er verifisert',
      b.company_name || ' er verifisert. Verifisert-merket vises nå på profilen din.', '/bedrift');
  else
    perform notify_moderation(p_profile_id, 'Bedriften ble ikke godkjent',
      'Sjekk opplysningene om ' || b.company_name || ' og send inn på nytt.'
      || coalesce(' Grunn: ' || nullif(btrim(p_reason), '') || '.', ''), '/bedrift');
  end if;
end $$;


--
-- Name: moderation_decide_no_show(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_decide_no_show(p_id uuid, p_counts boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n no_show_reports;
begin
  update no_show_reports set status = case when p_counts then 'COUNTED' else 'DISMISSED' end, decided_at = now()
   where id = p_id returning * into n;
  if not found then raise exception 'Fant ikke saken.'; end if;
  perform notify_moderation(n.reported_id, 'MinNabo har sett på saken',
    case when p_counts then 'Meldingen om at du uteble står ved lag.' else 'Meldingen om at du uteble er fjernet.' end,
    '/uteblitt/' || n.id);
end $$;


--
-- Name: moderation_decide_police_certificate(uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_decide_police_certificate(p_profile uuid, p_approved boolean, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_path text;
begin
  select file_path into v_path from police_certificates where profile_id = p_profile for update;
  if not found then raise exception 'Fant ikke politiattesten.'; end if;
  perform queue_file_purge('police-certificates', v_path);
  update police_certificates
     set status = case when p_approved then 'APPROVED' else 'REJECTED' end,
         file_path = null, decided_at = now(),
         rejection_reason = case when p_approved then null else nullif(btrim(coalesce(p_reason, '')), '') end
   where profile_id = p_profile;
  perform notify(p_profile, 'MODERATION',
    case when p_approved then 'Politiattesten er godkjent' else 'Politiattesten ble ikke godkjent' end,
    case when p_approved then 'Merket vises nå på profilen din.'
         else coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Se Verifisering for hva du kan gjøre.') end,
    '/verifisering');
end $$;


--
-- Name: moderation_decide_report(uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_decide_report(p_report_id uuid, p_outcome text, p_resolved_by uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r reports; v_owner uuid; v_undo jsonb := null;
begin
  if p_outcome not in ('dismiss','remove','warn') then raise exception 'Ukjent utfall.'; end if;
  select * into r from reports where id = p_report_id for update;
  if not found then raise exception 'Fant ikke rapporten.'; end if;
  if r.status = 'RESOLVED' then return; end if;
  v_owner := report_target_owner(r.target_type, r.target_id);

  if p_outcome = 'remove' then
    case r.target_type::text
      when 'LISTING' then
        -- added: hidden_reason / hidden_at
        update listings set admin_hidden = true, hidden_reason = r.reason, hidden_at = now() where id::text = r.target_id;
      when 'NOTICE' then
        update noticeboard_posts set hidden_at = now() where id::text = r.target_id;
      when 'MESSAGE' then
        select jsonb_build_object('text', messages.text) into v_undo from messages where id::text = r.target_id;
        update messages set text = 'Meldingen er fjernet av MinNabo.' where id::text = r.target_id;
      when 'COMMENT' then
        select jsonb_build_object('body', body) into v_undo from notice_comments where id::text = r.target_id;
        update notice_comments set body = 'Svaret er fjernet av MinNabo.' where id::text = r.target_id;
      when 'REVIEW' then
        select jsonb_build_object('comment', comment) into v_undo from reviews where id::text = r.target_id;
        update reviews set comment = null where id::text = r.target_id;
      when 'PROPOSAL' then
        select jsonb_build_object('status', status) into v_undo from proposals where id::text = r.target_id;
        update proposals set status = 'WITHDRAWN', updated_at = now()
         where id::text = r.target_id and status in ('SENT','REVISION_PENDING');
      when 'USER' then
        select jsonb_build_object('suspended_at', suspended_at) into v_undo from profiles where id = v_owner;
        update profiles set suspended_at = coalesce(suspended_at, now()) where id = v_owner;
      else null;
    end case;
    perform notify_moderation(v_owner, 'Innhold er fjernet',
      'Noe du har lagt ut bryter med reglene for MinNabo og er fjernet. Grunn: ' || r.reason || '.', '/vilkar');
  elsif p_outcome = 'warn' then
    perform notify_moderation(v_owner, 'Du har fått en advarsel',
      'Vi har fått en rapport om deg: ' || r.reason || '. Gjentatte brudd på reglene kan føre til at kontoen blir suspendert.', '/vilkar');
    -- added: count warnings for Admin › Brukere («Advart»)
    if v_owner is not null then
      insert into profile_moderation (profile_id, warning_count, last_warned_at) values (v_owner, 1, now())
      on conflict (profile_id) do update
        set warning_count = profile_moderation.warning_count + 1, last_warned_at = now(), updated_at = now();
    end if;
  end if;

  update reports set status = 'RESOLVED', outcome = p_outcome, undo = v_undo,
         resolved_by = p_resolved_by, resolved_at = now()
   where id = p_report_id;

  perform notify_moderation(r.by_profile_id, 'Rapporten din er behandlet',
    'Takk for at du sa fra. Vi har sett på rapporten om «' || r.reason || '».', null);
end $$;


--
-- Name: moderation_decide_review(uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_decide_review(p_id uuid, p_approved boolean, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r reviews;
begin
  select * into r from reviews where id = p_id for update;
  if not found then raise exception 'Fant ikke vurderingen.'; end if;
  if r.approval <> 'PENDING' then raise exception 'Vurderingen er allerede behandlet.'; end if;
  update reviews
     set approval = case when p_approved then 'APPROVED' else 'REJECTED' end,
         approval_decided_at = now(),
         approval_reason = case when p_approved then null else nullif(btrim(coalesce(p_reason, '')), '') end
   where id = p_id;
  if p_approved then
    perform notify(r.to_profile_id, 'REVIEW_RECEIVED', 'Ny vurdering',
      'Du har fått en vurdering. Den er sjekket av MinNabo.', '/profil?fane=vurderinger');
  end if;
  perform notify(r.from_profile_id, 'MODERATION',
    case when p_approved then 'Vurderingen din er godkjent' else 'Vurderingen din ble ikke godkjent' end,
    case when p_approved then 'Den er nå synlig på profilen.'
         else coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Den følger ikke reglene for vurderinger.') end,
    '/varsler');
end $$;


--
-- Name: moderation_reopen_report(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_reopen_report(p_report_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r reports; v_owner uuid;
begin
  select * into r from reports where id = p_report_id for update;
  if not found or r.status = 'OPEN' then return; end if;
  if r.outcome = 'remove' then
    v_owner := report_target_owner(r.target_type, r.target_id);
    case r.target_type::text
      when 'LISTING' then
        update listings set admin_hidden = false, hidden_reason = null, hidden_at = null, hidden_by = null
         where id::text = r.target_id;
      when 'NOTICE' then update noticeboard_posts set hidden_at = null where id::text = r.target_id;
      when 'MESSAGE' then
        if r.undo ? 'text' then update messages set text = r.undo->>'text' where id::text = r.target_id; end if;
      when 'COMMENT' then
        if r.undo ? 'body' then update notice_comments set body = r.undo->>'body' where id::text = r.target_id; end if;
      when 'REVIEW' then
        if r.undo ? 'comment' then update reviews set comment = r.undo->>'comment' where id::text = r.target_id; end if;
      when 'PROPOSAL' then
        if r.undo ? 'status' then
          update proposals set status = (r.undo->>'status')::proposal_status where id::text = r.target_id;
        end if;
      when 'USER' then
        update profiles set suspended_at = (r.undo->>'suspended_at')::timestamptz where id = v_owner;
      else null;
    end case;
  end if;
  update reports set status = 'OPEN', outcome = null, undo = null, resolved_by = null, resolved_at = null,
         resolved_by_staff = null, resolution_note = null
   where id = p_report_id;
end $$;


--
-- Name: moderation_set_listing_hidden(uuid, boolean, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_set_listing_hidden(p_listing_id uuid, p_hidden boolean, p_reason text DEFAULT NULL::text, p_by text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_owner uuid; v_title text; v_type text;
begin
  update listings set admin_hidden = p_hidden,
         hidden_reason = case when p_hidden then p_reason end,
         hidden_at     = case when p_hidden then now() end,
         hidden_by     = case when p_hidden then p_by end
   where id = p_listing_id returning owner_id, title, type::text into v_owner, v_title, v_type;
  if p_hidden then
    perform notify_moderation(v_owner,
      case when v_type = 'SERVICE_OFFER' then 'Innlegget ditt er skjult' else 'Oppdraget ditt er skjult' end,
      '«' || v_title || '» bryter med reglene for MinNabo og vises ikke for andre.', '/mine');
  end if;
end $$;


--
-- Name: moderation_set_suspended(uuid, boolean, timestamp with time zone, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.moderation_set_suspended(p_profile_id uuid, p_suspended boolean, p_until timestamp with time zone DEFAULT NULL::timestamp with time zone, p_reason text DEFAULT NULL::text, p_by text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update profiles set suspended_at = case when p_suspended then coalesce(suspended_at, now()) end
   where id = p_profile_id;
  insert into profile_moderation (profile_id, suspended_until, suspension_reason, updated_by)
    values (p_profile_id, case when p_suspended then p_until end, case when p_suspended then p_reason end, p_by)
  on conflict (profile_id) do update
    set suspended_until = excluded.suspended_until, suspension_reason = excluded.suspension_reason,
        updated_by = excluded.updated_by, updated_at = now();
  if p_suspended then
    perform notify_moderation(p_profile_id, 'Kontoen din er suspendert',
      'Du kan ikke legge ut, gi tilbud eller sende meldinger før saken er behandlet. Kontakt MinNabo hvis du mener dette er feil.', '/vilkar');
  else
    perform notify_moderation(p_profile_id, 'Kontoen din er aktiv igjen', 'Du kan bruke MinNabo som vanlig.', null);
  end if;
end $$;


--
-- Name: my_account(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_account() RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare pp profile_private; v_age int;
begin
  if auth.uid() is null then return null; end if;
  perform refresh_youth_age(auth.uid());
  select * into pp from profile_private where profile_id = auth.uid();
  if not found then
    return json_build_object('vipps', false, 'youth', false);
  end if;
  v_age := case when pp.birth_date is null then null else extract(year from age(now(), pp.birth_date))::int end;
  return json_build_object(
    'vipps', pp.vipps_sub is not null,
    'youth', coalesce(v_age < 18, false),
    'age', v_age,
    'birthYear', extract(year from pp.birth_date)::int,
    'fullName', pp.full_name,
    'phoneMasked', case when pp.phone is null then null
                        else '+47 ••• •• ' || right(regexp_replace(pp.phone, '\D', '', 'g'), 3) end,
    'emailMasked', case when pp.email is null or position('@' in pp.email) < 2 then null
                        else left(pp.email, 1) || '•••' || substring(pp.email from position('@' in pp.email)) end);
end $$;


--
-- Name: my_account_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_account_status() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'suspended', coalesce((select suspended_at is not null from profiles where id = auth.uid()), false),
    'deleted', coalesce((select deleted_at is not null from profiles where id = auth.uid()), false));
$$;


--
-- Name: my_agreed_sum(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_agreed_sum(p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with j as (select * from finished_jobs(auth.uid(), p_year) where helper = auth.uid()),
       per as (select client, sum(amount_minor)::bigint as minor, count(*)::int as jobs from j group by client)
  select jsonb_build_object(
    'year', p_year,
    'totalMinor', coalesce((select sum(minor) from per), 0),
    'jobs', coalesce((select sum(jobs) from per), 0),
    'people', coalesce((select jsonb_agg(jsonb_build_object('name', pr.display_name, 'minor', per.minor, 'jobs', per.jobs) order by per.minor desc)
                          from per join profiles pr on pr.id = per.client), '[]'::jsonb));
$$;


--
-- Name: my_chat_settings(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_chat_settings() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object('awayUntil', s.away_until, 'awayMessage', s.away_message,
                           'readReceipts', coalesce(s.read_receipts, true), 'hideOnline', coalesce(s.hide_online, false),
                           'autoArchive', coalesce(s.auto_archive, true))
  from (select 1) x left join profile_settings s on s.profile_id = auth.uid();
$$;


--
-- Name: my_community_year(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_community_year() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with y as (select date_trunc('year', now() at time zone 'Europe/Oslo') at time zone 'Europe/Oslo' as start)
  select json_build_object(
    'lent', (select count(*) from lend_requests r join lend_items i on i.id = r.item_id, y
              where i.owner_id = auth.uid() and r.status::text = 'ACCEPTED' and r.created_at >= y.start),
    'borrowed', (select count(*) from lend_requests r, y where r.borrower_id = auth.uid() and r.status::text = 'ACCEPTED' and r.created_at >= y.start),
    'events', (select count(*) from notice_signups r join noticeboard_posts n on n.id = r.notice_id, y
                where r.profile_id = auth.uid() and r.status = 'GOING' and n.event_at >= y.start and n.event_at < now()),
    'notices', (select count(*) from noticeboard_posts, y where author_id = auth.uid() and created_at >= y.start and event_type is null),
    'given', (select count(*) from noticeboard_posts, y where author_id = auth.uid() and kind = 'GIVEAWAY' and done_at is not null and created_at >= y.start));
$$;


--
-- Name: my_conversation_meta(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_conversation_meta() RETURNS TABLE(conversation_id uuid, unread_count integer, last_author_id uuid, last_kind text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select cp.conversation_id,
         (select count(*)::int from messages m
           where m.conversation_id = cp.conversation_id
             and m.author_id <> auth.uid()
             and m.kind <> 'SYSTEM'
             and m.created_at > greatest(cp.last_read_at, coalesce(
                   (select r.last_read_at from message_reads r
                     where r.conversation_id = cp.conversation_id and r.profile_id = auth.uid()),
                   'epoch'::timestamptz))),
         lm.author_id,
         lm.kind::text
    from conversation_participants cp
    left join lateral (
      select m.author_id, m.kind from messages m
       where m.conversation_id = cp.conversation_id
       order by m.created_at desc limit 1) lm on true
   where cp.profile_id = auth.uid();
$$;


--
-- Name: my_guardian_links(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_guardian_links() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'youth', is_youth(auth.uid()),
    'code', (select json_build_object('code', code, 'expiresAt', code_expires_at) from guardian_links
              where youth_id = auth.uid() and guardian_id is null and code_expires_at > now() limit 1),
    'guardians', coalesce((select json_agg(json_build_object('id', g.id, 'name', p.display_name) order by g.linked_at)
                             from guardian_links g join profiles p on p.id = g.guardian_id
                            where g.youth_id = auth.uid()), '[]'::json),
    'youths', coalesce((select json_agg(json_build_object('id', g.id, 'name', p.display_name, 'age', p.youth_age) order by g.linked_at)
                          from guardian_links g join profiles p on p.id = g.youth_id
                         where g.guardian_id = auth.uid()), '[]'::json));
$$;


--
-- Name: my_household(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_household() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with me as (select household_id from household_members where profile_id = auth.uid()),
       other as (select m.profile_id from household_members m, me where m.household_id = me.household_id and m.profile_id <> auth.uid()),
       pair as (select auth.uid() as profile_id union all select profile_id from other),
       coming as (
         select distinct on (p.id) p.id, l.title, l.category_slug, s.scheduled_at, p.scheduled_text, p.from_profile_id, p.to_profile_id
           from proposals p
           join agreement_snapshots s on s.proposal_id = p.id
           join listings l on l.id = p.listing_id
          where exists (select 1 from other)
            and (p.from_profile_id in (select profile_id from pair) or p.to_profile_id in (select profile_id from pair))
            and p.status::text = 'ACCEPTED' and s.cancelled_at is null
            and (s.scheduled_at is null or s.scheduled_at > now() - interval '12 hours')
            and not exists (select 1 from completion_confirmations c where c.agreement_proposal_id = p.id
                            group by c.agreement_proposal_id having count(*) >= 2)
          order by p.id
       )
  select json_build_object(
    'inHousehold', exists (select 1 from me),
    'since', (select max(m.joined_at) from household_members m, me where m.household_id = me.household_id and exists (select 1 from other)),
    'code', (select json_build_object('code', i.code, 'expiresAt', i.expires_at) from household_invites i, me
               where i.household_id = me.household_id and i.expires_at > now() limit 1),
    'partner', (select json_build_object('id', p.id, 'name', p.display_name) from profiles p, other where p.id = other.profile_id),
    'listings', coalesce((select json_agg(json_build_object(
                    'id', l.id, 'title', l.title, 'status', l.status, 'createdAt', l.created_at, 'categorySlug', l.category_slug,
                    'imagePath', (select i.storage_path from listing_images i where i.listing_id = l.id order by i.ord limit 1))
                    order by l.created_at desc)
                  from listings l, other where l.owner_id = other.profile_id and l.status::text in ('PUBLISHED','RECEIVING_OFFERS','OFFER_ACCEPTED')), '[]'::json),
    'agreements', coalesce((select json_agg(json_build_object(
                    'proposalId', c.id, 'title', c.title, 'categorySlug', c.category_slug,
                    'scheduledAt', c.scheduled_at, 'scheduledText', c.scheduled_text,
                    'who', case
                             when auth.uid() in (c.from_profile_id, c.to_profile_id) and (select profile_id from other) in (c.from_profile_id, c.to_profile_id) then 'both'
                             when auth.uid() in (c.from_profile_id, c.to_profile_id) then 'me'
                             else 'partner' end,
                    'with', (select display_name from profiles
                              where id = case when c.from_profile_id in (select profile_id from pair) then c.to_profile_id else c.from_profile_id end))
                    order by c.scheduled_at nulls last)
                  from coming c), '[]'::json));
$$;


--
-- Name: my_pending_reviews(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_pending_reviews() RETURNS TABLE(proposal_id uuid, listing_id uuid, listing_title text, other_id uuid, other_name text, completed_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select * from pending_reviews_of(auth.uid());
$$;


--
-- Name: my_tilbud_pause(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_tilbud_pause() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object('until', tilbud_pause_until(auth.uid()))
$$;


--
-- Name: my_waves(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_waves() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(to_profile_id), '[]'::json) from neighbour_waves where from_profile_id = auth.uid();
$$;


--
-- Name: my_year_recap(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_year_recap(p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with j as (select * from finished_jobs(auth.uid(), p_year))
  select jsonb_build_object(
    'year', p_year,
    'helped', (select count(*) from j where helper = auth.uid()),
    'gotHelp', (select count(*) from j where client = auth.uid()),
    'neighbours', (select count(distinct case when helper = auth.uid() then client else helper end) from j),
    'topCategory', (select category from j where helper = auth.uid() group by category order by count(*) desc, category limit 1),
    'thanks', (select count(*) from thank_cards t where t.to_profile_id = auth.uid()
                 and extract(year from t.created_at at time zone 'Europe/Oslo') = p_year),
    'stars', (select round(avg(r.rating)::numeric, 1) from reviews r where r.to_profile_id = auth.uid()
                 and extract(year from r.created_at at time zone 'Europe/Oslo') = p_year));
$$;


--
-- Name: nabolag_details(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nabolag_details(p_nabolag uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'rules', (select rules from neighbourhoods where id = p_nabolag),
    'hosts', coalesce((select json_agg(json_build_object('id', h.profile_id, 'name', first_name(h.profile_id)))
                         from neighbourhood_hosts h where h.neighbourhood_id = p_nabolag), '[]'::json),
    'iAmHost', is_nabolag_host(p_nabolag),
    'myIntro', (select intro from neighbourhood_members where neighbourhood_id = p_nabolag and profile_id = auth.uid()),
    'myShowAsNew', (select show_as_new from neighbourhood_members where neighbourhood_id = p_nabolag and profile_id = auth.uid()),
    'newMembers', case when is_nabolag_member(p_nabolag) then coalesce((
        select json_agg(json_build_object('id', m.profile_id, 'name', first_name(m.profile_id), 'intro', m.intro, 'joinedAt', m.joined_at)
                        order by m.joined_at desc)
          from neighbourhood_members m join profiles p on p.id = m.profile_id
         where m.neighbourhood_id = p_nabolag and m.show_as_new and m.profile_id <> auth.uid()
           and m.joined_at > now() - interval '30 days' and p.deleted_at is null
           and not exists (select 1 from blocks b where (b.by_profile_id = auth.uid() and b.blocked_profile_id = m.profile_id)
                                                     or (b.by_profile_id = m.profile_id and b.blocked_profile_id = auth.uid()))), '[]'::json)
      else '[]'::json end);
$$;


--
-- Name: nabolag_list(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nabolag_list(p_municipality text DEFAULT NULL::text) RETURNS TABLE(id uuid, name text, place text, municipality text, member_count integer, is_member boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select n.id, n.name, n.place, n.municipality,
         (select count(*)::int from neighbourhood_members m where m.neighbourhood_id = n.id),
         exists (select 1 from neighbourhood_members m where m.neighbourhood_id = n.id and m.profile_id = auth.uid())
    from neighbourhoods n
   where n.active and auth.uid() is not null
     and (n.municipality = p_municipality
          or (p_municipality is null
              and exists (select 1 from neighbourhood_members m where m.neighbourhood_id = n.id and m.profile_id = auth.uid())))
   order by n.sort, n.place;
$$;


--
-- Name: neighbourhood_highlights(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.neighbourhood_highlights(p_municipality text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object('profileId', x.id, 'jobs', x.n) order by x.n desc, x.last_at desc), '[]'::jsonb)
    from (
      select p.id, count(*)::int as n, max(c.done_at) as last_at
        from profiles p
        -- the helper is always the one who sent the accepted tilbud (oppdrag and «Tilbyr hjelp» alike)
        join proposals pr on pr.from_profile_id = p.id and pr.status::text = 'ACCEPTED'
        join lateral (
          select max(cc.confirmed_at) as done_at, count(*) as k
            from completion_confirmations cc
           where cc.agreement_proposal_id = pr.id
        ) c on c.k >= 2
       where p.highlight_opt_in
         and p.municipality = p_municipality
         and p.deleted_at is null
         and p.suspended_at is null
         and p.youth_age is null
         and c.done_at >= (date_trunc('month', now() at time zone 'Europe/Oslo') at time zone 'Europe/Oslo')
         and not exists (select 1 from blocks b
                          where (b.by_profile_id = auth.uid() and b.blocked_profile_id = p.id)
                             or (b.by_profile_id = p.id and b.blocked_profile_id = auth.uid()))
       group by p.id
       order by n desc, last_at desc
       limit 3
    ) x;
$$;


--
-- Name: neighbourhood_info(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.neighbourhood_info(p_municipality text, p_place text) RETURNS TABLE(id uuid, name text, place text, municipality text, created_at timestamp with time zone, member_count integer, is_member boolean, member_ids uuid[])
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select
    n.id,
    n.name,
    n.place,
    n.municipality,
    n.created_at,
    (select count(*)::int from neighbourhood_members m where m.neighbourhood_id = n.id),
    exists (
      select 1 from neighbourhood_members m
      where m.neighbourhood_id = n.id and m.profile_id = auth.uid()
    ),
    coalesce((
      select array_agg(s.profile_id) from (
        select m.profile_id from neighbourhood_members m
        where m.neighbourhood_id = n.id
        order by m.joined_at desc
        limit 5
      ) s
    ), '{}')
  from neighbourhoods n
  where n.municipality = p_municipality and n.place = p_place;
$$;


--
-- Name: next_agreement_visit(uuid, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.next_agreement_visit(p_proposal uuid, p_from timestamp with time zone DEFAULT now()) RETURNS timestamp with time zone
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case
    when s.repeat_every_days is null or s.repeat_ended_at is not null or s.scheduled_at is null or s.cancelled_at is not null then null
    else (
      select v from (
        select s.scheduled_at + make_interval(days => s.repeat_every_days * greatest(0,
                 ceil(extract(epoch from (p_from - s.scheduled_at)) / (s.repeat_every_days * 86400.0))::int)) as v
      ) x
      where s.repeat_until is null or (v at time zone 'Europe/Oslo')::date <= s.repeat_until
    )
  end
  from agreement_snapshots s where s.proposal_id = p_proposal;
$$;


--
-- Name: no_show_recount(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.no_show_recount() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform refresh_no_show_count(new.reported_id);
  return new;
end $$;


--
-- Name: no_show_report(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.no_show_report(p_id uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'id', n.id, 'proposalId', n.agreement_proposal_id, 'reason', n.reason, 'status', n.status,
    'weight', n.weight, 'countsAt', n.counts_at, 'createdAt', n.created_at,
    'explanation', n.explanation, 'explainedAt', n.explained_at,
    'reporterName', first_name(n.reporter_id), 'reportedName', first_name(n.reported_id),
    'iAmReported', n.reported_id = auth.uid(), 'listingTitle', l.title)
    from no_show_reports n
    join proposals p on p.id = n.agreement_proposal_id
    join listings l on l.id = p.listing_id
   where n.id = p_id and auth.uid() in (n.reporter_id, n.reported_id)
$$;


--
-- Name: no_show_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.no_show_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    agreement_proposal_id uuid NOT NULL,
    reporter_id uuid NOT NULL,
    reported_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reason text DEFAULT 'NO_SHOW'::text NOT NULL,
    weight numeric(3,1) DEFAULT 1 NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    counts_at timestamp with time zone DEFAULT (now() + '48:00:00'::interval) NOT NULL,
    explanation text,
    explained_at timestamp with time zone,
    decided_at timestamp with time zone,
    CONSTRAINT no_show_reports_reason_check CHECK ((reason = ANY (ARRAY['NO_SHOW'::text, 'NO_REPLY'::text, 'LATE'::text, 'HELPER_CANCELLED'::text]))),
    CONSTRAINT no_show_reports_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'DISPUTED'::text, 'COUNTED'::text, 'DISMISSED'::text]))),
    CONSTRAINT no_show_reports_weight_check CHECK ((weight = ANY (ARRAY[0.5, (1)::numeric])))
);


--
-- Name: no_show_weight(public.no_show_reports); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.no_show_weight(n public.no_show_reports) RETURNS numeric
    LANGUAGE sql STABLE
    AS $$
  select case
    when n.status = 'DISMISSED' then 0
    when n.status = 'COUNTED'   then n.weight
    when n.status = 'DISPUTED'  then least(n.weight, 0.5)
    when n.counts_at <= now()   then n.weight      -- no explanation in time
    else 0 end
$$;


--
-- Name: normalize_chat_attachment(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.normalize_chat_attachment() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.attachment_path := chat_attachment_path(new.attachment_path);
  return new;
end $$;


--
-- Name: notice_comment_added(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_comment_added() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n noticeboard_posts; v_name text; v_recent int;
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
  if n.author_id <> new.author_id then
    insert into notifications (profile_id, kind, title, body, route)
      values (n.author_id, 'NOTICE_REPLY'::text::notification_kind,
              coalesce(v_name, 'En nabo') || ' svarte på oppslaget ditt',
              '«' || n.title || '»: ' || left(new.body, 100), '/oppslagstavle?oppslag=' || n.id || '&svar=1');
  end if;
  -- everyone else who has answered under the same oppslag hears about the new answer too (0097),
  -- once per oppslag until they have opened it: no new notice while an unread one is waiting
  insert into notifications (profile_id, kind, title, body, route)
  select distinct c.author_id, 'NOTICE_REPLY'::text::notification_kind,
         coalesce(v_name, 'En nabo') || ' svarte også på «' || left(n.title, 60) || '»',
         left(new.body, 120), '/oppslagstavle?oppslag=' || n.id || '&svar=1'
    from notice_comments c
    join profiles p on p.id = c.author_id and p.deleted_at is null and p.suspended_at is null
   where c.notice_id = n.id
     and c.author_id <> new.author_id
     and c.author_id <> n.author_id
     and not exists (select 1 from blocks b
                      where (b.by_profile_id = c.author_id and b.blocked_profile_id = new.author_id)
                         or (b.by_profile_id = new.author_id and b.blocked_profile_id = c.author_id))
     and not exists (select 1 from notifications x
                      where x.profile_id = c.author_id and x.route = '/oppslagstavle?oppslag=' || n.id || '&svar=1'
                        and not x.read and x.created_at > now() - interval '7 days');
  return new;
end $$;


--
-- Name: notice_comment_likes_for(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_comment_likes_for(p_notice uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_object_agg(c.id, json_build_object(
           'count', (select count(*) from notice_comment_likes l where l.comment_id = c.id),
           'mine', exists (select 1 from notice_comment_likes l where l.comment_id = c.id and l.profile_id = auth.uid()))), '{}'::json)
    from notice_comments c where c.notice_id = p_notice;
$$;


--
-- Name: notice_comment_thread_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_comment_thread_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_parent notice_comments;
begin
  if new.parent_id is null then return new; end if;
  select * into v_parent from notice_comments where id = new.parent_id;
  if not found or v_parent.notice_id <> new.notice_id then raise exception 'Fant ikke svaret du svarer på.'; end if;
  if v_parent.parent_id is not null then new.parent_id := v_parent.parent_id; end if;
  return new;
end $$;


--
-- Name: notice_images_sync(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_images_sync() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if tg_op = 'UPDATE' and new.image_paths is not distinct from old.image_paths
     and new.image_path is distinct from old.image_path then
    new.image_paths := case when new.image_path is null then '{}' else array[new.image_path] end;
  elsif tg_op = 'INSERT' and new.image_paths = '{}' and new.image_path is not null then
    new.image_paths := array[new.image_path];
  end if;
  new.image_path := new.image_paths[1];
  return new;
end $$;


--
-- Name: notice_metoo_state(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_metoo_state(p_notice uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object('count', (select count(*) from notice_metoo where notice_id = p_notice),
                           'mine', exists (select 1 from notice_metoo where notice_id = p_notice and profile_id = auth.uid()));
$$;


--
-- Name: notice_nabolag_sync(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_nabolag_sync() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n neighbourhoods;
begin
  if new.neighbourhood_id is null then return new; end if;
  select * into n from neighbourhoods where id = new.neighbourhood_id;
  if not found or not n.active then raise exception 'Fant ikke nabolaget.'; end if;
  new.municipality := n.municipality;
  new.place := n.place;
  return new;
end $$;


--
-- Name: notice_poll(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_poll(p_notice uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'counts', (select coalesce(json_agg(c order by i), '[]'::json) from (
        select i, (select count(*) from notice_votes v where v.notice_id = n.id and v.option_index = i - 1) as c
          from generate_series(1, array_length(n.poll_options, 1)) i) x),
    'mine', (select option_index from notice_votes where notice_id = n.id and profile_id = auth.uid()),
    'total', (select count(*) from notice_votes where notice_id = n.id))
  from noticeboard_posts n
  where n.id = p_notice and n.poll_options is not null
    and (n.neighbourhood_id is null or is_nabolag_member(n.neighbourhood_id));
$$;


--
-- Name: notice_queue(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_queue(p_notice uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'waiting', (select count(*) from notice_reservations where notice_id = p_notice and status in ('QUEUED','OFFERED')),
    'mine', coalesce((select r.status from notice_reservations r where r.notice_id = p_notice and r.profile_id = auth.uid()), ''),
    'position', coalesce((select count(*) from notice_reservations r where r.notice_id = p_notice and r.status in ('QUEUED','OFFERED')
        and r.created_at <= (select created_at from notice_reservations where notice_id = p_notice and profile_id = auth.uid() and status in ('QUEUED','OFFERED'))), 0)
  )
  where exists (select 1 from noticeboard_posts n where n.id = p_notice);
$$;


--
-- Name: notice_to_lend_item(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_to_lend_item() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_title text;
begin
  if lend_syncing() then return coalesce(new, old); end if;
  perform set_config('minnabo.lend_sync', 'on', true);
  if tg_op = 'DELETE' then
    delete from lend_items where notice_id = old.id;
  elsif new.kind::text = 'TOOL_LEND' and (tg_op = 'INSERT' or not exists (select 1 from lend_items where notice_id = new.id)) then
    -- a new «Lån ut» oppslag, or one changed to «Lån ut»: it becomes a thing on Utlån
    v_title := left(btrim(new.title), 60);
    insert into lend_items (owner_id, title, category, note, image_path, neighbourhood_id, active, notice_id)
      values (new.author_id, case when char_length(v_title) < 2 then 'Utlån' else v_title end, 'VERKTOY',
              nullif(left(btrim(new.body), 300), ''), new.image_paths[1], new.neighbourhood_id,
              new.done_at is null and new.hidden_at is null, new.id);
  elsif tg_op = 'UPDATE' and new.kind::text <> 'TOOL_LEND' then
    -- no longer «Lån ut»: the thing leaves Utlån, its loans stay in the history
    update lend_items set active = false, notice_id = null where notice_id = new.id;
  elsif tg_op = 'UPDATE' then
    v_title := left(btrim(new.title), 60);
    update lend_items i
       set title = case when char_length(v_title) < 2 then i.title else v_title end,
           note = nullif(left(btrim(new.body), 300), ''),
           image_path = case when new.image_paths is distinct from old.image_paths then new.image_paths[1] else i.image_path end,
           active = new.done_at is null and new.hidden_at is null
     where i.notice_id = new.id;
  end if;
  perform set_config('minnabo.lend_sync', '', true);
  return coalesce(new, old);
end $$;


--
-- Name: notice_topic_alerts(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_topic_alerts() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_words text[];
begin
  if new.topic = 'PET' then
    insert into notifications (profile_id, kind, title, body, route)
      select distinct p.id, 'NABOLAG_POST'::text::notification_kind, 'Savnet dyr: ' || new.title,
             'Har du sett det? Trykk «Sett den?» hvis du har.', '/oppslagstavle?oppslag=' || new.id
        from profiles p
       where p.id <> new.author_id and p.deleted_at is null
         and ((new.neighbourhood_id is not null and exists (select 1 from neighbourhood_members m
                                                            where m.neighbourhood_id = new.neighbourhood_id and m.profile_id = p.id))
           or (new.neighbourhood_id is null and p.municipality = new.municipality));
  elsif new.topic = 'WANT_BORROW' then
    v_words := array(select w from regexp_split_to_table(lower(new.title), '[^a-zæøå0-9]+') w where char_length(w) >= 4);
    if array_length(v_words, 1) > 0 then
      insert into notifications (profile_id, kind, title, body, route)
        select distinct i.owner_id, 'NABOLAG_POST'::text::notification_kind, first_name(new.author_id) || ' ønsker å låne noe du har',
               '«' || new.title || '». Svar på oppslaget hvis du kan låne bort.', '/oppslagstavle?oppslag=' || new.id
          from lend_items i
         where i.owner_id <> new.author_id and i.municipality = new.municipality
           and exists (select 1 from unnest(v_words) w where lower(i.title) like '%' || w || '%');
    end if;
  end if;
  return new;
end $$;


--
-- Name: notice_topic_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_topic_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.topic is not null then
    new.kind := 'GENERAL';
    if new.topic = 'RIDE' and is_youth(new.author_id) then
      raise exception 'Samkjøring er ikke tilgjengelig for ungdomskontoer.' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' then
      new.expires_at := case new.topic when 'FOOD' then now() + interval '24 hours'
                                       when 'OUTAGE' then now() + interval '6 hours' else null end;
    end if;
  end if;
  -- these are set through their own functions (or Admin), never by the author directly
  if tg_op = 'INSERT' then
    if not is_admin() then new.pinned_at := null; new.partner_id := null; end if;
  else
    if not is_admin() and not coalesce(current_setting('minnabo.host_pin', true), '') = 'on' then
      new.pinned_at := old.pinned_at;
    end if;
    if not is_admin() then new.partner_id := old.partner_id; end if;
    if new.organisation_id is distinct from old.organisation_id and not is_admin() then new.organisation_id := old.organisation_id; end if;
  end if;
  if tg_op = 'INSERT' and new.organisation_id is not null and not is_admin()
     and not exists (select 1 from organisation_admins a where a.organisation_id = new.organisation_id and a.profile_id = new.author_id) then
    raise exception 'Du kan ikke legge ut for denne foreningen.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: notice_touch_edit(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notice_touch_edit() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.title is distinct from old.title or new.body is distinct from old.body or new.kind is distinct from old.kind then
    new.edited_at := now();
  end if;
  return new;
end $$;


--
-- Name: noticeboard_reply_counts(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.noticeboard_reply_counts() RETURNS TABLE(notice_id uuid, replies integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select c.notice_id, count(*)::int
    from notice_comments c
    join noticeboard_posts n on n.id = c.notice_id and n.hidden_at is null
   group by c.notice_id;
$$;


--
-- Name: notices_rate_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notices_rate_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_day int;
begin
  if auth.uid() is null or is_admin() or lend_syncing() then return new; end if;
  select count(*) into v_day from noticeboard_posts
   where author_id = new.author_id and created_at > now() - interval '24 hours';
  if v_day >= 5 then raise exception 'Du har lagt ut mange oppslag i dag. Prøv igjen i morgen.'; end if;
  return new;
end $$;


--
-- Name: notify(uuid, public.notification_kind, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify(p_profile uuid, p_kind public.notification_kind, p_title text, p_body text, p_route text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into notifications (profile_id, kind, title, body, route)
  values (p_profile, p_kind, p_title, p_body, p_route);
end $$;


--
-- Name: notify_event_message(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_event_message() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n noticeboard_posts; v_route text;
begin
  select * into n from noticeboard_posts where id = new.notice_id;
  v_route := '/arrangement/' || new.notice_id;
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


--
-- Name: notify_kommune_new_oppdrag(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_kommune_new_oppdrag() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_route text := '/oppdrag/' || new.id; v_offer boolean := new.type::text = 'SERVICE_OFFER'; v_owner text;
begin
  -- the head start: only the helpers the owner follows hear about it now
  if new.first_to_followed_until is not null and new.first_to_followed_until > now()
     and tg_op = 'INSERT' and new.status::text in ('PUBLISHED', 'RECEIVING_OFFERS')
     and not coalesce(new.pending_review, false) and not coalesce(new.admin_hidden, false) then
    v_owner := first_name(new.owner_id);
    insert into notifications (profile_id, kind, title, body, route)
    select f.followed_id, 'NEW_MATCH'::text::notification_kind,
           coalesce(v_owner, 'En nabo') || ' spør deg først',
           '«' || new.title || '» · De andre får se oppdraget om to timer.',
           v_route
      from follows f
      join profiles p on p.id = f.followed_id
     where f.follower_id = new.owner_id and p.deleted_at is null and p.suspended_at is null;
    return new;
  end if;

  if not listing_publicly_visible(new) then return new; end if;
  -- only the moment it becomes visible, never on an edit of an oppdrag that already was.
  -- When the head start ends, `old` already looks visible by the clock, so that counts on its own.
  if tg_op = 'UPDATE' and listing_publicly_visible(old)
     and not (old.first_to_followed_until is not null and new.first_to_followed_until is null) then
    return new;
  end if;

  insert into notifications (profile_id, kind, title, body, route)
  select p.id, 'NEW_MATCH'::text::notification_kind,
         case when v_offer then 'En nabo tilbyr hjelp i ' else 'Nytt oppdrag i ' end || new.municipality,
         '«' || new.title || '» · ' || new.place,
         v_route
    from profiles p
   where p.municipality = any(kommune_group(new.municipality))
     and p.id <> new.owner_id
     and p.deleted_at is null
     and p.suspended_at is null
     and not coalesce(p.paused, false)
     and (not is_youth(p.id) or (not v_offer and youth_offer_category(new.category_slug)))
     -- oppdrag follow what the person wants to help with; «Tilgjengelig for småjobber» off = none.
     -- A «Tilbyr hjelp» is for people who need help, so it doesn't depend on their skills.
     and (v_offer or (coalesce(p.available_for_jobs, true)
                      and (coalesce(cardinality(p.category_slugs), 0) = 0 or new.category_slug = any(p.category_slugs))))
     and not exists (select 1 from blocks b
                      where (b.by_profile_id = p.id and b.blocked_profile_id = new.owner_id)
                         or (b.by_profile_id = new.owner_id and b.blocked_profile_id = p.id))
     and not exists (select 1 from notifications n
                      where n.profile_id = p.id and n.kind::text = 'NEW_MATCH' and n.route = v_route)
     -- «Én oppsummering om dagen» (0110): these get the daily count instead
     and not coalesce((select (s.notification_prefs->>'matchDaily')::boolean from profile_settings s where s.profile_id = p.id), false);
  return new;
end $$;


--
-- Name: notify_kommune_post(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_kommune_post() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.neighbourhood_id is not null or new.hidden_at is not null then return new; end if;
  insert into notifications (profile_id, kind, title, body, route)
  select p.id, 'NABOLAG_POST'::text::notification_kind,
         'Nytt oppslag i ' || new.municipality, '«' || new.title || '»', '/oppslagstavle?oppslag=' || new.id
    from profiles p
   where p.municipality = new.municipality
     and p.id <> new.author_id
     and p.deleted_at is null and p.suspended_at is null
     and not exists (select 1 from blocks b
                      where (b.by_profile_id = p.id and b.blocked_profile_id = new.author_id)
                         or (b.by_profile_id = new.author_id and b.blocked_profile_id = p.id))
     and (select count(*) from notifications x
           where x.profile_id = p.id and x.kind = 'NABOLAG_POST'::text::notification_kind
             and x.created_at > now() - interval '24 hours') < 3;
  return new;
end $$;


--
-- Name: notify_lend_cancelled(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_lend_cancelled() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare i lend_items;
begin
  if new.status <> 'CANCELLED' or old.status = 'CANCELLED' then return null; end if;
  select * into i from lend_items where id = new.item_id;
  insert into notifications (profile_id, kind, title, body, route)
    values (i.owner_id, 'NOTICE_REPLY'::text::notification_kind,
            coalesce(first_name(new.borrower_id), 'Naboen') || case when old.status = 'ACCEPTED' then ' avlyste lånet' else ' trakk forespørselen' end,
            '«' || i.title || '» · ' || to_char(new.from_date, 'DD.MM') || '–' || to_char(new.to_date, 'DD.MM'),
            '/utlan?fane=foresporsler');
  return null;
end $$;


--
-- Name: notify_matching_helpers(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_matching_helpers(p_listing_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare l listings; v_helper uuid; v_n int := 0;
begin
  select * into l from listings where id = p_listing_id;
  if not found or l.owner_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if l.type <> 'TASK_REQUEST' or l.status not in ('PUBLISHED','RECEIVING_OFFERS') then return 0; end if;

  for v_helper in
    select p.id from profiles p
     where p.id <> l.owner_id
       and p.deleted_at is null
       and p.suspended_at is null
       and p.available_for_jobs
       and not p.paused
       and p.municipality = l.municipality
       and l.category_slug = any(p.category_slugs)
       and (l.offer_audience <> 'VERIFIED'
            or exists (select 1 from verifications v where v.profile_id = p.id and v.verified))
       and not exists (select 1 from blocks b
                        where (b.by_profile_id = p.id and b.blocked_profile_id = l.owner_id)
                           or (b.by_profile_id = l.owner_id and b.blocked_profile_id = p.id))
       -- one match notification per helper and oppdrag
       and not exists (select 1 from notifications n
                        where n.profile_id = p.id and n.kind::text = 'NEW_MATCH'
                          and n.route = '/oppdrag/' || l.id)
     limit 200
  loop
    insert into notifications (profile_id, kind, title, body, route)
      values (v_helper, 'NEW_MATCH'::text::notification_kind, 'Nytt oppdrag som passer deg',
              '«' || l.title || '» i ' || l.place, '/oppdrag/' || l.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;


--
-- Name: notify_moderation(uuid, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_moderation(p_profile uuid, p_title text, p_body text, p_route text DEFAULT NULL::text) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  insert into notifications (profile_id, kind, title, body, route)
  select p_profile, 'MODERATION', p_title, p_body, p_route where p_profile is not null;
$$;


--
-- Name: notify_nabolag_post(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_nabolag_post() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.neighbourhood_id is null or new.hidden_at is not null then return new; end if;
  insert into notifications (profile_id, kind, title, body, route)
  select m.profile_id, 'NABOLAG_POST'::text::notification_kind,
         'Nytt oppslag i ' || new.place, '«' || new.title || '»', '/oppslagstavle?oppslag=' || new.id
    from neighbourhood_members m
    join profiles p on p.id = m.profile_id and p.deleted_at is null and p.suspended_at is null
   where m.neighbourhood_id = new.neighbourhood_id
     and m.profile_id <> new.author_id
     and not exists (select 1 from blocks b
                      where (b.by_profile_id = m.profile_id and b.blocked_profile_id = new.author_id)
                         or (b.by_profile_id = new.author_id and b.blocked_profile_id = m.profile_id));
  return new;
end $$;


--
-- Name: notify_saved_searches(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_saved_searches() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare s record; v_owner_verified boolean;
begin
  if new.status::text not in ('PUBLISHED','RECEIVING_OFFERS') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status::text in ('PUBLISHED','RECEIVING_OFFERS') then
    return new; -- only when it becomes visible, not on every edit
  end if;

  select exists (select 1 from verifications v where v.profile_id = new.owner_id and v.verified)
    into v_owner_verified;

  for s in
    select distinct on (ss.profile_id) ss.profile_id, ss.name, ss.filter
      from saved_searches ss
      join profiles p on p.id = ss.profile_id and p.deleted_at is null and p.suspended_at is null
     where ss.alert
       and ss.profile_id <> new.owner_id
       and (case
              when jsonb_typeof(ss.filter->'categorySlugs') = 'array'
                   and jsonb_array_length(ss.filter->'categorySlugs') > 0
                then ss.filter->'categorySlugs' ? new.category_slug
              else coalesce(ss.filter->>'categorySlug', 'alle') in ('alle', '')
                   or ss.filter->>'categorySlug' = new.category_slug
            end)
       and (coalesce(jsonb_array_length(case when jsonb_typeof(ss.filter->'municipalities') = 'array'
                                             then ss.filter->'municipalities' else '[]'::jsonb end), 0) = 0
            or ss.filter->'municipalities' ? new.municipality)
       -- a search can be for «Alle», «Trenger hjelp» or «Tilbyr hjelp»; old ones are always for oppdrag
       and coalesce(nullif(ss.filter->>'type', ''), new.type::text) = new.type::text
       and (coalesce(trim(ss.filter->>'query'), '') = ''
            or new.title ilike '%' || trim(ss.filter->>'query') || '%'
            or new.place ilike '%' || trim(ss.filter->>'query') || '%')
       and (coalesce((ss.filter->>'verifiedOnly')::boolean, false) = false or v_owner_verified)
       and not exists (select 1 from blocks b
                        where (b.by_profile_id = ss.profile_id and b.blocked_profile_id = new.owner_id)
                           or (b.by_profile_id = new.owner_id and b.blocked_profile_id = ss.profile_id))
       and not exists (select 1 from notifications n
                        where n.profile_id = ss.profile_id and n.kind::text = 'NEW_MATCH'
                          and n.route = '/oppdrag/' || new.id)
     order by ss.profile_id, ss.created_at desc
     limit 500
  loop
    insert into notifications (profile_id, kind, title, body, route)
      values (s.profile_id, 'NEW_MATCH'::text::notification_kind,
              'Nytt treff i «' || coalesce(nullif(trim(s.filter->>'query'), ''), s.name) || '»',
              '«' || new.title || '» i ' || new.place, '/oppdrag/' || new.id);
  end loop;
  return new;
exception when others then
  -- an alert must never stop an oppdrag from being published
  return new;
end $$;


--
-- Name: offer_next_reservation(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.offer_next_reservation(p_notice uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n noticeboard_posts; v_next uuid;
begin
  select * into n from noticeboard_posts where id = p_notice;
  if exists (select 1 from notice_reservations where notice_id = p_notice and status in ('OFFERED','TAKEN')) then return null; end if;
  select profile_id into v_next from notice_reservations where notice_id = p_notice and status = 'QUEUED' order by created_at limit 1;
  if v_next is null then return null; end if;
  update notice_reservations set status = 'OFFERED', offered_at = now() where notice_id = p_notice and profile_id = v_next;
  insert into notifications (profile_id, kind, title, body, route) values
    (v_next, 'NOTICE_REPLY'::text::notification_kind, 'Det er din tur', '«' || n.title || '» er din hvis du vil ha den. Avtal henting i oppslaget.', '/oppslagstavle?oppslag=' || p_notice),
    (n.author_id, 'NOTICE_REPLY'::text::notification_kind, coalesce(first_name(v_next), 'En nabo') || ' står først i køen', '«' || n.title || '»', '/oppslagstavle?oppslag=' || p_notice);
  return v_next;
end $$;


--
-- Name: only_vipps_signups(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.only_vipps_signups() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if current_user::text = 'supabase_auth_admin'
     and coalesce(new.email, '') not like '%@vipps.minnabo.invalid' then
    raise exception 'MinNabo-kontoer opprettes bare med Vipps.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: oslo_hhmm(timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.oslo_hhmm(p_at timestamp with time zone) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$ select to_char(p_at at time zone 'Europe/Oslo', 'HH24:MI') $$;


--
-- Name: owns_listing(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.owns_listing(l uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from listings where id = l and owner_id = auth.uid());
$$;


--
-- Name: participants_hide_reads(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.participants_hide_reads() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if not new.share_reads and new.last_read_at is distinct from old.last_read_at then
    new.last_read_at := old.last_read_at;
  end if;
  return new;
end $$;


--
-- Name: participants_share_reads_default(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.participants_share_reads_default() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  new.share_reads := coalesce((select read_receipts from profile_settings where profile_id = new.profile_id), true);
  return new;
end $$;


--
-- Name: partner_accounts_before(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_accounts_before() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_holding boolean := new.package = 'hoved' and (new.status in ('pending_approval','active','paused')
                       or (new.status = 'pending_payment' and new.hold_expires_at > now()));
  v_was     boolean := tg_op = 'UPDATE' and old.package = 'hoved' and (old.status in ('pending_approval','active','paused')
                       or (old.status = 'pending_payment' and old.hold_expires_at > now()));
begin
  -- only check when the row starts holding a slot, so lowering the max never blocks existing partners
  if v_holding and not v_was then
    perform pg_advisory_xact_lock(hashtext('minnabo.hovedpartner_slots'));
    if hovedpartner_taken(new.partner_id) >= setting_int('partners.max_hovedpartnere', 4) then
      raise exception 'HOVEDPARTNER_FULL' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;


--
-- Name: partner_accounts_sync(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_accounts_sync() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update partners set
    local_hero    = (new.package = 'helt'),
    active        = (new.status = 'active'),
    partner_since = case when new.status = 'active' then coalesce(partner_since, (now() at time zone 'Europe/Oslo')::date)
                         else partner_since end,
    updated_at    = now()
   where id = new.partner_id;
  if new.package = 'hoved' then
    update partner_placements set active = true where partner_id = new.partner_id and surface = 'fellesskap';
    if not found then
      insert into partner_placements (partner_id, surface, headline, active)
        values (new.partner_id, 'fellesskap', 'Hovedpartner', true);
    end if;
  else
    update partner_placements set active = false where partner_id = new.partner_id and surface = 'fellesskap';
  end if;
  return new;
end $$;


--
-- Name: partner_helper_code(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_helper_code(p_partner uuid) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is null or not exists (
    select 1 from proposals p where p.from_profile_id = auth.uid() and p.status::text = 'ACCEPTED'
       and (select count(*) from completion_confirmations c where c.agreement_proposal_id = p.id) >= 2) then
    return null;
  end if;
  return (select c.code from partner_helper_codes c join partners pa on pa.id = c.partner_id
           where c.partner_id = p_partner and pa.helper_offer is not null
             and (pa.helper_offer_until is null or pa.helper_offer_until >= current_date));
end $$;


--
-- Name: partner_is_visible(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_is_visible(p_partner_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((
    select p.active and (
             a.partner_id is null
             or (a.status = 'active' and not a.admin_hidden and (
                   a.billing_mode = 'free'
                   or a.admin_force_visible
                   or a.payment_state in ('paid','upcoming')
                   or (a.payment_state in ('failed','overdue')
                       and a.payment_due_since > now() - make_interval(days => setting_int('billing.grace_days', 7))))))
      from partners p left join partner_accounts a on a.partner_id = p.id
     where p.id = p_partner_id), false)
$$;


--
-- Name: partner_news_to_followers(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_news_to_followers() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_partner uuid; v_title text; v_body text; v_route text;
begin
  if tg_table_name = 'partners' then
    if new.offer is null or new.offer is not distinct from old.offer then return new; end if;
    v_partner := new.id; v_title := new.name || ' har et nytt nabotilbud'; v_body := left(new.offer, 120); v_route := '/partner/' || new.id;
  else
    if new.partner_id is null or (tg_op = 'UPDATE' and old.partner_id is not distinct from new.partner_id) then return new; end if;
    v_partner := new.partner_id; v_title := (select name from partners where id = new.partner_id) || ' inviterer til ' || new.title;
    v_body := 'Et arrangement fra en partner du følger.'; v_route := '/oppslagstavle?oppslag=' || new.id;
  end if;
  insert into notifications (profile_id, kind, title, body, route)
    select f.profile_id, 'NABOLAG_POST'::text::notification_kind, v_title, v_body, v_route from partner_follows f where f.partner_id = v_partner;
  return new;
end $$;


--
-- Name: partner_question_answered(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_question_answered() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.answered_at is not null and old.answered_at is null and new.profile_id is not null then
    insert into notifications (profile_id, kind, title, body, route)
      values (new.profile_id, 'NABOLAG_POST'::text::notification_kind,
              (select name from partners where id = new.partner_id) || ' har svart på spørsmålet ditt',
              left(new.answer, 120), '/partner/' || new.partner_id);
  end if;
  return new;
end $$;


--
-- Name: partner_question_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_question_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if (select count(*) from partner_questions where profile_id = new.profile_id and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Du kan stille 3 spørsmål i døgnet. Prøv igjen i morgen.';
  end if;
  return new;
end $$;


--
-- Name: partner_thanks_summary(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.partner_thanks_summary() RETURNS TABLE(partner_id uuid, thanks integer, mine boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select t.partner_id,
         count(*)::integer,
         bool_or(t.profile_id = auth.uid())
    from partner_thanks t
   where auth.uid() is not null and partner_is_visible(t.partner_id)
   group by t.partner_id;
$$;


--
-- Name: pending_reviews_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pending_reviews_of(p_profile uuid) RETURNS TABLE(proposal_id uuid, listing_id uuid, listing_title text, other_id uuid, other_name text, completed_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.id, p.listing_id, l.title,
         o.id, o.display_name,
         (select max(c.confirmed_at) from completion_confirmations c where c.agreement_proposal_id = p.id)
    from proposals p
    join listings l on l.id = p.listing_id
    join profiles o on o.id = case when p.from_profile_id = p_profile then p.to_profile_id else p.from_profile_id end
   where p_profile in (p.from_profile_id, p.to_profile_id)
     and p.status::text <> 'CANCELLED'
     and not is_youth(p_profile)
     and o.deleted_at is null
     and (select count(*) from completion_confirmations c where c.agreement_proposal_id = p.id) >= 2
     and (select max(c.confirmed_at) from completion_confirmations c where c.agreement_proposal_id = p.id) >= reviews_required_from()
     and not exists (select 1 from reviews r where r.agreement_proposal_id = p.id and r.from_profile_id = p_profile)
   order by 6;
$$;


--
-- Name: pin_notice(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pin_notice(p_notice uuid, p_pin boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n noticeboard_posts;
begin
  select * into n from noticeboard_posts where id = p_notice;
  if not found or n.neighbourhood_id is null then raise exception 'Bare oppslag i et nabolag kan festes.'; end if;
  if not (is_nabolag_host(n.neighbourhood_id) or is_admin()) then raise exception 'Bare verter kan feste oppslag.' using errcode = '42501'; end if;
  if p_pin and (select count(*) from noticeboard_posts where neighbourhood_id = n.neighbourhood_id and pinned_at is not null and id <> p_notice) >= 3 then
    raise exception 'Det kan bare være 3 festede oppslag. Løsne et først.';
  end if;
  perform set_config('minnabo.host_pin', 'on', true);
  update noticeboard_posts set pinned_at = case when p_pin then now() else null end where id = p_notice;
  perform set_config('minnabo.host_pin', 'off', true);
end $$;


--
-- Name: popular_search_terms(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.popular_search_terms(p_municipality text) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(term order by total desc), '[]'::json) from (
    select term, sum(n) as total from search_terms
     where municipality = coalesce(p_municipality, '') and searched_on > (now() at time zone 'Europe/Oslo')::date - 30
     group by term having sum(n) >= 3 order by total desc limit 12) x;
$$;


--
-- Name: event_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    notice_id uuid NOT NULL,
    author_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT event_messages_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 1000)))
);


--
-- Name: post_event_message(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.post_event_message(p_notice uuid, p_body text) RETURNS public.event_messages
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); m event_messages;
begin
  if not can_use_event_chat(p_notice) then raise exception 'Chatten er stengt.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 then raise exception 'Skriv en melding.'; end if;
  if (select count(*) from event_messages where author_id = v_me and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Du sender veldig fort. Vent litt.';
  end if;
  insert into event_messages (notice_id, author_id, body) values (p_notice, v_me, left(btrim(p_body), 1000)) returning * into m;
  return m;
end $$;


--
-- Name: price_guidance(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.price_guidance(p_category_slug text) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with x as (
    select pr.price_amount_minor / 100.0 as kr
      from proposals pr join listings l on l.id = pr.listing_id
     where l.category_slug = p_category_slug
       and pr.price_amount_minor > 0
       and pr.status::text <> 'WITHDRAWN'
       and pr.created_at > now() - interval '18 months'
  )
  select case when count(*) >= 5 then json_build_object(
           'low',  (round(percentile_cont(0.25) within group (order by kr) / 50) * 50)::int,
           'high', (round(percentile_cont(0.75) within group (order by kr) / 50) * 50)::int,
           'sampleSize', count(*))
         end
    from x;
$$;


--
-- Name: privacy_cleanup(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.privacy_cleanup() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v int := 0; k int;
begin
  -- the same rule conversation_addresses() (0109) shows them by, plus one day
  delete from shared_addresses a
   where a.created_at < now() - interval '12 months'
      or a.revoked_at < now() - interval '1 day'
      or (a.created_at < now() - interval '1 day' and conversation_agreement(a.conversation_id) is null)
      or exists (select 1 from completion_confirmations c
                  where c.agreement_proposal_id = conversation_agreement(a.conversation_id)
                  group by c.agreement_proposal_id having count(*) >= 2 and max(c.confirmed_at) < now() - interval '2 days');
  get diagnostics k = row_count; v := v + k;

  delete from search_terms where searched_on < (now() at time zone 'Europe/Oslo')::date - 90;
  get diagnostics k = row_count; v := v + k;

  perform queue_file_purge('listing-images', a.path) from area_photos a where a.created_at < now() - interval '12 months';
  delete from area_photos where created_at < now() - interval '12 months';
  get diagnostics k = row_count; v := v + k;
  return v;
end $$;


--
-- Name: profile_category_jobs(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_category_jobs(p_profile uuid) RETURNS TABLE(category_slug text, jobs integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select l.category_slug::text, count(*)::int
    from proposals p
    join listings l on l.id = p.listing_id
   where p.from_profile_id = p_profile and p.status::text = 'ACCEPTED'
     and (select count(*) from completion_confirmations c where c.agreement_proposal_id = p.id) >= 2
   group by l.category_slug
   order by 2 desc;
$$;


--
-- Name: profile_deleted_1_3_data(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_deleted_1_3_data() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.deleted_at is null or old.deleted_at is not null then return new; end if;

  perform queue_file_purge('listing-images', a.path) from area_photos a where a.profile_id = new.id;
  delete from area_photos where profile_id = new.id;
  perform queue_file_purge('listing-images', p.path) from event_photos p where p.profile_id = new.id;
  delete from event_photos where profile_id = new.id;

  delete from area_photo_likes where profile_id = new.id;
  delete from notice_metoo where profile_id = new.id;
  delete from notice_comment_likes where profile_id = new.id;
  delete from listing_joiners where profile_id = new.id;
  delete from event_item_takers where profile_id = new.id;
  delete from buddy_signups where profile_id = new.id;
  delete from project_supporters where profile_id = new.id;
  delete from neighbourhood_hosts where profile_id = new.id;
  delete from neighbour_waves where from_profile_id = new.id or to_profile_id = new.id;
  delete from organisation_admins where profile_id = new.id;
  delete from support_votes where profile_id = new.id;
  delete from partner_follows where profile_id = new.id;
  delete from partner_questions where profile_id = new.id;
  update business_tips set profile_id = null where profile_id = new.id;

  delete from shared_addresses where from_profile_id = new.id;
  delete from scheduled_messages where author_id = new.id;
  delete from away_replies where profile_id = new.id;
  delete from held_pushes where profile_id = new.id;
  update profile_settings set away_until = null, away_message = null where profile_id = new.id;
  return new;
end $$;


--
-- Name: profile_deleted_cleanup(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_deleted_cleanup() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from profile_private where profile_id = new.id;
    new.youth_age := null;
  end if;
  return new;
end $$;


--
-- Name: profile_deleted_new_data(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_deleted_new_data() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_path text;
begin
  if new.deleted_at is null or old.deleted_at is not null then return new; end if;
  delete from listing_questions where author_id = new.id;
  delete from notice_signups where profile_id = new.id;
  delete from notice_likes where profile_id = new.id;
  delete from lend_requests where borrower_id = new.id and status in ('PENDING','ACCEPTED') and to_date >= current_date;
  delete from thank_cards where from_profile_id = new.id or to_profile_id = new.id;
  select file_path into v_path from police_certificates where profile_id = new.id;
  if v_path is not null then perform queue_file_purge('police-certificates', v_path); end if;
  delete from police_certificates where profile_id = new.id;
  return new;
end $$;


--
-- Name: profile_deleted_scrub(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_deleted_scrub() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v text;
begin
  if new.deleted_at is null or old.deleted_at is not null then return new; end if;

  perform queue_file_purge('avatars', old.avatar_path);
  foreach v in array coalesce(old.portfolio, '{}') loop
    perform queue_file_purge('listing-images', v);
  end loop;
  perform queue_file_purge('listing-images', i.before_path), queue_file_purge('listing-images', i.after_path)
     from portfolio_items i where i.profile_id = new.id;
  perform queue_file_purge('listing-images', li.storage_path)
     from listing_images li join listings l on l.id = li.listing_id where l.owner_id = new.id;

  delete from portfolio_items where profile_id = new.id;
  delete from listing_images where listing_id in (select id from listings where owner_id = new.id);
  delete from notifications where profile_id = new.id;
  delete from notice_comments where author_id = new.id;
  delete from guardian_links where youth_id = new.id or guardian_id = new.id;
  delete from partner_thanks where profile_id = new.id;
  delete from reviews where to_profile_id = new.id;

  new.avatar_path := null;
  new.portfolio := '{}';
  new.municipality := null;
  new.category_slugs := '{}';
  new.languages := '{}';
  new.availability_text := null;
  new.has_car := false;
  new.available_for_jobs := false;
  return new;
end $$;


--
-- Name: profile_private_sync(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_private_sync() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform refresh_youth_age(new.profile_id);
  return new;
end $$;


--
-- Name: profile_reliability(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_reliability(p_profile_id uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with mine as (
    select a.proposal_id, a.cancelled_at, a.cancelled_by, a.scheduled_at,
           p.from_profile_id = p_profile_id as is_helper,
           (select count(*) from completion_confirmations c where c.agreement_proposal_id = a.proposal_id) >= 2 as done,
           coalesce((select sum(no_show_weight(n)) from no_show_reports n
                      where n.agreement_proposal_id = a.proposal_id and n.reported_id = p_profile_id), 0) as missed,
           (select w.first_started_at from job_workspaces w where w.proposal_id = a.proposal_id) as started_at
      from agreement_snapshots a
      join proposals p on p.id = a.proposal_id
     where (p.from_profile_id = p_profile_id or p.to_profile_id = p_profile_id)
       and a.agreed_at > now() - interval '12 months'
  ), s as (
    select count(*) filter (where done) as completed,
           count(*) filter (where done or missed > 0) as judged,
           coalesce(sum(least(missed, 1)), 0) as no_shows,
           count(*) filter (where is_helper and scheduled_at is not null and started_at is not null) as timed,
           count(*) filter (where is_helper and scheduled_at is not null and started_at is not null
                              and started_at <= scheduled_at + interval '15 minutes') as on_time,
           count(*) filter (where done or cancelled_by = p_profile_id) as ended,
           count(*) filter (where cancelled_by = p_profile_id) as called_off
      from mine
  )
  select json_build_object(
    'completed', completed,
    'showsUp',   case when judged >= 3 then round(100.0 * (judged - no_shows) / judged)::int end,
    'onTime',    case when timed  >= 3 then round(100.0 * on_time / timed)::int end,
    'completes', case when ended  >= 3 then round(100.0 * (ended - called_off) / ended)::int end)
    from s;
$$;


--
-- Name: profile_reply_minutes(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.profile_reply_minutes(p_profile_id uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with m as (
    select author_id, created_at,
           lag(author_id) over w as prev_author,
           lag(created_at) over w as prev_at
      from messages
     where kind <> 'SYSTEM'
       and created_at > now() - interval '180 days'
       and conversation_id in (select conversation_id from conversation_participants
                                where profile_id = p_profile_id)
    window w as (partition by conversation_id order by created_at)
  ), r as (
    select extract(epoch from (created_at - prev_at)) / 60 as mins
      from m
     where author_id = p_profile_id and prev_author is not null and prev_author <> p_profile_id
  )
  select case when count(*) >= 3
              then greatest(1, round(percentile_cont(0.5) within group (order by mins)))::int end
    from r;
$$;


--
-- Name: project_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.project_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' and (select count(*) from community_projects where author_id = new.author_id and created_at > now() - interval '7 days') >= 3 then
    raise exception 'Du kan starte 3 prosjekter i uka.';
  end if;
  if array_length(new.steps, 1) > 8 then raise exception 'Bruk høyst 8 steg.'; end if;
  new.steps_done := least(greatest(new.steps_done, 0), coalesce(array_length(new.steps, 1), 0));
  return new;
end $$;


--
-- Name: project_support_state(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.project_support_state(p_project uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'count', (select count(*) from project_supporters where project_id = p_project),
    'mine', exists (select 1 from project_supporters where project_id = p_project and profile_id = auth.uid()),
    -- the names only for the author, and only of people who said yes to showing them
    'names', case when exists (select 1 from community_projects where id = p_project and author_id = auth.uid())
                  then coalesce((select json_agg((select display_name from profiles where id = s.profile_id) order by s.created_at)
                                   from project_supporters s where s.project_id = p_project and s.show_name), '[]'::json)
                  else '[]'::json end);
$$;


--
-- Name: proposal_next(public.proposal_status, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposal_next(p_from public.proposal_status, p_event text, p_actor text) RETURNS public.proposal_status
    LANGUAGE plpgsql
    AS $$
begin
  if p_from = 'DRAFT' and p_event = 'SEND' and p_actor = 'PROPOSER' then return 'SENT'; end if;
  if p_from = 'SENT' then
    if p_event = 'WITHDRAW' and p_actor = 'PROPOSER'  then return 'WITHDRAWN'; end if;
    if p_event = 'DECLINE'  and p_actor = 'RECIPIENT' then return 'DECLINED';  end if;
    if p_event = 'ACCEPT'   and p_actor = 'RECIPIENT' then return 'ACCEPTED';  end if;
    if p_event = 'REQUEST_REVISION' and p_actor = 'RECIPIENT' then return 'REVISION_PENDING'; end if;
  end if;
  if p_from = 'ACCEPTED' then
    if p_event = 'REQUEST_REVISION' and p_actor = 'RECIPIENT' then return 'REVISION_PENDING'; end if;
    -- either party may cancel an agreement
    if p_event = 'CANCEL' and p_actor in ('PROPOSER', 'RECIPIENT') then return 'CANCELLED'; end if;
  end if;
  if p_from = 'REVISION_PENDING' then
    if p_event = 'SUBMIT_REVISION'  and p_actor = 'PROPOSER'  then return 'SENT';      end if;
    if p_event = 'CONFIRM_REVISION' and p_actor = 'PROPOSER'  then return 'ACCEPTED';  end if;
    if p_event = 'WITHDRAW'         and p_actor = 'PROPOSER'  then return 'WITHDRAWN'; end if;
    if p_event = 'DECLINE'          and p_actor = 'RECIPIENT' then return 'DECLINED';  end if;
  end if;
  raise exception 'Ugyldig endring av tilbudet.' using errcode = 'check_violation';
end $$;


--
-- Name: proposal_revision_notify(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposal_revision_notify() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if old.status::text = 'REVISION_PENDING' and new.status::text = 'SENT'
     and new.edited_at is not distinct from old.edited_at then
    insert into notifications (profile_id, kind, title, body, route)
      values (new.to_profile_id, 'OFFER_CHANGED', 'Tilbudet er oppdatert',
              'Du har fått et oppdatert tilbud etter endringen du ba om.', '/tilbud/' || new.id);
  end if;
  return new;
end $$;


--
-- Name: proposals_accept_needs_open_listing(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposals_accept_needs_open_listing() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_status text;
begin
  if new.status::text = 'ACCEPTED' and old.status::text <> 'ACCEPTED' and not is_open_listing(new.listing_id) then
    select status::text into v_status from listings where id = new.listing_id;
    if v_status in ('PAUSED','ARCHIVED','REMOVED','EXPIRED') then
      raise exception 'Oppdraget er satt på pause eller fjernet. Aktiver det igjen for å godta tilbud.' using errcode = '42501';
    end if;
    raise exception 'Oppdraget har allerede en avtale.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: proposals_need_open_listing(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposals_need_open_listing() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not is_open_listing(new.listing_id) then
    raise exception 'Oppdraget er ikke lenger åpent for tilbud.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: proposals_notify_guardians(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposals_notify_guardians() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_youth uuid; v_other uuid; v_yname text; v_oname text; v_title text; v_when text; g record;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status::text <> 'ACCEPTED' and not (old.status::text = 'ACCEPTED' and new.status::text = 'CANCELLED') then
    return new;
  end if;
  if is_youth(new.from_profile_id) then v_youth := new.from_profile_id; v_other := new.to_profile_id;
  elsif is_youth(new.to_profile_id) then v_youth := new.to_profile_id; v_other := new.from_profile_id;
  else return new;
  end if;
  if not exists (select 1 from guardian_links where youth_id = v_youth and guardian_id is not null) then return new; end if;

  select split_part(display_name, ' ', 1) into v_yname from profiles where id = v_youth;
  select display_name into v_oname from profiles where id = v_other;
  select title into v_title from listings where id = new.listing_id;
  v_when := coalesce(nullif(trim(coalesce(new.scheduled_text, '')), ''), 'tid ikke avtalt ennå');

  for g in select guardian_id from guardian_links where youth_id = v_youth and guardian_id is not null loop
    if new.status::text = 'ACCEPTED' then
      insert into notifications (profile_id, kind, title, body, route)
        values (g.guardian_id, 'OFFER_ACCEPTED', coalesce(v_yname, 'Ungdommen') || ' har fått en avtale',
                '«' || coalesce(v_title, 'Oppdrag') || '» med ' || coalesce(v_oname, 'en nabo') || ' · ' || v_when || '.',
                '/innstillinger');
    else
      insert into notifications (profile_id, kind, title, body, route)
        values (g.guardian_id, 'AGREEMENT_CANCELLED', 'Avtalen til ' || coalesce(v_yname, 'ungdommen') || ' er avlyst',
                '«' || coalesce(v_title, 'Oppdrag') || '» med ' || coalesce(v_oname, 'en nabo') || ' blir ikke noe av.',
                '/innstillinger');
    end if;
  end loop;
  return new;
end $$;


--
-- Name: proposals_notify_others(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposals_notify_others() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_title text; v_type listing_type; v_needed int; o record;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status::text <> 'ACCEPTED' and not (old.status::text = 'ACCEPTED' and new.status::text = 'CANCELLED') then
    return new;
  end if;
  -- a rescue (0074) writes «Oppdraget er ledig igjen – trengs i dag» itself
  if coalesce(current_setting('minnabo.rescue', true), '') = new.id::text then return new; end if;
  select title, type, helpers_needed into v_title, v_type, v_needed from listings where id = new.listing_id;
  -- on an offer the other tilbud are the helper's own, to other people: nothing changes for them
  if v_type = 'SERVICE_OFFER' then return new; end if;
  -- still room for another helper: the other tilbud are as open as they were
  if new.status::text = 'ACCEPTED' and listing_accepted_count(new.listing_id) < v_needed then return new; end if;

  for o in
    select id, from_profile_id from proposals
     where listing_id = new.listing_id and id <> new.id and status in ('SENT','REVISION_PENDING')
  loop
    if new.status::text = 'ACCEPTED' then
      insert into notifications (profile_id, kind, title, body, route)
        values (o.from_profile_id, 'OFFER_CHANGED', 'Oppdraget har fått en avtale',
                '«' || coalesce(v_title, 'Oppdraget') || '» har en avtale med en annen nabo. Tilbudet ditt står på vent.',
                '/tilbud/' || o.id);
    else
      insert into notifications (profile_id, kind, title, body, route)
        values (o.from_profile_id, 'OFFER_CHANGED', 'Oppdraget er åpent igjen',
                'Avtalen på «' || coalesce(v_title, 'oppdraget') || '» ble avlyst. Tilbudet ditt gjelder igjen.',
                '/tilbud/' || o.id);
    end if;
  end loop;
  return new;
end $$;


--
-- Name: proposals_respect_invite(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposals_respect_invite() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_invited uuid;
begin
  select invited_profile_id into v_invited from listings where id = new.listing_id;
  if v_invited is not null and new.from_profile_id <> v_invited then
    raise exception 'Dette oppdraget er sendt til en bestemt nabo.';
  end if;
  return new;
end $$;


--
-- Name: proposals_stamp(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proposals_stamp() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if tg_op = 'INSERT' then
    if new.expires_at is null then new.expires_at := now() + interval '14 days'; end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status::text = 'ACCEPTED' and old.expires_at is not null and old.expires_at < now() then
      raise exception 'Tilbudet har utløpt. Be om et nytt tilbud.';
    end if;
    if new.status::text in ('ACCEPTED','DECLINED') then
      new.responded_at := now();
    end if;
    -- a changed / re-sent tilbud is new to the recipient and valid for 14 more days
    if new.status::text = 'SENT' then
      new.seen_at := null;
      new.responded_at := null;
      new.expires_at := now() + interval '14 days';
    end if;
  elsif new.status::text = 'SENT' and new.edited_at is distinct from old.edited_at then
    new.seen_at := null;
    new.expires_at := now() + interval '14 days';
  end if;
  return new;
end $$;


--
-- Name: agreement_time_proposals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agreement_time_proposals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    proposal_id uuid NOT NULL,
    proposed_by uuid NOT NULL,
    scheduled_at timestamp with time zone NOT NULL,
    scheduled_text text NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    responded_at timestamp with time zone,
    CONSTRAINT agreement_time_proposals_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'DECLINED'::text, 'WITHDRAWN'::text])))
);


--
-- Name: propose_agreement_time(uuid, timestamp with time zone, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.propose_agreement_time(p_proposal_id uuid, p_scheduled_at timestamp with time zone, p_scheduled_text text) RETURNS public.agreement_time_proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_me uuid := auth.uid();
  p proposals; a agreement_snapshots; r agreement_time_proposals;
  v_other uuid; v_title text; v_status text; v_name text;
  v_text text := nullif(trim(coalesce(p_scheduled_text, '')), '');
begin
  select * into p from proposals where id = p_proposal_id;
  if not found or v_me is null or v_me not in (p.from_profile_id, p.to_profile_id) then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  select * into a from agreement_snapshots where proposal_id = p.id;
  if not found or a.cancelled_at is not null or p.status::text <> 'ACCEPTED' then
    raise exception 'Avtalen gjelder ikke lenger.';
  end if;
  select title, status::text into v_title, v_status from listings where id = p.listing_id;
  if v_status in ('COMPLETED','REVIEWED') then raise exception 'Oppdraget er allerede fullført.'; end if;
  if p_scheduled_at is null or p_scheduled_at <= now() or v_text is null then
    raise exception 'Velg et tidspunkt fram i tid.';
  end if;

  -- a new proposal replaces the open one (mine is withdrawn, theirs is answered with this)
  update agreement_time_proposals
     set status = case when proposed_by = v_me then 'WITHDRAWN' else 'DECLINED' end, responded_at = now()
   where proposal_id = p.id and status = 'PENDING';

  insert into agreement_time_proposals (proposal_id, proposed_by, scheduled_at, scheduled_text)
    values (p.id, v_me, p_scheduled_at, v_text) returning * into r;

  v_other := case when v_me = p.from_profile_id then p.to_profile_id else p.from_profile_id end;
  select split_part(display_name, ' ', 1) into v_name from profiles where id = v_me;
  insert into notifications (profile_id, kind, title, body, route)
    values (v_other, 'AGREED_TIME', 'Forslag om nytt tidspunkt',
            coalesce(v_name, 'Den andre') || ' foreslår ' || v_text || ' for «' || coalesce(v_title, 'oppdraget') || '».',
            '/avtale/' || p.id);
  return r;
end $$;


--
-- Name: push_on_message(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.push_on_message() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  -- tilbud and system lines already produce a notification row of their own
  if new.kind::text in ('TEXT', 'IMAGE', 'AUDIO') then
    perform call_send_push(jsonb_build_object('type', 'message', 'id', new.id));
  end if;
  return new;
end $$;


--
-- Name: push_on_notification(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.push_on_notification() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform call_send_push(jsonb_build_object('type', 'notification', 'id', new.id));
  return new;
end $$;


--
-- Name: queue_file_purge(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.queue_file_purge(p_bucket text, p_path text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m text[]; v_bucket text := p_bucket; v_path text := btrim(coalesce(p_path, ''));
begin
  if v_path = '' then return; end if;
  m := regexp_match(v_path, '/storage/v1/object/(?:public|sign|authenticated)/([^/]+)/([^?]+)');
  if m is not null then
    v_bucket := m[1]; v_path := m[2];
  elsif v_path ~* '^https?://' then
    return; -- not one of our files
  end if;
  insert into storage_purge_queue (bucket, path) values (v_bucket, v_path)
  on conflict do nothing;
end $$;


--
-- Name: raise_if_review_pending(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.raise_if_review_pending(p_profile uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_name text;
begin
  select other_name into v_name from pending_reviews_of(p_profile) limit 1;
  if found then
    raise exception 'Gi en vurdering av % først. Stjerner er nok – kommentar er valgfritt.',
      coalesce(split_part(v_name, ' ', 1), 'naboen');
  end if;
end $$;


--
-- Name: rate_check(integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rate_check(p_count integer, p_max integer, p_what text) RETURNS void
    LANGUAGE plpgsql
    AS $$
begin
  if p_count >= p_max then
    raise exception 'For mange %. Vent litt og prøv igjen.', p_what
      using errcode = 'check_violation';
  end if;
end $$;


--
-- Name: record_invite(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_invite(p_inviter uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid();
begin
  if v_me is null or p_inviter is null or p_inviter = v_me then return false; end if;
  if not exists (select 1 from profiles where id = v_me and created_at > now() - interval '14 days') then return false; end if;
  if not exists (select 1 from profiles where id = p_inviter and deleted_at is null and suspended_at is null) then return false; end if;
  insert into invites (invitee_id, inviter_id) values (v_me, p_inviter) on conflict (invitee_id) do nothing;
  return found;
end $$;


--
-- Name: record_listing_view(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_listing_view(p_listing uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then return; end if;
  insert into listing_views (listing_id, viewer_id)
    select l.id, v_me from listings l where l.id = p_listing and l.owner_id <> v_me
  on conflict do nothing;
end $$;


--
-- Name: refresh_no_show_count(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.refresh_no_show_count(p_profile uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update profiles
     set reliability_no_shows = coalesce((select ceil(sum(no_show_weight(n)))::int
                                            from no_show_reports n where n.reported_id = p_profile), 0)
   where id = p_profile;
$$;


--
-- Name: refresh_youth_age(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.refresh_youth_age(p_profile uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_birth date; v_age int;
begin
  select birth_date into v_birth from profile_private where profile_id = p_profile;
  v_age := case when v_birth is null then null else extract(year from age(now(), v_birth))::int end;
  update profiles set youth_age = case when v_age is not null and v_age < 18 then v_age end
   where id = p_profile
     and youth_age is distinct from case when v_age is not null and v_age < 18 then v_age end;
end $$;


--
-- Name: register_push_token(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.register_push_token(p_token text, p_platform text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is null then raise exception 'Ikke innlogget.'; end if;
  if coalesce(p_token, '') = '' then return; end if;
  insert into push_tokens (token, profile_id, platform, updated_at)
    values (p_token, auth.uid(), case when p_platform in ('ios','android','web') then p_platform else 'ios' end, now())
  on conflict (token) do update
    set profile_id = excluded.profile_id, platform = excluded.platform, updated_at = now();
end $$;


--
-- Name: release_first_refusals(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.release_first_refusals() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v int;
begin
  update listings set first_to_followed_until = null
   where first_to_followed_until is not null and first_to_followed_until <= now();
  get diagnostics v = row_count;
  return v;
end $$;


--
-- Name: release_held_pushes(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.release_held_pushes() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if exists (select 1 from held_pushes) then
    perform call_send_push(jsonb_build_object('type', 'held', 'id', gen_random_uuid()));
  end if;
exception when others then null;
end $$;


--
-- Name: remind_once(text, uuid, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remind_once(p_key text, p_profile uuid, p_title text, p_body text, p_route text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into feature_reminders (key, profile_id) values (p_key, p_profile) on conflict do nothing;
  if not found then return false; end if;
  insert into notifications (profile_id, kind, title, body, route)
    values (p_profile, 'NOTICE_REPLY'::text::notification_kind, p_title, p_body, p_route);
  return true;
end $$;


--
-- Name: remove_event_item(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remove_event_item(p_item uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from event_items i using noticeboard_posts n
   where i.id = p_item and n.id = i.notice_id and (n.author_id = auth.uid() or i.created_by = auth.uid());
end $$;


--
-- Name: remove_event_photo(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remove_event_photo(p_photo uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  delete from event_photos p using noticeboard_posts n
   where p.id = p_photo and n.id = p.notice_id and (p.profile_id = auth.uid() or n.author_id = auth.uid());
$$;


--
-- Name: reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reviews (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    agreement_proposal_id uuid NOT NULL,
    listing_id uuid NOT NULL,
    from_profile_id uuid NOT NULL,
    to_profile_id uuid NOT NULL,
    rating integer NOT NULL,
    comment text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    reply text,
    replied_at timestamp with time zone,
    recommends boolean,
    approval text DEFAULT 'APPROVED'::text NOT NULL,
    approval_decided_at timestamp with time zone,
    approval_reason text,
    image_paths text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT reviews_approval_values CHECK ((approval = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text]))),
    CONSTRAINT reviews_image_paths_max CHECK ((cardinality(image_paths) <= 4)),
    CONSTRAINT reviews_rating_check CHECK (((rating >= 1) AND (rating <= 5)))
);


--
-- Name: reply_to_review(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reply_to_review(p_review_id uuid, p_text text) RETURNS public.reviews
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r reviews; v_text text := trim(coalesce(p_text, ''));
begin
  select * into r from reviews where id = p_review_id for update;
  if not found or r.to_profile_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if exists (select 1 from profiles where id = auth.uid() and suspended_at is not null) then
    raise exception 'Kontoen din er suspendert. Kontakt MinNabo.' using errcode = '42501';
  end if;
  if length(v_text) < 2 then raise exception 'Skriv et svar.'; end if;
  if length(v_text) > 400 then raise exception 'Svaret kan ha høyst 400 tegn.'; end if;
  update reviews set reply = v_text, replied_at = now() where id = r.id returning * into r;
  return r;
end $$;


--
-- Name: report_helper_no_show(uuid, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.report_helper_no_show(p_proposal_id uuid, p_reason text, p_make_urgent boolean DEFAULT true) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_me uuid := auth.uid(); p proposals; s agreement_snapshots; v_label text; v_report uuid;
  v_urgent boolean := false; v_others int := 0;
begin
  select * into p from proposals where id = p_proposal_id for update;
  if not found then raise exception 'Fant ikke avtalen.'; end if;
  if v_me is null or v_me <> p.to_profile_id then
    raise exception 'Bare den som la ut oppdraget kan melde fra om dette.' using errcode = '42501';
  end if;
  select * into s from agreement_snapshots where proposal_id = p.id for update;
  if p.status::text <> 'ACCEPTED' or not found or s.cancelled_at is not null then
    raise exception 'Avtalen er ikke aktiv lenger.';
  end if;
  if (select count(*) from completion_confirmations where agreement_proposal_id = p.id) >= 2 then
    raise exception 'Jobben er allerede bekreftet fullført.';
  end if;
  if p_reason not in ('NO_SHOW', 'NO_REPLY', 'LATE') then raise exception 'Velg hva som skjedde.'; end if;
  if s.scheduled_at is not null and now() < job_day_start(s.scheduled_at) then
    raise exception 'Du kan melde fra fra morgenen på jobbdagen.';
  end if;

  v_label := case p_reason when 'NO_SHOW' then 'Hjelperen kom ikke'
                           when 'NO_REPLY' then 'Hjelperen svarte ikke'
                           else 'Hjelperen kom for sent' end;

  insert into no_show_reports (agreement_proposal_id, reporter_id, reported_id, reason, weight, status, counts_at)
    values (p.id, v_me, p.from_profile_id, p_reason, case when p_reason = 'LATE' then 0.5 else 1 end,
            'PENDING', now() + interval '48 hours')
  on conflict (agreement_proposal_id, reporter_id) do nothing
  returning id into v_report;

  -- the avtale is off and the oppdrag is open again
  perform set_config('minnabo.rescue', p.id::text, true);
  update proposals set status = proposal_next(p.status, 'CANCEL', 'RECIPIENT') where id = p.id;
  update agreement_snapshots set cancelled_at = now(), cancel_reason = v_label where proposal_id = p.id;
  update listings set status = 'RECEIVING_OFFERS' where id = p.listing_id;
  insert into messages (conversation_id, author_id, kind, text)
    values (p.conversation_id, v_me, 'SYSTEM', 'Avtalen er avlyst · ' || v_label);

  if v_report is not null then
    perform notify(p.from_profile_id, 'NO_SHOW', 'Avtalen ble avlyst',
      first_name(v_me) || ' meldte: ' || lower(v_label) || '. Stemmer ikke det? Forklar hva som skjedde innen 48 timer.',
      '/uteblitt/' || v_report);
  end if;

  if p_make_urgent then
    begin
      update listings set urgent_until = end_of_oslo_day() where id = p.listing_id;
      v_urgent := true;
    exception when others then
      -- another hasteoppdrag is out already (one at a time) – the rescue still goes on
      v_urgent := false;
    end;
  end if;

  v_others := ask_other_offers(p.id, p.listing_id);
  return json_build_object('urgent', v_urgent, 'others', v_others, 'reportId', v_report);
end $$;


--
-- Name: report_no_show(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.report_no_show(p_agreement_proposal_id uuid, p_profile_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals;
begin
  select * into p from proposals where id = p_agreement_proposal_id;
  if not found or auth.uid() <> p.to_profile_id or p_profile_id <> p.from_profile_id then
    raise exception 'Oppdater appen for å melde fra om dette.';
  end if;
  perform report_helper_no_show(p_agreement_proposal_id, 'NO_SHOW', false);
end $$;


--
-- Name: report_target_owner(public.report_target, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.report_target_owner(p_type public.report_target, p_id text) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v uuid;
begin
  case p_type::text
    when 'USER' then v := p_id::uuid;
    when 'LISTING' then select owner_id into v from listings where id::text = p_id;
    when 'MESSAGE' then select author_id into v from messages where id::text = p_id;
    when 'REVIEW' then select from_profile_id into v from reviews where id::text = p_id;
    when 'PROPOSAL' then select from_profile_id into v from proposals where id::text = p_id;
    when 'NOTICE' then select author_id into v from noticeboard_posts where id::text = p_id;
    when 'COMMENT' then select author_id into v from notice_comments where id::text = p_id;
    else v := null;
  end case;
  return v;
exception when invalid_text_representation then return null;
end $$;


--
-- Name: report_target_text(public.report_target, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.report_target_text(p_type public.report_target, p_id text) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v text;
begin
  case p_type::text
    when 'USER' then
      select display_name || coalesce(' · ' || place, '') into v from profiles where id::text = p_id;
    when 'LISTING' then
      select '«' || title || '»' into v from listings where id::text = p_id;
    when 'MESSAGE' then
      select 'Samtale om «' || coalesce(l.title, c.notice_title, 'oppslag') || '» – «' || left(m.text, 120) || '»' into v
        from messages m join conversations c on c.id = m.conversation_id
        left join listings l on l.id = c.listing_id where m.id::text = p_id;
    when 'REVIEW' then
      select 'Vurdering: «' || coalesce(left(comment, 120), rating || ' stjerner') || '»' into v
        from reviews where id::text = p_id;
    when 'PROPOSAL' then
      select 'Tilbud på «' || l.title || '»' || coalesce(' – «' || left(p.message, 120) || '»', '') into v
        from proposals p join listings l on l.id = p.listing_id where p.id::text = p_id;
    when 'NOTICE' then
      select '«' || title || '» på oppslagstavla' || coalesce(' i ' || nullif(place, ''), '') into v
        from noticeboard_posts where id::text = p_id;
    when 'COMMENT' then
      select 'Svar på «' || n.title || '» – «' || left(c.body, 120) || '»' into v
        from notice_comments c join noticeboard_posts n on n.id = c.notice_id where c.id::text = p_id;
    else v := null;
  end case;
  return coalesce(v, 'Innholdet finnes ikke lenger');
end $$;


--
-- Name: reports_auto_moderate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reports_auto_moderate() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_hide  int := setting_int('moderation.auto_hide_threshold', 3);
  v_susp  int := setting_int('moderation.auto_suspend_threshold', 5);
  v_n     int;
  v_owner uuid;
  v_title text;
begin
  if new.status <> 'OPEN' then return new; end if;

  if new.target_type = 'LISTING' and v_hide > 0
     and exists (select 1 from listings where id::text = new.target_id and not admin_hidden) then
    select count(distinct by_profile_id) into v_n from reports
     where target_type = 'LISTING' and target_id = new.target_id and status = 'OPEN';
    if v_n >= v_hide then
      update listings set admin_hidden = true, hidden_at = now(), hidden_by = 'system',
             hidden_reason = 'Skjult automatisk etter rapporter fra ' || v_n || ' brukere. En moderator ser på saken.'
       where id::text = new.target_id returning owner_id, title into v_owner, v_title;
      perform notify_moderation(v_owner, 'Oppdraget ditt er skjult midlertidig',
        '«' || v_title || '» er rapportert av flere brukere og vises ikke for andre mens en moderator ser på saken.', '/mine');
      insert into admin_audit_log(actor_email, actor_role, action, target_type, target_id, after)
      values ('system', 'system', 'listing.auto_hide', 'listing', new.target_id,
              jsonb_build_object('reports', v_n, 'threshold', v_hide, 'report_id', new.id));
    end if;
  end if;

  v_owner := report_target_owner(new.target_type, new.target_id);
  if v_owner is not null and v_susp > 0
     and exists (select 1 from profiles where id = v_owner and suspended_at is null and role <> 'admin') then
    select count(distinct r.by_profile_id) into v_n from reports r
     where r.status = 'OPEN' and r.by_profile_id <> v_owner
       and report_target_owner(r.target_type, r.target_id) = v_owner;
    if v_n >= v_susp then
      perform moderation_set_suspended(v_owner, true, null,
        'Midlertidig suspendert etter rapporter fra ' || v_n || ' brukere. En moderator ser på saken.', 'system');
      insert into admin_audit_log(actor_email, actor_role, action, target_type, target_id, after)
      values ('system', 'system', 'user.auto_suspend', 'profile', v_owner::text,
              jsonb_build_object('reports', v_n, 'threshold', v_susp, 'report_id', new.id));
    end if;
  end if;
  return new;
end $$;


--
-- Name: reports_auto_restore(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reports_auto_restore() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_owner uuid; v_title text;
begin
  if new.target_type = 'LISTING'
     and not exists (select 1 from reports where target_type = 'LISTING' and target_id = new.target_id and status = 'OPEN') then
    update listings set admin_hidden = false, hidden_reason = null, hidden_at = null, hidden_by = null
     where id::text = new.target_id and admin_hidden and hidden_by = 'system' and not pending_review
    returning owner_id, title into v_owner, v_title;
    if v_owner is not null then
      perform notify_moderation(v_owner, 'Oppdraget ditt er synlig igjen', '«' || v_title || '» vises for andre igjen.', '/mine');
      insert into admin_audit_log(actor_email, actor_role, action, target_type, target_id, after)
      values ('system', 'system', 'listing.auto_restore', 'listing', new.target_id, jsonb_build_object('report_id', new.id));
    end if;
  end if;
  v_owner := report_target_owner(new.target_type, new.target_id);
  if v_owner is not null
     and exists (select 1 from profiles p join profile_moderation m on m.profile_id = p.id
                  where p.id = v_owner and p.suspended_at is not null and m.updated_by = 'system'
                    and m.suspended_until is null and m.suspension_reason like 'Midlertidig suspendert etter rapporter%')
     and not exists (select 1 from reports r where r.status = 'OPEN' and report_target_owner(r.target_type, r.target_id) = v_owner) then
    perform moderation_set_suspended(v_owner, false, null, null, 'system');
    insert into admin_audit_log(actor_email, actor_role, action, target_type, target_id, after)
    values ('system', 'system', 'user.auto_unsuspend', 'profile', v_owner::text, jsonb_build_object('report_id', new.id));
  end if;
  return new;
end $$;


--
-- Name: request_help_again(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_help_again(p_proposal_id uuid, p_when text DEFAULT NULL::text, p_note text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_me uuid := auth.uid();
  p proposals;
  l listings;
  v_new uuid := gen_random_uuid();
  v_existing uuid;
  v_name text;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_when text := nullif(trim(coalesce(p_when, '')), '');
begin
  select * into p from proposals where id = p_proposal_id;
  if not found then raise exception 'Fant ikke avtalen.'; end if;
  if v_me is distinct from p.to_profile_id then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  select * into l from listings where id = p.listing_id;
  if l.status::text not in ('COMPLETED','REVIEWED') then
    raise exception 'Du kan be om hjelp igjen når oppdraget er fullført.';
  end if;
  if exists (select 1 from profiles where id = p.from_profile_id and (deleted_at is not null or suspended_at is not null)) then
    raise exception 'Denne naboen er ikke lenger på MinNabo.';
  end if;
  if exists (select 1 from blocks b
              where (b.by_profile_id = v_me and b.blocked_profile_id = p.from_profile_id)
                 or (b.by_profile_id = p.from_profile_id and b.blocked_profile_id = v_me)) then
    raise exception 'Du kan ikke sende forespørsler til denne personen.';
  end if;

  -- asked already and still open → the same oppdrag
  select id into v_existing from listings
   where repeat_of = p.id and invited_profile_id = p.from_profile_id
     and status::text in ('PUBLISHED','RECEIVING_OFFERS','ACTIVE')
   limit 1;
  if v_existing is not null then return v_existing; end if;

  insert into listings
    select (jsonb_populate_record(null::listings, to_jsonb(l) || jsonb_build_object(
      'id', v_new, 'status', 'PUBLISHED', 'created_at', now(), 'updated_at', now(),
      'edited_at', null, 'admin_hidden', false,
      'invited_profile_id', p.from_profile_id, 'repeat_of', p.id))).*;

  insert into task_details
    select (jsonb_populate_record(null::task_details, to_jsonb(t) || jsonb_build_object(
      'listing_id', v_new,
      'scheduled_text', v_when,
      'description', coalesce(v_note, t.description)))).*
      from task_details t where t.listing_id = l.id;

  insert into listing_images
    select (jsonb_populate_record(null::listing_images, to_jsonb(i) || jsonb_build_object(
      'id', gen_random_uuid(), 'listing_id', v_new))).*
      from listing_images i where i.listing_id = l.id;

  select split_part(display_name, ' ', 1) into v_name from profiles where id = v_me;
  insert into notifications (profile_id, kind, title, body, route)
    values (p.from_profile_id, 'NEW_MATCH'::text::notification_kind,
            coalesce(v_name, 'En nabo') || ' ber om hjelp igjen',
            '«' || l.title || '» – bare du har fått denne forespørselen.',
            '/oppdrag/' || v_new);
  return v_new;
end $$;


--
-- Name: lend_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lend_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_id uuid NOT NULL,
    borrower_id uuid NOT NULL,
    from_date date NOT NULL,
    to_date date NOT NULL,
    note text,
    status text DEFAULT 'PENDING'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reply text,
    CONSTRAINT lend_requests_check CHECK ((to_date >= from_date)),
    CONSTRAINT lend_requests_note_check CHECK (((note IS NULL) OR (char_length(note) <= 300))),
    CONSTRAINT lend_requests_reply_check CHECK (((reply IS NULL) OR (char_length(reply) <= 300))),
    CONSTRAINT lend_requests_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'DECLINED'::text, 'CANCELLED'::text])))
);


--
-- Name: request_lend(uuid, date, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_lend(p_item uuid, p_from date, p_to date, p_note text DEFAULT NULL::text) RETURNS public.lend_requests
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); i lend_items; r lend_requests;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into i from lend_items where id = p_item and active;
  if not found then raise exception 'Fant ikke tingen.'; end if;
  if i.owner_id = v_me then raise exception 'Dette er din egen ting.'; end if;
  if exists (select 1 from blocks b where (b.by_profile_id = i.owner_id and b.blocked_profile_id = v_me) or (b.by_profile_id = v_me and b.blocked_profile_id = i.owner_id)) then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  if p_from < current_date or p_to < p_from or p_to > p_from + 30 then raise exception 'Velg opptil 30 dager, fra i dag.'; end if;
  if exists (select 1 from lend_requests where item_id = p_item and status = 'ACCEPTED' and daterange(from_date, to_date, '[]') && daterange(p_from, p_to, '[]')) then
    raise exception 'Den er lånt ut da. Velg andre dager.';
  end if;
  if (select count(*) from lend_requests where borrower_id = v_me and status = 'PENDING') >= 5 then
    raise exception 'Du har mange forespørsler som venter. Vent på svar først.';
  end if;
  insert into lend_requests (item_id, borrower_id, from_date, to_date, note) values (p_item, v_me, p_from, p_to, nullif(btrim(coalesce(p_note, '')), ''))
    returning * into r;
  insert into notifications (profile_id, kind, title, body, route)
    values (i.owner_id, 'NOTICE_REPLY'::text::notification_kind, coalesce(first_name(v_me), 'En nabo') || ' vil låne ' || i.title,
            to_char(p_from, 'DD.MM') || '–' || to_char(p_to, 'DD.MM'), '/utlan?fane=foresporsler');
  return r;
end $$;


--
-- Name: lend_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lend_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    title text NOT NULL,
    category text DEFAULT 'ANNET'::text NOT NULL,
    note text,
    image_path text,
    municipality text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    notice_id uuid,
    neighbourhood_id uuid,
    CONSTRAINT lend_items_category_check CHECK ((category = ANY (ARRAY['VERKTOY'::text, 'HAGE'::text, 'FRITID'::text, 'KJOKKEN'::text, 'TRANSPORT'::text, 'ANNET'::text]))),
    CONSTRAINT lend_items_note_check CHECK (((note IS NULL) OR (char_length(note) <= 300))),
    CONSTRAINT lend_items_title_check CHECK (((char_length(btrim(title)) >= 2) AND (char_length(btrim(title)) <= 60)))
);


--
-- Name: tool_bookings; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.tool_bookings WITH (security_invoker='true') AS
 SELECT r.id,
    i.notice_id,
    r.borrower_id,
    r.from_date,
    r.to_date,
    r.note,
        CASE
            WHEN ((r.status = 'ACCEPTED'::text) AND (r.to_date < CURRENT_DATE)) THEN 'RETURNED'::text
            WHEN (r.status = 'ACCEPTED'::text) THEN 'APPROVED'::text
            ELSE r.status
        END AS status,
    NULL::timestamp with time zone AS reminded_at,
    r.created_at
   FROM (public.lend_requests r
     JOIN public.lend_items i ON ((i.id = r.item_id)))
  WHERE (i.notice_id IS NOT NULL);


--
-- Name: request_tool_booking(uuid, date, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_tool_booking(p_notice_id uuid, p_from date, p_to date, p_note text) RETURNS public.tool_bookings
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_item uuid; r lend_requests; t tool_bookings;
begin
  select id into v_item from lend_items where notice_id = p_notice_id;
  if v_item is null then raise exception 'Fant ikke oppslaget.'; end if;
  r := request_lend(v_item, p_from, p_to, p_note);
  select * into t from tool_bookings where id = r.id;
  return t;
end $$;


--
-- Name: verifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.verifications (
    profile_id uuid NOT NULL,
    kind public.verification_kind NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    explanation text DEFAULT ''::text NOT NULL,
    verified_at timestamp with time zone
);


--
-- Name: request_verification(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_verification(p_kind text) RETURNS public.verifications
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v verifications;
begin
  insert into verifications (profile_id, kind, verified, explanation, verified_at)
  values (auth.uid(), p_kind::verification_kind,
    case when p_kind = 'EMAIL' then true else false end,
    case p_kind
      when 'EMAIL' then 'E-postadressen din er bekreftet ved innlogging.'
      when 'PHONE' then 'Telefonverifisering kommer snart.'
      when 'BUSINESS' then 'Bedriftsverifisering behandles manuelt.' end,
    case when p_kind = 'EMAIL' then now() else null end)
  on conflict (profile_id, kind) do update set explanation = excluded.explanation
  returning * into v;
  return v;
end $$;


--
-- Name: reserve_notice(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reserve_notice(p_notice uuid, p_join boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_pos int; v_was text;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into n from noticeboard_posts where id = p_notice and hidden_at is null;
  if not found or n.kind::text <> 'GIVEAWAY' then raise exception 'Fant ikke oppslaget.'; end if;
  if n.neighbourhood_id is not null and not is_nabolag_member(n.neighbourhood_id) then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if n.author_id = v_me then raise exception 'Dette er ditt eget oppslag.'; end if;
  if p_join then
    if n.done_at is not null then raise exception 'Den er allerede gitt bort.'; end if;
    if (select count(*) from notice_reservations where notice_id = p_notice and status in ('QUEUED','OFFERED')) >= 20 then
      raise exception 'Køen er full.';
    end if;
    insert into notice_reservations (notice_id, profile_id) values (p_notice, v_me) on conflict do nothing;
    perform offer_next_reservation(p_notice);
  else
    select status into v_was from notice_reservations where notice_id = p_notice and profile_id = v_me;
    delete from notice_reservations where notice_id = p_notice and profile_id = v_me and status in ('QUEUED','OFFERED');
    if v_was = 'OFFERED' then perform offer_next_reservation(p_notice); end if;
  end if;
  select count(*)::int into v_pos from notice_reservations r
   where r.notice_id = p_notice and r.status in ('QUEUED','OFFERED')
     and r.created_at <= coalesce((select created_at from notice_reservations where notice_id = p_notice and profile_id = v_me), '-infinity');
  return v_pos;
end $$;


--
-- Name: reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    target_type public.report_target NOT NULL,
    target_id text NOT NULL,
    reason text NOT NULL,
    details text,
    by_profile_id uuid NOT NULL,
    status public.report_status DEFAULT 'OPEN'::public.report_status NOT NULL,
    resolved_by uuid,
    resolved_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    outcome text,
    undo jsonb,
    attachment_path text,
    claimed_at timestamp with time zone,
    claimed_by text,
    resolved_by_staff text,
    resolution_note text,
    CONSTRAINT reports_outcome_check CHECK ((outcome = ANY (ARRAY['dismiss'::text, 'remove'::text, 'warn'::text])))
);


--
-- Name: resolve_report(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.resolve_report(p_report_id uuid) RETURNS public.reports
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r reports;
begin
  if not is_admin() then raise exception 'Kun administratorer.'; end if;
  update reports set status = 'RESOLVED', resolved_by = auth.uid(), resolved_at = now()
   where id = p_report_id returning * into r;
  return r;
end $$;


--
-- Name: respond_agreement_time(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.respond_agreement_time(p_id uuid, p_answer text) RETURNS public.agreement_time_proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_me uuid := auth.uid();
  r agreement_time_proposals; p proposals; a agreement_snapshots;
  v_title text; v_name text;
begin
  select * into r from agreement_time_proposals where id = p_id for update;
  if not found then raise exception 'Fant ikke forslaget.'; end if;
  select * into p from proposals where id = r.proposal_id;
  if v_me is null or v_me not in (p.from_profile_id, p.to_profile_id) then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  if r.status <> 'PENDING' then raise exception 'Forslaget er allerede besvart.'; end if;
  select title into v_title from listings where id = p.listing_id;
  select split_part(display_name, ' ', 1) into v_name from profiles where id = v_me;

  if p_answer = 'WITHDRAW' then
    if r.proposed_by <> v_me then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
    update agreement_time_proposals set status = 'WITHDRAWN', responded_at = now() where id = r.id returning * into r;
    return r;
  end if;

  if r.proposed_by = v_me then raise exception 'Den andre må svare på forslaget.'; end if;

  if p_answer = 'ACCEPT' then
    select * into a from agreement_snapshots where proposal_id = p.id;
    if a.cancelled_at is not null or p.status::text <> 'ACCEPTED' then raise exception 'Avtalen gjelder ikke lenger.'; end if;
    if r.scheduled_at <= now() then raise exception 'Tidspunktet har passert. Foreslå et nytt.'; end if;
    update agreement_snapshots set scheduled_at = r.scheduled_at, scheduled_text = r.scheduled_text
     where proposal_id = p.id;
    update agreement_time_proposals set status = 'ACCEPTED', responded_at = now() where id = r.id returning * into r;
    insert into notifications (profile_id, kind, title, body, route)
      values (r.proposed_by, 'AGREED_TIME', 'Nytt tidspunkt avtalt',
              coalesce(v_name, 'Den andre') || ' godtok ' || r.scheduled_text || ' for «' || coalesce(v_title, 'oppdraget') || '».',
              '/avtale/' || p.id);
    insert into messages (conversation_id, author_id, kind, text)
      values (p.conversation_id, v_me, 'SYSTEM', 'Nytt tidspunkt avtalt: ' || r.scheduled_text);
  elsif p_answer = 'DECLINE' then
    update agreement_time_proposals set status = 'DECLINED', responded_at = now() where id = r.id returning * into r;
    insert into notifications (profile_id, kind, title, body, route)
      values (r.proposed_by, 'AGREED_TIME', 'Tidspunktet passet ikke',
              coalesce(v_name, 'Den andre') || ' kan ikke ' || r.scheduled_text || '. Avtalen står som før.',
              '/avtale/' || p.id);
  else
    raise exception 'Ukjent svar.';
  end if;
  return r;
end $$;


--
-- Name: respond_lend(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.respond_lend(p_id uuid, p_status text, p_reply text DEFAULT NULL::text) RETURNS public.lend_requests
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); r lend_requests; i lend_items; v_reply text := nullif(left(btrim(coalesce(p_reply, '')), 300), '');
begin
  select * into r from lend_requests where id = p_id for update;
  if not found then raise exception 'Fant ikke forespørselen.'; end if;
  select * into i from lend_items where id = r.item_id;
  if p_status = 'CANCELLED' then
    if r.borrower_id <> v_me then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
    if r.status not in ('PENDING', 'ACCEPTED') then raise exception 'Forespørselen er allerede avsluttet.'; end if;
    v_reply := null;
  elsif p_status in ('ACCEPTED','DECLINED') then
    if i.owner_id <> v_me then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
    if r.status <> 'PENDING' then raise exception 'Forespørselen er allerede besvart.'; end if;
    if p_status = 'ACCEPTED' and exists (select 1 from lend_requests x where x.item_id = r.item_id and x.id <> r.id and x.status = 'ACCEPTED'
        and daterange(x.from_date, x.to_date, '[]') && daterange(r.from_date, r.to_date, '[]')) then
      raise exception 'Den er allerede lånt ut noen av de dagene.';
    end if;
  else
    raise exception 'Ugyldig svar.';
  end if;
  update lend_requests set status = p_status, reply = coalesce(v_reply, reply) where id = p_id returning * into r;
  if p_status in ('ACCEPTED','DECLINED') then
    insert into notifications (profile_id, kind, title, body, route)
      values (r.borrower_id, 'NOTICE_REPLY'::text::notification_kind,
              case when p_status = 'ACCEPTED' then 'Du kan låne ' || i.title else coalesce(first_name(v_me), 'Naboen') || ' kan ikke låne ut ' || i.title || ' da' end,
              to_char(r.from_date, 'DD.MM') || '–' || to_char(r.to_date, 'DD.MM') || coalesce(' · «' || v_reply || '»', ''),
              '/utlan?fane=foresporsler');
  end if;
  return r;
end $$;


--
-- Name: respond_to_proposal(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.respond_to_proposal(p_proposal_id uuid, p_event text, p_actor text) RETURNS public.proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; v_next proposal_status;
        v_actor_ok boolean; v_desc text;
begin
  select * into p from proposals where id = p_proposal_id;
  if not found then raise exception 'Fant ikke tilbudet.'; end if;
  if not is_participant(p.conversation_id) then raise exception 'Ikke tilgang.'; end if;

  v_actor_ok := (p_actor = 'PROPOSER' and v_me = p.from_profile_id)
             or (p_actor = 'RECIPIENT' and v_me = p.to_profile_id);
  if not v_actor_ok then raise exception 'Feil rolle for denne handlingen.'; end if;

  v_next := proposal_next(p.status, p_event, p_actor);
  update proposals set status = v_next where id = p.id returning * into p;

  if v_next = 'ACCEPTED' then
    select coalesce(td.description, so.about, l.title) into v_desc
      from listings l
      left join task_details td on td.listing_id = l.id
      left join service_offer_details so on so.listing_id = l.id
     where l.id = p.listing_id;
    insert into agreement_snapshots (proposal_id, listing_id, price_amount_minor,
        price_currency, scheduled_text, description, caveats)
      values (p.id, p.listing_id, p.price_amount_minor, p.price_currency,
        p.scheduled_text, coalesce(v_desc,''), p.caveats)
      on conflict (proposal_id) do update set
        price_amount_minor = excluded.price_amount_minor,
        scheduled_text = excluded.scheduled_text, caveats = excluded.caveats,
        agreed_at = now();
    update listings set status = 'AGREED' where id = p.listing_id;
    insert into messages (conversation_id, author_id, kind, text)
      values (p.conversation_id, v_me, 'SYSTEM', 'Tilbud godtatt');
    perform notify(p.from_profile_id, 'OFFER_ACCEPTED', 'Tilbud godtatt',
      'Tilbudet ditt ble godtatt.', '/avtale/' || p.id);
  elsif v_next = 'DECLINED' then
    perform notify(p.from_profile_id, 'OFFER_DECLINED', 'Tilbud avslått',
      'Tilbudet ditt ble avslått.', '/chat/' || p.conversation_id);
  elsif v_next = 'WITHDRAWN' then
    perform notify(p.to_profile_id, 'OFFER_WITHDRAWN', 'Tilbud trukket',
      'Et tilbud ble trukket tilbake.', '/chat/' || p.conversation_id);
  elsif v_next = 'REVISION_PENDING' then
    perform notify(p.from_profile_id, 'OFFER_CHANGED', 'Endring ønsket',
      'Mottakeren ba om en endring.', '/tilbud/' || p.id);
  end if;
  return p;
end $$;


--
-- Name: respond_tool_booking(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.respond_tool_booking(p_id uuid, p_status text) RETURNS public.tool_bookings
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare t tool_bookings;
begin
  -- «Levert tilbake» has no step of its own any more: the loan simply ends on its last day
  if p_status <> 'RETURNED' then
    perform respond_lend(p_id, case p_status when 'APPROVED' then 'ACCEPTED' else p_status end, null);
  end if;
  select * into t from tool_bookings where id = p_id;
  return t;
end $$;


--
-- Name: restore_away_listings(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.restore_away_listings(p_profile uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update listings l set status = a.was::listing_status
    from away_paused_listings a where a.listing_id = l.id and a.profile_id = p_profile and l.status::text = 'PAUSED';
  delete from away_paused_listings where profile_id = p_profile;
end $$;


--
-- Name: retention_tick(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.retention_tick() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'extensions'
    AS $$
declare v jsonb; v_url text; v_secret text;
begin
  v := run_retention();
  begin
    select value into v_url from app_secrets where key = 'functions_url';
    select value into v_secret from app_secrets where key = 'push_secret';
    if v_url is not null and v_secret is not null then
      perform net.http_post(
        url := rtrim(v_url, '/') || '/retention',
        body := '{}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret));
    end if;
  exception when others then
    null; -- the files stay queued and are taken the next night
  end;
  return v;
end $$;


--
-- Name: review_notify(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.review_notify() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.approval <> 'APPROVED' then return new; end if;
  insert into notifications (profile_id, kind, title, body, route)
    values (new.to_profile_id, 'REVIEW_RECEIVED', 'Ny vurdering',
            'Du har fått en vurdering. Den vises når dere begge har vurdert, eller når fristen går ut.',
            '/profil?fane=vurderinger');
  return new;
end $$;


--
-- Name: reviews_guard_approval(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reviews_guard_approval() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.approval is distinct from old.approval and auth.uid() is not null and not is_admin() then
    new.approval := old.approval;
  end if;
  return new;
end $$;


--
-- Name: reviews_need_approval(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reviews_need_approval() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  new.approval := case when is_youth(new.from_profile_id) or is_youth(new.to_profile_id) then 'PENDING' else 'APPROVED' end;
  return new;
end $$;


--
-- Name: reviews_required_from(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reviews_required_from() RETURNS timestamp with time zone
    LANGUAGE sql IMMUTABLE
    AS $$ select timestamptz '2026-10-30 00:00:00+01' $$;


--
-- Name: revise_proposal(uuid, text, bigint, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revise_proposal(p_proposal_id uuid, p_note text, p_price_minor bigint, p_scheduled_text text, p_caveats text) RETURNS public.proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals;
begin
  select * into p from proposals where id = p_proposal_id;
  if not found then raise exception 'Fant ikke tilbudet.'; end if;
  if not is_participant(p.conversation_id) then raise exception 'Ikke tilgang.'; end if;

  if v_me = p.to_profile_id then
    p := respond_to_proposal(p_proposal_id, 'REQUEST_REVISION', 'RECIPIENT');
    insert into proposal_revisions (proposal_id, actor_id, note)
      values (p.id, v_me, nullif(p_note,''));
    insert into messages (conversation_id, author_id, kind, text)
      values (p.conversation_id, v_me, 'TEXT',
              coalesce(nullif(p_note,''),'Kan vi endre litt på tilbudet?'));
  elsif v_me = p.from_profile_id then
    update proposals set
      price_amount_minor = coalesce(p_price_minor, price_amount_minor),
      scheduled_text = coalesce(nullif(p_scheduled_text,''), scheduled_text),
      caveats = coalesce(nullif(p_caveats,''), caveats)
    where id = p.id;
    p := respond_to_proposal(p_proposal_id, 'SUBMIT_REVISION', 'PROPOSER');
    insert into proposal_revisions (proposal_id, actor_id, note, price_amount_minor,
        scheduled_text, caveats)
      values (p.id, v_me, nullif(p_note,''), p_price_minor,
              nullif(p_scheduled_text,''), nullif(p_caveats,''));
    insert into messages (conversation_id, author_id, kind, proposal_id, text)
      values (p.conversation_id, v_me, 'PROPOSAL', p.id, '');
  else
    raise exception 'Ikke tilgang.';
  end if;
  return p;
end $$;


--
-- Name: revoke_address(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revoke_address(p_conversation uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update shared_addresses set revoked_at = now() where conversation_id = p_conversation and from_profile_id = auth.uid() and revoked_at is null;
  if found then
    insert into messages (conversation_id, author_id, kind, text) values (p_conversation, auth.uid(), 'SYSTEM', first_name(auth.uid()) || ' trakk tilbake adressen');
  end if;
end $$;


--
-- Name: run_job_day_checks(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.run_job_day_checks() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare a record; v_n int := 0; v_last record; v_ask timestamptz;
begin
  -- a report nobody explained in 48 hours now counts
  update no_show_reports set status = 'COUNTED', decided_at = counts_at
   where status = 'PENDING' and counts_at <= now();

  for a in
    select s.*, p.id as pid, p.conversation_id, p.from_profile_id as helper, p.to_profile_id as client, l.title
      from agreement_snapshots s
      join proposals p on p.id = s.proposal_id
      join listings l on l.id = p.listing_id
     where p.status::text = 'ACCEPTED' and s.cancelled_at is null and s.scheduled_at is not null
       and s.scheduled_at > now() - interval '6 hours' and s.scheduled_at < now() + interval '30 hours'
       and (select count(*) from completion_confirmations c where c.agreement_proposal_id = p.id) < 2
  loop
    -- the morning of the job (07:00), or 2 hours before a job that starts before 09:00
    v_ask := case when extract(hour from a.scheduled_at at time zone 'Europe/Oslo') >= 9
                  then job_day_start(a.scheduled_at) + interval '7 hours'
                  else a.scheduled_at - interval '2 hours' end;

    if a.helper_confirmed_at is null and a.confirm_requested_at is null and now() >= v_ask and now() < a.scheduled_at then
      perform notify(a.helper, 'JOB_DAY', 'Bekreft at du kommer',
        first_name(a.client) || ' venter på deg i dag kl. ' || oslo_hhmm(a.scheduled_at) || ' («' || a.title || '»). Trykk for å bekrefte.',
        '/avtale/' || a.pid || '?bekreft=1');
      update agreement_snapshots set confirm_requested_at = now() where proposal_id = a.pid;
      v_n := v_n + 1;
    end if;

    if a.helper_confirmed_at is null and a.confirm_requested_at is not null and a.owner_warned_at is null
       and a.confirm_requested_at <= now() - interval '1 hour' then
      perform notify(a.client, 'JOB_DAY', first_name(a.helper) || ' har ikke bekreftet ennå',
        'Jobben er i dag kl. ' || oslo_hhmm(a.scheduled_at) || '. Skriv til ' || first_name(a.helper) ||
        ', eller finn en annen nabo hvis du trenger det.', '/avtale/' || a.pid);
      update agreement_snapshots set owner_warned_at = now() where proposal_id = a.pid;
      v_n := v_n + 1;
    end if;

    -- silence on the job day: the owner wrote last, the helper hasn't answered
    if (a.scheduled_at at time zone 'Europe/Oslo')::date = (now() at time zone 'Europe/Oslo')::date then
      select m.author_id, m.created_at into v_last from messages m
       where m.conversation_id = a.conversation_id and m.kind::text <> 'SYSTEM' and m.created_at >= a.agreed_at
       order by m.created_at desc limit 1;
      if found and v_last.author_id = a.client then
        if a.helper_nudged_at is null and v_last.created_at <= now() - interval '2 hours' then
          perform notify(a.helper, 'JOB_DAY', first_name(a.client) || ' venter på svar',
            first_name(a.client) || ' skrev til deg om dagens jobb for over to timer siden.', '/chat/' || a.conversation_id);
          update agreement_snapshots set helper_nudged_at = now() where proposal_id = a.pid;
          v_n := v_n + 1;
        elsif a.helper_nudged_at is not null and a.owner_silence_warned_at is null
              and a.helper_nudged_at <= now() - interval '1 hour' and v_last.created_at < a.helper_nudged_at then
          perform notify(a.client, 'JOB_DAY', first_name(a.helper) || ' har ikke svart',
            'Vi har minnet ' || first_name(a.helper) || ' på det. Vil du finne en annen nabo?', '/avtale/' || a.pid);
          update agreement_snapshots set owner_silence_warned_at = now() where proposal_id = a.pid;
          v_n := v_n + 1;
        end if;
      end if;
    end if;
  end loop;
  return v_n;
end $$;


--
-- Name: run_retention(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.run_retention() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_old timestamptz := now() - interval '24 months';
  v_warn timestamptz := now() - interval '23 months';
  v_grace timestamptz := now() - interval '30 days';
  v_messages int := 0; v_listings int := 0; v_photos int := 0; v_reports int := 0;
  v_no_shows int := 0; v_notifications int := 0; v_warned int := 0; v_deleted int := 0;
  v_n int; r record;
begin
  -- a) quiet conversations: messages and their photos
  for r in
    select c.id from conversations c
     where c.last_message_at < v_old
       and exists (select 1 from messages m where m.conversation_id = c.id)
       and not exists (select 1 from messages m where m.conversation_id = c.id and m.created_at >= v_old)
  loop
    perform queue_file_purge('chat-attachments', m.attachment_path)
       from messages m where m.conversation_id = r.id and m.attachment_path is not null;
    delete from messages where conversation_id = r.id;
    get diagnostics v_n = row_count;
    v_messages := v_messages + v_n;
    update conversations set last_message_preview = 'Eldre meldinger er slettet.' where id = r.id;
  end loop;

  -- b) closed oppdrag nobody has touched: photos, and the whole oppdrag if it never became an avtale
  for r in
    select l.id,
           exists (select 1 from agreement_snapshots a where a.listing_id = l.id) as agreed
      from listings l
     where l.status::text in ('COMPLETED','REVIEWED','CANCELLED','EXPIRED','REMOVED')
       and l.updated_at < v_old
       and not exists (select 1 from conversations c where c.listing_id = l.id and c.last_message_at >= v_old)
       and not exists (select 1 from reviews rv where rv.listing_id = l.id and rv.created_at >= v_old)
       and (exists (select 1 from listing_images li where li.listing_id = l.id)
            or not exists (select 1 from agreement_snapshots a where a.listing_id = l.id))
  loop
    perform queue_file_purge('listing-images', li.storage_path) from listing_images li where li.listing_id = r.id;
    delete from listing_images where listing_id = r.id;
    get diagnostics v_n = row_count;
    v_photos := v_photos + v_n;
    if not r.agreed then
      perform queue_file_purge('chat-attachments', m.attachment_path)
         from messages m join conversations c on c.id = m.conversation_id
        where c.listing_id = r.id and m.attachment_path is not null;
      delete from listings where id = r.id;
      v_listings := v_listings + 1;
    end if;
  end loop;

  -- c) rapporter
  perform queue_file_purge('report-attachments', attachment_path)
     from reports where status = 'RESOLVED' and coalesce(resolved_at, created_at) < v_old and attachment_path is not null;
  delete from reports where status = 'RESOLVED' and coalesce(resolved_at, created_at) < v_old;
  get diagnostics v_reports = row_count;
  delete from no_show_reports where created_at < v_old;
  get diagnostics v_no_shows = row_count;

  -- d) varsler
  delete from notifications where created_at < now() - interval '12 months';
  get diagnostics v_notifications = row_count;

  -- e) inactive accounts. Admins and suspended accounts are left alone (a suspended
  --    account must not come back as a new one).
  delete from inactivity_notices n where account_last_active(n.profile_id) > n.warned_at;

  for r in
    select p.id from profiles p
     where p.deleted_at is null and p.suspended_at is null and p.role <> 'admin'
       and account_last_active(p.id) < v_warn
       and not exists (select 1 from inactivity_notices n where n.profile_id = p.id)
  loop
    insert into inactivity_notices (profile_id) values (r.id);
    perform notify_moderation(r.id, 'Kontoen din slettes om 30 dager',
      'Du har ikke brukt MinNabo på lenge. Åpne appen innen 30 dager hvis du vil beholde kontoen.', '/');
    v_warned := v_warned + 1;
  end loop;

  for r in
    select p.id from profiles p join inactivity_notices n on n.profile_id = p.id
     where p.deleted_at is null and p.suspended_at is null and p.role <> 'admin'
       and n.warned_at < v_grace
       and account_last_active(p.id) < v_old
  loop
    -- delete_my_account works on the signed-in person: act as the account for this call
    perform set_config('request.jwt.claim.sub', r.id::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', r.id, 'role', 'authenticated')::text, true);
    begin
      perform delete_my_account('Ikke brukt på 24 måneder');
      v_deleted := v_deleted + 1;
    exception when others then
      raise warning 'retention: could not delete inactive account %: %', r.id, sqlerrm;
    end;
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '', true);
    delete from inactivity_notices where profile_id = r.id;
  end loop;

  return jsonb_build_object('messages', v_messages, 'listings', v_listings, 'photos', v_photos,
    'reports', v_reports, 'noShows', v_no_shows, 'notifications', v_notifications,
    'warned', v_warned, 'deleted', v_deleted);
end $$;


--
-- Name: schedule_message(uuid, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.schedule_message(p_conversation uuid, p_text text, p_send_at timestamp with time zone) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_id uuid;
begin
  if not is_participant(p_conversation) then raise exception 'Fant ikke samtalen.'; end if;
  if p_send_at < now() + interval '1 minute' or p_send_at > now() + interval '14 days' then
    raise exception 'Velg et tidspunkt fra om et minutt til om 14 dager.';
  end if;
  if (select count(*) from scheduled_messages where author_id = auth.uid() and sent_at is null and cancelled_at is null) >= 20 then
    raise exception 'Du har mange planlagte meldinger. Vent til noen er sendt.';
  end if;
  insert into scheduled_messages (conversation_id, author_id, text, send_at)
    values (p_conversation, auth.uid(), left(trim(p_text), 4000), p_send_at) returning id into v_id;
  return v_id;
end $$;


--
-- Name: search_my_messages(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.search_my_messages(p_query text) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(x order by x."createdAt" desc), '[]'::json) from (
    select m.id as "messageId", m.conversation_id as "conversationId", m.author_id as "authorId", m.created_at as "createdAt",
           case when m.text ilike '%' || p_query || '%' then m.text else m.transcript end as "text",
           m.kind::text as kind
      from messages m join conversation_participants cp on cp.conversation_id = m.conversation_id and cp.profile_id = auth.uid()
     where char_length(trim(p_query)) >= 2 and m.deleted_at is null
       and (m.text ilike '%' || trim(p_query) || '%' or m.transcript ilike '%' || trim(p_query) || '%')
     order by m.created_at desc limit 50) x;
$$;


--
-- Name: send_agreement_reminders(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_agreement_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  a record;
  v_n int := 0;
  v_now_local timestamp := now() at time zone 'Europe/Oslo';
  v_local timestamp;
  v_clock text;
  v_days int;
begin
  -- the evening before + about an hour before
  for a in
    select s.proposal_id, s.scheduled_at, p.from_profile_id, p.to_profile_id, l.title
      from agreement_snapshots s
      join proposals p on p.id = s.proposal_id
      join listings l on l.id = s.listing_id
     where s.cancelled_at is null and p.status::text = 'ACCEPTED'
       and s.scheduled_at is not null
       and s.scheduled_at > now() + interval '10 minutes'
       and s.scheduled_at < now() + interval '36 hours'
  loop
    v_local := a.scheduled_at at time zone 'Europe/Oslo';
    v_clock := to_char(v_local, 'HH24:MI');

    if a.scheduled_at <= now() + interval '65 minutes' then
      insert into agreement_reminders (proposal_id, kind, for_time)
        values (a.proposal_id, 'HOUR', a.scheduled_at) on conflict do nothing;
      if found then
        insert into notifications (profile_id, kind, title, body, route)
          select x, 'AGREED_TIME', 'Snart tid for oppdraget',
                 '«' || a.title || '» starter kl. ' || v_clock || '.', '/avtale/' || a.proposal_id
            from unnest(array[a.from_profile_id, a.to_profile_id]) x;
        v_n := v_n + 1;
      end if;
    elsif v_local::date = v_now_local::date + 1 and extract(hour from v_now_local) >= 18 then
      insert into agreement_reminders (proposal_id, kind, for_time)
        values (a.proposal_id, 'EVE', a.scheduled_at) on conflict do nothing;
      if found then
        insert into notifications (profile_id, kind, title, body, route)
          select x, 'AGREED_TIME', 'Husk avtalen i morgen',
                 '«' || a.title || '» i morgen kl. ' || v_clock || '.', '/avtale/' || a.proposal_id
            from unnest(array[a.from_profile_id, a.to_profile_id]) x;
        v_n := v_n + 1;
      end if;
    end if;
  end loop;

  -- a repeating oppdrag: two days before the next round is due, the poster is asked
  for a in
    select s.proposal_id, p.to_profile_id, p.from_profile_id, l.title, t.recurrence::text as recurrence,
           max(c.confirmed_at) as done_at,
           (select split_part(display_name, ' ', 1) from profiles where id = p.from_profile_id) as helper
      from agreement_snapshots s
      join proposals p on p.id = s.proposal_id
      join listings l on l.id = s.listing_id
      join task_details t on t.listing_id = l.id
      join completion_confirmations c on c.agreement_proposal_id = s.proposal_id
     where t.recurrence is not null and s.cancelled_at is null
       and l.status::text in ('COMPLETED','REVIEWED')
     group by s.proposal_id, p.to_profile_id, p.from_profile_id, l.title, t.recurrence
    having count(*) >= 2 and max(c.confirmed_at) > now() - interval '45 days'
  loop
    v_days := case a.recurrence when 'WEEKLY' then 7 when 'BIWEEKLY' then 14 else 30 end;
    if a.done_at + make_interval(days => v_days - 2) <= now()
       and extract(hour from v_now_local) between 9 and 20
       and not exists (select 1 from listings x where x.repeat_of = a.proposal_id) then
      insert into agreement_reminders (proposal_id, kind, for_time)
        values (a.proposal_id, 'REPEAT', a.done_at) on conflict do nothing;
      if found then
        insert into notifications (profile_id, kind, title, body, route)
          values (a.to_profile_id, 'AGREED_TIME', 'Tid for neste gang?',
                  '«' || a.title || '» ' ||
                  case a.recurrence when 'WEEKLY' then 'gjentas hver uke' when 'BIWEEKLY' then 'gjentas annenhver uke' else 'gjentas hver måned' end ||
                  '. Be ' || coalesce(a.helper, 'naboen') || ' om hjelp igjen.',
                  '/avtale/' || a.proposal_id);
        v_n := v_n + 1;
      end if;
    end if;
  end loop;
  return v_n;
end $$;


--
-- Name: send_community_reminders(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_community_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r record; v int := 0;
begin
  for r in
    select n.id, n.title, n.event_at, n.author_id, s.profile_id
      from noticeboard_posts n
      join (select notice_id, profile_id from notice_signups
            union select id, author_id from noticeboard_posts where is_dugnad) s on s.notice_id = n.id
     where n.is_dugnad and n.done_at is null and n.hidden_at is null
       and n.event_at > now() and n.event_at <= now() + interval '24 hours'
       and not exists (select 1 from dugnad_reminders d where d.notice_id = n.id and d.profile_id = s.profile_id)
  loop
    insert into dugnad_reminders (notice_id, profile_id) values (r.id, r.profile_id);
    insert into notifications (profile_id, kind, title, body, route)
      values (r.profile_id, 'NOTICE_REPLY'::text::notification_kind, 'Dugnad i morgen',
              '«' || r.title || '» · kl. ' || to_char(r.event_at at time zone 'Europe/Oslo', 'HH24:MI'),
              '/oppslagstavle?oppslag=' || r.id);
    v := v + 1;
  end loop;
  return v;
end $$;


--
-- Name: send_daily_match_digest(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_daily_match_digest() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r record; v_n int := 0;
begin
  for r in
    select p.id, p.municipality, count(l.id)::int as n
      from profiles p
      join profile_settings s on s.profile_id = p.id and coalesce((s.notification_prefs->>'matchDaily')::boolean, false)
      join listings l on l.municipality = any(kommune_group(p.municipality))
                     and l.type::text = 'TASK_REQUEST' and listing_publicly_visible(l)
                     and l.created_at > now() - interval '24 hours' and l.owner_id <> p.id
                     and (coalesce(cardinality(p.category_slugs), 0) = 0 or l.category_slug = any(p.category_slugs))
     where p.municipality is not null and p.deleted_at is null and p.suspended_at is null
       and coalesce(p.available_for_jobs, true) and not coalesce(p.paused, false)
     group by p.id, p.municipality
  loop
    insert into notifications (profile_id, kind, title, body, route)
      values (r.id, 'NEW_MATCH'::text::notification_kind,
              case when r.n = 1 then '1 nytt oppdrag i ' else r.n || ' nye oppdrag i ' end || r.municipality || ' i dag',
              'Se hva naboene trenger hjelp til.', '/');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;


--
-- Name: send_feature_reminders(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_feature_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r record; v int := 0; v_now timestamp := now() at time zone 'Europe/Oslo'; v_today date := (now() at time zone 'Europe/Oslo')::date;
begin
  -- arrangementer that aren't dugnad (dugnad has its own reminder, 0090): within the next 24 hours
  for r in
    select n.id, n.title, n.event_at, x.profile_id
      from noticeboard_posts n
      join (select notice_id, profile_id from notice_signups
            union select id, author_id from noticeboard_posts where event_type is not null) x on x.notice_id = n.id
     where n.event_type is not null and not n.is_dugnad and n.done_at is null and n.hidden_at is null
       and n.event_at > now() and n.event_at <= now() + interval '24 hours'
  loop
    if remind_once('event:' || r.id, r.profile_id,
                   case when (r.event_at at time zone 'Europe/Oslo')::date = v_today then 'I dag: ' else 'I morgen: ' end || r.title,
                   'Kl. ' || to_char(r.event_at at time zone 'Europe/Oslo', 'HH24:MI') || '. Se hvem som kommer i oppslaget.',
                   '/oppslagstavle?oppslag=' || r.id) then
      v := v + 1;
    end if;
  end loop;

  -- utlån, from 18:00 the evening before pickup: both of them
  if extract(hour from v_now) >= 18 then
    for r in
      select q.id, q.borrower_id, q.reply, i.owner_id, i.title
        from lend_requests q join lend_items i on i.id = q.item_id
       where q.status = 'ACCEPTED' and q.from_date = v_today + 1
    loop
      if remind_once('lend-pickup:' || r.id, r.borrower_id, 'Du låner ' || r.title || ' i morgen',
                     coalesce('«' || r.reply || '»', 'Husk å avtale henting med ' || coalesce(first_name(r.owner_id), 'eieren') || '.'),
                     '/utlan?fane=foresporsler') then
        v := v + 1;
      end if;
      if remind_once('lend-pickup:' || r.id, r.owner_id, r.title || ' lånes ut i morgen',
                     coalesce(first_name(r.borrower_id), 'Naboen') || ' henter den.', '/utlan?fane=foresporsler') then
        v := v + 1;
      end if;
    end loop;
  end if;

  -- utlån, from 09:00 on the last day: the borrower
  if extract(hour from v_now) >= 9 then
    for r in
      select q.id, q.borrower_id, i.title, i.owner_id
        from lend_requests q join lend_items i on i.id = q.item_id
       where q.status = 'ACCEPTED' and q.to_date = v_today
    loop
      if remind_once('lend-return:' || r.id, r.borrower_id, 'Husk å levere ' || r.title || ' tilbake',
                     'Den skal tilbake til ' || coalesce(first_name(r.owner_id), 'eieren') || ' i dag.', '/utlan?fane=foresporsler') then
        v := v + 1;
      end if;
    end loop;
  end if;

  -- avstemning closed in the last two days: the author gets the result
  for r in
    select n.id, n.title, n.author_id, n.poll_options,
           (select count(*) from notice_votes w where w.notice_id = n.id) as votes,
           (select w.option_index from notice_votes w where w.notice_id = n.id
             group by w.option_index order by count(*) desc, w.option_index limit 1) as top
      from noticeboard_posts n
     where n.poll_options is not null and n.hidden_at is null
       and n.poll_closes_at <= now() and n.poll_closes_at > now() - interval '2 days'
  loop
    if remind_once('poll:' || r.id, r.author_id, 'Avstemningen er ferdig',
                   '«' || r.title || '» · ' || case when r.votes = 0 then 'Ingen stemte.'
                     else r.poll_options[r.top + 1] || ' fikk flest stemmer (' || r.votes || ' stemte).' end,
                   '/oppslagstavle?oppslag=' || r.id) then
      v := v + 1;
    end if;
  end loop;
  return v;
end $$;


--
-- Name: send_listing_reminders(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_listing_reminders() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  r record;
  v_now text := oslo_hhmm(now());
  v_no_offers int := 0; v_pending int := 0; v_expiry int := 0; v_follow int := 0;
begin
  if v_now < '10:00' or v_now >= '20:00' then return '{}'::jsonb; end if;

  -- no tilbud in 48 hours
  for r in
    select l.id, l.owner_id, l.title from listings l
     where l.type = 'TASK_REQUEST'
       and l.status::text in ('PUBLISHED','RECEIVING_OFFERS')
       and l.created_at < now() - interval '48 hours'
       and l.created_at > now() - interval '21 days'
       and l.invited_profile_id is null
       and not coalesce(l.pending_review, false) and not l.admin_hidden
       and not exists (select 1 from proposals p where p.listing_id = l.id)
       and not exists (select 1 from listing_reminders x where x.kind = 'NO_OFFERS' and x.subject_id = l.id)
  loop
    insert into listing_reminders (kind, subject_id, profile_id) values ('NO_OFFERS', r.id, r.owner_id);
    perform notify(r.owner_id, 'OFFER_CHANGED', 'Ingen tilbud ennå',
      '«' || r.title || '»: et bilde eller en justert pris kan hjelpe. Se tipsene.',
      '/oppdrag/' || r.id || '?tips=1');
    v_no_offers := v_no_offers + 1;
  end loop;

  -- tilbud waiting for an answer: one message per person, however many tilbud
  for r in
    select p.to_profile_id as owner_id, count(*)::int as n, array_agg(p.id) as ids
      from proposals p
     where p.status in ('SENT','REVISION_PENDING')
       and p.created_at < now() - interval '24 hours'
       and (p.expires_at is null or p.expires_at > now())
       and not exists (select 1 from listing_reminders x where x.kind = 'PENDING' and x.subject_id = p.id)
     group by p.to_profile_id
  loop
    insert into listing_reminders (kind, subject_id, profile_id)
      select 'PENDING', unnest(r.ids), r.owner_id;
    perform notify(r.owner_id, 'NEW_OFFER',
      case when r.n = 1 then 'Du har et tilbud som venter på svar' else 'Du har ' || r.n || ' tilbud som venter på svar' end,
      'Naboene venter. Et raskt svar, også et nei, setter de pris på.',
      '/tilbud');
    v_pending := v_pending + 1;
  end loop;

  -- runs out soon: both sides hear it, once
  for r in
    select p.id, p.from_profile_id, p.to_profile_id, l.title, first_name(p.from_profile_id) as sender
      from proposals p
      join listings l on l.id = p.listing_id
     where p.status in ('SENT','REVISION_PENDING')
       and p.expires_at > now() and p.expires_at <= now() + interval '30 hours'
       and not exists (select 1 from listing_reminders x where x.kind = 'EXPIRY' and x.subject_id = p.id)
  loop
    insert into listing_reminders (kind, subject_id, profile_id) values ('EXPIRY', r.id, r.to_profile_id);
    perform notify(r.to_profile_id, 'OFFER_CHANGED', 'Tilbudet fra ' || coalesce(r.sender, 'naboen') || ' utløper snart',
      '«' || r.title || '»: svar før det går ut.', '/tilbud/' || r.id);
    perform notify(r.from_profile_id, 'OFFER_CHANGED', 'Tilbudet ditt utløper snart',
      '«' || r.title || '»: du kan endre tilbudet for å forlenge det.', '/tilbud/' || r.id);
    v_expiry := v_expiry + 1;
  end loop;

  -- three days after a finished job, to the person who got help
  for r in
    select p.id, p.to_profile_id, l.title
      from proposals p
      join listings l on l.id = p.listing_id
      join completion_confirmations c on c.agreement_proposal_id = p.id
     where p.status = 'ACCEPTED'
       and not is_youth(p.to_profile_id)
       and not exists (select 1 from listing_reminders x where x.kind = 'FOLLOW_UP' and x.subject_id = p.id)
     group by p.id, p.to_profile_id, l.title
    having count(*) >= 2
       and max(c.confirmed_at) < now() - interval '3 days'
       and max(c.confirmed_at) > timestamptz '2026-11-06 00:00+01'
  loop
    insert into listing_reminders (kind, subject_id, profile_id) values ('FOLLOW_UP', r.id, r.to_profile_id);
    perform notify(r.to_profile_id, 'JOB_DAY', 'Alt i orden etter jobben?',
      '«' || r.title || '»: oppdaget du noe i etterkant, kan du si fra her.',
      '/avtale/' || r.id || '?etterkant=1');
    v_follow := v_follow + 1;
  end loop;

  return jsonb_build_object('noOffers', v_no_offers, 'pending', v_pending, 'expiry', v_expiry,
                            'followUp', v_follow);
end $$;


--
-- Name: send_proposal(uuid, uuid, bigint, text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_proposal(p_conversation_id uuid, p_listing_id uuid, p_price_minor bigint, p_message text, p_scheduled_text text, p_caveats text, p_client_token text) RETURNS public.proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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


--
-- Name: send_repeat_visit_reminders(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_repeat_visit_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare a record; v_n int := 0; v_next timestamptz; v_local timestamp; v_now_local timestamp := now() at time zone 'Europe/Oslo';
begin
  for a in
    select s.proposal_id, s.scheduled_at, s.repeat_until, p.from_profile_id, p.to_profile_id, l.title
      from agreement_snapshots s join proposals p on p.id = s.proposal_id join listings l on l.id = s.listing_id
     where s.repeat_every_days is not null and s.repeat_ended_at is null and s.cancelled_at is null and p.status::text = 'ACCEPTED'
  loop
    -- the season is over
    if a.repeat_until is not null and a.repeat_until < v_now_local::date then
      update agreement_snapshots set repeat_ended_at = now() where proposal_id = a.proposal_id;
      insert into notifications (profile_id, kind, title, body, route)
        select x, 'AGREED_TIME', 'Sesongen er over', '«' || a.title || '». Fullfør avtalen og gi en vurdering.', '/avtale/' || a.proposal_id
          from unnest(array[a.from_profile_id, a.to_profile_id]) x;
      v_n := v_n + 1;
      continue;
    end if;
    v_next := next_agreement_visit(a.proposal_id, now() + interval '10 minutes');
    if v_next is null or v_next = a.scheduled_at or v_next > now() + interval '36 hours' then continue; end if;
    v_local := v_next at time zone 'Europe/Oslo';
    if v_local::date = v_now_local::date + 1 and extract(hour from v_now_local) >= 18 then
      insert into agreement_reminders (proposal_id, kind, for_time) values (a.proposal_id, 'EVE', v_next) on conflict do nothing;
      if found then
        insert into notifications (profile_id, kind, title, body, route)
          select x, 'AGREED_TIME', 'Husk den faste avtalen i morgen',
                 '«' || a.title || '» i morgen kl. ' || to_char(v_local, 'HH24:MI') || '.', '/avtale/' || a.proposal_id
            from unnest(array[a.from_profile_id, a.to_profile_id]) x;
        v_n := v_n + 1;
      end if;
    end if;
  end loop;
  return v_n;
end $$;


--
-- Name: send_review_reminders(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_review_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  a record;
  v_party uuid;
  v_other uuid;
  v_first text;
  v_n int := 0;
  v_hour int := extract(hour from now() at time zone 'Europe/Oslo');
begin
  if v_hour < 10 or v_hour >= 20 then return 0; end if;

  for a in
    select s.proposal_id, p.from_profile_id, p.to_profile_id, l.title, max(c.confirmed_at) as done_at
      from agreement_snapshots s
      join proposals p on p.id = s.proposal_id
      join listings l on l.id = s.listing_id
      join completion_confirmations c on c.agreement_proposal_id = s.proposal_id
     where s.cancelled_at is null
     group by s.proposal_id, p.from_profile_id, p.to_profile_id, l.title
    having count(*) >= 2
       and max(c.confirmed_at) <= now() - interval '20 hours'
       and max(c.confirmed_at) > now() - interval '9 days'
  loop
    foreach v_party in array array[a.from_profile_id, a.to_profile_id] loop
      v_other := case when v_party = a.from_profile_id then a.to_profile_id else a.from_profile_id end;
      continue when is_youth(v_party);
      continue when exists (select 1 from profiles where id = v_party and deleted_at is not null);
      continue when exists (select 1 from reviews r where r.agreement_proposal_id = a.proposal_id and r.from_profile_id = v_party);

      insert into review_reminders (proposal_id, profile_id) values (a.proposal_id, v_party) on conflict do nothing;
      continue when not found;

      select split_part(display_name, ' ', 1) into v_first from profiles where id = v_other;
      -- REVIEW_RECEIVED: the «Vurderinger» switch in Varslinger covers it
      insert into notifications (profile_id, kind, title, body, route)
        values (v_party, 'REVIEW_RECEIVED', 'Hvordan gikk det?',
                '«' || a.title || '» med ' || coalesce(nullif(v_first, ''), 'naboen') ||
                ' er fullført. Gi en vurdering – trykk på stjernene.',
                '/vurder/' || a.proposal_id);
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;


--
-- Name: send_scheduled_messages(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_scheduled_messages() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r scheduled_messages; v_n int := 0;
begin
  for r in select * from scheduled_messages where sent_at is null and cancelled_at is null and send_at <= now() order by send_at for update skip locked loop
    begin
      if exists (select 1 from conversation_participants where conversation_id = r.conversation_id and profile_id = r.author_id) then
        insert into messages (conversation_id, author_id, kind, text) values (r.conversation_id, r.author_id, 'TEXT', r.text);
      end if;
      update scheduled_messages set sent_at = now() where id = r.id;
      v_n := v_n + 1;
    exception when others then
      -- blocked since, or the conversation is gone: never try again
      update scheduled_messages set cancelled_at = now() where id = r.id;
    end;
  end loop;
  return v_n;
end $$;


--
-- Name: thank_cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.thank_cards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    proposal_id uuid NOT NULL,
    from_profile_id uuid NOT NULL,
    to_profile_id uuid NOT NULL,
    card text NOT NULL,
    message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT thank_cards_card_check CHECK ((card = ANY (ARRAY['STRONG'::text, 'KIND'::text, 'SAVED'::text, 'PRECISE'::text, 'TIDY'::text]))),
    CONSTRAINT thank_cards_message_check CHECK (((message IS NULL) OR (char_length(message) <= 200)))
);


--
-- Name: send_thank_card(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.send_thank_card(p_proposal_id uuid, p_card text, p_message text) RETURNS public.thank_cards
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; v_to uuid; v_name text; v_message text := nullif(btrim(coalesce(p_message, '')), ''); c thank_cards; v_done int;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if is_youth(v_me) then raise exception 'Takkekort er låst for ungdomskontoer.' using errcode = '42501'; end if;
  select * into p from proposals where id = p_proposal_id;
  if not found or v_me not in (p.from_profile_id, p.to_profile_id) then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  select count(*) into v_done from completion_confirmations where agreement_proposal_id = p.id;
  if p.status <> 'ACCEPTED' or v_done < 2 then raise exception 'Du kan takke når jobben er fullført.'; end if;
  if has_banned_word(v_message) then raise exception 'Teksten inneholder ord som ikke er tillatt.'; end if;
  v_to := case when v_me = p.from_profile_id then p.to_profile_id else p.from_profile_id end;

  insert into thank_cards (proposal_id, from_profile_id, to_profile_id, card, message)
    values (p.id, v_me, v_to, p_card, v_message)
    on conflict (proposal_id, from_profile_id) do update set card = excluded.card, message = excluded.message
    returning * into c;
  v_name := first_name(v_me);
  perform notify(v_to, 'REVIEW_RECEIVED', coalesce(v_name, 'En nabo') || ' sendte deg et takkekort',
    coalesce(v_message, 'Se det på profilen din.'), '/profil');
  return c;
end $$;


--
-- Name: set_agreement_repeat(uuid, integer, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_agreement_repeat(p_proposal uuid, p_every integer, p_until date DEFAULT NULL::date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; s agreement_snapshots; v_other uuid; v_title text; v_word text;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into p from proposals where id = p_proposal;
  if not found or v_me not in (p.from_profile_id, p.to_profile_id) then raise exception 'Fant ikke avtalen.'; end if;
  select * into s from agreement_snapshots where proposal_id = p_proposal;
  if not found or p.status::text <> 'ACCEPTED' or s.cancelled_at is not null then raise exception 'Avtalen er ikke aktiv.'; end if;
  if s.scheduled_at is null then raise exception 'Avtal første gang først, så kan den gjentas.'; end if;
  if p_every not in (7, 14, 28) then raise exception 'Velg hver uke, annenhver uke eller hver fjerde uke.'; end if;
  if p_until is not null and p_until < (s.scheduled_at at time zone 'Europe/Oslo')::date then
    raise exception 'Sluttdatoen må være etter første gang.';
  end if;
  update agreement_snapshots set repeat_every_days = p_every, repeat_until = p_until, repeat_set_by = v_me, repeat_ended_at = null
   where proposal_id = p_proposal;
  v_other := case when v_me = p.from_profile_id then p.to_profile_id else p.from_profile_id end;
  select title into v_title from listings where id = p.listing_id;
  v_word := case p_every when 7 then 'hver uke' when 14 then 'annenhver uke' else 'hver fjerde uke' end;
  insert into notifications (profile_id, kind, title, body, route)
    values (v_other, 'AGREED_TIME', coalesce(first_name(v_me), 'Naboen') || ' gjorde avtalen fast',
            '«' || coalesce(v_title, 'Oppdrag') || '» gjentas ' || v_word || '.', '/avtale/' || p_proposal);
end $$;


--
-- Name: set_available_today(boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_available_today(p_on boolean) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update profiles set available_on = case when p_on then (now() at time zone 'Europe/Oslo')::date else null end where id = auth.uid();
$$;


--
-- Name: set_chat_settings(date, text, boolean, boolean, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_chat_settings(p_away_until date DEFAULT NULL::date, p_away_message text DEFAULT NULL::text, p_clear_away boolean DEFAULT false, p_read_receipts boolean DEFAULT NULL::boolean, p_hide_online boolean DEFAULT NULL::boolean, p_auto_archive boolean DEFAULT NULL::boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if p_away_until is not null and (p_away_until < current_date or p_away_until > current_date + 90) then
    raise exception 'Velg en dato de neste 90 dagene.';
  end if;
  insert into profile_settings (profile_id) values (v_me) on conflict (profile_id) do nothing;
  update profile_settings set
    away_until = case when p_clear_away then null else coalesce(p_away_until, away_until) end,
    away_message = case when p_clear_away then null else coalesce(left(trim(p_away_message), 300), away_message) end,
    read_receipts = coalesce(p_read_receipts, read_receipts),
    hide_online = coalesce(p_hide_online, hide_online),
    auto_archive = coalesce(p_auto_archive, auto_archive),
    updated_at = now()
  where profile_id = v_me;
  if p_read_receipts is not null then
    update conversation_participants set share_reads = p_read_receipts where profile_id = v_me;
  end if;
  -- away: my «Tilbyr hjelp» posts rest meanwhile; back: they open again
  if p_away_until is not null then
    insert into away_paused_listings (listing_id, profile_id, was)
      select id, owner_id, status::text from listings
       where owner_id = v_me and type::text = 'SERVICE_OFFER' and status::text in ('ACTIVE', 'PUBLISHED')
      on conflict (listing_id) do nothing;
    update listings set status = 'PAUSED' where id in (select listing_id from away_paused_listings where profile_id = v_me);
  elsif p_clear_away then
    perform restore_away_listings(v_me);
  end if;
end $$;


--
-- Name: set_conversation_archived(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_conversation_archived(p_conversation_id uuid, p_archived boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update conversation_participants
     set archived_at = case when p_archived then now() else null end
   where conversation_id = p_conversation_id and profile_id = auth.uid();
  if not found then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
end $$;


--
-- Name: set_conversation_flags(uuid, boolean, timestamp with time zone, boolean, timestamp with time zone, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_conversation_flags(p_conversation uuid, p_pinned boolean DEFAULT NULL::boolean, p_snooze_until timestamp with time zone DEFAULT NULL::timestamp with time zone, p_clear_snooze boolean DEFAULT false, p_muted_until timestamp with time zone DEFAULT NULL::timestamp with time zone, p_clear_mute boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not is_participant(p_conversation) then raise exception 'Fant ikke samtalen.'; end if;
  if p_pinned is not null and p_pinned
     and (select count(*) from conversation_participants where profile_id = auth.uid() and pinned_at is not null and conversation_id <> p_conversation) >= 5 then
    raise exception 'Du kan feste 5 samtaler. Løsne en først.';
  end if;
  update conversation_participants set
    pinned_at = case when p_pinned is null then pinned_at when p_pinned then now() else null end,
    snoozed_until = case when p_clear_snooze then null else coalesce(p_snooze_until, snoozed_until) end,
    muted_until = case when p_clear_mute then null else coalesce(p_muted_until, muted_until) end
  where conversation_id = p_conversation and profile_id = auth.uid();
end $$;


--
-- Name: set_conversation_muted(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_conversation_muted(p_conversation_id uuid, p_muted boolean) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update conversation_participants set muted = p_muted
   where conversation_id = p_conversation_id and profile_id = auth.uid();
$$;


--
-- Name: set_dugnad_signup(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_dugnad_signup(p_notice_id uuid, p_join boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_name text; v_count int;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into n from noticeboard_posts where id = p_notice_id and hidden_at is null;
  if not found or not n.is_dugnad then raise exception 'Fant ikke dugnaden.'; end if;
  if n.neighbourhood_id is not null and not is_nabolag_member(n.neighbourhood_id) then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;

  if p_join then
    if n.done_at is not null or (n.event_at is not null and n.event_at < now()) then
      raise exception 'Dugnaden er over.';
    end if;
    insert into notice_signups (notice_id, profile_id) values (p_notice_id, v_me) on conflict do nothing;
    if found and n.author_id <> v_me then
      v_name := first_name(v_me);
      insert into notifications (profile_id, kind, title, body, route)
        values (n.author_id, 'NOTICE_REPLY'::text::notification_kind, coalesce(v_name, 'En nabo') || ' blir med på dugnaden',
                '«' || n.title || '»', '/oppslagstavle?oppslag=' || n.id);
    end if;
  else
    delete from notice_signups where notice_id = p_notice_id and profile_id = v_me;
  end if;
  select count(*)::int into v_count from notice_signups where notice_id = p_notice_id;
  return v_count;
end $$;


--
-- Name: set_event_rsvp(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_event_rsvp(p_notice uuid, p_status text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_new boolean;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into n from noticeboard_posts where id = p_notice and hidden_at is null;
  if not found or (n.event_type is null and not n.is_dugnad) then raise exception 'Fant ikke arrangementet.'; end if;
  if n.neighbourhood_id is not null and not is_nabolag_member(n.neighbourhood_id) then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p_status is null then
    delete from notice_signups where notice_id = p_notice and profile_id = v_me;
  else
    if p_status not in ('GOING','MAYBE') then raise exception 'Ugyldig svar.'; end if;
    if n.done_at is not null or (n.event_at is not null and n.event_at < now()) then raise exception 'Arrangementet er over.'; end if;
    v_new := not exists (select 1 from notice_signups where notice_id = p_notice and profile_id = v_me);
    insert into notice_signups (notice_id, profile_id, status) values (p_notice, v_me, p_status)
      on conflict (notice_id, profile_id) do update set status = excluded.status;
    if v_new and p_status = 'GOING' and n.author_id <> v_me then
      insert into notifications (profile_id, kind, title, body, route)
        values (n.author_id, 'NOTICE_REPLY'::text::notification_kind, coalesce(first_name(v_me), 'En nabo') || ' kommer',
                '«' || n.title || '»', '/oppslagstavle?oppslag=' || n.id);
    end if;
  end if;
  return json_build_object(
    'going', (select count(*) from notice_signups where notice_id = p_notice and status = 'GOING'),
    'maybe', (select count(*) from notice_signups where notice_id = p_notice and status = 'MAYBE'));
end $$;


--
-- Name: set_helper_status(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_helper_status(p_proposal_id uuid, p_status text, p_place text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals := helper_agreement(p_proposal_id); v_text text;
begin
  if p_status not in ('ON_THE_WAY', 'ARRIVED') then raise exception 'Ugyldig status.'; end if;
  update agreement_snapshots
     set helper_status = p_status,
         helper_status_at = now(),
         helper_confirmed_at = coalesce(helper_confirmed_at, now()),
         -- only «framme» carries a place; «på vei» clears an old one
         helper_status_place = case when p_status = 'ARRIVED' then nullif(left(btrim(coalesce(p_place, '')), 80), '') end
   where proposal_id = p.id;
  v_text := first_name(p.from_profile_id) || case p_status when 'ON_THE_WAY' then ' er på vei' else ' er framme' end;
  insert into messages (conversation_id, author_id, kind, text) values (p.conversation_id, p.from_profile_id, 'SYSTEM', v_text);
  perform notify(p.to_profile_id, 'JOB_DAY', v_text, 'kl. ' || oslo_hhmm(now()), '/avtale/' || p.id);
end $$;


--
-- Name: set_nabolag_intro(uuid, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_nabolag_intro(p_nabolag uuid, p_intro text, p_show_as_new boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update neighbourhood_members set intro = left(trim(coalesce(p_intro, '')), 140), show_as_new = coalesce(p_show_as_new, false)
   where neighbourhood_id = p_nabolag and profile_id = auth.uid();
  if not found then raise exception 'Du er ikke med i dette nabolaget.'; end if;
end $$;


--
-- Name: set_nabolag_rules(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_nabolag_rules(p_nabolag uuid, p_rules text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not (is_nabolag_host(p_nabolag) or is_admin()) then raise exception 'Bare verter kan endre reglene.' using errcode = '42501'; end if;
  update neighbourhoods set rules = left(trim(coalesce(p_rules, '')), 1200) where id = p_nabolag;
end $$;


--
-- Name: set_notice_metoo(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_notice_metoo(p_notice uuid, p_on boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_n int;
begin
  select * into n from noticeboard_posts where id = p_notice;
  if not found or v_me is null or n.hidden_at is not null then raise exception 'Fant ikke oppslaget.'; end if;
  if n.neighbourhood_id is not null and not is_nabolag_member(n.neighbourhood_id) and n.author_id <> v_me then
    raise exception 'Fant ikke oppslaget.';
  end if;
  if p_on then
    insert into notice_metoo (notice_id, profile_id) values (p_notice, v_me) on conflict do nothing;
    -- a strømbrudd others confirm stays up a little longer
    update noticeboard_posts set expires_at = greatest(expires_at, now() + interval '3 hours')
     where id = p_notice and topic = 'OUTAGE' and done_at is null;
  else
    delete from notice_metoo where notice_id = p_notice and profile_id = v_me;
  end if;
  select count(*) into v_n from notice_metoo where notice_id = p_notice;
  return v_n;
end $$;


--
-- Name: set_pinned_message(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_pinned_message(p_conversation uuid, p_message uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not is_participant(p_conversation) then
    raise exception 'Fant ikke samtalen.';
  end if;
  if p_message is not null and not exists (
    select 1 from messages where id = p_message and conversation_id = p_conversation and deleted_at is null
  ) then
    raise exception 'Fant ikke meldingen.';
  end if;
  -- the old pin first: the unique index allows only one per conversation
  update messages set pinned = false where conversation_id = p_conversation and pinned and id is distinct from p_message;
  if p_message is not null then
    update messages set pinned = true where id = p_message;
  end if;
end $$;


--
-- Name: set_proposal_extras(uuid, timestamp with time zone, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_proposal_extras(p_proposal_id uuid, p_scheduled_at timestamp with time zone, p_duration_text text) RETURNS public.proposals
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p proposals;
begin
  select * into p from proposals where id = p_proposal_id for update;
  if not found or p.from_profile_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p.status not in ('SENT','REVISION_PENDING') then raise exception 'Tilbudet kan ikke endres nå.'; end if;
  update proposals set scheduled_at = p_scheduled_at, duration_text = nullif(trim(p_duration_text), '')
   where id = p.id returning * into p;
  return p;
end $$;


--
-- Name: set_report_attachment(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_report_attachment(p_report_id uuid, p_path text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if p_path is null or split_part(p_path, '/', 1) <> auth.uid()::text then
    raise exception 'Ugyldig vedlegg.' using errcode = '42501';
  end if;
  update reports set attachment_path = p_path
   where id = p_report_id and by_profile_id = auth.uid();
  if not found then raise exception 'Fant ikke rapporten.'; end if;
end $$;


--
-- Name: setting_bool(text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.setting_bool(p_key text, p_default boolean) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select (value #>> '{}')::boolean from public.app_settings where key = p_key), p_default)
$$;


--
-- Name: setting_int(text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.setting_int(p_key text, p_default integer) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key), p_default)
$$;


--
-- Name: settle_reservation(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.settle_reservation(p_notice uuid, p_taken boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts; v_cur uuid;
begin
  select * into n from noticeboard_posts where id = p_notice;
  if not found or n.author_id <> v_me then raise exception 'Fant ikke oppslaget.'; end if;
  select profile_id into v_cur from notice_reservations where notice_id = p_notice and status = 'OFFERED';
  if v_cur is null then raise exception 'Ingen står først i køen.'; end if;
  if p_taken then
    update notice_reservations set status = 'TAKEN' where notice_id = p_notice and profile_id = v_cur;
    update noticeboard_posts set done_at = now() where id = p_notice and done_at is null;
    return v_cur;
  end if;
  update notice_reservations set status = 'SKIPPED' where notice_id = p_notice and profile_id = v_cur;
  insert into notifications (profile_id, kind, title, body, route)
    values (v_cur, 'NOTICE_REPLY'::text::notification_kind, 'Den gikk videre', '«' || n.title || '» gikk til neste i køen.', '/oppslagstavle?oppslag=' || p_notice);
  return offer_next_reservation(p_notice);
end $$;


--
-- Name: share_address(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.share_address(p_conversation uuid, p_address text, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid();
begin
  if not is_participant(p_conversation) then raise exception 'Fant ikke samtalen.'; end if;
  if conversation_agreement(p_conversation) is null then
    raise exception 'Del adressen først når dere har en avtale.';
  end if;
  update shared_addresses set revoked_at = now() where conversation_id = p_conversation and from_profile_id = v_me and revoked_at is null;
  insert into shared_addresses (conversation_id, from_profile_id, address, note) values (p_conversation, v_me, trim(p_address), nullif(trim(p_note), ''));
  insert into messages (conversation_id, author_id, kind, text) values (p_conversation, v_me, 'SYSTEM', first_name(v_me) || ' delte adressen sin');
end $$;


--
-- Name: shared_contact(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.shared_contact(p_profile_id uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with me as (select auth.uid() as id),
  deal as (
    -- the newest accepted tilbud between the caller and this profile
    select pr.id, l.status::text as listing_status
      from proposals pr
      join listings l on l.id = pr.listing_id, me
     where pr.status = 'ACCEPTED'
       and ((pr.from_profile_id = me.id and pr.to_profile_id = p_profile_id)
         or (pr.to_profile_id = me.id and pr.from_profile_id = p_profile_id))
  ),
  access as (
    select (select id from me) is not null and (p_profile_id = (select id from me) or exists (select 1 from deal)) as phone_ok,
           (select id from me) is not null and (p_profile_id = (select id from me)
             or exists (select 1 from deal where listing_status not in ('COMPLETED', 'REVIEWED', 'CANCELLED', 'REMOVED'))) as notes_ok
  )
  select json_build_object(
    'phone', case when a.phone_ok then (select phone from profile_private where profile_id = p_profile_id) end,
    'homeNotes', case when a.notes_ok then (select notes from profile_home_notes where profile_id = p_profile_id) end)
  from access a;
$$;


--
-- Name: shared_listing_joiners(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.shared_listing_joiners(p_listing uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'count', (select count(*) from listing_joiners where listing_id = p_listing),
    'mine', exists (select 1 from listing_joiners where listing_id = p_listing and profile_id = auth.uid()),
    'people', case when exists (select 1 from listings where id = p_listing and owner_id = auth.uid())
                     or exists (select 1 from proposals where listing_id = p_listing and from_profile_id = auth.uid())
                   then coalesce((select json_agg(json_build_object('name', first_name(j.profile_id), 'note', j.note) order by j.created_at)
                                    from listing_joiners j where j.listing_id = p_listing), '[]'::json)
                   else '[]'::json end);
$$;


--
-- Name: snow_alert(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.snow_alert(p_kommune text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_day date := (now() at time zone 'Europe/Oslo')::date; v_helpers int := 0; v_posters int := 0;
begin
  insert into snow_alerts (kommune, day) values (p_kommune, v_day) on conflict do nothing;
  if not found then return 0; end if;

  insert into notifications (profile_id, kind, title, body, route)
  select p.id, 'NEW_MATCH'::text::notification_kind, 'Det er meldt snø i natt',
         'Naboene i ' || p_kommune || ' kan trenge hjelp til å måke.', '/oppdrag-liste?category=snomaking'
    from profiles p
   where p.municipality = p_kommune and p.deleted_at is null and p.suspended_at is null
     and not coalesce(p.paused, false) and coalesce(p.available_for_jobs, true)
     and 'snomaking' = any(p.category_slugs);
  get diagnostics v_helpers = row_count;

  insert into notifications (profile_id, kind, title, body, route)
  select distinct p.id, 'NEW_MATCH'::text::notification_kind, 'Det er meldt snø i natt',
         'Trenger du måkehjelp? Legg ut oppdraget i kveld, så er det gjort i morgen tidlig.', '/legg-ut?kategori=snomaking'
    from profiles p
    join listings l on l.owner_id = p.id and l.category_slug = 'snomaking' and l.type = 'TASK_REQUEST'
   where p.municipality = p_kommune and p.deleted_at is null and p.suspended_at is null
     and not is_youth(p.id)
     and not coalesce(p.paused, false)
     and not ('snomaking' = any(p.category_slugs));
  get diagnostics v_posters = row_count;
  return v_helpers + v_posters;
end $$;


--
-- Name: conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    listing_id uuid,
    last_message_at timestamp with time zone DEFAULT now() NOT NULL,
    last_message_preview text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    notice_id uuid,
    notice_title text,
    notice_place text
);


--
-- Name: start_conversation_for_listing(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.start_conversation_for_listing(p_listing_id uuid) RETURNS public.conversations
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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


--
-- Name: start_conversation_for_notice(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.start_conversation_for_notice(p_notice_id uuid) RETURNS public.conversations
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n noticeboard_posts; v_me uuid := auth.uid(); v_conv conversations;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  if is_youth(v_me) then
    raise exception 'Dette er ikke tilgjengelig for ungdomskontoer.' using errcode = '42501';
  end if;
  select * into n from noticeboard_posts where id = p_notice_id and hidden_at is null;
  if not found then raise exception 'Fant ikke oppslaget.'; end if;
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


--
-- Name: business_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.business_profiles (
    profile_id uuid NOT NULL,
    org_nr text NOT NULL,
    company_name text NOT NULL,
    contact_person text NOT NULL,
    email text NOT NULL,
    phone text NOT NULL,
    status public.business_status DEFAULT 'PENDING'::public.business_status NOT NULL,
    category_slugs text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_at timestamp with time zone,
    rejection_reason text,
    decided_by_staff text
);


--
-- Name: submit_business_profile(text, text, text, text, text, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.submit_business_profile(p_org_nr text, p_company_name text, p_contact_person text, p_email text, p_phone text, p_category_slugs text[]) RETURNS public.business_profiles
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare b business_profiles;
begin
  insert into business_profiles (profile_id, org_nr, company_name, contact_person,
      email, phone, category_slugs, status)
    values (auth.uid(), p_org_nr, p_company_name, p_contact_person, p_email, p_phone,
      coalesce(p_category_slugs,'{}'), 'PENDING')
  on conflict (profile_id) do update set
    org_nr = excluded.org_nr, company_name = excluded.company_name,
    contact_person = excluded.contact_person, email = excluded.email,
    phone = excluded.phone, category_slugs = excluded.category_slugs,
    status = 'PENDING', decided_at = null, created_at = now()
  returning * into b;
  return b;
end $$;


--
-- Name: submit_police_certificate(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.submit_police_certificate(p_path text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_old text;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if is_youth(v_me) then raise exception 'Ikke tilgjengelig for ungdomskontoer.' using errcode = '42501'; end if;
  if split_part(p_path, '/', 1) <> v_me::text then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  select file_path into v_old from police_certificates where profile_id = v_me;
  if v_old is not null then perform queue_file_purge('police-certificates', v_old); end if;
  insert into police_certificates (profile_id, status, file_path, submitted_at, decided_at, rejection_reason)
    values (v_me, 'PENDING', p_path, now(), null, null)
  on conflict (profile_id) do update
    set status = 'PENDING', file_path = excluded.file_path, submitted_at = now(), decided_at = null, rejection_reason = null;
end $$;


--
-- Name: submit_report(text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.submit_report(p_target_type text, p_target_id text, p_reason text, p_details text) RETURNS public.reports
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_recent int; r reports;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  select count(*) into v_recent from reports
   where by_profile_id = v_me and created_at > now() - interval '1 minute';
  perform rate_check(v_recent, 3, 'rapporter');
  insert into reports (target_type, target_id, reason, details, by_profile_id)
    values (p_target_type::report_target, p_target_id, p_reason, nullif(p_details,''), v_me)
  returning * into r;
  return r;
end $$;


--
-- Name: submit_review(uuid, integer, text, text[], boolean, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.submit_review(p_agreement_proposal_id uuid, p_rating integer, p_comment text, p_tags text[] DEFAULT '{}'::text[], p_recommends boolean DEFAULT NULL::boolean, p_image_paths text[] DEFAULT '{}'::text[]) RETURNS public.reviews
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); p proposals; v_to uuid; v_done int; v_row reviews; v_path text;
begin
  select * into p from proposals where id = p_agreement_proposal_id;
  if not found then raise exception 'Fant ikke avtalen.'; end if;
  if v_me is null or v_me not in (p.from_profile_id, p.to_profile_id) then raise exception 'Ikke tilgang.'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Velg mellom 1 og 5 stjerner.'; end if;

  select count(*) into v_done from completion_confirmations
   where agreement_proposal_id = p_agreement_proposal_id;
  if v_done < 2 then raise exception 'Oppdraget er ikke fullført ennå.'; end if;

  if exists (select 1 from reviews
              where agreement_proposal_id = p_agreement_proposal_id and from_profile_id = v_me) then
    raise exception 'Du har allerede vurdert denne avtalen.';
  end if;
  if cardinality(coalesce(p_image_paths, '{}')) > 4 then raise exception 'Du kan legge ved høyst 4 bilder.'; end if;
  -- only photos from your own folder
  foreach v_path in array coalesce(p_image_paths, '{}') loop
    if v_path not like v_me::text || '/%' then raise exception 'Ugyldig bilde.'; end if;
  end loop;

  v_to := case when v_me = p.from_profile_id then p.to_profile_id else p.from_profile_id end;
  insert into reviews (agreement_proposal_id, listing_id, from_profile_id, to_profile_id, rating, comment, tags, recommends, image_paths)
  values (p_agreement_proposal_id, p.listing_id, v_me, v_to, p_rating, nullif(p_comment, ''), coalesce(p_tags, '{}'),
          p_recommends, coalesce(p_image_paths, '{}'))
  returning * into v_row;

  update listings set status = 'REVIEWED' where id = p.listing_id and status = 'COMPLETED';
  return v_row;
end $$;


--
-- Name: support_project(uuid, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.support_project(p_project uuid, p_on boolean, p_show_name boolean DEFAULT false) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_n int;
begin
  if not exists (select 1 from community_projects where id = p_project and hidden_at is null and closed_at is null) then
    raise exception 'Fant ikke prosjektet.';
  end if;
  if p_on then
    insert into project_supporters (project_id, profile_id, show_name) values (p_project, v_me, coalesce(p_show_name, false))
      on conflict (project_id, profile_id) do update set show_name = excluded.show_name;
  else
    delete from project_supporters where project_id = p_project and profile_id = v_me;
  end if;
  select count(*) into v_n from project_supporters where project_id = p_project;
  return v_n;
end $$;


--
-- Name: support_round(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.support_round() RETURNS text
    LANGUAGE sql STABLE
    AS $$ select to_char(now() at time zone 'Europe/Oslo', 'YYYY-"K"Q') $$;


--
-- Name: support_vote_state(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.support_vote_state(p_municipality text) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select json_build_object(
    'round', support_round(),
    'mine', (select organisation_id from support_votes where round = support_round() and municipality = p_municipality and profile_id = auth.uid()),
    'counts', coalesce((select json_object_agg(organisation_id, n) from (
                 select organisation_id, count(*) n from support_votes where round = support_round() and municipality = p_municipality
                  group by organisation_id) x), '{}'::json),
    'goal', (select json_build_object('goalKr', goal_kr, 'collectedKr', collected_kr) from donation_goals where municipality = p_municipality));
$$;


--
-- Name: sync_suspension_ban(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_suspension_ban() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'auth'
    AS $$
begin
  if new.suspended_at is distinct from old.suspended_at then
    update auth.users
       set banned_until = case when new.suspended_at is not null then 'infinity'::timestamptz end
     where id = new.id;
    if new.suspended_at is not null then
      -- end existing sessions so refresh tokens stop working right away
      delete from auth.refresh_tokens where user_id = new.id::text;
      delete from auth.sessions where user_id = new.id;
    end if;
  end if;
  return new;
end $$;


--
-- Name: take_event_item(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.take_event_item(p_item uuid, p_take boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); i event_items; v_taken int;
begin
  select * into i from event_items where id = p_item;
  if not found or not can_see_notice(i.notice_id) then raise exception 'Fant ikke oppgaven.'; end if;
  if not p_take then delete from event_item_takers where item_id = p_item and profile_id = v_me; return; end if;
  select count(*) into v_taken from event_item_takers where item_id = p_item and profile_id <> v_me;
  if v_taken >= coalesce(i.needed, 1) then raise exception 'Noen har allerede tatt denne.'; end if;
  insert into event_item_takers (item_id, profile_id) values (p_item, v_me) on conflict do nothing;
end $$;


--
-- Name: task_details_derive(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_details_derive() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.wizard is not null then
    new.scheduled_days := wizard_days(new.wizard, current_date);
  end if;
  return new;
end $$;


--
-- Name: task_details_helpers(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_details_helpers() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare v_n int; v_taken int;
begin
  if new.wizard is null or coalesce(new.wizard->>'helpers', '') !~ '^\d+$' then return new; end if;
  v_n := least(greatest((new.wizard->>'helpers')::int, 1), 20);
  -- never below the helpers already agreed with
  select count(*) into v_taken from proposals where listing_id = new.listing_id and status = 'ACCEPTED';
  update listings set helpers_needed = greatest(v_n, v_taken)
   where id = new.listing_id and helpers_needed is distinct from greatest(v_n, v_taken);
  return new;
end $_$;


--
-- Name: thank_partner(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.thank_partner(p_partner uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_n integer;
begin
  if v_me is null then raise exception 'Ikke innlogget.'; end if;
  if not partner_is_visible(p_partner) then raise exception 'Fant ikke partneren.'; end if;
  insert into partner_thanks (partner_id, profile_id) values (p_partner, v_me)
  on conflict do nothing;
  select count(*) into v_n from partner_thanks where partner_id = p_partner;
  return v_n;
end $$;


--
-- Name: tidy_old_notices(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tidy_old_notices() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_n int := 0; r record;
begin
  -- ask
  for r in select id, author_id, title from noticeboard_posts
            where kind::text in ('GIVEAWAY', 'LOST_FOUND') and done_at is null and hidden_at is null
              and still_asked_at is null and greatest(created_at, coalesce(kept_at, created_at)) < now() - interval '14 days'
  loop
    update noticeboard_posts set still_asked_at = now() where id = r.id;
    perform notify(r.author_id, 'NOTICE_REPLY', 'Er oppslaget fortsatt aktuelt?',
      '«' || r.title || '». Svar innen 7 dager, ellers avslutter vi det for deg.', '/oppslagstavle?oppslag=' || r.id);
    v_n := v_n + 1;
  end loop;
  -- close
  for r in select id, author_id, title from noticeboard_posts
            where done_at is null and still_asked_at is not null and still_asked_at < now() - interval '7 days'
  loop
    update noticeboard_posts set done_at = now(), auto_closed = true where id = r.id;
    perform notify(r.author_id, 'NOTICE_REPLY', 'Oppslaget er avsluttet',
      '«' || r.title || '» er avsluttet. Du kan åpne det igjen når du vil.', '/oppslagstavle?oppslag=' || r.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;


--
-- Name: tilbud_pause_until(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tilbud_pause_until(p_profile uuid) RETURNS timestamp with time zone
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with strikes as (
    select coalesce(n.decided_at, n.counts_at) as at
      from no_show_reports n
     where n.reported_id = p_profile and n.weight >= 1
       and (n.status = 'COUNTED' or (n.status = 'PENDING' and n.counts_at <= now()))
       and coalesce(n.decided_at, n.counts_at) > now() - interval '90 days'
  )
  select case
    when count(*) >= 3 then max(at) + interval '30 days'
    when count(*) = 2  then max(at) + interval '14 days'
  end
  from strikes
  having count(*) >= 2 and max(at) + case when count(*) >= 3 then interval '30 days' else interval '14 days' end > now()
$$;


--
-- Name: toggle_area_photo_like(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.toggle_area_photo_like(p_photo uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_n int;
begin
  if not exists (select 1 from area_photos where id = p_photo and hidden_at is null) then raise exception 'Fant ikke bildet.'; end if;
  if exists (select 1 from area_photo_likes where photo_id = p_photo and profile_id = v_me) then
    delete from area_photo_likes where photo_id = p_photo and profile_id = v_me;
  else
    insert into area_photo_likes (photo_id, profile_id) values (p_photo, v_me);
  end if;
  select count(*) into v_n from area_photo_likes where photo_id = p_photo;
  return v_n;
end $$;


--
-- Name: toggle_comment_like(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.toggle_comment_like(p_comment uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_n int;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  if not exists (select 1 from notice_comments c join noticeboard_posts n on n.id = c.notice_id
                  where c.id = p_comment and n.hidden_at is null
                    and (n.neighbourhood_id is null or is_nabolag_member(n.neighbourhood_id) or n.author_id = v_me)) then
    raise exception 'Fant ikke svaret.';
  end if;
  if exists (select 1 from notice_comment_likes where comment_id = p_comment and profile_id = v_me) then
    delete from notice_comment_likes where comment_id = p_comment and profile_id = v_me;
  else
    insert into notice_comment_likes (comment_id, profile_id) values (p_comment, v_me);
  end if;
  select count(*) into v_n from notice_comment_likes where comment_id = p_comment;
  return v_n;
end $$;


--
-- Name: toggle_endorsement(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.toggle_endorsement(p_target_id uuid, p_skill text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if exists (
    select 1 from skill_endorsements
    where target_id = p_target_id and endorser_id = auth.uid() and skill = p_skill
  ) then
    delete from skill_endorsements
    where target_id = p_target_id and endorser_id = auth.uid() and skill = p_skill;
  else
    insert into skill_endorsements (target_id, endorser_id, skill)
    values (p_target_id, auth.uid(), p_skill);
  end if;
end;
$$;


--
-- Name: toggle_follow(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.toggle_follow(p_followed_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if exists (select 1 from follows where follower_id = auth.uid() and followed_id = p_followed_id) then
    delete from follows where follower_id = auth.uid() and followed_id = p_followed_id;
  else
    insert into follows (follower_id, followed_id) values (auth.uid(), p_followed_id);
  end if;
end;
$$;


--
-- Name: toggle_message_reaction(uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.toggle_message_reaction(p_message_id uuid, p_emoji text, p_profile_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_conversation uuid;
  v_members uuid[];
  v_current jsonb;
  v_people jsonb;
begin
  -- you can only react as yourself
  if auth.uid() is null or p_profile_id is distinct from auth.uid() then
    raise exception 'Ikke tilgang.';
  end if;

  select conversation_id into v_conversation from messages where id = p_message_id;
  if v_conversation is null then
    raise exception 'Fant ikke meldingen.';
  end if;

  select array_agg(profile_id) into v_members
  from conversation_participants where conversation_id = v_conversation;

  if not (p_profile_id = any (v_members)) then
    raise exception 'Ikke tilgang.';
  end if;

  select reactions into v_current from messages where id = p_message_id for update;
  v_people := coalesce(v_current -> p_emoji, '[]'::jsonb);

  if v_people @> to_jsonb(p_profile_id::text) then
    v_people := (select coalesce(jsonb_agg(x), '[]'::jsonb)
                 from jsonb_array_elements(v_people) x
                 where x <> to_jsonb(p_profile_id::text));
  else
    v_people := v_people || to_jsonb(p_profile_id::text);
  end if;

  if jsonb_array_length(v_people) = 0 then
    v_current := v_current - p_emoji;
  else
    v_current := jsonb_set(v_current, array[p_emoji], v_people, true);
  end if;

  update messages set reactions = v_current where id = p_message_id;
  return v_current;
end;
$$;


--
-- Name: tool_booked_days(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tool_booked_days(p_notice_id uuid) RETURNS TABLE(from_date date, to_date date)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select d.from_date, d.to_date from lend_items i, lend_busy_days(i.id) d where i.notice_id = p_notice_id;
$$;


--
-- Name: touch_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin new.updated_at = now(); return new; end $$;


--
-- Name: unregister_push_token(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.unregister_push_token(p_token text) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  delete from push_tokens where token = p_token and profile_id = auth.uid();
$$;


--
-- Name: update_job_workspace(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_job_workspace(p_proposal_id uuid, p_action jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_kind text := p_action ->> 'kind';
  v_ws job_workspaces;
  v_who text := nullif(p_action ->> 'who', '');
  v_payer text := coalesce(nullif(p_action ->> 'payer', ''), 'CLIENT');
  v_phase text := coalesce(nullif(p_action ->> 'phase', ''), 'DURING');
begin
  if not exists (select 1 from proposals p
                  where p.id = p_proposal_id
                    and (p.from_profile_id = auth.uid() or p.to_profile_id = auth.uid())) then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  if v_who is not null and v_who not in ('CLIENT','HELPER') then v_who := null; end if;
  if v_payer not in ('CLIENT','HELPER','HELPER_OUTLAY') then v_payer := 'CLIENT'; end if;
  if v_phase not in ('BEFORE','AFTER','DURING') then v_phase := 'DURING'; end if;

  insert into job_workspaces (proposal_id) values (p_proposal_id)
  on conflict (proposal_id) do nothing;
  select * into v_ws from job_workspaces where proposal_id = p_proposal_id for update;

  if v_kind = 'addChecklist' then
    update job_workspaces set checklist = checklist || jsonb_strip_nulls(jsonb_build_object(
      'id', gen_random_uuid(), 'text', p_action ->> 'text', 'done', false, 'who', v_who))
      where proposal_id = p_proposal_id;
  elsif v_kind = 'setChecklistWho' then
    update job_workspaces set checklist = (
      select coalesce(jsonb_agg(case when c ->> 'id' = p_action ->> 'itemId'
        then jsonb_strip_nulls((c - 'who') || jsonb_build_object('who', v_who)) else c end), '[]'::jsonb)
      from jsonb_array_elements(checklist) c)
      where proposal_id = p_proposal_id;
  elsif v_kind = 'toggleChecklist' then
    update job_workspaces set checklist = (
      select coalesce(jsonb_agg(case when c ->> 'id' = p_action ->> 'itemId'
        then jsonb_set(c, '{done}', to_jsonb(not (c ->> 'done')::boolean)) else c end), '[]'::jsonb)
      from jsonb_array_elements(checklist) c)
      where proposal_id = p_proposal_id;
  elsif v_kind = 'removeChecklist' then
    update job_workspaces set checklist = (
      select coalesce(jsonb_agg(c), '[]'::jsonb) from jsonb_array_elements(checklist) c
      where c ->> 'id' <> p_action ->> 'itemId')
      where proposal_id = p_proposal_id;
  elsif v_kind = 'addMaterial' then
    update job_workspaces set materials = materials || jsonb_build_object(
      'id', gen_random_uuid(), 'label', p_action ->> 'label',
      'amountKr', coalesce((p_action ->> 'amountKr')::numeric, 0), 'payer', v_payer)
      where proposal_id = p_proposal_id;
  elsif v_kind = 'removeMaterial' then
    update job_workspaces set materials = (
      select coalesce(jsonb_agg(m), '[]'::jsonb) from jsonb_array_elements(materials) m
      where m ->> 'id' <> p_action ->> 'itemId')
      where proposal_id = p_proposal_id;
  elsif v_kind = 'addPhoto' then
    update job_workspaces set photos = photos || jsonb_strip_nulls(jsonb_build_object(
      'id', gen_random_uuid(), 'url', p_action ->> 'url', 'phase', v_phase,
      'caption', nullif(trim(p_action ->> 'caption'), ''), 'at', now()))
      where proposal_id = p_proposal_id;
  elsif v_kind = 'removePhoto' then
    update job_workspaces set photos = (
      select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements(photos) p
      where p ->> 'id' <> p_action ->> 'itemId')
      where proposal_id = p_proposal_id;
  elsif v_kind = 'toggleTimer' then
    if v_ws.timer_started_at is null then
      -- start / continue: a running pause ends here
      update job_workspaces set
        timer_started_at = now(),
        first_started_at = coalesce(first_started_at, now()),
        paused_ms = paused_ms + case when paused_at is null then 0
                                     else (extract(epoch from (now() - paused_at)) * 1000)::bigint end,
        paused_at = null,
        timer_stopped_at = null
        where proposal_id = p_proposal_id;
    else
      -- pause
      update job_workspaces set
        timer_accum_ms = timer_accum_ms + (extract(epoch from (now() - v_ws.timer_started_at)) * 1000)::bigint,
        timer_started_at = null,
        paused_at = now()
        where proposal_id = p_proposal_id;
    end if;
  elsif v_kind = 'stopTimer' then
    update job_workspaces set
      timer_accum_ms = timer_accum_ms + case when timer_started_at is null then 0
                         else (extract(epoch from (now() - timer_started_at)) * 1000)::bigint end,
      timer_started_at = null,
      paused_ms = paused_ms + case when paused_at is null then 0
                                   else (extract(epoch from (now() - paused_at)) * 1000)::bigint end,
      paused_at = null,
      timer_stopped_at = now()
      where proposal_id = p_proposal_id;
  end if;

  update job_workspaces set updated_at = now() where proposal_id = p_proposal_id;
end;
$$;


--
-- Name: update_listing(uuid, text, text, public.price_mode, bigint, text, text, text, text, text, text, text, jsonb, text[], text, integer, bigint, integer, jsonb, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_listing(p_listing_id uuid, p_title text, p_category_slug text, p_price_mode public.price_mode, p_price_minor bigint, p_municipality text, p_place text, p_description text, p_equipment text, p_meeting_note text, p_duration_text text, p_scheduled_text text, p_intake jsonb, p_images text[], p_offer_audience text, p_max_distance_km integer, p_private_estimate_minor bigint, p_estimated_minutes integer, p_wizard jsonb, p_urgent_until timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  l listings; v_offerer uuid;
  v_old_when text; v_old_desc text; v_old_mode text; v_old_price bigint;
  v_changes text[] := '{}'; v_what text;
begin
  select * into l from listings where id = p_listing_id for update;
  if not found or l.owner_id <> auth.uid() then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  -- what it looked like, so the people with a tilbud can be told what changed
  select scheduled_text, description into v_old_when, v_old_desc from task_details where listing_id = p_listing_id;
  v_old_mode := l.price_mode::text;
  v_old_price := l.price_amount_minor;
  if l.status not in ('DRAFT','PUBLISHED','RECEIVING_OFFERS','ACTIVE','PAUSED','EXPIRED') then
    raise exception 'Oppdraget kan ikke endres etter at et tilbud er godtatt.';
  end if;
  if length(trim(p_title)) < 5 then raise exception 'Tittelen må ha minst 5 tegn.'; end if;

  update listings set
    title = trim(p_title),
    category_slug = p_category_slug,
    price_mode = p_price_mode,
    price_amount_minor = p_price_minor,
    municipality = p_municipality,
    place = p_place,
    offer_audience = coalesce(p_offer_audience, 'ALL'),
    max_distance_km = p_max_distance_km,
    estimated_minutes = p_estimated_minutes,
    urgent_until = p_urgent_until,
    status = case when l.status = 'EXPIRED' then 'PUBLISHED'::listing_status else l.status end,
    edited_at = now(),
    updated_at = now()
  where id = p_listing_id;

  insert into task_details (listing_id, description, equipment, meeting_note, duration_text,
      scheduled_text, intake, wizard)
    values (p_listing_id, p_description, nullif(p_equipment,''), nullif(p_meeting_note,''),
      nullif(p_duration_text,''), nullif(p_scheduled_text,''), coalesce(p_intake,'[]'::jsonb), p_wizard)
  on conflict (listing_id) do update set
    description = excluded.description, equipment = excluded.equipment,
    meeting_note = excluded.meeting_note, duration_text = excluded.duration_text,
    scheduled_text = excluded.scheduled_text, intake = excluded.intake, wizard = excluded.wizard;

  insert into listing_private (listing_id, private_estimate_minor)
    values (p_listing_id, p_private_estimate_minor)
  on conflict (listing_id) do update set private_estimate_minor = excluded.private_estimate_minor;

  if p_images is not null then
    delete from listing_images where listing_id = p_listing_id
      and not (storage_path = any(p_images));
    update listing_images li set ord = x.ord - 1
      from unnest(p_images) with ordinality as x(path, ord)
     where li.listing_id = p_listing_id and li.storage_path = x.path;
    insert into listing_images (listing_id, storage_path, ord)
      select p_listing_id, x.path, x.ord - 1 from unnest(p_images) with ordinality as x(path, ord)
       where not exists (select 1 from listing_images li
                          where li.listing_id = p_listing_id and li.storage_path = x.path);
  end if;

  if p_price_minor is distinct from v_old_price or p_price_mode::text <> v_old_mode then v_changes := v_changes || 'prisen'::text; end if;
  if nullif(p_scheduled_text, '') is distinct from v_old_when then v_changes := v_changes || 'tidspunktet'::text; end if;
  if p_place is distinct from l.place or p_municipality is distinct from l.municipality then v_changes := v_changes || 'stedet'::text; end if;
  if p_description is distinct from v_old_desc then v_changes := v_changes || 'beskrivelsen'::text; end if;
  if trim(p_title) is distinct from l.title then v_changes := v_changes || 'tittelen'::text; end if;
  -- an edit of photos or small details only: nothing a tilbud depends on
  if cardinality(v_changes) = 0 then return; end if;
  v_what := case cardinality(v_changes)
    when 1 then v_changes[1]
    else array_to_string(v_changes[1:cardinality(v_changes) - 1], ', ') || ' og ' || v_changes[cardinality(v_changes)] end;

  -- Everyone with an open offer hears what changed.
  for v_offerer in
    select distinct from_profile_id from proposals
     where listing_id = p_listing_id and status in ('SENT','REVISION_PENDING')
  loop
    perform notify(v_offerer, 'OFFER_CHANGED', 'Oppdraget er endret',
      '«' || trim(p_title) || '»: ' || v_what || ' er endret. Sjekk at tilbudet ditt fortsatt passer.',
      '/oppdrag/' || p_listing_id);
  end loop;
end $$;


--
-- Name: update_offer(uuid, text, text, public.price_mode, bigint, text, text, text, text[], text, integer[], text, integer, integer, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_offer(p_listing_id uuid, p_title text, p_category_slug text, p_price_mode public.price_mode, p_price_minor bigint, p_municipality text, p_place text, p_about text, p_services text[], p_availability_text text, p_available_weekdays integer[], p_equipment_text text, p_experience_months integer, p_max_distance_km integer, p_images text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare l listings;
begin
  select * into l from listings where id = p_listing_id for update;
  if not found or l.owner_id <> auth.uid() or l.type <> 'SERVICE_OFFER' then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  if length(trim(p_title)) < 5 then raise exception 'Tittelen må ha minst 5 tegn.'; end if;
  if length(trim(coalesce(p_about, ''))) < 20 then raise exception 'Fortell litt mer om hva du kan hjelpe med (minst 20 tegn).'; end if;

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


--
-- Name: vote_notice_poll(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.vote_notice_poll(p_notice uuid, p_option integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); n noticeboard_posts;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into n from noticeboard_posts where id = p_notice and hidden_at is null;
  if not found or n.poll_options is null then raise exception 'Fant ikke avstemningen.'; end if;
  if n.neighbourhood_id is not null and not is_nabolag_member(n.neighbourhood_id) then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if n.done_at is not null or (n.poll_closes_at is not null and n.poll_closes_at < now()) then raise exception 'Avstemningen er stengt.'; end if;
  if p_option is null then
    delete from notice_votes where notice_id = p_notice and profile_id = v_me;
    return;
  end if;
  if p_option < 0 or p_option >= array_length(n.poll_options, 1) then raise exception 'Ugyldig valg.'; end if;
  insert into notice_votes (notice_id, profile_id, option_index) values (p_notice, v_me, p_option)
    on conflict (notice_id, profile_id) do update set option_index = excluded.option_index, created_at = now();
end $$;


--
-- Name: vote_support(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.vote_support(p_org uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); o organisations;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into o from organisations where id = p_org and active;
  if not found then raise exception 'Fant ikke foreningen.'; end if;
  if (select municipality from profiles where id = v_me) is distinct from o.municipality then
    raise exception 'Du kan bare stemme i din egen kommune.';
  end if;
  insert into support_votes (round, municipality, organisation_id, profile_id) values (support_round(), o.municipality, p_org, v_me)
    on conflict (round, municipality, profile_id) do update set organisation_id = excluded.organisation_id, created_at = now();
end $$;


--
-- Name: wave_neighbour(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.wave_neighbour(p_nabolag uuid, p_to uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_me uuid := auth.uid(); v_place text;
begin
  if v_me is null or p_to = v_me then raise exception 'Velg en nabo.'; end if;
  if not is_nabolag_member(p_nabolag)
     or not exists (select 1 from neighbourhood_members where neighbourhood_id = p_nabolag and profile_id = p_to and show_as_new) then
    raise exception 'Fant ikke naboen.';
  end if;
  if exists (select 1 from blocks b where (b.by_profile_id = v_me and b.blocked_profile_id = p_to)
                                       or (b.by_profile_id = p_to and b.blocked_profile_id = v_me)) then
    raise exception 'Fant ikke naboen.';
  end if;
  insert into neighbour_waves (from_profile_id, to_profile_id) values (v_me, p_to) on conflict do nothing;
  if not found then return; end if;
  select place into v_place from neighbourhoods where id = p_nabolag;
  insert into notifications (profile_id, kind, title, body, route)
    values (p_to, 'NABOLAG_POST'::text::notification_kind, first_name(v_me) || ' sier hei 👋',
            'Velkommen til ' || coalesce(v_place, 'nabolaget') || '!', '/nabolag-info/' || p_nabolag);
end $$;


--
-- Name: weekly_digest(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.weekly_digest() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r record; v_sent int := 0; v_title text;
begin
  for r in
    select p.id, p.municipality,
           (select count(*) from listings l
             where l.municipality = p.municipality and l.type::text = 'TASK_REQUEST'
               and l.status::text in ('PUBLISHED', 'RECEIVING_OFFERS') and l.created_at > now() - interval '7 days'
               and l.owner_id <> p.id
               and not exists (select 1 from blocks b where (b.by_profile_id = p.id and b.blocked_profile_id = l.owner_id)
                                                         or (b.by_profile_id = l.owner_id and b.blocked_profile_id = p.id)))::int as jobs,
           (select count(*) from noticeboard_posts n
             where n.municipality = p.municipality and n.hidden_at is null and n.author_id <> p.id
               and n.created_at > now() - interval '7 days'
               and (n.neighbourhood_id is null or exists (select 1 from neighbourhood_members m
                                                          where m.neighbourhood_id = n.neighbourhood_id and m.profile_id = p.id)))::int as board
      from profiles p
     where p.municipality is not null and p.deleted_at is null and p.suspended_at is null
       and not exists (select 1 from notifications n
                        where n.profile_id = p.id and n.kind::text = 'NEW_MATCH' and n.created_at > now() - interval '6 days')
  loop
    if r.jobs < 2 and r.board < 2 then continue; end if;
    v_title := case
      when r.jobs >= 2 and r.board >= 2 then 'Nytt i ' || r.municipality || ' denne uka: ' || r.jobs || ' oppdrag og ' || r.board || ' oppslag'
      when r.jobs >= 2 then r.jobs || ' nye oppdrag i ' || r.municipality || ' denne uka'
      else 'Nytt i nabolaget denne uka: ' || r.board || ' oppslag' end;
    insert into notifications (profile_id, kind, title, body, route)
      values (r.id, case when r.jobs >= 2 then 'NEW_MATCH' else 'NABOLAG_POST' end::text::notification_kind,
              v_title, 'Se hva som skjer der du bor.', case when r.jobs >= 2 then '/' else '/fellesskap' end);
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end $$;


--
-- Name: wizard_days(jsonb, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.wizard_days(p_wizard jsonb, p_from date) RETURNS date[]
    LANGUAGE plpgsql STABLE
    AS $_$
declare v_days date[]; v_mode text := p_wizard->>'whenMode';
begin
  if p_wizard is null or jsonb_typeof(p_wizard->'days') is distinct from 'array' then return null; end if;
  select array_agg(d::date order by d) into v_days
    from jsonb_array_elements_text(p_wizard->'days') d
   where d ~ '^\d{4}-\d{2}-\d{2}$';
  if v_days is null then return null; end if;
  if v_mode = 'innen' then
    select array_agg(g::date) into v_days
      from generate_series(least(p_from, v_days[cardinality(v_days)]), v_days[cardinality(v_days)], interval '1 day') g;
  end if;
  return v_days;
exception when others then
  -- a form we can't read must never stop an oppdrag from being saved
  return null;
end $_$;


--
-- Name: youth_message_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.youth_message_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is not null and new.author_id = auth.uid() and new.kind::text <> 'SYSTEM'
     and is_youth(auth.uid())
     and not exists (select 1 from proposals p
                      where p.conversation_id = new.conversation_id
                        and p.from_profile_id = auth.uid())
     and not exists (select 1 from conversations c join listings l on l.id = c.listing_id
                      where c.id = new.conversation_id
                        and l.owner_id = auth.uid() and l.type::text = 'SERVICE_OFFER') then
    raise exception 'Gi et tilbud først – da kan dere skrive sammen.' using errcode = '42501';
  end if;
  return new;
end $$;


--
-- Name: youth_offer_category(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.youth_offer_category(p_slug text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $$
  select true;
$$;


--
-- Name: youth_role_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.youth_role_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.role = 'admin' and is_youth(new.id) then
    raise exception 'En ungdomskonto kan ikke være administrator.';
  end if;
  return new;
end $$;


--
-- Name: account_deletions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.account_deletions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: admin_audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_audit_log (
    id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    actor_id text,
    actor_email text,
    actor_role text,
    action text NOT NULL,
    target_type text,
    target_id text,
    before jsonb,
    after jsonb,
    ip inet,
    user_agent text
);


--
-- Name: admin_audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admin_audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admin_audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admin_audit_log_id_seq OWNED BY public.admin_audit_log.id;


--
-- Name: agreement_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agreement_reminders (
    proposal_id uuid NOT NULL,
    kind text NOT NULL,
    for_time timestamp with time zone NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT agreement_reminders_kind_check CHECK ((kind = ANY (ARRAY['EVE'::text, 'HOUR'::text, 'REPEAT'::text])))
);


--
-- Name: agreement_snapshots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agreement_snapshots (
    proposal_id uuid NOT NULL,
    listing_id uuid NOT NULL,
    price_amount_minor bigint NOT NULL,
    price_currency text DEFAULT 'NOK'::text NOT NULL,
    scheduled_text text,
    description text DEFAULT ''::text NOT NULL,
    caveats text,
    agreed_at timestamp with time zone DEFAULT now() NOT NULL,
    cancelled_at timestamp with time zone,
    cancel_reason text,
    scheduled_at timestamp with time zone,
    duration_text text,
    cancelled_by uuid,
    helper_confirmed_at timestamp with time zone,
    helper_status text,
    helper_status_at timestamp with time zone,
    confirm_requested_at timestamp with time zone,
    owner_warned_at timestamp with time zone,
    helper_nudged_at timestamp with time zone,
    owner_silence_warned_at timestamp with time zone,
    helper_status_place text,
    repeat_every_days integer,
    repeat_until date,
    repeat_set_by uuid,
    repeat_ended_at timestamp with time zone,
    CONSTRAINT agreement_repeat_every_check CHECK (((repeat_every_days IS NULL) OR (repeat_every_days = ANY (ARRAY[7, 14, 28])))),
    CONSTRAINT agreement_snapshots_helper_status_check CHECK ((helper_status = ANY (ARRAY['ON_THE_WAY'::text, 'ARRIVED'::text]))),
    CONSTRAINT agreement_snapshots_helper_status_place_check CHECK (((helper_status_place IS NULL) OR (char_length(helper_status_place) <= 80)))
);


--
-- Name: agreement_visits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agreement_visits (
    proposal_id uuid NOT NULL,
    visit_at timestamp with time zone NOT NULL,
    done_at timestamp with time zone DEFAULT now() NOT NULL,
    done_by uuid
);


--
-- Name: ai_usage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_usage (
    id bigint NOT NULL,
    profile_id uuid NOT NULL,
    kind text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_usage_kind_check CHECK ((kind = ANY (ARRAY['PHOTO_DRAFT'::text, 'TRANSLATE'::text])))
);


--
-- Name: ai_usage_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.ai_usage ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.ai_usage_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: app_secrets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_secrets (
    key text NOT NULL,
    value text NOT NULL
);


--
-- Name: app_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_settings (
    key text NOT NULL,
    value jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text
);


--
-- Name: area_photo_likes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.area_photo_likes (
    photo_id uuid NOT NULL,
    profile_id uuid NOT NULL
);


--
-- Name: area_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.area_photos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid,
    municipality text NOT NULL,
    path text NOT NULL,
    caption text DEFAULT ''::text NOT NULL,
    hidden_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT area_photos_caption_check CHECK ((char_length(caption) <= 80))
);


--
-- Name: away_paused_listings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.away_paused_listings (
    listing_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    was text NOT NULL
);


--
-- Name: away_replies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.away_replies (
    conversation_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    away_until date NOT NULL
);


--
-- Name: banned_words; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.banned_words (
    word text NOT NULL,
    CONSTRAINT banned_words_word_check CHECK (((word = lower(word)) AND (word ~ '^[a-zæøå]+$'::text)))
);


--
-- Name: blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blocks (
    by_profile_id uuid NOT NULL,
    blocked_profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: buddy_signups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.buddy_signups (
    profile_id uuid NOT NULL,
    program text NOT NULL,
    role text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    paired_at timestamp with time zone,
    CONSTRAINT buddy_signups_note_check CHECK ((char_length(note) <= 300)),
    CONSTRAINT buddy_signups_program_check CHECK ((program = ANY (ARRAY['SPRAKVENN'::text, 'VENNETJENESTE'::text]))),
    CONSTRAINT buddy_signups_role_check CHECK ((role = ANY (ARRAY['WANTS'::text, 'GIVES'::text])))
);


--
-- Name: business_tips; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.business_tips (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid,
    municipality text DEFAULT ''::text NOT NULL,
    name text NOT NULL,
    why text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT business_tips_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 100))),
    CONSTRAINT business_tips_why_check CHECK ((char_length(why) <= 400))
);


--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    slug text NOT NULL,
    label text NOT NULL,
    icon text NOT NULL,
    web_icon text,
    tile_bg text,
    icon_color text,
    active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: clubs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clubs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    type text,
    kommune text NOT NULL,
    org_nr text,
    active boolean DEFAULT true NOT NULL,
    suggested boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT clubs_org_nr_check CHECK ((org_nr ~ '^[0-9]{9}$'::text))
);


--
-- Name: community_projects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.community_projects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    author_id uuid NOT NULL,
    municipality text NOT NULL,
    neighbourhood_id uuid,
    kind text DEFAULT 'PROJECT'::text NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    steps text[] DEFAULT '{}'::text[] NOT NULL,
    steps_done integer DEFAULT 0 NOT NULL,
    sent_at timestamp with time zone,
    hidden_at timestamp with time zone,
    closed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT community_projects_body_check CHECK ((char_length(body) <= 1500)),
    CONSTRAINT community_projects_kind_check CHECK ((kind = ANY (ARRAY['PROJECT'::text, 'PROPOSAL'::text]))),
    CONSTRAINT community_projects_title_check CHECK (((char_length(title) >= 4) AND (char_length(title) <= 90)))
);


--
-- Name: consent_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.consent_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    terms boolean NOT NULL,
    privacy boolean NOT NULL,
    age boolean NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tips boolean DEFAULT false NOT NULL
);


--
-- Name: contact_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contact_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kind text NOT NULL,
    name text,
    company text,
    email text NOT NULL,
    subject text,
    message text,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    handled boolean DEFAULT false NOT NULL,
    handled_by text,
    handled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT contact_messages_kind_check CHECK ((kind = ANY (ARRAY['hjelp'::text, 'bedrift'::text, 'presse'::text, 'lag_forslag'::text])))
);


--
-- Name: conversation_participants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversation_participants (
    conversation_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    last_read_at timestamp with time zone DEFAULT '1970-01-01 01:00:00+01'::timestamp with time zone NOT NULL,
    muted boolean DEFAULT false NOT NULL,
    last_delivered_at timestamp with time zone DEFAULT '1970-01-01 01:00:00+01'::timestamp with time zone NOT NULL,
    archived_at timestamp with time zone,
    pinned_at timestamp with time zone,
    snoozed_until timestamp with time zone,
    muted_until timestamp with time zone,
    share_reads boolean DEFAULT true NOT NULL
);


--
-- Name: donation_goals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.donation_goals (
    municipality text NOT NULL,
    goal_kr integer NOT NULL,
    collected_kr integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT donation_goals_collected_kr_check CHECK ((collected_kr >= 0)),
    CONSTRAINT donation_goals_goal_kr_check CHECK ((goal_kr > 0))
);


--
-- Name: donation_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.donation_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    recipient text NOT NULL,
    amount_kr integer NOT NULL,
    period text NOT NULL,
    transferred_at timestamp with time zone DEFAULT now(),
    club_id uuid,
    status text DEFAULT 'transferred'::text NOT NULL,
    note text,
    reference text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organisation_id uuid,
    story_title text,
    story_body text,
    story_image_path text,
    municipality text,
    CONSTRAINT donation_records_status_check CHECK (((status = ANY (ARRAY['planned'::text, 'transferred'::text])) AND ((status = 'transferred'::text) = (transferred_at IS NOT NULL))))
);


--
-- Name: dugnad_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dugnad_reminders (
    notice_id uuid NOT NULL,
    profile_id uuid NOT NULL
);


--
-- Name: event_item_takers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_item_takers (
    item_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: event_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    notice_id uuid NOT NULL,
    label text NOT NULL,
    needed integer,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT event_items_label_check CHECK (((char_length(label) >= 1) AND (char_length(label) <= 60))),
    CONSTRAINT event_items_needed_check CHECK (((needed IS NULL) OR ((needed >= 1) AND (needed <= 50))))
);


--
-- Name: event_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_photos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    notice_id uuid NOT NULL,
    profile_id uuid,
    path text NOT NULL,
    hidden_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: feature_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feature_reminders (
    key text NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: follows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.follows (
    follower_id uuid NOT NULL,
    followed_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT follows_check CHECK ((follower_id <> followed_id))
);


--
-- Name: guardian_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.guardian_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    youth_id uuid NOT NULL,
    guardian_id uuid,
    code text,
    code_expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    linked_at timestamp with time zone
);


--
-- Name: held_pushes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.held_pushes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    route text,
    conversation_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: household_invites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.household_invites (
    code text NOT NULL,
    household_id uuid NOT NULL,
    created_by uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


--
-- Name: household_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.household_members (
    household_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: households; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.households (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: inactivity_notices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inactivity_notices (
    profile_id uuid NOT NULL,
    warned_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: invites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invites (
    invitee_id uuid NOT NULL,
    inviter_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: job_workspaces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_workspaces (
    proposal_id uuid NOT NULL,
    checklist jsonb DEFAULT '[]'::jsonb NOT NULL,
    materials jsonb DEFAULT '[]'::jsonb NOT NULL,
    timer_started_at timestamp with time zone,
    timer_accum_ms bigint DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    photos jsonb DEFAULT '[]'::jsonb NOT NULL,
    first_started_at timestamp with time zone,
    paused_at timestamp with time zone,
    paused_ms bigint DEFAULT 0 NOT NULL,
    timer_stopped_at timestamp with time zone
);


--
-- Name: kommune_waitlist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kommune_waitlist (
    profile_id uuid NOT NULL,
    kommune text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT kommune_waitlist_kommune_check CHECK (((length(TRIM(BOTH FROM kommune)) >= 2) AND (length(TRIM(BOTH FROM kommune)) <= 60)))
);


--
-- Name: kommuner; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kommuner (
    id integer NOT NULL,
    name text NOT NULL,
    region text NOT NULL,
    active boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL
);


--
-- Name: kommuner_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.kommuner_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: kommuner_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.kommuner_id_seq OWNED BY public.kommuner.id;


--
-- Name: listing_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_images (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    listing_id uuid NOT NULL,
    storage_path text NOT NULL,
    ord integer DEFAULT 0 NOT NULL
);


--
-- Name: listing_joiners; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_joiners (
    listing_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listing_joiners_note_check CHECK ((char_length(note) <= 120))
);


--
-- Name: listing_private; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_private (
    listing_id uuid NOT NULL,
    private_estimate_minor bigint,
    CONSTRAINT listing_private_private_estimate_minor_check CHECK ((private_estimate_minor >= 0))
);


--
-- Name: listing_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_reminders (
    kind text NOT NULL,
    subject_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listing_reminders_kind_check CHECK ((kind = ANY (ARRAY['NO_OFFERS'::text, 'PENDING'::text, 'EXPIRY'::text, 'FOLLOW_UP'::text])))
);


--
-- Name: listing_views; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_views (
    listing_id uuid NOT NULL,
    viewer_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: message_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.message_reads (
    conversation_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    last_read_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    author_id uuid NOT NULL,
    kind public.message_kind DEFAULT 'TEXT'::public.message_kind NOT NULL,
    text text DEFAULT ''::text NOT NULL,
    proposal_id uuid,
    attachment_path text,
    client_token text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reactions jsonb DEFAULT '{}'::jsonb NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    audio_ms integer,
    reply_to_id uuid,
    deleted_at timestamp with time zone,
    transcript text,
    translation_nb text,
    translation_from text,
    edited_at timestamp with time zone,
    attachment_kind text,
    file_name text,
    CONSTRAINT messages_attachment_kind_check CHECK (((attachment_kind IS NULL) OR (attachment_kind = ANY (ARRAY['VIDEO'::text, 'FILE'::text])))),
    CONSTRAINT messages_audio_ms_check CHECK (((audio_ms IS NULL) OR ((audio_ms >= 0) AND (audio_ms <= 180000)))),
    CONSTRAINT messages_file_name_check CHECK (((file_name IS NULL) OR (char_length(file_name) <= 120)))
);


--
-- Name: minnabo_broadcasts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.minnabo_broadcasts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kind text NOT NULL,
    title text,
    body text NOT NULL,
    poll_options text[],
    poll_closes_at timestamp with time zone,
    audience jsonb DEFAULT '{}'::jsonb NOT NULL,
    recipients integer DEFAULT 0 NOT NULL,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    actions jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT minnabo_broadcasts_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 2000))),
    CONSTRAINT minnabo_broadcasts_check CHECK (((kind <> 'POLL'::text) OR ((poll_options IS NOT NULL) AND ((array_length(poll_options, 1) >= 2) AND (array_length(poll_options, 1) <= 6))))),
    CONSTRAINT minnabo_broadcasts_kind_check CHECK ((kind = ANY (ARRAY['MESSAGE'::text, 'NEWS'::text, 'POLL'::text])))
);


--
-- Name: minnabo_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.minnabo_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    from_admin boolean NOT NULL,
    staff text,
    body text NOT NULL,
    broadcast_id uuid,
    reply_to_broadcast_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    image_path text,
    is_problem_report boolean DEFAULT false NOT NULL,
    actions jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT minnabo_messages_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 2000)))
);


--
-- Name: minnabo_poll_votes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.minnabo_poll_votes (
    broadcast_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    option integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: minnabo_broadcast_stats; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.minnabo_broadcast_stats AS
 SELECT id,
    kind,
    title,
    body,
    poll_options,
    poll_closes_at,
    audience,
    created_by,
    created_at,
    recipients,
    ( SELECT (count(*))::integer AS count
           FROM public.minnabo_messages m
          WHERE ((m.broadcast_id = b.id) AND (m.read_at IS NOT NULL))) AS read_count,
    ( SELECT (count(*))::integer AS count
           FROM public.minnabo_messages m
          WHERE (m.reply_to_broadcast_id = b.id)) AS reply_count,
    ( SELECT (count(*))::integer AS count
           FROM public.minnabo_poll_votes v
          WHERE (v.broadcast_id = b.id)) AS vote_count,
        CASE
            WHEN (kind = 'POLL'::text) THEN ( SELECT array_agg(( SELECT (count(*))::integer AS count
                       FROM public.minnabo_poll_votes v
                      WHERE ((v.broadcast_id = b.id) AND (v.option = o.i))) ORDER BY o.i) AS array_agg
               FROM generate_series(1, array_length(b.poll_options, 1)) o(i))
            ELSE NULL::integer[]
        END AS votes,
    actions
   FROM public.minnabo_broadcasts b;


--
-- Name: neighbour_waves; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.neighbour_waves (
    from_profile_id uuid NOT NULL,
    to_profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: neighbourhood_hosts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.neighbourhood_hosts (
    neighbourhood_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: neighbourhood_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.neighbourhood_members (
    neighbourhood_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL,
    intro text DEFAULT ''::text NOT NULL,
    show_as_new boolean DEFAULT false NOT NULL,
    CONSTRAINT neighbourhood_members_intro_check CHECK ((char_length(intro) <= 140))
);


--
-- Name: neighbourhoods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.neighbourhoods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    place text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    municipality text,
    active boolean DEFAULT true NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    rules text DEFAULT ''::text NOT NULL,
    CONSTRAINT neighbourhoods_rules_check CHECK ((char_length(rules) <= 1200))
);


--
-- Name: news_articles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.news_articles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    excerpt text,
    body_html text DEFAULT ''::text NOT NULL,
    category text NOT NULL,
    cover_color text DEFAULT '#EDF8D6'::text NOT NULL,
    cover_icon text,
    cover_image text,
    author_name text DEFAULT 'MinNabo-teamet'::text NOT NULL,
    reading_min integer,
    status text DEFAULT 'draft'::text NOT NULL,
    publish_at timestamp with time zone,
    published_at timestamp with time zone,
    show_in_app boolean DEFAULT false NOT NULL,
    partner_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    views integer DEFAULT 0 NOT NULL,
    helpful_yes integer DEFAULT 0 NOT NULL,
    helpful_no integer DEFAULT 0 NOT NULL,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT news_articles_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'scheduled'::text, 'published'::text, 'archived'::text])))
);


--
-- Name: news_public; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.news_public AS
 SELECT id,
    slug,
    title,
    excerpt,
    body_html,
    category,
    cover_color,
    cover_icon,
    cover_image,
    author_name,
    reading_min,
    published_at
   FROM public.news_articles
  WHERE ((status = 'published'::text) AND show_in_app);


--
-- Name: news_views; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.news_views (
    id bigint NOT NULL,
    article_id uuid NOT NULL,
    viewed_at timestamp with time zone DEFAULT now() NOT NULL,
    source text NOT NULL,
    viewer text,
    CONSTRAINT news_views_source_check CHECK ((source = ANY (ARRAY['web'::text, 'app'::text])))
);


--
-- Name: news_views_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.news_views ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.news_views_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: newsletter_subscribers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.newsletter_subscribers (
    email text NOT NULL,
    topics text[] DEFAULT '{}'::text[] NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    token text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    confirmed_at timestamp with time zone,
    CONSTRAINT newsletter_subscribers_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'confirmed'::text, 'unsubscribed'::text])))
);


--
-- Name: notice_comment_likes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_comment_likes (
    comment_id uuid NOT NULL,
    profile_id uuid NOT NULL
);


--
-- Name: notice_comments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_comments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    notice_id uuid NOT NULL,
    author_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    parent_id uuid,
    CONSTRAINT notice_comments_body_check CHECK (((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 500)))
);


--
-- Name: notice_likes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_likes (
    notice_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: notice_metoo; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_metoo (
    notice_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: notice_reactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_reactions (
    notice_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    emoji text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT notice_reactions_emoji_check CHECK ((emoji = ANY (ARRAY['👍'::text, '😂'::text, '😮'::text, '🙏'::text, '🎉'::text])))
);


--
-- Name: notice_reservations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_reservations (
    notice_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    status text DEFAULT 'QUEUED'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    offered_at timestamp with time zone,
    CONSTRAINT notice_reservations_status_check CHECK ((status = ANY (ARRAY['QUEUED'::text, 'OFFERED'::text, 'TAKEN'::text, 'SKIPPED'::text])))
);


--
-- Name: notice_signups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_signups (
    notice_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'GOING'::text NOT NULL,
    CONSTRAINT notice_signups_status_check CHECK ((status = ANY (ARRAY['GOING'::text, 'MAYBE'::text])))
);


--
-- Name: notice_votes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_votes (
    notice_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    option_index integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: noticeboard_posts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.noticeboard_posts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    author_id uuid NOT NULL,
    kind public.notice_kind DEFAULT 'GENERAL'::public.notice_kind NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    place text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    municipality text DEFAULT ''::text NOT NULL,
    image_path text,
    hidden_at timestamp with time zone,
    done_at timestamp with time zone,
    edited_at timestamp with time zone,
    neighbourhood_id uuid,
    is_dugnad boolean DEFAULT false NOT NULL,
    event_at timestamp with time zone,
    image_paths text[] DEFAULT '{}'::text[] NOT NULL,
    kept_at timestamp with time zone,
    still_asked_at timestamp with time zone,
    auto_closed boolean DEFAULT false NOT NULL,
    event_type text,
    poll_options text[],
    poll_closes_at timestamp with time zone,
    topic text,
    expires_at timestamp with time zone,
    pinned_at timestamp with time zone,
    organisation_id uuid,
    partner_id uuid,
    repeat_weekly boolean DEFAULT false NOT NULL,
    CONSTRAINT notice_event_type_check CHECK (((event_type IS NULL) OR (event_type = ANY (ARRAY['DUGNAD'::text, 'LOPPEMARKED'::text, 'QUIZ'::text, 'FEST'::text, 'MOTE'::text, 'TUR'::text, 'ANNET'::text])))),
    CONSTRAINT notice_poll_options_check CHECK (((poll_options IS NULL) OR ((array_length(poll_options, 1) >= 2) AND (array_length(poll_options, 1) <= 6)))),
    CONSTRAINT noticeboard_posts_image_paths_max CHECK ((cardinality(image_paths) <= 6)),
    CONSTRAINT noticeboard_topic_check CHECK (((topic IS NULL) OR (topic = ANY (ARRAY['WANT_BORROW'::text, 'SWAP'::text, 'FOOD'::text, 'HARVEST'::text, 'PET'::text, 'RIDE'::text, 'RECOMMEND'::text, 'OUTAGE'::text]))))
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    kind public.notification_kind NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    route text,
    read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organisation_admins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organisation_admins (
    organisation_id uuid NOT NULL,
    profile_id uuid NOT NULL
);


--
-- Name: organisations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organisations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    municipality text NOT NULL,
    name text NOT NULL,
    kind text DEFAULT 'ANNET'::text NOT NULL,
    about text DEFAULT ''::text NOT NULL,
    url text,
    logo_path text,
    verified boolean DEFAULT false NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT organisations_about_check CHECK ((char_length(about) <= 600)),
    CONSTRAINT organisations_kind_check CHECK ((kind = ANY (ARRAY['IDRETT'::text, 'VEL'::text, 'KORPS'::text, 'KULTUR'::text, 'FRIVILLIG'::text, 'SKOLE'::text, 'ANNET'::text]))),
    CONSTRAINT organisations_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80)))
);


--
-- Name: partner_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_accounts (
    partner_id uuid NOT NULL,
    billing_mode text DEFAULT 'stripe'::text NOT NULL,
    org_nr text,
    legal_name text,
    org_form text,
    business_address text,
    contact_name text,
    contact_phone text,
    contact_email text,
    billing_email text,
    invoice_reference text,
    package text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    payment_method text,
    payment_state text DEFAULT 'none'::text NOT NULL,
    payment_due_since timestamp with time zone,
    admin_hidden boolean DEFAULT false NOT NULL,
    admin_hidden_reason text,
    admin_force_visible boolean DEFAULT false NOT NULL,
    paused_at timestamp with time zone,
    approved_at timestamp with time zone,
    approved_by text,
    rejected_reason text,
    stripe_customer_id text,
    stripe_subscription_id text,
    current_period_end timestamp with time zone,
    cancel_at_period_end boolean DEFAULT false NOT NULL,
    hold_expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT partner_accounts_billing_mode_check CHECK ((billing_mode = ANY (ARRAY['stripe'::text, 'free'::text]))),
    CONSTRAINT partner_accounts_check CHECK (((billing_mode = 'free'::text) OR ((org_nr IS NOT NULL) AND (legal_name IS NOT NULL) AND (contact_name IS NOT NULL) AND (contact_email IS NOT NULL)))),
    CONSTRAINT partner_accounts_org_nr_check CHECK ((org_nr ~ '^[0-9]{9}$'::text)),
    CONSTRAINT partner_accounts_package_check CHECK ((package = ANY (ARRAY['stottespiller'::text, 'helt'::text, 'hoved'::text]))),
    CONSTRAINT partner_accounts_payment_method_check CHECK ((payment_method = ANY (ARRAY['card'::text, 'invoice'::text]))),
    CONSTRAINT partner_accounts_payment_state_check CHECK ((payment_state = ANY (ARRAY['none'::text, 'paid'::text, 'upcoming'::text, 'failed'::text, 'overdue'::text, 'cancelled'::text]))),
    CONSTRAINT partner_accounts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending_payment'::text, 'pending_approval'::text, 'active'::text, 'paused'::text, 'cancelled'::text, 'rejected'::text])))
);


--
-- Name: partner_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_events (
    id bigint NOT NULL,
    partner_id uuid NOT NULL,
    kind text NOT NULL,
    source text NOT NULL,
    kommune text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT partner_events_kind_check CHECK ((kind = ANY (ARRAY['impression'::text, 'click'::text]))),
    CONSTRAINT partner_events_source_check CHECK ((source = ANY (ARRAY['app'::text, 'web'::text])))
);


--
-- Name: partner_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_events_id_seq OWNED BY public.partner_events.id;


--
-- Name: partner_follows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_follows (
    partner_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: partner_helper_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_helper_codes (
    partner_id uuid NOT NULL,
    code text NOT NULL,
    CONSTRAINT partner_helper_codes_code_check CHECK (((char_length(code) >= 2) AND (char_length(code) <= 40)))
);


--
-- Name: partner_invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_invoices (
    stripe_invoice_id text NOT NULL,
    partner_id uuid,
    number text,
    status text NOT NULL,
    collection_method text,
    amount_excl integer NOT NULL,
    vat integer NOT NULL,
    amount_incl integer NOT NULL,
    amount_remaining integer DEFAULT 0 NOT NULL,
    currency text DEFAULT 'nok'::text NOT NULL,
    period_start timestamp with time zone,
    period_end timestamp with time zone,
    due_date timestamp with time zone,
    paid_at timestamp with time zone,
    hosted_invoice_url text,
    invoice_pdf text,
    last_payment_error text,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: partner_placements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_placements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    partner_id uuid NOT NULL,
    surface text NOT NULL,
    headline text NOT NULL,
    active boolean DEFAULT true NOT NULL
);


--
-- Name: partner_profile_changes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_profile_changes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    partner_id uuid NOT NULL,
    changes jsonb NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reviewed_at timestamp with time zone,
    reviewed_by text,
    CONSTRAINT partner_profile_changes_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);


--
-- Name: partner_questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    partner_id uuid NOT NULL,
    profile_id uuid,
    body text NOT NULL,
    answer text,
    answered_at timestamp with time zone,
    hidden_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT partner_questions_body_check CHECK (((char_length(body) >= 5) AND (char_length(body) <= 400)))
);


--
-- Name: partner_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_reminders (
    id bigint NOT NULL,
    partner_id uuid NOT NULL,
    invoice_id text,
    step text NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: partner_reminders_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_reminders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_reminders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_reminders_id_seq OWNED BY public.partner_reminders.id;


--
-- Name: partner_thanks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_thanks (
    partner_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: partners; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partners (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    blurb text NOT NULL,
    logo_path text,
    url text,
    municipality text,
    active boolean DEFAULT true NOT NULL,
    local_hero boolean DEFAULT false NOT NULL,
    about text,
    offer text,
    address text,
    phone text,
    email text,
    opening_hours text,
    cover_path text,
    gallery text[] DEFAULT '{}'::text[] NOT NULL,
    category_slug text,
    sort_order integer DEFAULT 0 NOT NULL,
    partner_since date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    prices jsonb DEFAULT '[]'::jsonb NOT NULL,
    helper_offer text,
    helper_offer_until date,
    CONSTRAINT partners_prices_shape CHECK (((jsonb_typeof(prices) = 'array'::text) AND (jsonb_array_length(prices) <= 20)))
);


--
-- Name: partners_public; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.partners_public AS
 SELECT p.id,
    p.name,
    p.blurb,
    p.url,
    p.logo_path,
    p.cover_path,
    p.municipality,
    k.region,
    p.category_slug,
        CASE
            WHEN (a.partner_id IS NOT NULL) THEN a.package
            WHEN (EXISTS ( SELECT 1
               FROM public.partner_placements pp
              WHERE ((pp.partner_id = p.id) AND (pp.surface = 'fellesskap'::text) AND pp.active))) THEN 'hoved'::text
            WHEN p.local_hero THEN 'helt'::text
            ELSE 'stottespiller'::text
        END AS package,
    p.about,
    p.offer,
    p.address,
    p.phone,
    p.email,
    p.opening_hours,
    p.gallery,
    p.partner_since,
    p.sort_order,
    p.prices
   FROM ((public.partners p
     LEFT JOIN public.partner_accounts a ON ((a.partner_id = p.id)))
     LEFT JOIN public.kommuner k ON ((k.name = p.municipality)))
  WHERE public.partner_is_visible(p.id);


--
-- Name: police_certificates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.police_certificates (
    profile_id uuid NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    file_path text,
    submitted_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_at timestamp with time zone,
    rejection_reason text,
    CONSTRAINT police_certificates_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text])))
);


--
-- Name: portfolio_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.portfolio_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    before_path text,
    after_path text NOT NULL,
    title text NOT NULL,
    place text,
    caption text,
    category_slug text,
    done_at date,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: profile_home_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_home_notes (
    profile_id uuid NOT NULL,
    notes text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_home_notes_notes_check CHECK ((char_length(notes) <= 1000))
);


--
-- Name: profile_moderation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_moderation (
    profile_id uuid NOT NULL,
    suspended_until timestamp with time zone,
    suspension_reason text,
    warning_count integer DEFAULT 0 NOT NULL,
    last_warned_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text
);


--
-- Name: profile_private; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_private (
    profile_id uuid NOT NULL,
    vipps_sub text,
    full_name text,
    phone text,
    email text,
    birth_date date,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: visible_reviews; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.visible_reviews AS
 SELECT id,
    agreement_proposal_id,
    listing_id,
    from_profile_id,
    to_profile_id,
    rating,
    comment,
    created_at,
    tags,
    reply,
    replied_at,
    recommends,
    image_paths
   FROM public.reviews r
  WHERE ((approval = 'APPROVED'::text) AND (((now() - created_at) > '10 days'::interval) OR (EXISTS ( SELECT 1
           FROM public.reviews x
          WHERE ((x.agreement_proposal_id = r.agreement_proposal_id) AND (x.from_profile_id = r.to_profile_id))))));


--
-- Name: profile_ratings; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.profile_ratings AS
 SELECT to_profile_id AS profile_id,
    round(avg(rating), 1) AS average,
    (count(*))::integer AS count
   FROM public.visible_reviews
  GROUP BY to_profile_id;


--
-- Name: profile_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_settings (
    profile_id uuid NOT NULL,
    email text,
    notification_prefs jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    away_until date,
    away_message text,
    read_receipts boolean DEFAULT true NOT NULL,
    hide_online boolean DEFAULT false NOT NULL,
    auto_archive boolean DEFAULT true NOT NULL
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    display_name text DEFAULT 'Nabo'::text NOT NULL,
    avatar_path text,
    initials text DEFAULT 'N'::text NOT NULL,
    presentation text,
    member_since text DEFAULT to_char(now(), 'YYYY'::text) NOT NULL,
    municipality text,
    place text,
    purpose public.purpose DEFAULT 'BOTH'::public.purpose,
    max_distance_km integer DEFAULT 15,
    is_business boolean DEFAULT false NOT NULL,
    role text DEFAULT 'user'::text NOT NULL,
    onboarded_at timestamp with time zone,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    paused boolean DEFAULT false NOT NULL,
    reliability_completed integer DEFAULT 0 NOT NULL,
    reliability_no_shows integer DEFAULT 0 NOT NULL,
    home_notes text,
    portfolio text[] DEFAULT '{}'::text[] NOT NULL,
    phone text,
    suspended_at timestamp with time zone,
    available_for_jobs boolean DEFAULT true NOT NULL,
    category_slugs text[] DEFAULT '{}'::text[] NOT NULL,
    youth_age smallint,
    languages text[] DEFAULT '{}'::text[] NOT NULL,
    has_car boolean DEFAULT false NOT NULL,
    availability_text text,
    highlight_opt_in boolean DEFAULT false NOT NULL,
    available_weekdays smallint[],
    available_on date,
    CONSTRAINT profiles_available_weekdays_check CHECK (((available_weekdays IS NULL) OR (available_weekdays <@ ARRAY[(0)::smallint, (1)::smallint, (2)::smallint, (3)::smallint, (4)::smallint, (5)::smallint, (6)::smallint]))),
    CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['user'::text, 'admin'::text])))
);


--
-- Name: project_supporters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_supporters (
    project_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    show_name boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: proposal_revisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proposal_revisions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    proposal_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    note text,
    price_amount_minor bigint,
    scheduled_text text,
    caveats text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: push_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_tokens (
    token text NOT NULL,
    profile_id uuid NOT NULL,
    platform text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT push_tokens_platform_check CHECK ((platform = ANY (ARRAY['ios'::text, 'android'::text, 'web'::text])))
);


--
-- Name: review_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.review_reminders (
    proposal_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: safe_trips; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.safe_trips (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    proposal_id uuid,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    due_at timestamp with time zone NOT NULL,
    checked_in_at timestamp with time zone,
    alerted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: saved_listings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_listings (
    profile_id uuid NOT NULL,
    listing_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: saved_notices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_notices (
    profile_id uuid NOT NULL,
    notice_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: saved_searches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_searches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    name text NOT NULL,
    filter jsonb DEFAULT '{}'::jsonb NOT NULL,
    sort text DEFAULT 'RELEVANCE'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    alert boolean DEFAULT false NOT NULL,
    last_run_at timestamp with time zone
);


--
-- Name: scheduled_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.scheduled_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    author_id uuid NOT NULL,
    text text NOT NULL,
    send_at timestamp with time zone NOT NULL,
    sent_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT scheduled_messages_text_check CHECK (((char_length(text) >= 1) AND (char_length(text) <= 4000)))
);


--
-- Name: search_terms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.search_terms (
    municipality text NOT NULL,
    term text NOT NULL,
    searched_on date DEFAULT ((now() AT TIME ZONE 'Europe/Oslo'::text))::date NOT NULL,
    n integer DEFAULT 1 NOT NULL,
    CONSTRAINT search_terms_term_check CHECK (((char_length(term) >= 2) AND (char_length(term) <= 40)))
);


--
-- Name: service_offer_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_offer_details (
    listing_id uuid NOT NULL,
    about text NOT NULL,
    experience_years integer,
    completed_jobs integer,
    services text[] DEFAULT '{}'::text[] NOT NULL,
    availability_text text,
    equipment_text text,
    max_distance_km integer,
    available_weekdays smallint[] DEFAULT '{}'::smallint[] NOT NULL,
    instant_book boolean DEFAULT false NOT NULL,
    experience_months integer,
    CONSTRAINT service_offer_details_experience_months_check CHECK (((experience_months >= 0) AND (experience_months <= 1200)))
);


--
-- Name: shared_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shared_addresses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    from_profile_id uuid NOT NULL,
    address text NOT NULL,
    note text,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT shared_addresses_address_check CHECK (((char_length(address) >= 3) AND (char_length(address) <= 200))),
    CONSTRAINT shared_addresses_note_check CHECK (((note IS NULL) OR (char_length(note) <= 200)))
);


--
-- Name: skill_endorsements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.skill_endorsements (
    target_id uuid NOT NULL,
    endorser_id uuid NOT NULL,
    skill text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT skill_endorsements_check CHECK ((target_id <> endorser_id))
);


--
-- Name: snow_alerts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.snow_alerts (
    kommune text NOT NULL,
    day date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: storage_purge_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.storage_purge_queue (
    id bigint NOT NULL,
    bucket text NOT NULL,
    path text NOT NULL,
    queued_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: storage_purge_queue_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.storage_purge_queue ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.storage_purge_queue_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: stripe_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stripe_events (
    id text NOT NULL,
    type text NOT NULL,
    payload jsonb,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    error text
);


--
-- Name: support_votes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.support_votes (
    round text NOT NULL,
    municipality text NOT NULL,
    organisation_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: task_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_details (
    listing_id uuid NOT NULL,
    description text NOT NULL,
    equipment text,
    meeting_note text,
    duration_text text,
    scheduled_text text,
    is_dugnad boolean DEFAULT false NOT NULL,
    recurrence public.task_recurrence,
    intake jsonb DEFAULT '[]'::jsonb NOT NULL,
    wizard jsonb,
    scheduled_days date[]
);


--
-- Name: trusted_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trusted_contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    name text NOT NULL,
    phone text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: admin_audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log ALTER COLUMN id SET DEFAULT nextval('public.admin_audit_log_id_seq'::regclass);


--
-- Name: kommuner id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kommuner ALTER COLUMN id SET DEFAULT nextval('public.kommuner_id_seq'::regclass);


--
-- Name: partner_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_events ALTER COLUMN id SET DEFAULT nextval('public.partner_events_id_seq'::regclass);


--
-- Name: partner_reminders id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_reminders ALTER COLUMN id SET DEFAULT nextval('public.partner_reminders_id_seq'::regclass);


--
-- Name: account_deletions account_deletions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_deletions
    ADD CONSTRAINT account_deletions_pkey PRIMARY KEY (id);


--
-- Name: admin_audit_log admin_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log
    ADD CONSTRAINT admin_audit_log_pkey PRIMARY KEY (id);


--
-- Name: agreement_reminders agreement_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_reminders
    ADD CONSTRAINT agreement_reminders_pkey PRIMARY KEY (proposal_id, kind, for_time);


--
-- Name: agreement_snapshots agreement_snapshots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_snapshots
    ADD CONSTRAINT agreement_snapshots_pkey PRIMARY KEY (proposal_id);


--
-- Name: agreement_time_proposals agreement_time_proposals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_time_proposals
    ADD CONSTRAINT agreement_time_proposals_pkey PRIMARY KEY (id);


--
-- Name: agreement_visits agreement_visits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_visits
    ADD CONSTRAINT agreement_visits_pkey PRIMARY KEY (proposal_id, visit_at);


--
-- Name: ai_usage ai_usage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_usage
    ADD CONSTRAINT ai_usage_pkey PRIMARY KEY (id);


--
-- Name: app_secrets app_secrets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_secrets
    ADD CONSTRAINT app_secrets_pkey PRIMARY KEY (key);


--
-- Name: app_settings app_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_pkey PRIMARY KEY (key);


--
-- Name: area_photo_likes area_photo_likes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.area_photo_likes
    ADD CONSTRAINT area_photo_likes_pkey PRIMARY KEY (photo_id, profile_id);


--
-- Name: area_photos area_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.area_photos
    ADD CONSTRAINT area_photos_pkey PRIMARY KEY (id);


--
-- Name: away_paused_listings away_paused_listings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.away_paused_listings
    ADD CONSTRAINT away_paused_listings_pkey PRIMARY KEY (listing_id);


--
-- Name: away_replies away_replies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.away_replies
    ADD CONSTRAINT away_replies_pkey PRIMARY KEY (conversation_id, profile_id, away_until);


--
-- Name: banned_words banned_words_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banned_words
    ADD CONSTRAINT banned_words_pkey PRIMARY KEY (word);


--
-- Name: blocks blocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT blocks_pkey PRIMARY KEY (by_profile_id, blocked_profile_id);


--
-- Name: buddy_signups buddy_signups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buddy_signups
    ADD CONSTRAINT buddy_signups_pkey PRIMARY KEY (profile_id, program);


--
-- Name: business_profiles business_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_profiles
    ADD CONSTRAINT business_profiles_pkey PRIMARY KEY (profile_id);


--
-- Name: business_tips business_tips_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_tips
    ADD CONSTRAINT business_tips_pkey PRIMARY KEY (id);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (slug);


--
-- Name: clubs clubs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clubs
    ADD CONSTRAINT clubs_pkey PRIMARY KEY (id);


--
-- Name: community_projects community_projects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_projects
    ADD CONSTRAINT community_projects_pkey PRIMARY KEY (id);


--
-- Name: completion_confirmations completion_confirmations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.completion_confirmations
    ADD CONSTRAINT completion_confirmations_pkey PRIMARY KEY (agreement_proposal_id, by_profile_id);


--
-- Name: consent_records consent_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.consent_records
    ADD CONSTRAINT consent_records_pkey PRIMARY KEY (id);


--
-- Name: contact_messages contact_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contact_messages
    ADD CONSTRAINT contact_messages_pkey PRIMARY KEY (id);


--
-- Name: conversation_participants conversation_participants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_participants
    ADD CONSTRAINT conversation_participants_pkey PRIMARY KEY (conversation_id, profile_id);


--
-- Name: conversations conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_pkey PRIMARY KEY (id);


--
-- Name: donation_goals donation_goals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_goals
    ADD CONSTRAINT donation_goals_pkey PRIMARY KEY (municipality);


--
-- Name: donation_records donation_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_records
    ADD CONSTRAINT donation_records_pkey PRIMARY KEY (id);


--
-- Name: dugnad_reminders dugnad_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dugnad_reminders
    ADD CONSTRAINT dugnad_reminders_pkey PRIMARY KEY (notice_id, profile_id);


--
-- Name: event_item_takers event_item_takers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_item_takers
    ADD CONSTRAINT event_item_takers_pkey PRIMARY KEY (item_id, profile_id);


--
-- Name: event_items event_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_items
    ADD CONSTRAINT event_items_pkey PRIMARY KEY (id);


--
-- Name: event_messages event_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_messages
    ADD CONSTRAINT event_messages_pkey PRIMARY KEY (id);


--
-- Name: event_photos event_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_photos
    ADD CONSTRAINT event_photos_pkey PRIMARY KEY (id);


--
-- Name: feature_reminders feature_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_reminders
    ADD CONSTRAINT feature_reminders_pkey PRIMARY KEY (key, profile_id);


--
-- Name: follows follows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follows
    ADD CONSTRAINT follows_pkey PRIMARY KEY (follower_id, followed_id);


--
-- Name: guardian_links guardian_links_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.guardian_links
    ADD CONSTRAINT guardian_links_code_key UNIQUE (code);


--
-- Name: guardian_links guardian_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.guardian_links
    ADD CONSTRAINT guardian_links_pkey PRIMARY KEY (id);


--
-- Name: held_pushes held_pushes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.held_pushes
    ADD CONSTRAINT held_pushes_pkey PRIMARY KEY (id);


--
-- Name: household_invites household_invites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.household_invites
    ADD CONSTRAINT household_invites_pkey PRIMARY KEY (code);


--
-- Name: household_members household_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.household_members
    ADD CONSTRAINT household_members_pkey PRIMARY KEY (household_id, profile_id);


--
-- Name: household_members household_members_profile_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.household_members
    ADD CONSTRAINT household_members_profile_id_key UNIQUE (profile_id);


--
-- Name: households households_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.households
    ADD CONSTRAINT households_pkey PRIMARY KEY (id);


--
-- Name: inactivity_notices inactivity_notices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inactivity_notices
    ADD CONSTRAINT inactivity_notices_pkey PRIMARY KEY (profile_id);


--
-- Name: invites invites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invites
    ADD CONSTRAINT invites_pkey PRIMARY KEY (invitee_id);


--
-- Name: job_workspaces job_workspaces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_workspaces
    ADD CONSTRAINT job_workspaces_pkey PRIMARY KEY (proposal_id);


--
-- Name: kommune_waitlist kommune_waitlist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kommune_waitlist
    ADD CONSTRAINT kommune_waitlist_pkey PRIMARY KEY (profile_id, kommune);


--
-- Name: kommuner kommuner_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kommuner
    ADD CONSTRAINT kommuner_name_key UNIQUE (name);


--
-- Name: kommuner kommuner_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kommuner
    ADD CONSTRAINT kommuner_pkey PRIMARY KEY (id);


--
-- Name: lend_items lend_items_notice_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_items
    ADD CONSTRAINT lend_items_notice_id_key UNIQUE (notice_id);


--
-- Name: lend_items lend_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_items
    ADD CONSTRAINT lend_items_pkey PRIMARY KEY (id);


--
-- Name: lend_requests lend_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_requests
    ADD CONSTRAINT lend_requests_pkey PRIMARY KEY (id);


--
-- Name: listing_images listing_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_images
    ADD CONSTRAINT listing_images_pkey PRIMARY KEY (id);


--
-- Name: listing_joiners listing_joiners_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_joiners
    ADD CONSTRAINT listing_joiners_pkey PRIMARY KEY (listing_id, profile_id);


--
-- Name: listing_private listing_private_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_private
    ADD CONSTRAINT listing_private_pkey PRIMARY KEY (listing_id);


--
-- Name: listing_questions listing_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_questions
    ADD CONSTRAINT listing_questions_pkey PRIMARY KEY (id);


--
-- Name: listing_reminders listing_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_reminders
    ADD CONSTRAINT listing_reminders_pkey PRIMARY KEY (kind, subject_id, profile_id);


--
-- Name: listing_views listing_views_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_views
    ADD CONSTRAINT listing_views_pkey PRIMARY KEY (listing_id, viewer_id);


--
-- Name: listings listings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_pkey PRIMARY KEY (id);


--
-- Name: message_reads message_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_reads
    ADD CONSTRAINT message_reads_pkey PRIMARY KEY (conversation_id, profile_id);


--
-- Name: messages messages_conversation_id_author_id_client_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_conversation_id_author_id_client_token_key UNIQUE (conversation_id, author_id, client_token);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: minnabo_broadcasts minnabo_broadcasts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_broadcasts
    ADD CONSTRAINT minnabo_broadcasts_pkey PRIMARY KEY (id);


--
-- Name: minnabo_messages minnabo_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_messages
    ADD CONSTRAINT minnabo_messages_pkey PRIMARY KEY (id);


--
-- Name: minnabo_poll_votes minnabo_poll_votes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_poll_votes
    ADD CONSTRAINT minnabo_poll_votes_pkey PRIMARY KEY (broadcast_id, profile_id);


--
-- Name: neighbour_waves neighbour_waves_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbour_waves
    ADD CONSTRAINT neighbour_waves_pkey PRIMARY KEY (from_profile_id, to_profile_id);


--
-- Name: neighbourhood_hosts neighbourhood_hosts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhood_hosts
    ADD CONSTRAINT neighbourhood_hosts_pkey PRIMARY KEY (neighbourhood_id, profile_id);


--
-- Name: neighbourhood_members neighbourhood_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhood_members
    ADD CONSTRAINT neighbourhood_members_pkey PRIMARY KEY (neighbourhood_id, profile_id);


--
-- Name: neighbourhoods neighbourhoods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhoods
    ADD CONSTRAINT neighbourhoods_pkey PRIMARY KEY (id);


--
-- Name: news_articles news_articles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news_articles
    ADD CONSTRAINT news_articles_pkey PRIMARY KEY (id);


--
-- Name: news_articles news_articles_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news_articles
    ADD CONSTRAINT news_articles_slug_key UNIQUE (slug);


--
-- Name: news_views news_views_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news_views
    ADD CONSTRAINT news_views_pkey PRIMARY KEY (id);


--
-- Name: newsletter_subscribers newsletter_subscribers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.newsletter_subscribers
    ADD CONSTRAINT newsletter_subscribers_pkey PRIMARY KEY (email);


--
-- Name: no_show_reports no_show_reports_agreement_proposal_id_reporter_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.no_show_reports
    ADD CONSTRAINT no_show_reports_agreement_proposal_id_reporter_id_key UNIQUE (agreement_proposal_id, reporter_id);


--
-- Name: no_show_reports no_show_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.no_show_reports
    ADD CONSTRAINT no_show_reports_pkey PRIMARY KEY (id);


--
-- Name: notice_comment_likes notice_comment_likes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_comment_likes
    ADD CONSTRAINT notice_comment_likes_pkey PRIMARY KEY (comment_id, profile_id);


--
-- Name: notice_comments notice_comments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_comments
    ADD CONSTRAINT notice_comments_pkey PRIMARY KEY (id);


--
-- Name: notice_likes notice_likes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_likes
    ADD CONSTRAINT notice_likes_pkey PRIMARY KEY (notice_id, profile_id);


--
-- Name: notice_metoo notice_metoo_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_metoo
    ADD CONSTRAINT notice_metoo_pkey PRIMARY KEY (notice_id, profile_id);


--
-- Name: notice_reactions notice_reactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reactions
    ADD CONSTRAINT notice_reactions_pkey PRIMARY KEY (notice_id, profile_id, emoji);


--
-- Name: notice_reservations notice_reservations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reservations
    ADD CONSTRAINT notice_reservations_pkey PRIMARY KEY (notice_id, profile_id);


--
-- Name: notice_signups notice_signups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_signups
    ADD CONSTRAINT notice_signups_pkey PRIMARY KEY (notice_id, profile_id);


--
-- Name: notice_votes notice_votes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_votes
    ADD CONSTRAINT notice_votes_pkey PRIMARY KEY (notice_id, profile_id);


--
-- Name: noticeboard_posts noticeboard_posts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.noticeboard_posts
    ADD CONSTRAINT noticeboard_posts_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: organisation_admins organisation_admins_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisation_admins
    ADD CONSTRAINT organisation_admins_pkey PRIMARY KEY (organisation_id, profile_id);


--
-- Name: organisations organisations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisations
    ADD CONSTRAINT organisations_pkey PRIMARY KEY (id);


--
-- Name: partner_accounts partner_accounts_org_nr_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_accounts
    ADD CONSTRAINT partner_accounts_org_nr_key UNIQUE (org_nr);


--
-- Name: partner_accounts partner_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_accounts
    ADD CONSTRAINT partner_accounts_pkey PRIMARY KEY (partner_id);


--
-- Name: partner_accounts partner_accounts_stripe_customer_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_accounts
    ADD CONSTRAINT partner_accounts_stripe_customer_id_key UNIQUE (stripe_customer_id);


--
-- Name: partner_accounts partner_accounts_stripe_subscription_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_accounts
    ADD CONSTRAINT partner_accounts_stripe_subscription_id_key UNIQUE (stripe_subscription_id);


--
-- Name: partner_events partner_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_events
    ADD CONSTRAINT partner_events_pkey PRIMARY KEY (id);


--
-- Name: partner_follows partner_follows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_follows
    ADD CONSTRAINT partner_follows_pkey PRIMARY KEY (partner_id, profile_id);


--
-- Name: partner_helper_codes partner_helper_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_helper_codes
    ADD CONSTRAINT partner_helper_codes_pkey PRIMARY KEY (partner_id);


--
-- Name: partner_invoices partner_invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_invoices
    ADD CONSTRAINT partner_invoices_pkey PRIMARY KEY (stripe_invoice_id);


--
-- Name: partner_placements partner_placements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_placements
    ADD CONSTRAINT partner_placements_pkey PRIMARY KEY (id);


--
-- Name: partner_profile_changes partner_profile_changes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_profile_changes
    ADD CONSTRAINT partner_profile_changes_pkey PRIMARY KEY (id);


--
-- Name: partner_questions partner_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_questions
    ADD CONSTRAINT partner_questions_pkey PRIMARY KEY (id);


--
-- Name: partner_reminders partner_reminders_invoice_id_step_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_reminders
    ADD CONSTRAINT partner_reminders_invoice_id_step_key UNIQUE (invoice_id, step);


--
-- Name: partner_reminders partner_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_reminders
    ADD CONSTRAINT partner_reminders_pkey PRIMARY KEY (id);


--
-- Name: partner_thanks partner_thanks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_thanks
    ADD CONSTRAINT partner_thanks_pkey PRIMARY KEY (partner_id, profile_id);


--
-- Name: partners partners_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partners
    ADD CONSTRAINT partners_pkey PRIMARY KEY (id);


--
-- Name: police_certificates police_certificates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.police_certificates
    ADD CONSTRAINT police_certificates_pkey PRIMARY KEY (profile_id);


--
-- Name: portfolio_items portfolio_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.portfolio_items
    ADD CONSTRAINT portfolio_items_pkey PRIMARY KEY (id);


--
-- Name: profile_home_notes profile_home_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_home_notes
    ADD CONSTRAINT profile_home_notes_pkey PRIMARY KEY (profile_id);


--
-- Name: profile_moderation profile_moderation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_moderation
    ADD CONSTRAINT profile_moderation_pkey PRIMARY KEY (profile_id);


--
-- Name: profile_private profile_private_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_private
    ADD CONSTRAINT profile_private_pkey PRIMARY KEY (profile_id);


--
-- Name: profile_private profile_private_vipps_sub_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_private
    ADD CONSTRAINT profile_private_vipps_sub_key UNIQUE (vipps_sub);


--
-- Name: profile_settings profile_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_settings
    ADD CONSTRAINT profile_settings_pkey PRIMARY KEY (profile_id);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: project_supporters project_supporters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_supporters
    ADD CONSTRAINT project_supporters_pkey PRIMARY KEY (project_id, profile_id);


--
-- Name: proposal_revisions proposal_revisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposal_revisions
    ADD CONSTRAINT proposal_revisions_pkey PRIMARY KEY (id);


--
-- Name: proposals proposals_client_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_client_token_key UNIQUE (client_token);


--
-- Name: proposals proposals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_pkey PRIMARY KEY (id);


--
-- Name: push_tokens push_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_tokens
    ADD CONSTRAINT push_tokens_pkey PRIMARY KEY (token);


--
-- Name: reports reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_pkey PRIMARY KEY (id);


--
-- Name: review_reminders review_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_reminders
    ADD CONSTRAINT review_reminders_pkey PRIMARY KEY (proposal_id, profile_id);


--
-- Name: reviews reviews_agreement_proposal_id_from_profile_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_agreement_proposal_id_from_profile_id_key UNIQUE (agreement_proposal_id, from_profile_id);


--
-- Name: reviews reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_pkey PRIMARY KEY (id);


--
-- Name: safe_trips safe_trips_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.safe_trips
    ADD CONSTRAINT safe_trips_pkey PRIMARY KEY (id);


--
-- Name: saved_listings saved_listings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_listings
    ADD CONSTRAINT saved_listings_pkey PRIMARY KEY (profile_id, listing_id);


--
-- Name: saved_notices saved_notices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_notices
    ADD CONSTRAINT saved_notices_pkey PRIMARY KEY (profile_id, notice_id);


--
-- Name: saved_searches saved_searches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_searches
    ADD CONSTRAINT saved_searches_pkey PRIMARY KEY (id);


--
-- Name: scheduled_messages scheduled_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scheduled_messages
    ADD CONSTRAINT scheduled_messages_pkey PRIMARY KEY (id);


--
-- Name: search_terms search_terms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.search_terms
    ADD CONSTRAINT search_terms_pkey PRIMARY KEY (municipality, term, searched_on);


--
-- Name: service_offer_details service_offer_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_offer_details
    ADD CONSTRAINT service_offer_details_pkey PRIMARY KEY (listing_id);


--
-- Name: shared_addresses shared_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shared_addresses
    ADD CONSTRAINT shared_addresses_pkey PRIMARY KEY (id);


--
-- Name: skill_endorsements skill_endorsements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.skill_endorsements
    ADD CONSTRAINT skill_endorsements_pkey PRIMARY KEY (target_id, endorser_id, skill);


--
-- Name: snow_alerts snow_alerts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.snow_alerts
    ADD CONSTRAINT snow_alerts_pkey PRIMARY KEY (kommune, day);


--
-- Name: storage_purge_queue storage_purge_queue_bucket_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.storage_purge_queue
    ADD CONSTRAINT storage_purge_queue_bucket_path_key UNIQUE (bucket, path);


--
-- Name: storage_purge_queue storage_purge_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.storage_purge_queue
    ADD CONSTRAINT storage_purge_queue_pkey PRIMARY KEY (id);


--
-- Name: stripe_events stripe_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stripe_events
    ADD CONSTRAINT stripe_events_pkey PRIMARY KEY (id);


--
-- Name: support_votes support_votes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_votes
    ADD CONSTRAINT support_votes_pkey PRIMARY KEY (round, municipality, profile_id);


--
-- Name: task_details task_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_details
    ADD CONSTRAINT task_details_pkey PRIMARY KEY (listing_id);


--
-- Name: thank_cards thank_cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.thank_cards
    ADD CONSTRAINT thank_cards_pkey PRIMARY KEY (id);


--
-- Name: thank_cards thank_cards_proposal_id_from_profile_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.thank_cards
    ADD CONSTRAINT thank_cards_proposal_id_from_profile_id_key UNIQUE (proposal_id, from_profile_id);


--
-- Name: trusted_contacts trusted_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trusted_contacts
    ADD CONSTRAINT trusted_contacts_pkey PRIMARY KEY (id);


--
-- Name: verifications verifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verifications
    ADD CONSTRAINT verifications_pkey PRIMARY KEY (profile_id, kind);


--
-- Name: admin_audit_log_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX admin_audit_log_at_idx ON public.admin_audit_log USING btree (at DESC);


--
-- Name: admin_audit_log_target_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX admin_audit_log_target_idx ON public.admin_audit_log USING btree (target_type, target_id);


--
-- Name: agreement_time_one_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX agreement_time_one_pending ON public.agreement_time_proposals USING btree (proposal_id) WHERE (status = 'PENDING'::text);


--
-- Name: ai_usage_profile_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_usage_profile_idx ON public.ai_usage USING btree (profile_id, kind, created_at DESC);


--
-- Name: contact_messages_kind_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX contact_messages_kind_idx ON public.contact_messages USING btree (kind, handled, created_at DESC);


--
-- Name: conv_participants_profile_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conv_participants_profile_idx ON public.conversation_participants USING btree (profile_id);


--
-- Name: conversations_listing_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversations_listing_idx ON public.conversations USING btree (listing_id);


--
-- Name: conversations_notice_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversations_notice_idx ON public.conversations USING btree (notice_id);


--
-- Name: event_messages_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX event_messages_idx ON public.event_messages USING btree (notice_id, created_at);


--
-- Name: guardian_links_guardian_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX guardian_links_guardian_idx ON public.guardian_links USING btree (guardian_id);


--
-- Name: guardian_links_youth_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX guardian_links_youth_idx ON public.guardian_links USING btree (youth_id);


--
-- Name: invites_inviter_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX invites_inviter_idx ON public.invites USING btree (inviter_id);


--
-- Name: lend_items_kommune_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lend_items_kommune_idx ON public.lend_items USING btree (municipality) WHERE active;


--
-- Name: lend_items_nabolag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lend_items_nabolag_idx ON public.lend_items USING btree (neighbourhood_id) WHERE (neighbourhood_id IS NOT NULL);


--
-- Name: lend_items_owner_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lend_items_owner_idx ON public.lend_items USING btree (owner_id);


--
-- Name: lend_requests_item_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lend_requests_item_idx ON public.lend_requests USING btree (item_id, from_date);


--
-- Name: listing_questions_listing_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listing_questions_listing_idx ON public.listing_questions USING btree (listing_id, created_at);


--
-- Name: listings_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_category_idx ON public.listings USING btree (category_slug);


--
-- Name: listings_invited_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_invited_idx ON public.listings USING btree (invited_profile_id) WHERE (invited_profile_id IS NOT NULL);


--
-- Name: listings_municipality_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_municipality_idx ON public.listings USING btree (municipality);


--
-- Name: listings_owner_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_owner_idx ON public.listings USING btree (owner_id);


--
-- Name: listings_pending_review_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_pending_review_idx ON public.listings USING btree (created_at) WHERE pending_review;


--
-- Name: listings_search_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_search_idx ON public.listings USING gin (search);


--
-- Name: listings_type_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_type_status_idx ON public.listings USING btree (type, status);


--
-- Name: listings_urgent_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_urgent_owner ON public.listings USING btree (owner_id) WHERE (urgent_until IS NOT NULL);


--
-- Name: messages_conversation_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX messages_conversation_idx ON public.messages USING btree (conversation_id, created_at);


--
-- Name: messages_one_pin_per_conversation; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX messages_one_pin_per_conversation ON public.messages USING btree (conversation_id) WHERE pinned;


--
-- Name: minnabo_messages_broadcast_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX minnabo_messages_broadcast_idx ON public.minnabo_messages USING btree (broadcast_id) WHERE (broadcast_id IS NOT NULL);


--
-- Name: minnabo_messages_reply_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX minnabo_messages_reply_idx ON public.minnabo_messages USING btree (reply_to_broadcast_id) WHERE (reply_to_broadcast_id IS NOT NULL);


--
-- Name: minnabo_messages_thread_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX minnabo_messages_thread_idx ON public.minnabo_messages USING btree (profile_id, created_at);


--
-- Name: neighbourhoods_area_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX neighbourhoods_area_uidx ON public.neighbourhoods USING btree (municipality, place);


--
-- Name: news_articles_published_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX news_articles_published_idx ON public.news_articles USING btree (status, published_at DESC);


--
-- Name: news_views_article_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX news_views_article_idx ON public.news_views USING btree (article_id, viewed_at DESC);


--
-- Name: news_views_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX news_views_at_idx ON public.news_views USING btree (viewed_at DESC);


--
-- Name: notice_comments_notice_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notice_comments_notice_idx ON public.notice_comments USING btree (notice_id, created_at);


--
-- Name: notice_comments_parent_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notice_comments_parent_idx ON public.notice_comments USING btree (parent_id);


--
-- Name: notice_reservations_queue_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notice_reservations_queue_idx ON public.notice_reservations USING btree (notice_id, created_at);


--
-- Name: noticeboard_posts_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX noticeboard_posts_created_idx ON public.noticeboard_posts USING btree (created_at DESC);


--
-- Name: noticeboard_posts_nabolag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX noticeboard_posts_nabolag_idx ON public.noticeboard_posts USING btree (neighbourhood_id) WHERE (neighbourhood_id IS NOT NULL);


--
-- Name: notifications_profile_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_profile_idx ON public.notifications USING btree (profile_id, created_at DESC);


--
-- Name: organisations_kommune_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organisations_kommune_idx ON public.organisations USING btree (municipality) WHERE active;


--
-- Name: partner_accounts_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX partner_accounts_status_idx ON public.partner_accounts USING btree (status, package);


--
-- Name: partner_events_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX partner_events_idx ON public.partner_events USING btree (partner_id, created_at);


--
-- Name: partner_invoices_partner_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX partner_invoices_partner_idx ON public.partner_invoices USING btree (partner_id, created_at DESC);


--
-- Name: partner_profile_changes_one_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX partner_profile_changes_one_pending ON public.partner_profile_changes USING btree (partner_id) WHERE (status = 'pending'::text);


--
-- Name: partner_thanks_partner_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX partner_thanks_partner_idx ON public.partner_thanks USING btree (partner_id);


--
-- Name: portfolio_items_profile_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX portfolio_items_profile_idx ON public.portfolio_items USING btree (profile_id, created_at DESC);


--
-- Name: proposals_conversation_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX proposals_conversation_idx ON public.proposals USING btree (conversation_id);


--
-- Name: proposals_listing_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX proposals_listing_idx ON public.proposals USING btree (listing_id);


--
-- Name: proposals_to_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX proposals_to_idx ON public.proposals USING btree (to_profile_id);


--
-- Name: push_tokens_profile_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX push_tokens_profile_idx ON public.push_tokens USING btree (profile_id);


--
-- Name: reports_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reports_status_idx ON public.reports USING btree (status, created_at DESC);


--
-- Name: reviews_pending_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reviews_pending_idx ON public.reviews USING btree (created_at) WHERE (approval = 'PENDING'::text);


--
-- Name: reviews_to_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reviews_to_idx ON public.reviews USING btree (to_profile_id);


--
-- Name: safe_trips_one_open_per_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX safe_trips_one_open_per_owner ON public.safe_trips USING btree (owner_id) WHERE (checked_in_at IS NULL);


--
-- Name: scheduled_messages_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX scheduled_messages_due_idx ON public.scheduled_messages USING btree (send_at) WHERE ((sent_at IS NULL) AND (cancelled_at IS NULL));


--
-- Name: thank_cards_to_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX thank_cards_to_idx ON public.thank_cards USING btree (to_profile_id, created_at DESC);


--
-- Name: business_profiles business_profiles_block_youth; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER business_profiles_block_youth BEFORE INSERT ON public.business_profiles FOR EACH ROW EXECUTE FUNCTION public.block_youth_writes();


--
-- Name: listings listings_block_suspended; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_block_suspended BEFORE INSERT ON public.listings FOR EACH ROW EXECUTE FUNCTION public.block_suspended_writes();


--
-- Name: listings listings_block_youth; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_block_youth BEFORE INSERT ON public.listings FOR EACH ROW EXECUTE FUNCTION public.block_youth_listing_insert();


--
-- Name: listings listings_block_youth_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_block_youth_update BEFORE UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.block_youth_listing_update();


--
-- Name: listings listings_first_review; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_first_review BEFORE INSERT ON public.listings FOR EACH ROW EXECUTE FUNCTION public.listings_first_review();


--
-- Name: listings listings_guard_agreement; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_guard_agreement BEFORE UPDATE OF status ON public.listings FOR EACH ROW EXECUTE FUNCTION public.listings_guard_agreement();


--
-- Name: listings listings_guard_hidden; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_guard_hidden BEFORE UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.guard_listing_hidden();


--
-- Name: listings listings_keep_offer_open; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_keep_offer_open BEFORE UPDATE OF status ON public.listings FOR EACH ROW EXECUTE FUNCTION public.keep_offer_open();


--
-- Name: listings listings_review_first; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_review_first BEFORE INSERT ON public.listings FOR EACH ROW EXECUTE FUNCTION public.enforce_review_before_listing();


--
-- Name: listings listings_urgent; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER listings_urgent BEFORE INSERT OR UPDATE OF urgent_until ON public.listings FOR EACH ROW EXECUTE FUNCTION public.enforce_urgent_listing();


--
-- Name: messages messages_block_suspended; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER messages_block_suspended BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.block_suspended_writes();


--
-- Name: messages messages_respect_blocks; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER messages_respect_blocks BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.messages_respect_blocks();


--
-- Name: messages messages_youth_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER messages_youth_guard BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.youth_message_guard();


--
-- Name: notice_comments notice_comments_block_suspended; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER notice_comments_block_suspended BEFORE INSERT ON public.notice_comments FOR EACH ROW EXECUTE FUNCTION public.block_suspended_writes();


--
-- Name: noticeboard_posts noticeboard_guard_hidden; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER noticeboard_guard_hidden BEFORE UPDATE ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.guard_notice_hidden();


--
-- Name: noticeboard_posts noticeboard_posts_block_suspended; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER noticeboard_posts_block_suspended BEFORE INSERT ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.block_suspended_writes();


--
-- Name: partner_accounts partner_accounts_before; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER partner_accounts_before BEFORE INSERT OR UPDATE ON public.partner_accounts FOR EACH ROW EXECUTE FUNCTION public.partner_accounts_before();


--
-- Name: partner_accounts partner_accounts_bump_version; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER partner_accounts_bump_version AFTER INSERT OR DELETE OR UPDATE ON public.partner_accounts FOR EACH STATEMENT EXECUTE FUNCTION public.bump_partners_version();


--
-- Name: partner_accounts partner_accounts_sync; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER partner_accounts_sync AFTER INSERT OR UPDATE OF package, status ON public.partner_accounts FOR EACH ROW EXECUTE FUNCTION public.partner_accounts_sync();


--
-- Name: partner_placements partner_placements_bump_version; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER partner_placements_bump_version AFTER INSERT OR DELETE OR UPDATE ON public.partner_placements FOR EACH STATEMENT EXECUTE FUNCTION public.bump_partners_version();


--
-- Name: partners partners_bump_version; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER partners_bump_version AFTER INSERT OR DELETE OR UPDATE ON public.partners FOR EACH STATEMENT EXECUTE FUNCTION public.bump_partners_version();


--
-- Name: profiles profiles_deleted_cleanup; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_deleted_cleanup BEFORE UPDATE OF deleted_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profile_deleted_cleanup();


--
-- Name: profiles profiles_deleted_scrub; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_deleted_scrub BEFORE UPDATE OF deleted_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profile_deleted_scrub();


--
-- Name: profiles profiles_guard_moderation; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_guard_moderation BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_moderation_columns();


--
-- Name: profiles profiles_kommune_required; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_kommune_required BEFORE INSERT OR UPDATE OF onboarded_at, municipality ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_kommune();


--
-- Name: profiles profiles_suspension_ban; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_suspension_ban AFTER UPDATE OF suspended_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.sync_suspension_ban();


--
-- Name: profiles profiles_youth_role_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_youth_role_guard BEFORE UPDATE OF role ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.youth_role_guard();


--
-- Name: proposals proposals_accept_open_listing; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER proposals_accept_open_listing BEFORE UPDATE OF status ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.proposals_accept_needs_open_listing();


--
-- Name: proposals proposals_block_suspended; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER proposals_block_suspended BEFORE INSERT ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.block_suspended_writes();


--
-- Name: proposals proposals_offer_audience; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER proposals_offer_audience BEFORE INSERT ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.enforce_offer_audience();


--
-- Name: proposals proposals_open_listing; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER proposals_open_listing BEFORE INSERT ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.proposals_need_open_listing();


--
-- Name: proposals proposals_review_first; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER proposals_review_first BEFORE INSERT OR UPDATE OF status ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.enforce_review_before_proposal();


--
-- Name: proposals proposals_tilbud_pause; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER proposals_tilbud_pause BEFORE INSERT ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.enforce_tilbud_pause();


--
-- Name: reports reports_auto_moderate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER reports_auto_moderate AFTER INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.reports_auto_moderate();


--
-- Name: reports reports_auto_restore; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER reports_auto_restore AFTER UPDATE OF status ON public.reports FOR EACH ROW WHEN (((old.status = 'OPEN'::public.report_status) AND (new.status = 'RESOLVED'::public.report_status) AND (new.outcome = 'dismiss'::text))) EXECUTE FUNCTION public.reports_auto_restore();


--
-- Name: reviews reviews_block_suspended; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER reviews_block_suspended BEFORE INSERT ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.block_suspended_writes();


--
-- Name: agreement_snapshots t_agreement_cancelled_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_agreement_cancelled_by BEFORE UPDATE OF cancelled_at ON public.agreement_snapshots FOR EACH ROW EXECUTE FUNCTION public.agreement_cancelled_by();


--
-- Name: agreement_snapshots t_agreement_copy_schedule; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_agreement_copy_schedule BEFORE INSERT ON public.agreement_snapshots FOR EACH ROW EXECUTE FUNCTION public.agreement_copy_schedule();


--
-- Name: area_photos t_area_photo_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_area_photo_guard BEFORE INSERT ON public.area_photos FOR EACH ROW EXECUTE FUNCTION public.area_photo_guard();


--
-- Name: completion_confirmations t_completed_counter; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_completed_counter AFTER INSERT ON public.completion_confirmations FOR EACH ROW EXECUTE FUNCTION public.bump_completed_counter();


--
-- Name: profiles t_display_name_rule; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_display_name_rule BEFORE UPDATE OF display_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_display_name();


--
-- Name: profiles t_drop_notes_on_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_drop_notes_on_delete AFTER UPDATE OF deleted_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.drop_notes_on_delete();


--
-- Name: event_messages t_event_messages_notify; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_event_messages_notify AFTER INSERT ON public.event_messages FOR EACH ROW EXECUTE FUNCTION public.notify_event_message();


--
-- Name: lend_items t_lend_item_to_notice; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_lend_item_to_notice AFTER INSERT OR DELETE OR UPDATE ON public.lend_items FOR EACH ROW EXECUTE FUNCTION public.lend_item_to_notice();


--
-- Name: lend_items t_lend_items_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_lend_items_guard BEFORE INSERT OR UPDATE ON public.lend_items FOR EACH ROW EXECUTE FUNCTION public.lend_items_guard();


--
-- Name: lend_requests t_lend_requests_cancelled; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_lend_requests_cancelled AFTER UPDATE OF status ON public.lend_requests FOR EACH ROW EXECUTE FUNCTION public.notify_lend_cancelled();


--
-- Name: listings t_listings_first_refusal; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_listings_first_refusal BEFORE INSERT OR UPDATE OF first_to_followed_until ON public.listings FOR EACH ROW EXECUTE FUNCTION public.guard_first_refusal();


--
-- Name: listings t_listings_notify_kommune; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_listings_notify_kommune AFTER INSERT OR UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.notify_kommune_new_oppdrag();


--
-- Name: listings t_listings_rate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_listings_rate BEFORE INSERT ON public.listings FOR EACH ROW EXECUTE FUNCTION public.listings_rate_guard();


--
-- Name: listings t_listings_saved_search_alerts; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_listings_saved_search_alerts AFTER INSERT OR UPDATE OF status ON public.listings FOR EACH ROW WHEN ((new.invited_profile_id IS NULL)) EXECUTE FUNCTION public.notify_saved_searches();


--
-- Name: listings t_listings_search; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_listings_search BEFORE INSERT OR UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.listings_search_tsv();


--
-- Name: listings t_listings_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_listings_touch BEFORE UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: messages t_messages_attachment_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_attachment_guard BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.messages_attachment_guard();


--
-- Name: messages t_messages_attachment_owner; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_attachment_owner BEFORE INSERT OR UPDATE OF attachment_path ON public.messages FOR EACH ROW EXECUTE FUNCTION public.messages_attachment_owner();


--
-- Name: messages t_messages_author_read; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_author_read AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.message_author_read();


--
-- Name: messages t_messages_away_reply; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_away_reply AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.messages_away_reply();


--
-- Name: messages t_messages_bump; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_bump AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.bump_conversation();


--
-- Name: messages t_messages_check_reply; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_check_reply BEFORE INSERT ON public.messages FOR EACH ROW WHEN ((new.reply_to_id IS NOT NULL)) EXECUTE FUNCTION public.messages_check_reply();


--
-- Name: messages t_messages_end_snooze; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_end_snooze AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.messages_end_snooze();


--
-- Name: messages t_messages_push; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_push AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.push_on_message();


--
-- Name: messages t_messages_rate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_rate BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.message_rate_guard();


--
-- Name: messages t_messages_unarchive; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_messages_unarchive AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.messages_unarchive();


--
-- Name: profiles t_minnabo_drop_on_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_minnabo_drop_on_delete AFTER UPDATE OF deleted_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.minnabo_drop_on_delete();


--
-- Name: no_show_reports t_no_show_recount; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_no_show_recount AFTER INSERT OR UPDATE ON public.no_show_reports FOR EACH ROW EXECUTE FUNCTION public.no_show_recount();


--
-- Name: messages t_normalize_chat_attachment; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_normalize_chat_attachment BEFORE INSERT OR UPDATE OF attachment_path ON public.messages FOR EACH ROW EXECUTE FUNCTION public.normalize_chat_attachment();


--
-- Name: notice_comments t_notice_comment_added; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_comment_added BEFORE INSERT ON public.notice_comments FOR EACH ROW EXECUTE FUNCTION public.notice_comment_added();


--
-- Name: notice_comments t_notice_comment_thread_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_comment_thread_guard BEFORE INSERT ON public.notice_comments FOR EACH ROW EXECUTE FUNCTION public.notice_comment_thread_guard();


--
-- Name: noticeboard_posts t_notice_images_sync; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_images_sync BEFORE INSERT OR UPDATE OF image_path, image_paths ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notice_images_sync();


--
-- Name: noticeboard_posts t_notice_nabolag_sync; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_nabolag_sync BEFORE INSERT OR UPDATE OF neighbourhood_id ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notice_nabolag_sync();


--
-- Name: noticeboard_posts t_notice_to_lend_item; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_to_lend_item AFTER INSERT OR UPDATE OF kind, title, body, image_path, image_paths, done_at, hidden_at ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notice_to_lend_item();


--
-- Name: noticeboard_posts t_notice_to_lend_item_del; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_to_lend_item_del BEFORE DELETE ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notice_to_lend_item();


--
-- Name: noticeboard_posts t_notice_topic_alerts; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_topic_alerts AFTER INSERT ON public.noticeboard_posts FOR EACH ROW WHEN ((new.topic IS NOT NULL)) EXECUTE FUNCTION public.notice_topic_alerts();


--
-- Name: noticeboard_posts t_notice_topic_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_topic_guard BEFORE INSERT OR UPDATE ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notice_topic_guard();


--
-- Name: noticeboard_posts t_notice_touch_edit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notice_touch_edit BEFORE UPDATE ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notice_touch_edit();


--
-- Name: noticeboard_posts t_notices_rate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notices_rate BEFORE INSERT ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notices_rate_guard();


--
-- Name: notifications t_notifications_push; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notifications_push AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.push_on_notification();


--
-- Name: noticeboard_posts t_notify_kommune_post; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notify_kommune_post AFTER INSERT ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notify_kommune_post();


--
-- Name: noticeboard_posts t_notify_nabolag_post; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_notify_nabolag_post AFTER INSERT ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.notify_nabolag_post();


--
-- Name: service_offer_details t_offer_details_search; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_offer_details_search AFTER INSERT OR UPDATE ON public.service_offer_details FOR EACH ROW EXECUTE FUNCTION public.listing_details_touch_search();


--
-- Name: conversation_participants t_participants_hide_reads; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_participants_hide_reads BEFORE UPDATE ON public.conversation_participants FOR EACH ROW EXECUTE FUNCTION public.participants_hide_reads();


--
-- Name: conversation_participants t_participants_share_reads_default; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_participants_share_reads_default BEFORE INSERT ON public.conversation_participants FOR EACH ROW EXECUTE FUNCTION public.participants_share_reads_default();


--
-- Name: noticeboard_posts t_partner_event_news; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_partner_event_news AFTER INSERT OR UPDATE OF partner_id ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.partner_news_to_followers();


--
-- Name: partners t_partner_offer_news; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_partner_offer_news AFTER UPDATE OF offer ON public.partners FOR EACH ROW EXECUTE FUNCTION public.partner_news_to_followers();


--
-- Name: partner_questions t_partner_question_answered; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_partner_question_answered AFTER UPDATE OF answered_at ON public.partner_questions FOR EACH ROW EXECUTE FUNCTION public.partner_question_answered();


--
-- Name: partner_questions t_partner_question_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_partner_question_guard BEFORE INSERT ON public.partner_questions FOR EACH ROW EXECUTE FUNCTION public.partner_question_guard();


--
-- Name: profile_private t_profile_private_sync; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_profile_private_sync AFTER INSERT OR UPDATE ON public.profile_private FOR EACH ROW EXECUTE FUNCTION public.profile_private_sync();


--
-- Name: profiles t_profiles_deleted_1_3_data; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_profiles_deleted_1_3_data AFTER UPDATE OF deleted_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profile_deleted_1_3_data();


--
-- Name: profiles t_profiles_deleted_new_data; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_profiles_deleted_new_data AFTER UPDATE OF deleted_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profile_deleted_new_data();


--
-- Name: profiles t_profiles_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: community_projects t_project_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_project_guard BEFORE INSERT OR UPDATE ON public.community_projects FOR EACH ROW EXECUTE FUNCTION public.project_guard();


--
-- Name: proposals t_proposal_revision_notify; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_proposal_revision_notify AFTER UPDATE OF status ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.proposal_revision_notify();


--
-- Name: proposals t_proposals_notify_guardians; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_proposals_notify_guardians AFTER UPDATE OF status ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.proposals_notify_guardians();


--
-- Name: proposals t_proposals_notify_others; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_proposals_notify_others AFTER UPDATE OF status ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.proposals_notify_others();


--
-- Name: proposals t_proposals_respect_invite; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_proposals_respect_invite BEFORE INSERT ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.proposals_respect_invite();


--
-- Name: proposals t_proposals_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_proposals_stamp BEFORE INSERT OR UPDATE ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.proposals_stamp();


--
-- Name: proposals t_proposals_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_proposals_touch BEFORE UPDATE ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: reviews t_review_notify; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_review_notify AFTER INSERT ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.review_notify();


--
-- Name: reviews t_reviews_guard_approval; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_reviews_guard_approval BEFORE UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.reviews_guard_approval();


--
-- Name: reviews t_reviews_need_approval; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_reviews_need_approval BEFORE INSERT ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.reviews_need_approval();


--
-- Name: task_details t_task_details_derive; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_task_details_derive BEFORE INSERT OR UPDATE OF wizard ON public.task_details FOR EACH ROW EXECUTE FUNCTION public.task_details_derive();


--
-- Name: task_details t_task_details_helpers; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_task_details_helpers AFTER INSERT OR UPDATE OF wizard ON public.task_details FOR EACH ROW EXECUTE FUNCTION public.task_details_helpers();


--
-- Name: task_details t_task_details_search; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_task_details_search AFTER INSERT OR UPDATE ON public.task_details FOR EACH ROW EXECUTE FUNCTION public.listing_details_touch_search();


--
-- Name: listings t_words_listings; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_words_listings BEFORE INSERT OR UPDATE OF title ON public.listings FOR EACH ROW EXECUTE FUNCTION public.block_banned_words('title');


--
-- Name: notice_comments t_words_notice_comments; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_words_notice_comments BEFORE INSERT OR UPDATE OF body ON public.notice_comments FOR EACH ROW EXECUTE FUNCTION public.block_banned_words('body');


--
-- Name: noticeboard_posts t_words_notices; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_words_notices BEFORE INSERT OR UPDATE OF title, body ON public.noticeboard_posts FOR EACH ROW EXECUTE FUNCTION public.block_banned_words('title', 'body');


--
-- Name: profiles t_words_profiles; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_words_profiles BEFORE UPDATE OF display_name, presentation ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.block_banned_words('display_name', 'presentation');


--
-- Name: reviews t_words_reviews; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_words_reviews BEFORE INSERT OR UPDATE OF comment ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.block_banned_words('comment');


--
-- Name: task_details t_words_task_details; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER t_words_task_details BEFORE INSERT OR UPDATE OF description ON public.task_details FOR EACH ROW EXECUTE FUNCTION public.block_banned_words('description');


--
-- Name: agreement_reminders agreement_reminders_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_reminders
    ADD CONSTRAINT agreement_reminders_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.agreement_snapshots(proposal_id) ON DELETE CASCADE;


--
-- Name: agreement_snapshots agreement_snapshots_cancelled_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_snapshots
    ADD CONSTRAINT agreement_snapshots_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: agreement_snapshots agreement_snapshots_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_snapshots
    ADD CONSTRAINT agreement_snapshots_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: agreement_snapshots agreement_snapshots_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_snapshots
    ADD CONSTRAINT agreement_snapshots_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.proposals(id) ON DELETE CASCADE;


--
-- Name: agreement_snapshots agreement_snapshots_repeat_set_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_snapshots
    ADD CONSTRAINT agreement_snapshots_repeat_set_by_fkey FOREIGN KEY (repeat_set_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: agreement_time_proposals agreement_time_proposals_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_time_proposals
    ADD CONSTRAINT agreement_time_proposals_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.agreement_snapshots(proposal_id) ON DELETE CASCADE;


--
-- Name: agreement_time_proposals agreement_time_proposals_proposed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_time_proposals
    ADD CONSTRAINT agreement_time_proposals_proposed_by_fkey FOREIGN KEY (proposed_by) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: agreement_visits agreement_visits_done_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_visits
    ADD CONSTRAINT agreement_visits_done_by_fkey FOREIGN KEY (done_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: agreement_visits agreement_visits_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agreement_visits
    ADD CONSTRAINT agreement_visits_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.agreement_snapshots(proposal_id) ON DELETE CASCADE;


--
-- Name: ai_usage ai_usage_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_usage
    ADD CONSTRAINT ai_usage_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: area_photo_likes area_photo_likes_photo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.area_photo_likes
    ADD CONSTRAINT area_photo_likes_photo_id_fkey FOREIGN KEY (photo_id) REFERENCES public.area_photos(id) ON DELETE CASCADE;


--
-- Name: area_photo_likes area_photo_likes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.area_photo_likes
    ADD CONSTRAINT area_photo_likes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: area_photos area_photos_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.area_photos
    ADD CONSTRAINT area_photos_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: away_paused_listings away_paused_listings_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.away_paused_listings
    ADD CONSTRAINT away_paused_listings_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: away_paused_listings away_paused_listings_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.away_paused_listings
    ADD CONSTRAINT away_paused_listings_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: away_replies away_replies_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.away_replies
    ADD CONSTRAINT away_replies_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: away_replies away_replies_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.away_replies
    ADD CONSTRAINT away_replies_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: blocks blocks_blocked_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT blocks_blocked_profile_id_fkey FOREIGN KEY (blocked_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: blocks blocks_by_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT blocks_by_profile_id_fkey FOREIGN KEY (by_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: buddy_signups buddy_signups_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buddy_signups
    ADD CONSTRAINT buddy_signups_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: business_profiles business_profiles_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_profiles
    ADD CONSTRAINT business_profiles_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: business_tips business_tips_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.business_tips
    ADD CONSTRAINT business_tips_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: community_projects community_projects_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_projects
    ADD CONSTRAINT community_projects_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: community_projects community_projects_neighbourhood_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_projects
    ADD CONSTRAINT community_projects_neighbourhood_id_fkey FOREIGN KEY (neighbourhood_id) REFERENCES public.neighbourhoods(id) ON DELETE SET NULL;


--
-- Name: completion_confirmations completion_confirmations_agreement_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.completion_confirmations
    ADD CONSTRAINT completion_confirmations_agreement_proposal_id_fkey FOREIGN KEY (agreement_proposal_id) REFERENCES public.agreement_snapshots(proposal_id) ON DELETE CASCADE;


--
-- Name: completion_confirmations completion_confirmations_by_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.completion_confirmations
    ADD CONSTRAINT completion_confirmations_by_profile_id_fkey FOREIGN KEY (by_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: consent_records consent_records_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.consent_records
    ADD CONSTRAINT consent_records_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: conversation_participants conversation_participants_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_participants
    ADD CONSTRAINT conversation_participants_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: conversation_participants conversation_participants_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_participants
    ADD CONSTRAINT conversation_participants_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: conversations conversations_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: conversations conversations_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE SET NULL;


--
-- Name: donation_records donation_records_club_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_records
    ADD CONSTRAINT donation_records_club_id_fkey FOREIGN KEY (club_id) REFERENCES public.clubs(id) ON DELETE SET NULL;


--
-- Name: donation_records donation_records_organisation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_records
    ADD CONSTRAINT donation_records_organisation_id_fkey FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE SET NULL;


--
-- Name: dugnad_reminders dugnad_reminders_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dugnad_reminders
    ADD CONSTRAINT dugnad_reminders_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: dugnad_reminders dugnad_reminders_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dugnad_reminders
    ADD CONSTRAINT dugnad_reminders_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: event_item_takers event_item_takers_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_item_takers
    ADD CONSTRAINT event_item_takers_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.event_items(id) ON DELETE CASCADE;


--
-- Name: event_item_takers event_item_takers_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_item_takers
    ADD CONSTRAINT event_item_takers_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: event_items event_items_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_items
    ADD CONSTRAINT event_items_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: event_items event_items_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_items
    ADD CONSTRAINT event_items_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: event_messages event_messages_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_messages
    ADD CONSTRAINT event_messages_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: event_messages event_messages_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_messages
    ADD CONSTRAINT event_messages_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: event_photos event_photos_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_photos
    ADD CONSTRAINT event_photos_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: event_photos event_photos_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_photos
    ADD CONSTRAINT event_photos_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: feature_reminders feature_reminders_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_reminders
    ADD CONSTRAINT feature_reminders_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: follows follows_followed_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follows
    ADD CONSTRAINT follows_followed_id_fkey FOREIGN KEY (followed_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: follows follows_follower_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follows
    ADD CONSTRAINT follows_follower_id_fkey FOREIGN KEY (follower_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: guardian_links guardian_links_guardian_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.guardian_links
    ADD CONSTRAINT guardian_links_guardian_id_fkey FOREIGN KEY (guardian_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: guardian_links guardian_links_youth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.guardian_links
    ADD CONSTRAINT guardian_links_youth_id_fkey FOREIGN KEY (youth_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: held_pushes held_pushes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.held_pushes
    ADD CONSTRAINT held_pushes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: household_invites household_invites_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.household_invites
    ADD CONSTRAINT household_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: household_invites household_invites_household_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.household_invites
    ADD CONSTRAINT household_invites_household_id_fkey FOREIGN KEY (household_id) REFERENCES public.households(id) ON DELETE CASCADE;


--
-- Name: household_members household_members_household_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.household_members
    ADD CONSTRAINT household_members_household_id_fkey FOREIGN KEY (household_id) REFERENCES public.households(id) ON DELETE CASCADE;


--
-- Name: household_members household_members_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.household_members
    ADD CONSTRAINT household_members_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: inactivity_notices inactivity_notices_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inactivity_notices
    ADD CONSTRAINT inactivity_notices_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: invites invites_invitee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invites
    ADD CONSTRAINT invites_invitee_id_fkey FOREIGN KEY (invitee_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: invites invites_inviter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invites
    ADD CONSTRAINT invites_inviter_id_fkey FOREIGN KEY (inviter_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: job_workspaces job_workspaces_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_workspaces
    ADD CONSTRAINT job_workspaces_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.proposals(id) ON DELETE CASCADE;


--
-- Name: kommune_waitlist kommune_waitlist_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kommune_waitlist
    ADD CONSTRAINT kommune_waitlist_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: lend_items lend_items_neighbourhood_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_items
    ADD CONSTRAINT lend_items_neighbourhood_id_fkey FOREIGN KEY (neighbourhood_id) REFERENCES public.neighbourhoods(id) ON DELETE SET NULL;


--
-- Name: lend_items lend_items_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_items
    ADD CONSTRAINT lend_items_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE SET NULL;


--
-- Name: lend_items lend_items_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_items
    ADD CONSTRAINT lend_items_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: lend_requests lend_requests_borrower_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_requests
    ADD CONSTRAINT lend_requests_borrower_id_fkey FOREIGN KEY (borrower_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: lend_requests lend_requests_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lend_requests
    ADD CONSTRAINT lend_requests_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.lend_items(id) ON DELETE CASCADE;


--
-- Name: listing_images listing_images_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_images
    ADD CONSTRAINT listing_images_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: listing_joiners listing_joiners_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_joiners
    ADD CONSTRAINT listing_joiners_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: listing_joiners listing_joiners_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_joiners
    ADD CONSTRAINT listing_joiners_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: listing_private listing_private_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_private
    ADD CONSTRAINT listing_private_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: listing_questions listing_questions_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_questions
    ADD CONSTRAINT listing_questions_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: listing_questions listing_questions_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_questions
    ADD CONSTRAINT listing_questions_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: listing_reminders listing_reminders_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_reminders
    ADD CONSTRAINT listing_reminders_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: listing_views listing_views_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_views
    ADD CONSTRAINT listing_views_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: listing_views listing_views_viewer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_views
    ADD CONSTRAINT listing_views_viewer_id_fkey FOREIGN KEY (viewer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: listings listings_category_slug_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_category_slug_fkey FOREIGN KEY (category_slug) REFERENCES public.categories(slug);


--
-- Name: listings listings_invited_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_invited_profile_id_fkey FOREIGN KEY (invited_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: listings listings_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: listings listings_repeat_of_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_repeat_of_fkey FOREIGN KEY (repeat_of) REFERENCES public.proposals(id) ON DELETE SET NULL;


--
-- Name: message_reads message_reads_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_reads
    ADD CONSTRAINT message_reads_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: message_reads message_reads_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_reads
    ADD CONSTRAINT message_reads_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: messages messages_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: messages messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: messages messages_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.proposals(id) ON DELETE SET NULL;


--
-- Name: messages messages_reply_to_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_reply_to_id_fkey FOREIGN KEY (reply_to_id) REFERENCES public.messages(id) ON DELETE SET NULL;


--
-- Name: minnabo_messages minnabo_messages_broadcast_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_messages
    ADD CONSTRAINT minnabo_messages_broadcast_id_fkey FOREIGN KEY (broadcast_id) REFERENCES public.minnabo_broadcasts(id) ON DELETE CASCADE;


--
-- Name: minnabo_messages minnabo_messages_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_messages
    ADD CONSTRAINT minnabo_messages_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: minnabo_messages minnabo_messages_reply_to_broadcast_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_messages
    ADD CONSTRAINT minnabo_messages_reply_to_broadcast_id_fkey FOREIGN KEY (reply_to_broadcast_id) REFERENCES public.minnabo_broadcasts(id) ON DELETE SET NULL;


--
-- Name: minnabo_poll_votes minnabo_poll_votes_broadcast_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_poll_votes
    ADD CONSTRAINT minnabo_poll_votes_broadcast_id_fkey FOREIGN KEY (broadcast_id) REFERENCES public.minnabo_broadcasts(id) ON DELETE CASCADE;


--
-- Name: minnabo_poll_votes minnabo_poll_votes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.minnabo_poll_votes
    ADD CONSTRAINT minnabo_poll_votes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: neighbour_waves neighbour_waves_from_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbour_waves
    ADD CONSTRAINT neighbour_waves_from_profile_id_fkey FOREIGN KEY (from_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: neighbour_waves neighbour_waves_to_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbour_waves
    ADD CONSTRAINT neighbour_waves_to_profile_id_fkey FOREIGN KEY (to_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: neighbourhood_hosts neighbourhood_hosts_neighbourhood_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhood_hosts
    ADD CONSTRAINT neighbourhood_hosts_neighbourhood_id_fkey FOREIGN KEY (neighbourhood_id) REFERENCES public.neighbourhoods(id) ON DELETE CASCADE;


--
-- Name: neighbourhood_hosts neighbourhood_hosts_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhood_hosts
    ADD CONSTRAINT neighbourhood_hosts_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: neighbourhood_members neighbourhood_members_neighbourhood_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhood_members
    ADD CONSTRAINT neighbourhood_members_neighbourhood_id_fkey FOREIGN KEY (neighbourhood_id) REFERENCES public.neighbourhoods(id) ON DELETE CASCADE;


--
-- Name: neighbourhood_members neighbourhood_members_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhood_members
    ADD CONSTRAINT neighbourhood_members_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: neighbourhoods neighbourhoods_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.neighbourhoods
    ADD CONSTRAINT neighbourhoods_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: news_views news_views_article_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news_views
    ADD CONSTRAINT news_views_article_id_fkey FOREIGN KEY (article_id) REFERENCES public.news_articles(id) ON DELETE CASCADE;


--
-- Name: no_show_reports no_show_reports_agreement_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.no_show_reports
    ADD CONSTRAINT no_show_reports_agreement_proposal_id_fkey FOREIGN KEY (agreement_proposal_id) REFERENCES public.proposals(id) ON DELETE CASCADE;


--
-- Name: no_show_reports no_show_reports_reported_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.no_show_reports
    ADD CONSTRAINT no_show_reports_reported_id_fkey FOREIGN KEY (reported_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: no_show_reports no_show_reports_reporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.no_show_reports
    ADD CONSTRAINT no_show_reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_comment_likes notice_comment_likes_comment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_comment_likes
    ADD CONSTRAINT notice_comment_likes_comment_id_fkey FOREIGN KEY (comment_id) REFERENCES public.notice_comments(id) ON DELETE CASCADE;


--
-- Name: notice_comment_likes notice_comment_likes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_comment_likes
    ADD CONSTRAINT notice_comment_likes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_comments notice_comments_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_comments
    ADD CONSTRAINT notice_comments_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_comments notice_comments_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_comments
    ADD CONSTRAINT notice_comments_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: notice_comments notice_comments_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_comments
    ADD CONSTRAINT notice_comments_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.notice_comments(id) ON DELETE CASCADE;


--
-- Name: notice_likes notice_likes_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_likes
    ADD CONSTRAINT notice_likes_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: notice_likes notice_likes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_likes
    ADD CONSTRAINT notice_likes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_metoo notice_metoo_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_metoo
    ADD CONSTRAINT notice_metoo_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: notice_metoo notice_metoo_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_metoo
    ADD CONSTRAINT notice_metoo_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_reactions notice_reactions_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reactions
    ADD CONSTRAINT notice_reactions_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: notice_reactions notice_reactions_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reactions
    ADD CONSTRAINT notice_reactions_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_reservations notice_reservations_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reservations
    ADD CONSTRAINT notice_reservations_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: notice_reservations notice_reservations_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reservations
    ADD CONSTRAINT notice_reservations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_signups notice_signups_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_signups
    ADD CONSTRAINT notice_signups_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: notice_signups notice_signups_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_signups
    ADD CONSTRAINT notice_signups_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: notice_votes notice_votes_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_votes
    ADD CONSTRAINT notice_votes_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: notice_votes notice_votes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_votes
    ADD CONSTRAINT notice_votes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: noticeboard_posts noticeboard_posts_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.noticeboard_posts
    ADD CONSTRAINT noticeboard_posts_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: noticeboard_posts noticeboard_posts_neighbourhood_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.noticeboard_posts
    ADD CONSTRAINT noticeboard_posts_neighbourhood_id_fkey FOREIGN KEY (neighbourhood_id) REFERENCES public.neighbourhoods(id) ON DELETE RESTRICT;


--
-- Name: noticeboard_posts noticeboard_posts_organisation_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.noticeboard_posts
    ADD CONSTRAINT noticeboard_posts_organisation_fk FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE SET NULL;


--
-- Name: noticeboard_posts noticeboard_posts_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.noticeboard_posts
    ADD CONSTRAINT noticeboard_posts_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE SET NULL;


--
-- Name: notifications notifications_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: organisation_admins organisation_admins_organisation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisation_admins
    ADD CONSTRAINT organisation_admins_organisation_id_fkey FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE CASCADE;


--
-- Name: organisation_admins organisation_admins_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisation_admins
    ADD CONSTRAINT organisation_admins_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: partner_accounts partner_accounts_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_accounts
    ADD CONSTRAINT partner_accounts_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_events partner_events_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_events
    ADD CONSTRAINT partner_events_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_follows partner_follows_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_follows
    ADD CONSTRAINT partner_follows_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_follows partner_follows_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_follows
    ADD CONSTRAINT partner_follows_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: partner_helper_codes partner_helper_codes_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_helper_codes
    ADD CONSTRAINT partner_helper_codes_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_invoices partner_invoices_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_invoices
    ADD CONSTRAINT partner_invoices_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE SET NULL;


--
-- Name: partner_placements partner_placements_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_placements
    ADD CONSTRAINT partner_placements_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_profile_changes partner_profile_changes_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_profile_changes
    ADD CONSTRAINT partner_profile_changes_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_questions partner_questions_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_questions
    ADD CONSTRAINT partner_questions_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_questions partner_questions_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_questions
    ADD CONSTRAINT partner_questions_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: partner_reminders partner_reminders_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_reminders
    ADD CONSTRAINT partner_reminders_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_thanks partner_thanks_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_thanks
    ADD CONSTRAINT partner_thanks_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_thanks partner_thanks_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_thanks
    ADD CONSTRAINT partner_thanks_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: partners partners_category_slug_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partners
    ADD CONSTRAINT partners_category_slug_fkey FOREIGN KEY (category_slug) REFERENCES public.categories(slug);


--
-- Name: police_certificates police_certificates_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.police_certificates
    ADD CONSTRAINT police_certificates_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: portfolio_items portfolio_items_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.portfolio_items
    ADD CONSTRAINT portfolio_items_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profile_home_notes profile_home_notes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_home_notes
    ADD CONSTRAINT profile_home_notes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profile_moderation profile_moderation_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_moderation
    ADD CONSTRAINT profile_moderation_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profile_private profile_private_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_private
    ADD CONSTRAINT profile_private_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profile_settings profile_settings_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_settings
    ADD CONSTRAINT profile_settings_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: project_supporters project_supporters_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_supporters
    ADD CONSTRAINT project_supporters_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: project_supporters project_supporters_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_supporters
    ADD CONSTRAINT project_supporters_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.community_projects(id) ON DELETE CASCADE;


--
-- Name: proposal_revisions proposal_revisions_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposal_revisions
    ADD CONSTRAINT proposal_revisions_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: proposal_revisions proposal_revisions_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposal_revisions
    ADD CONSTRAINT proposal_revisions_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.proposals(id) ON DELETE CASCADE;


--
-- Name: proposals proposals_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: proposals proposals_from_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_from_profile_id_fkey FOREIGN KEY (from_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: proposals proposals_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: proposals proposals_rescue_from_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_rescue_from_fkey FOREIGN KEY (rescue_from) REFERENCES public.proposals(id) ON DELETE SET NULL;


--
-- Name: proposals proposals_to_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_to_profile_id_fkey FOREIGN KEY (to_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: push_tokens push_tokens_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_tokens
    ADD CONSTRAINT push_tokens_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: reports reports_by_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_by_profile_id_fkey FOREIGN KEY (by_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: reports reports_resolved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES public.profiles(id);


--
-- Name: review_reminders review_reminders_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_reminders
    ADD CONSTRAINT review_reminders_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: review_reminders review_reminders_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_reminders
    ADD CONSTRAINT review_reminders_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.agreement_snapshots(proposal_id) ON DELETE CASCADE;


--
-- Name: reviews reviews_agreement_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_agreement_proposal_id_fkey FOREIGN KEY (agreement_proposal_id) REFERENCES public.agreement_snapshots(proposal_id) ON DELETE CASCADE;


--
-- Name: reviews reviews_from_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_from_profile_id_fkey FOREIGN KEY (from_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: reviews reviews_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: reviews reviews_to_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_to_profile_id_fkey FOREIGN KEY (to_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: safe_trips safe_trips_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.safe_trips
    ADD CONSTRAINT safe_trips_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: safe_trips safe_trips_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.safe_trips
    ADD CONSTRAINT safe_trips_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.proposals(id) ON DELETE SET NULL;


--
-- Name: saved_listings saved_listings_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_listings
    ADD CONSTRAINT saved_listings_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: saved_listings saved_listings_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_listings
    ADD CONSTRAINT saved_listings_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: saved_notices saved_notices_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_notices
    ADD CONSTRAINT saved_notices_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.noticeboard_posts(id) ON DELETE CASCADE;


--
-- Name: saved_notices saved_notices_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_notices
    ADD CONSTRAINT saved_notices_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: saved_searches saved_searches_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_searches
    ADD CONSTRAINT saved_searches_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: scheduled_messages scheduled_messages_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scheduled_messages
    ADD CONSTRAINT scheduled_messages_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: scheduled_messages scheduled_messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scheduled_messages
    ADD CONSTRAINT scheduled_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: service_offer_details service_offer_details_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_offer_details
    ADD CONSTRAINT service_offer_details_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: shared_addresses shared_addresses_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shared_addresses
    ADD CONSTRAINT shared_addresses_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: shared_addresses shared_addresses_from_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shared_addresses
    ADD CONSTRAINT shared_addresses_from_profile_id_fkey FOREIGN KEY (from_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: skill_endorsements skill_endorsements_endorser_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.skill_endorsements
    ADD CONSTRAINT skill_endorsements_endorser_id_fkey FOREIGN KEY (endorser_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: skill_endorsements skill_endorsements_target_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.skill_endorsements
    ADD CONSTRAINT skill_endorsements_target_id_fkey FOREIGN KEY (target_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: support_votes support_votes_organisation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_votes
    ADD CONSTRAINT support_votes_organisation_id_fkey FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE CASCADE;


--
-- Name: support_votes support_votes_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_votes
    ADD CONSTRAINT support_votes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: task_details task_details_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_details
    ADD CONSTRAINT task_details_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE CASCADE;


--
-- Name: thank_cards thank_cards_from_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.thank_cards
    ADD CONSTRAINT thank_cards_from_profile_id_fkey FOREIGN KEY (from_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: thank_cards thank_cards_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.thank_cards
    ADD CONSTRAINT thank_cards_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.proposals(id) ON DELETE CASCADE;


--
-- Name: thank_cards thank_cards_to_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.thank_cards
    ADD CONSTRAINT thank_cards_to_profile_id_fkey FOREIGN KEY (to_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: trusted_contacts trusted_contacts_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trusted_contacts
    ADD CONSTRAINT trusted_contacts_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: verifications verifications_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verifications
    ADD CONSTRAINT verifications_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: account_deletions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.account_deletions ENABLE ROW LEVEL SECURITY;

--
-- Name: admin_audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: agreement_reminders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agreement_reminders ENABLE ROW LEVEL SECURITY;

--
-- Name: agreement_snapshots; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agreement_snapshots ENABLE ROW LEVEL SECURITY;

--
-- Name: agreement_time_proposals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agreement_time_proposals ENABLE ROW LEVEL SECURITY;

--
-- Name: agreement_visits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agreement_visits ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_usage; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

--
-- Name: app_secrets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;

--
-- Name: app_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: app_settings app_settings_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_settings_read ON public.app_settings FOR SELECT TO anon, authenticated USING (((key ~~ 'platform.%'::text) OR (key = ANY (ARRAY['partners.version'::text, 'partners.max_hovedpartnere'::text]))));


--
-- Name: area_photo_likes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.area_photo_likes ENABLE ROW LEVEL SECURITY;

--
-- Name: area_photos; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.area_photos ENABLE ROW LEVEL SECURITY;

--
-- Name: away_paused_listings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.away_paused_listings ENABLE ROW LEVEL SECURITY;

--
-- Name: away_replies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.away_replies ENABLE ROW LEVEL SECURITY;

--
-- Name: banned_words; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.banned_words ENABLE ROW LEVEL SECURITY;

--
-- Name: blocks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;

--
-- Name: buddy_signups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.buddy_signups ENABLE ROW LEVEL SECURITY;

--
-- Name: business_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: business_tips; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.business_tips ENABLE ROW LEVEL SECURITY;

--
-- Name: categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

--
-- Name: clubs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;

--
-- Name: community_projects; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.community_projects ENABLE ROW LEVEL SECURITY;

--
-- Name: completion_confirmations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.completion_confirmations ENABLE ROW LEVEL SECURITY;

--
-- Name: consent_records; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;

--
-- Name: contact_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: conversation_participants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;

--
-- Name: conversations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

--
-- Name: donation_goals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.donation_goals ENABLE ROW LEVEL SECURITY;

--
-- Name: donation_records; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.donation_records ENABLE ROW LEVEL SECURITY;

--
-- Name: dugnad_reminders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.dugnad_reminders ENABLE ROW LEVEL SECURITY;

--
-- Name: event_item_takers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_item_takers ENABLE ROW LEVEL SECURITY;

--
-- Name: event_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_items ENABLE ROW LEVEL SECURITY;

--
-- Name: event_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: event_photos; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_photos ENABLE ROW LEVEL SECURITY;

--
-- Name: feature_reminders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.feature_reminders ENABLE ROW LEVEL SECURITY;

--
-- Name: follows; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

--
-- Name: follows follows_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY follows_read_own ON public.follows FOR SELECT TO authenticated USING ((follower_id = auth.uid()));


--
-- Name: follows follows_write_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY follows_write_own ON public.follows TO authenticated USING ((follower_id = auth.uid())) WITH CHECK ((follower_id = auth.uid()));


--
-- Name: guardian_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.guardian_links ENABLE ROW LEVEL SECURITY;

--
-- Name: held_pushes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.held_pushes ENABLE ROW LEVEL SECURITY;

--
-- Name: household_invites; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.household_invites ENABLE ROW LEVEL SECURITY;

--
-- Name: household_members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;

--
-- Name: households; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;

--
-- Name: inactivity_notices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inactivity_notices ENABLE ROW LEVEL SECURITY;

--
-- Name: invites; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;

--
-- Name: job_workspaces; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.job_workspaces ENABLE ROW LEVEL SECURITY;

--
-- Name: job_workspaces job_workspaces_participants; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY job_workspaces_participants ON public.job_workspaces TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.proposals p
  WHERE ((p.id = job_workspaces.proposal_id) AND ((p.from_profile_id = auth.uid()) OR (p.to_profile_id = auth.uid())))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.proposals p
  WHERE ((p.id = job_workspaces.proposal_id) AND ((p.from_profile_id = auth.uid()) OR (p.to_profile_id = auth.uid()))))));


--
-- Name: kommune_waitlist; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.kommune_waitlist ENABLE ROW LEVEL SECURITY;

--
-- Name: kommuner; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.kommuner ENABLE ROW LEVEL SECURITY;

--
-- Name: kommuner kommuner_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY kommuner_read ON public.kommuner FOR SELECT TO anon, authenticated USING (true);


--
-- Name: lend_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.lend_items ENABLE ROW LEVEL SECURITY;

--
-- Name: lend_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.lend_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_images; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.listing_images ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_joiners; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.listing_joiners ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_private; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.listing_private ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_questions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.listing_questions ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_reminders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.listing_reminders ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_views; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.listing_views ENABLE ROW LEVEL SECURITY;

--
-- Name: listings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;

--
-- Name: message_reads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.message_reads ENABLE ROW LEVEL SECURITY;

--
-- Name: messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

--
-- Name: minnabo_broadcasts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.minnabo_broadcasts ENABLE ROW LEVEL SECURITY;

--
-- Name: minnabo_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.minnabo_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: minnabo_poll_votes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.minnabo_poll_votes ENABLE ROW LEVEL SECURITY;

--
-- Name: neighbour_waves; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.neighbour_waves ENABLE ROW LEVEL SECURITY;

--
-- Name: neighbourhood_hosts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.neighbourhood_hosts ENABLE ROW LEVEL SECURITY;

--
-- Name: neighbourhood_members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.neighbourhood_members ENABLE ROW LEVEL SECURITY;

--
-- Name: neighbourhood_members neighbourhood_members_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY neighbourhood_members_read ON public.neighbourhood_members FOR SELECT TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: neighbourhoods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.neighbourhoods ENABLE ROW LEVEL SECURITY;

--
-- Name: neighbourhoods neighbourhoods_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY neighbourhoods_read ON public.neighbourhoods FOR SELECT TO authenticated USING ((active OR public.is_admin()));


--
-- Name: news_articles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.news_articles ENABLE ROW LEVEL SECURITY;

--
-- Name: news_views; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.news_views ENABLE ROW LEVEL SECURITY;

--
-- Name: newsletter_subscribers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

--
-- Name: no_show_reports no_show_read_involved; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY no_show_read_involved ON public.no_show_reports FOR SELECT TO authenticated USING (((reporter_id = auth.uid()) OR (reported_id = auth.uid())));


--
-- Name: no_show_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.no_show_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_comment_likes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_comment_likes ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_comments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_comments ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_likes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_likes ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_metoo; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_metoo ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_reactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_reactions ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_reservations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_reservations ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_signups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_signups ENABLE ROW LEVEL SECURITY;

--
-- Name: notice_votes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notice_votes ENABLE ROW LEVEL SECURITY;

--
-- Name: noticeboard_posts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.noticeboard_posts ENABLE ROW LEVEL SECURITY;

--
-- Name: noticeboard_posts noticeboard_read_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY noticeboard_read_all ON public.noticeboard_posts FOR SELECT TO authenticated USING ((((hidden_at IS NULL) OR (author_id = auth.uid()) OR public.is_admin()) AND ((neighbourhood_id IS NULL) OR (author_id = auth.uid()) OR public.is_admin() OR public.is_nabolag_member(neighbourhood_id))));


--
-- Name: noticeboard_posts noticeboard_write_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY noticeboard_write_own ON public.noticeboard_posts TO authenticated USING ((author_id = auth.uid())) WITH CHECK (((author_id = auth.uid()) AND ((neighbourhood_id IS NULL) OR public.is_nabolag_member(neighbourhood_id))));


--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: organisation_admins; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organisation_admins ENABLE ROW LEVEL SECURITY;

--
-- Name: organisations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;

--
-- Name: agreement_snapshots p_agree_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_agree_read ON public.agreement_snapshots FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.proposals p
  WHERE ((p.id = agreement_snapshots.proposal_id) AND public.is_participant(p.conversation_id)))));


--
-- Name: agreement_visits p_agreement_visits_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_agreement_visits_read ON public.agreement_visits FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.proposals p
  WHERE ((p.id = agreement_visits.proposal_id) AND ((auth.uid() = p.from_profile_id) OR (auth.uid() = p.to_profile_id))))));


--
-- Name: area_photos p_area_photos_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_area_photos_admin ON public.area_photos FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: area_photos p_area_photos_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_area_photos_delete ON public.area_photos FOR DELETE TO authenticated USING (((profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: area_photos p_area_photos_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_area_photos_insert ON public.area_photos FOR INSERT TO authenticated WITH CHECK (((profile_id = auth.uid()) AND (hidden_at IS NULL)));


--
-- Name: area_photos p_area_photos_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_area_photos_read ON public.area_photos FOR SELECT TO authenticated USING (((hidden_at IS NULL) OR (profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: banned_words p_banned_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_banned_admin ON public.banned_words TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: business_profiles p_biz_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_biz_read ON public.business_profiles FOR SELECT TO authenticated USING (((profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: blocks p_blocks_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_blocks_all ON public.blocks TO authenticated USING ((by_profile_id = auth.uid())) WITH CHECK ((by_profile_id = auth.uid()));


--
-- Name: buddy_signups p_buddy_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_buddy_admin ON public.buddy_signups FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: buddy_signups p_buddy_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_buddy_delete ON public.buddy_signups FOR DELETE TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: buddy_signups p_buddy_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_buddy_read ON public.buddy_signups FOR SELECT TO authenticated USING (((profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: business_tips p_business_tips_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_business_tips_admin ON public.business_tips FOR SELECT TO authenticated USING (public.is_admin());


--
-- Name: business_tips p_business_tips_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_business_tips_insert ON public.business_tips FOR INSERT TO authenticated WITH CHECK ((profile_id = auth.uid()));


--
-- Name: categories p_categories_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_categories_read ON public.categories FOR SELECT TO authenticated USING (true);


--
-- Name: completion_confirmations p_comp_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_comp_read ON public.completion_confirmations FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.proposals p
  WHERE ((p.id = completion_confirmations.agreement_proposal_id) AND public.is_participant(p.conversation_id)))));


--
-- Name: consent_records p_consent_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_consent_all ON public.consent_records TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: conversations p_conv_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_conv_read ON public.conversations FOR SELECT TO authenticated USING (public.is_participant(id));


--
-- Name: conversation_participants p_convpart_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_convpart_read ON public.conversation_participants FOR SELECT TO authenticated USING (public.is_participant(conversation_id));


--
-- Name: donation_goals p_donation_goals_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_donation_goals_admin ON public.donation_goals TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: donation_goals p_donation_goals_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_donation_goals_read ON public.donation_goals FOR SELECT TO authenticated USING (true);


--
-- Name: donation_records p_donations_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_donations_read ON public.donation_records FOR SELECT TO authenticated USING ((status = 'transferred'::text));


--
-- Name: event_messages p_event_messages_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_event_messages_read ON public.event_messages FOR SELECT TO authenticated USING (public.can_use_event_chat(notice_id));


--
-- Name: profile_home_notes p_home_notes_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_home_notes_own ON public.profile_home_notes TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: invites p_invites_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_invites_read ON public.invites FOR SELECT TO authenticated USING (((inviter_id = auth.uid()) OR (invitee_id = auth.uid())));


--
-- Name: lend_items p_lend_items_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_lend_items_read ON public.lend_items FOR SELECT TO authenticated USING (((owner_id = auth.uid()) OR (active AND (EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = lend_items.owner_id) AND (p.deleted_at IS NULL) AND (p.suspended_at IS NULL)))) AND ((neighbourhood_id IS NULL) OR public.is_nabolag_member(neighbourhood_id)))));


--
-- Name: lend_items p_lend_items_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_lend_items_write ON public.lend_items TO authenticated USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: lend_requests p_lend_requests_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_lend_requests_read ON public.lend_requests FOR SELECT TO authenticated USING (((borrower_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.lend_items i
  WHERE ((i.id = lend_requests.item_id) AND (i.owner_id = auth.uid()))))));


--
-- Name: listing_images p_limg_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_limg_read ON public.listing_images FOR SELECT TO authenticated USING (true);


--
-- Name: listing_images p_limg_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_limg_write ON public.listing_images TO authenticated USING (public.owns_listing(listing_id)) WITH CHECK (public.owns_listing(listing_id));


--
-- Name: listing_private p_listing_private_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_listing_private_own ON public.listing_private TO authenticated USING (public.owns_listing(listing_id)) WITH CHECK (public.owns_listing(listing_id));


--
-- Name: listing_questions p_listing_questions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_listing_questions_read ON public.listing_questions FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.listings l
  WHERE (l.id = listing_questions.listing_id))));


--
-- Name: listings p_listings_del; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_listings_del ON public.listings FOR DELETE TO authenticated USING (((owner_id = auth.uid()) AND (NOT (EXISTS ( SELECT 1
   FROM public.conversations c
  WHERE (c.listing_id = listings.id))))));


--
-- Name: listings p_listings_ins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_listings_ins ON public.listings FOR INSERT TO authenticated WITH CHECK ((owner_id = auth.uid()));


--
-- Name: listings p_listings_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_listings_read ON public.listings FOR SELECT TO authenticated USING ((((status <> 'REMOVED'::public.listing_status) AND (NOT admin_hidden) AND ((invited_profile_id IS NULL) OR (invited_profile_id = auth.uid())) AND ((first_to_followed_until IS NULL) OR (first_to_followed_until <= now()) OR public.is_followed_by(owner_id)) AND (((type)::text <> 'SERVICE_OFFER'::text) OR (NOT ( SELECT public.is_youth(auth.uid()) AS is_youth)))) OR (owner_id = auth.uid()) OR public.is_admin()));


--
-- Name: listings p_listings_upd; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_listings_upd ON public.listings FOR UPDATE TO authenticated USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: messages p_msg_ins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_msg_ins ON public.messages FOR INSERT TO authenticated WITH CHECK ((public.is_participant(conversation_id) AND (author_id = auth.uid()) AND ((kind)::text = ANY (ARRAY['TEXT'::text, 'IMAGE'::text, 'AUDIO'::text])) AND (((kind)::text <> 'AUDIO'::text) OR ((attachment_path IS NOT NULL) AND (audio_ms IS NOT NULL)))));


--
-- Name: messages p_msg_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_msg_read ON public.messages FOR SELECT TO authenticated USING (public.is_participant(conversation_id));


--
-- Name: neighbourhood_hosts p_nabolag_hosts_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_nabolag_hosts_admin ON public.neighbourhood_hosts TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: neighbourhood_hosts p_nabolag_hosts_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_nabolag_hosts_read ON public.neighbourhood_hosts FOR SELECT TO authenticated USING (true);


--
-- Name: notice_comments p_notice_comments_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_comments_delete ON public.notice_comments FOR DELETE TO authenticated USING (((author_id = auth.uid()) OR public.is_admin() OR (EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE ((n.id = notice_comments.notice_id) AND (n.author_id = auth.uid()))))));


--
-- Name: notice_comments p_notice_comments_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_comments_insert ON public.notice_comments FOR INSERT TO authenticated WITH CHECK (((author_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE (n.id = notice_comments.notice_id)))));


--
-- Name: notice_comments p_notice_comments_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_comments_read ON public.notice_comments FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE ((n.id = notice_comments.notice_id) AND ((n.hidden_at IS NULL) OR (n.author_id = auth.uid()) OR public.is_admin())))));


--
-- Name: notice_likes p_notice_likes_del; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_likes_del ON public.notice_likes FOR DELETE TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: notice_likes p_notice_likes_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_likes_own ON public.notice_likes FOR INSERT TO authenticated WITH CHECK (((profile_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE (n.id = notice_likes.notice_id)))));


--
-- Name: notice_likes p_notice_likes_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_likes_read ON public.notice_likes FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE (n.id = notice_likes.notice_id))));


--
-- Name: notice_reactions p_notice_reactions_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_reactions_delete ON public.notice_reactions FOR DELETE TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: notice_reactions p_notice_reactions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_reactions_read ON public.notice_reactions FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE (n.id = notice_reactions.notice_id))));


--
-- Name: notice_reactions p_notice_reactions_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_reactions_write ON public.notice_reactions FOR INSERT TO authenticated WITH CHECK (((profile_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE (n.id = notice_reactions.notice_id)))));


--
-- Name: notice_reservations p_notice_reservations_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_reservations_read ON public.notice_reservations FOR SELECT TO authenticated USING (((profile_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE ((n.id = notice_reservations.notice_id) AND (n.author_id = auth.uid()))))));


--
-- Name: notice_signups p_notice_signups_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_signups_read ON public.notice_signups FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.noticeboard_posts n
  WHERE (n.id = notice_signups.notice_id))));


--
-- Name: notice_votes p_notice_votes_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notice_votes_read ON public.notice_votes FOR SELECT TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: notifications p_notif_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_notif_all ON public.notifications TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: organisation_admins p_org_admins_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_org_admins_admin ON public.organisation_admins TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: organisation_admins p_org_admins_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_org_admins_read ON public.organisation_admins FOR SELECT TO authenticated USING (((profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: organisations p_organisations_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_organisations_admin ON public.organisations TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: organisations p_organisations_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_organisations_read ON public.organisations FOR SELECT TO authenticated USING ((active OR public.is_admin()));


--
-- Name: partner_follows p_partner_follows_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_partner_follows_own ON public.partner_follows TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: partner_questions p_partner_questions_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_partner_questions_admin ON public.partner_questions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: partner_questions p_partner_questions_ask; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_partner_questions_ask ON public.partner_questions FOR INSERT TO authenticated WITH CHECK (((profile_id = auth.uid()) AND (answer IS NULL) AND (answered_at IS NULL) AND (hidden_at IS NULL)));


--
-- Name: partner_questions p_partner_questions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_partner_questions_read ON public.partner_questions FOR SELECT TO authenticated USING ((((hidden_at IS NULL) AND ((answered_at IS NOT NULL) OR (profile_id = auth.uid()))) OR public.is_admin()));


--
-- Name: partner_thanks p_partner_thanks_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_partner_thanks_own ON public.partner_thanks FOR SELECT TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: partners p_partners_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_partners_read ON public.partners FOR SELECT TO authenticated USING ((public.partner_is_visible(id) OR public.is_admin()));


--
-- Name: partner_placements p_placements_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_placements_read ON public.partner_placements FOR SELECT TO authenticated USING (true);


--
-- Name: police_certificates p_police_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_police_read_own ON public.police_certificates FOR SELECT TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: portfolio_items p_portfolio_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_portfolio_own ON public.portfolio_items TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: portfolio_items p_portfolio_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_portfolio_read ON public.portfolio_items FOR SELECT TO authenticated USING (true);


--
-- Name: proposal_revisions p_prev_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_prev_read ON public.proposal_revisions FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.proposals p
  WHERE ((p.id = proposal_revisions.proposal_id) AND public.is_participant(p.conversation_id)))));


--
-- Name: profile_private p_profile_private_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_profile_private_own ON public.profile_private FOR SELECT TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: profiles p_profiles_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK ((id = auth.uid()));


--
-- Name: profiles p_profiles_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_profiles_read ON public.profiles FOR SELECT TO authenticated USING (true);


--
-- Name: profiles p_profiles_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_profiles_update ON public.profiles FOR UPDATE TO authenticated USING ((id = auth.uid())) WITH CHECK ((id = auth.uid()));


--
-- Name: community_projects p_projects_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_projects_read ON public.community_projects FOR SELECT TO authenticated USING ((((hidden_at IS NULL) OR (author_id = auth.uid()) OR public.is_admin()) AND ((neighbourhood_id IS NULL) OR (author_id = auth.uid()) OR public.is_nabolag_member(neighbourhood_id) OR public.is_admin())));


--
-- Name: community_projects p_projects_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_projects_write ON public.community_projects TO authenticated USING ((author_id = auth.uid())) WITH CHECK (((author_id = auth.uid()) AND (hidden_at IS NULL) AND ((neighbourhood_id IS NULL) OR public.is_nabolag_member(neighbourhood_id))));


--
-- Name: proposals p_prop_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_prop_read ON public.proposals FOR SELECT TO authenticated USING (public.is_participant(conversation_id));


--
-- Name: push_tokens p_push_tokens_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_push_tokens_own ON public.push_tokens TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: message_reads p_reads_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_reads_all ON public.message_reads TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: reports p_reports_ins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_reports_ins ON public.reports FOR INSERT TO authenticated WITH CHECK ((by_profile_id = auth.uid()));


--
-- Name: reports p_reports_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_reports_read ON public.reports FOR SELECT TO authenticated USING (((by_profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: reports p_reports_upd; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_reports_upd ON public.reports FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: reviews p_reviews_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_reviews_read ON public.reviews FOR SELECT TO authenticated USING (((from_profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: saved_listings p_saved_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_saved_all ON public.saved_listings TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: saved_notices p_saved_notices_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_saved_notices_own ON public.saved_notices TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: saved_searches p_savedsearch_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_savedsearch_all ON public.saved_searches TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: scheduled_messages p_sched_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_sched_own ON public.scheduled_messages FOR SELECT TO authenticated USING ((author_id = auth.uid()));


--
-- Name: profile_settings p_settings_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_settings_own ON public.profile_settings TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: service_offer_details p_soffer_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_soffer_read ON public.service_offer_details FOR SELECT TO authenticated USING (true);


--
-- Name: service_offer_details p_soffer_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_soffer_write ON public.service_offer_details TO authenticated USING (public.owns_listing(listing_id)) WITH CHECK (public.owns_listing(listing_id));


--
-- Name: task_details p_task_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_task_read ON public.task_details FOR SELECT TO authenticated USING (true);


--
-- Name: task_details p_task_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_task_write ON public.task_details TO authenticated USING (public.owns_listing(listing_id)) WITH CHECK (public.owns_listing(listing_id));


--
-- Name: thank_cards p_thank_cards_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_thank_cards_read ON public.thank_cards FOR SELECT TO authenticated USING (true);


--
-- Name: agreement_time_proposals p_time_prop_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_time_prop_read ON public.agreement_time_proposals FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.proposals p
  WHERE ((p.id = agreement_time_proposals.proposal_id) AND ((auth.uid() = p.from_profile_id) OR (auth.uid() = p.to_profile_id))))));


--
-- Name: verifications p_verif_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_verif_read ON public.verifications FOR SELECT TO authenticated USING (((profile_id = auth.uid()) OR public.is_admin()));


--
-- Name: kommune_waitlist p_waitlist_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_waitlist_own ON public.kommune_waitlist TO authenticated USING (((profile_id = auth.uid()) OR public.is_admin())) WITH CHECK ((profile_id = auth.uid()));


--
-- Name: neighbour_waves p_waves_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_waves_own ON public.neighbour_waves FOR SELECT TO authenticated USING ((from_profile_id = auth.uid()));


--
-- Name: partner_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_events ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_follows; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_follows ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_helper_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_helper_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_invoices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_invoices ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_placements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_placements ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_profile_changes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_profile_changes ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_questions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_questions ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_reminders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_reminders ENABLE ROW LEVEL SECURITY;

--
-- Name: partner_thanks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partner_thanks ENABLE ROW LEVEL SECURITY;

--
-- Name: partners; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;

--
-- Name: police_certificates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.police_certificates ENABLE ROW LEVEL SECURITY;

--
-- Name: portfolio_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.portfolio_items ENABLE ROW LEVEL SECURITY;

--
-- Name: profile_home_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profile_home_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: profile_moderation; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profile_moderation ENABLE ROW LEVEL SECURITY;

--
-- Name: profile_moderation profile_moderation_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY profile_moderation_own ON public.profile_moderation FOR SELECT TO authenticated USING ((profile_id = auth.uid()));


--
-- Name: profile_private; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profile_private ENABLE ROW LEVEL SECURITY;

--
-- Name: profile_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profile_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: project_supporters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_supporters ENABLE ROW LEVEL SECURITY;

--
-- Name: proposal_revisions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.proposal_revisions ENABLE ROW LEVEL SECURITY;

--
-- Name: proposals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;

--
-- Name: push_tokens; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

--
-- Name: reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

--
-- Name: review_reminders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.review_reminders ENABLE ROW LEVEL SECURITY;

--
-- Name: reviews; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

--
-- Name: safe_trips; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.safe_trips ENABLE ROW LEVEL SECURITY;

--
-- Name: safe_trips safe_trips_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY safe_trips_own ON public.safe_trips TO authenticated USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: saved_listings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.saved_listings ENABLE ROW LEVEL SECURITY;

--
-- Name: saved_notices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.saved_notices ENABLE ROW LEVEL SECURITY;

--
-- Name: saved_searches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;

--
-- Name: scheduled_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.scheduled_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: search_terms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.search_terms ENABLE ROW LEVEL SECURITY;

--
-- Name: service_offer_details; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.service_offer_details ENABLE ROW LEVEL SECURITY;

--
-- Name: shared_addresses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shared_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: skill_endorsements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.skill_endorsements ENABLE ROW LEVEL SECURITY;

--
-- Name: skill_endorsements skill_endorsements_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY skill_endorsements_delete_own ON public.skill_endorsements FOR DELETE TO authenticated USING ((endorser_id = auth.uid()));


--
-- Name: skill_endorsements skill_endorsements_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY skill_endorsements_insert ON public.skill_endorsements FOR INSERT TO authenticated WITH CHECK (((endorser_id = auth.uid()) AND public.has_completed_agreement(endorser_id, target_id)));


--
-- Name: skill_endorsements skill_endorsements_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY skill_endorsements_read ON public.skill_endorsements FOR SELECT TO authenticated USING (true);


--
-- Name: snow_alerts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.snow_alerts ENABLE ROW LEVEL SECURITY;

--
-- Name: storage_purge_queue; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.storage_purge_queue ENABLE ROW LEVEL SECURITY;

--
-- Name: stripe_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;

--
-- Name: support_votes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.support_votes ENABLE ROW LEVEL SECURITY;

--
-- Name: task_details; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_details ENABLE ROW LEVEL SECURITY;

--
-- Name: thank_cards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.thank_cards ENABLE ROW LEVEL SECURITY;

--
-- Name: trusted_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.trusted_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: trusted_contacts trusted_contacts_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY trusted_contacts_own ON public.trusted_contacts TO authenticated USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));


--
-- Name: verifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.verifications ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

-- =============================================================================
-- 2. Triggers on auth.users – profile row for every login; only Vipps creates accounts (0114)
-- =============================================================================

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER t_only_vipps_signups BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION only_vipps_signups();

-- =============================================================================
-- 3. Storage
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('avatars', 'avatars', t, 10485760, '{image/jpeg,image/png,image/webp}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('chat-attachments', 'chat-attachments', f, 41943040, '{image/jpeg,image/png,image/webp,audio/*,video/mp4,video/quicktime,application/pdf}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('listing-images', 'listing-images', t, 10485760, '{image/jpeg,image/png,image/webp}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('police-certificates', 'police-certificates', f, null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('public-web', 'public-web', t, 2097152, '{image/png,image/jpeg,image/webp}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('report-attachments', 'report-attachments', f, null, null) on conflict (id) do nothing;

create policy "chat attachments read" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'chat-attachments'::text) AND can_read_chat_attachment(name)));
create policy "police certificates write own" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'police-certificates'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "report attachments delete own" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'report-attachments'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "report attachments read own or admin" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'report-attachments'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR is_admin())));
create policy "report attachments write own" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'report-attachments'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "storage delete own folder" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = ANY (ARRAY['avatars'::text, 'listing-images'::text, 'chat-attachments'::text])) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "storage read public buckets" on storage.objects as PERMISSIVE for SELECT to authenticated using ((bucket_id = ANY (ARRAY['avatars'::text, 'listing-images'::text])));
create policy "storage update own folder" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = ANY (ARRAY['avatars'::text, 'listing-images'::text, 'chat-attachments'::text])) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "storage write own folder" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = ANY (ARRAY['avatars'::text, 'listing-images'::text, 'chat-attachments'::text])) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

-- =============================================================================
-- 4. Realtime – tables streamed to the app (supabase_realtime publication)
-- =============================================================================

alter publication supabase_realtime add table public.app_settings;
alter publication supabase_realtime add table public.categories;
alter publication supabase_realtime add table public.conversation_participants;
alter publication supabase_realtime add table public.conversations;
alter publication supabase_realtime add table public.donation_records;
alter publication supabase_realtime add table public.kommuner;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.partner_placements;
alter publication supabase_realtime add table public.partners;
alter publication supabase_realtime add table public.proposals;

-- =============================================================================
-- 5. Scheduled jobs (pg_cron)
-- =============================================================================

select cron.schedule('minnabo-auto-archive', '20 3 * * *', 'select public.auto_archive_conversations()');
select cron.schedule('minnabo-chat-retention', '25 3 * * *', 'select public.minnabo_purge_old()');
select cron.schedule('minnabo-clear-arrival-place', '17 * * * *', 'select public.clear_arrival_places()');
select cron.schedule('minnabo-community-reminders', '30 16 * * *', 'select public.send_community_reminders()');
select cron.schedule('minnabo-daily-match', '0 16 * * *', 'select public.send_daily_match_digest()');
select cron.schedule('minnabo-end-away', '5 0 * * *', 'select public.end_away_periods()');
select cron.schedule('minnabo-expired-notices', '*/15 * * * *', 'select public.close_expired_notices()');
select cron.schedule('minnabo-feature-reminders', '*/10 * * * *', 'select public.send_feature_reminders()');
select cron.schedule('minnabo-first-refusal', '*/10 * * * *', 'select public.release_first_refusals()');
select cron.schedule('minnabo-held-pushes', '*/10 * * * *', 'select public.release_held_pushes()');
select cron.schedule('minnabo-job-day', '*/10 * * * *', 'select public.run_job_day_checks()');
select cron.schedule('minnabo-lift-suspensions', '*/10 * * * *', 'select public.lift_expired_suspensions()');
select cron.schedule('minnabo-listing-reminders', '25 * * * *', 'select public.send_listing_reminders()');
select cron.schedule('minnabo-privacy-cleanup', '40 3 * * *', 'select public.privacy_cleanup()');
select cron.schedule('minnabo-reminders', '*/10 * * * *', 'select public.send_agreement_reminders()');
select cron.schedule('minnabo-repeat-visits', '*/10 * * * *', 'select public.send_repeat_visit_reminders()');
select cron.schedule('minnabo-retention', '15 3 * * *', 'select public.retention_tick()');
select cron.schedule('minnabo-review-reminders', '5 * * * *', 'select public.send_review_reminders()');
select cron.schedule('minnabo-scheduled-messages', '* * * * *', 'select public.send_scheduled_messages()');
select cron.schedule('minnabo-snow-alert', '0 15 * 10,11,12,1,2,3,4 *', 'select public.call_snow_alert()');
select cron.schedule('minnabo-weekly-digest', '0 17 * * 0', 'select public.weekly_digest()');

-- =============================================================================
-- 6. Seed data: categories
-- =============================================================================

INSERT INTO public.categories VALUES ('hage', 'Hage', 'feather', 'hage', '#D9F0BE', '#3A7010', true, 1, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('renhold', 'Rengjøring', 'droplet', 'rengjoring', '#D3ECFA', '#0B6FA3', true, 2, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('flytting', 'Flytting/bæring', 'package', 'flytting', '#F4E6D0', '#8C5714', true, 3, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('transport', 'Transport/levering', 'truck', 'transport', '#E4E1FA', '#4F40B5', true, 4, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('montering', 'Montering', 'tool', 'montering', '#FBE1D5', '#A5461F', true, 5, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('snomaking', 'Snømåking', 'cloud-snow', 'snomaking', '#DFEAF8', '#2E5A9A', true, 6, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('maling', 'Maling/vedlikehold', 'edit-3', 'maling', '#F8DCE7', '#9E335E', true, 7, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('dyrepass', 'Dyrepass', 'heart', 'dyrepass', '#F7EDC6', '#7A5F00', true, 8, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('datahjelp', 'Datahjelp', 'monitor', 'data', '#D4F2E8', '#136F5C', true, 9, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('arrangement', 'Arrangementshjelp', 'calendar', 'arrangement', '#EEDDF7', '#7B359F', true, 10, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('snekring', 'Snekring/småreparasjoner', 'snekring', 'montering', '#EFE3D3', '#7A4A1C', true, 11, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('vinduspuss', 'Vinduspuss', 'vinduspuss', 'rengjoring', '#DDF0F7', '#13708F', true, 12, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('bilpleie', 'Bilpleie', 'bilpleie', 'transport', '#E2E7F0', '#34466B', true, 13, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('handling', 'Handling og ærender', 'handling', 'tag', '#FBEBD3', '#8A5300', true, 14, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('leksehjelp', 'Leksehjelp', 'leksehjelp', 'file', '#E6E2F8', '#4A3BA8', true, 15, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('husvakt', 'Hus- og plantevakt', 'husvakt', 'home', '#DCF1DF', '#2D6B37', true, 16, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('ved', 'Ved og fyring', 'ved', 'zap', '#F6E0D4', '#8C3F1A', true, 17, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('bortkjoring', 'Bortkjøring og rydding', 'bortkjoring', 'refresh', '#E0EEE6', '#2F6248', true, 18, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('sykkel', 'Sykkelreparasjon', 'sykkel', 'montering', '#DCEBF6', '#1F5C8A', true, 19, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('matlaging', 'Matlaging og baking', 'matlaging', 'heart', '#FBE4E0', '#9A3426', true, 20, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('selskap', 'Selskap og følge', 'selskap', 'users', '#F7E2EE', '#8A2F62', true, 21, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('barnevakt', 'Barnevakt', 'barnevakt', 'smile', '#FDF0CF', '#7A5A00', true, 22, '2026-12-25 15:04:27.667825+01');
INSERT INTO public.categories VALUES ('annet', 'Annet', 'more-horizontal', 'annet', '#E9ECF1', '#46506A', true, 23, '2026-12-25 15:04:27.667825+01');
