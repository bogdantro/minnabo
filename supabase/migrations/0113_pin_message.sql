-- 0113_pin_message.sql
--  «Fest melding» failed on every phone (2026-11-18): the app wrote `pinned` straight into messages, and messages
--  has no update rule – nobody may change a message row directly (editing goes through edit_message, 0109).
--  Pinning now goes through this function, like editing: either person in the conversation can pin any message
--  in it, and there is still at most one pinned message per conversation (0006). `null` unpins.
-- ---------------------------------------------------------------------------

create or replace function set_pinned_message(p_conversation uuid, p_message uuid) returns void
language plpgsql security definer set search_path = public as $$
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
revoke all on function set_pinned_message(uuid, uuid) from public, anon;
grant execute on function set_pinned_message(uuid, uuid) to authenticated;
