-- 0175 «Følg» a lag or forening (design 2027 final, Ny-Foreninger).
--
--   * organisation_followers: who follows which lag. Only your own rows are ever read back; nobody can see who else
--     follows a lag. A youth account may follow too (it is part of «se Fellesskap»).
--   * Writes go through follow_organisation(id, on), so a lag that is not active can't be followed and the table
--     takes no direct inserts.

create table if not exists organisation_followers (
  organisation_id uuid not null references organisations(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organisation_id, profile_id)
);
create index if not exists organisation_followers_profile_idx on organisation_followers (profile_id);
alter table organisation_followers enable row level security;
drop policy if exists p_org_followers_read on organisation_followers;
create policy p_org_followers_read on organisation_followers for select to authenticated using (profile_id = auth.uid());
revoke insert, update, delete on organisation_followers from anon, authenticated;

-- «Følg» / «Følger»: on = follow, off = stop following. Returns the ids of the lag I follow after the change.
create or replace function follow_organisation(p_organisation uuid, p_on boolean) returns uuid[]
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Du må være logget inn.' using errcode = '42501';
  end if;
  if p_on then
    if not exists (select 1 from organisations where id = p_organisation and active) then
      raise exception 'Fant ikke laget.' using errcode = 'P0001';
    end if;
    insert into organisation_followers (organisation_id, profile_id) values (p_organisation, v_me)
      on conflict do nothing;
  else
    delete from organisation_followers where organisation_id = p_organisation and profile_id = v_me;
  end if;
  return coalesce((select array_agg(organisation_id order by created_at) from organisation_followers where profile_id = v_me), '{}');
end $$;
revoke all on function follow_organisation(uuid, boolean) from public, anon;
grant execute on function follow_organisation(uuid, boolean) to authenticated;
