-- 0130_proposal_price_kind.sql
--  Gi tilbud (final 2027 design, Ny-Oppdrag-Tilbud) asks «Omtrentlig pris» or «Fast pris». Until now a tilbud had
--  no field for it, so every amount read as an estimate. The kind is stored next to the amount and shown as
--  «ca. 550 kr» (approximate) or «550 kr» (fixed) on the oppdrag, in «Tilbud du har sendt» and in the chat.
--  Only the sender sets it, and only while the tilbud still waits for an answer (the same rule as editing, 0037).
--  Existing tilbud stay «APPROX» – that is how they were always shown.
-- ---------------------------------------------------------------------------

alter table proposals
  add column if not exists price_kind text not null default 'APPROX'
  check (price_kind in ('APPROX', 'FIXED'));

create or replace function set_proposal_price_kind(p_proposal_id uuid, p_kind text)
returns proposals language plpgsql security definer set search_path = public as $$
declare p proposals;
begin
  if p_kind not in ('APPROX', 'FIXED') then
    raise exception 'Ugyldig pristype.' using errcode = '22023';
  end if;
  select * into p from proposals where id = p_proposal_id for update;
  if not found or p.from_profile_id <> auth.uid() then
    raise exception 'Ikke tilgang.' using errcode = '42501';
  end if;
  if p.status not in ('SENT', 'REVISION_PENDING') then
    raise exception 'Tilbudet kan ikke endres nå.';
  end if;
  update proposals set price_kind = p_kind where id = p.id returning * into p;
  return p;
end $$;
revoke all on function set_proposal_price_kind(uuid, text) from public, anon;
grant execute on function set_proposal_price_kind(uuid, text) to authenticated;
