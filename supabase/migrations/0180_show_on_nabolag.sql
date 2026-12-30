-- 0180: Personvern › «Vis meg på Nabolag» (design/final-2027 Ny-Personvern, «Dine valg»)
--
-- A person can now choose not to be shown on Nabolag. On by default (as before). When off, their face is left out
-- of the member stack (neighbourhood_info.member_ids) and they are never listed under «Nye naboer»
-- (nabolag_details.newMembers). They stay a member: the count, their own posts and their own view are unchanged.
-- Both functions are copied from 0027 / 0108 with only that one condition added.

alter table profiles add column if not exists show_on_nabolag boolean not null default true;

create or replace function neighbourhood_info(p_municipality text, p_place text)
returns table (
  id uuid,
  name text,
  place text,
  municipality text,
  created_at timestamptz,
  member_count int,
  is_member boolean,
  member_ids uuid[]
)
language sql
stable
security definer
set search_path = public
as $$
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
        select m.profile_id from neighbourhood_members m join profiles p on p.id = m.profile_id
        where m.neighbourhood_id = n.id and (p.show_on_nabolag or m.profile_id = auth.uid())
        order by m.joined_at desc
        limit 5
      ) s
    ), '{}')
  from neighbourhoods n
  where n.municipality = p_municipality and n.place = p_place;
$$;

create or replace function nabolag_details(p_nabolag uuid) returns json
language sql stable security definer set search_path = public as $$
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
         where m.neighbourhood_id = p_nabolag and m.show_as_new and p.show_on_nabolag and m.profile_id <> auth.uid()
           and m.joined_at > now() - interval '30 days' and p.deleted_at is null
           and not exists (select 1 from blocks b where (b.by_profile_id = auth.uid() and b.blocked_profile_id = m.profile_id)
                                                     or (b.by_profile_id = m.profile_id and b.blocked_profile_id = auth.uid()))), '[]'::json)
      else '[]'::json end);
$$;
revoke all on function nabolag_details(uuid) from public, anon;
grant execute on function nabolag_details(uuid) to authenticated;
