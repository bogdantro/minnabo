-- 0120_suspension_appeal.sql
--  Suspendert (design/final-2027, Ny-Suspendert): «Tror du det er feil?» lets a suspended person
--  write to us, and the case timeline shows the day the case was opened («Saken er opprettet · 23. des»).
--
--  The app signs a suspended account out at once (AccountGuard, 0034), so the message can't need a
--  login. While the old access token still works, the app calls my_suspension(): it returns when the
--  suspension started and a random appeal token for this case. send_suspension_appeal(token, message)
--  then works without a login – only for that case, only while it is still open, at most 3 times.
--  A new suspension gets a new token, so an old token never opens a later case.
--  Moderators read the messages in suspension_appeals (admins only).

-- ---------------------------------------------------------------------------
-- tables
-- ---------------------------------------------------------------------------
create table if not exists suspension_cases (
  profile_id uuid primary key references profiles(id) on delete cascade,
  suspended_at timestamptz not null,
  appeal_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
-- no policies: only the security definer functions below touch it (the token must never be readable)
alter table suspension_cases enable row level security;
revoke all on suspension_cases from anon, authenticated;

create table if not exists suspension_appeals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  -- which suspension the message is about, so a later case starts with a clean count
  suspended_at timestamptz not null,
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists suspension_appeals_profile_idx on suspension_appeals (profile_id, created_at desc);
alter table suspension_appeals enable row level security;
revoke all on suspension_appeals from anon;
drop policy if exists p_suspension_appeals_admin on suspension_appeals;
create policy p_suspension_appeals_admin on suspension_appeals for select to authenticated using (is_admin());

-- ---------------------------------------------------------------------------
-- my_suspension(): the signed-in person's open case, or null when not suspended
-- ---------------------------------------------------------------------------
create or replace function my_suspension()
returns json language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_since timestamptz; v_token uuid;
begin
  if v_me is null then return null; end if;
  select suspended_at into v_since from profiles where id = v_me;
  if v_since is null then return null; end if;
  -- one row per person; a new suspension (another suspended_at) replaces the token
  insert into suspension_cases (profile_id, suspended_at) values (v_me, v_since)
  on conflict (profile_id) do update
    set suspended_at = excluded.suspended_at, appeal_token = gen_random_uuid(), created_at = now()
    where suspension_cases.suspended_at is distinct from excluded.suspended_at;
  select appeal_token into v_token from suspension_cases where profile_id = v_me;
  return json_build_object('since', v_since, 'appealToken', v_token);
end $$;
revoke all on function my_suspension() from public;
grant execute on function my_suspension() to authenticated;

-- ---------------------------------------------------------------------------
-- send_suspension_appeal(token, message): «Tror du det er feil?», no login needed
-- ---------------------------------------------------------------------------
create or replace function send_suspension_appeal(p_token uuid, p_message text)
returns void language plpgsql security definer set search_path = public as $$
declare v_case suspension_cases; v_msg text := btrim(coalesce(p_message, '')); v_sent int;
begin
  select c.* into v_case
    from suspension_cases c join profiles p on p.id = c.profile_id
   where c.appeal_token = p_token and p.suspended_at = c.suspended_at;
  if not found then
    -- 42501 like the other refusals; the text is written for the person (src/lib/errors.ts shows it)
    raise exception 'Saken er ikke åpen lenger.' using errcode = '42501';
  end if;
  if char_length(v_msg) < 10 then
    raise exception 'Skriv litt mer, minst 10 tegn.' using errcode = 'P0001';
  end if;
  if char_length(v_msg) > 2000 then
    raise exception 'Meldingen er for lang. Hold den under 2000 tegn.' using errcode = 'P0001';
  end if;
  -- stops one token from filling the moderators' list
  select count(*) into v_sent from suspension_appeals
   where profile_id = v_case.profile_id and suspended_at = v_case.suspended_at;
  if v_sent >= 3 then
    raise exception 'Vi har fått meldingene dine. Du får svar på e-post.' using errcode = 'P0001';
  end if;
  insert into suspension_appeals (profile_id, suspended_at, message) values (v_case.profile_id, v_case.suspended_at, v_msg);
end $$;
revoke all on function send_suspension_appeal(uuid, text) from public;
grant execute on function send_suspension_appeal(uuid, text) to anon, authenticated;
