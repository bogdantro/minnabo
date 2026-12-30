-- 0160: «Demp nyheter og tips» in the MinNabo chat (final 2027, Ny-MinNabo › ⋯).
--
-- A person can turn off the varsel (and so the push) for MinNabo's news and polls. The message itself
-- still lands in the thread, and plain messages to one person («Viktige beskjeder om kontoen») always
-- give a varsel. The choice lives in profile_settings.notification_prefs as "minnaboNews": false,
-- next to the other notification switches the app already saves there (no new column, no new policy).
--
-- Only minnabo_send_broadcast changes: the same body as 0111, with the notification insert skipping
-- NEWS and POLL copies for people who muted them.

create or replace function minnabo_send_broadcast(
  p_kind text, p_title text, p_body text, p_options text[] default null,
  p_audience jsonb default '{}'::jsonb, p_staff text default null, p_closes_at timestamptz default null,
  p_actions jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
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
      from minnabo_messages m
      left join profile_settings s on s.profile_id = m.profile_id
     where m.broadcast_id = v_id
       -- news and polls stay quiet for those who chose «Demp nyheter og tips»; anything else always notifies
       and (p_kind not in ('NEWS', 'POLL') or coalesce((s.notification_prefs->>'minnaboNews')::boolean, true));
  return v_id;
end $$;
revoke all on function minnabo_send_broadcast(text, text, text, text[], jsonb, text, timestamptz, jsonb) from public, anon, authenticated;
