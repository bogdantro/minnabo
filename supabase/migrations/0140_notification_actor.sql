-- 0140 Who a notification is from (design 2027 final, Ny-Varsler).
--
--   * Varsler shows the person behind each notification: their photo, or initials, with a small kind badge on it.
--     notifications.actor_id remembers that person. It is filled in by a trigger, so none of the ~80 places that
--     call notify() had to change: notify() runs inside the RPC of the person who acted, so auth.uid() is them.
--   * No actor (the MinNabo logo is shown instead) when:
--       - nobody signed in did it (reminders from the scheduler, the job-day messages),
--       - it is about yourself (you are the one who acted),
--       - an admin did it (a moderation decision comes from MinNabo, not from a named moderator),
--       - the kind is MinNabo's own voice: MODERATION, NEW_MATCH («Nytt oppdrag som passer deg»), JOB_DAY, NO_SHOW
--         (a no-show report must not show who reported before MinNabo has looked at it).
--   * «Fjern varselet» deletes the row (already allowed by p_notif_all) and «Angre» inserts it again with the same
--     id and actor. A client-supplied actor_id is only ever seen by the recipient themself (RLS), so it is kept.
--   * The actor's name and photo come from profiles, which every signed-in person can already read.

alter table notifications add column if not exists actor_id uuid references profiles(id) on delete set null;

create or replace function set_notification_actor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actor_id := coalesce(new.actor_id, auth.uid());
  if new.actor_id is not distinct from new.profile_id
     or new.kind in ('MODERATION', 'NEW_MATCH', 'JOB_DAY', 'NO_SHOW')
     or (new.actor_id = auth.uid() and is_admin()) then
    new.actor_id := null;
  end if;
  return new;
end $$;
revoke all on function set_notification_actor() from public, anon, authenticated;

drop trigger if exists notifications_actor on notifications;
create trigger notifications_actor before insert on notifications
  for each row execute function set_notification_actor();
