-- 0131_public_view_count.sql
--  The final 2027 design shows «14 har sett det · 3 har gitt tilbud» on every oppdrag, not only to its owner
--  (Ny-Oppdrag, `.od-seen`). 0099 gave the number to the owner only. It is a bare count – never who opened it –
--  so signed-in neighbours may now read it too, for any listing that is out in the open. Drafts and removed
--  listings still answer null for everyone but the owner.
-- ---------------------------------------------------------------------------

create or replace function listing_view_count(p_listing uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when exists (
           select 1 from listings
            where id = p_listing
              and (owner_id = auth.uid() or status not in ('DRAFT', 'REMOVED'))
         )
         then (select count(*)::int from listing_views where listing_id = p_listing) end;
$$;
revoke all on function listing_view_count(uuid) from public, anon;
grant execute on function listing_view_count(uuid) to authenticated;
