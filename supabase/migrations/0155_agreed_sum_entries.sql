-- 0155: «Avtalt sum» typed in on «Bekreft jobben» (design/final-2027 Ny-Fullforing, Ny-AvtaltSum, Ny-AretDitt)
--
-- 1. agreed_sum_entries: the sum each person typed in when they confirmed the job. «Valgfritt – bare for din
--    oversikt»: only the person who typed it can read it, so it is its own table and not a column on
--    completion_confirmations (both parties read those rows).
-- 2. set_my_agreed_sum(avtale, øre): save or clear my own sum. Never a payment (rule 4): it only feeds
--    «Avtalt sum i år».
-- 3. finished_jobs: the amount is my own typed sum when I gave one, else the agreed price.
-- 4. my_agreed_sum: each oppdragsgiver also lists their jobs («Måke innkjørsel, 4 ganger · 1 600 kr»).
-- 5. my_year_recap: how many jobs the top category had («6 av jobbene var snømåking»).

create table if not exists agreed_sum_entries (
  proposal_id uuid not null references proposals(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  -- six whole kroner digits at most, like the field in the app
  amount_minor bigint not null check (amount_minor >= 0 and amount_minor <= 99999900),
  updated_at timestamptz not null default now(),
  primary key (proposal_id, profile_id)
);
alter table agreed_sum_entries enable row level security;
drop policy if exists p_agreed_sum_read_own on agreed_sum_entries;
create policy p_agreed_sum_read_own on agreed_sum_entries for select to authenticated
  using (profile_id = auth.uid());
-- written only through set_my_agreed_sum
revoke insert, update, delete on agreed_sum_entries from anon, authenticated;

create or replace function set_my_agreed_sum(p_proposal_id uuid, p_amount_minor bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); p proposals;
begin
  if v_me is null then raise exception 'Ikke innlogget.' using errcode = '42501'; end if;
  select * into p from proposals where id = p_proposal_id;
  if not found then raise exception 'Fant ikke avtalen.'; end if;
  if v_me not in (p.from_profile_id, p.to_profile_id) then raise exception 'Ikke tilgang.' using errcode = '42501'; end if;
  if p_amount_minor is null then
    delete from agreed_sum_entries where proposal_id = p.id and profile_id = v_me;
    return;
  end if;
  if p_amount_minor < 0 or p_amount_minor > 99999900 or p_amount_minor % 100 <> 0 then
    raise exception 'Skriv hele kroner, for eksempel 600.';
  end if;
  insert into agreed_sum_entries (proposal_id, profile_id, amount_minor)
    values (p.id, v_me, p_amount_minor)
  on conflict (proposal_id, profile_id) do update set amount_minor = excluded.amount_minor, updated_at = now();
end $$;
revoke all on function set_my_agreed_sum(uuid, bigint) from public, anon;
grant execute on function set_my_agreed_sum(uuid, bigint) to authenticated;

-- same columns as 0091; only the amount changes
create or replace function finished_jobs(p_me uuid, p_year int)
returns table (proposal_id uuid, helper uuid, client uuid, amount_minor bigint, category text, done_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.from_profile_id, p.to_profile_id,
         coalesce((select e.amount_minor from agreed_sum_entries e where e.proposal_id = p.id and e.profile_id = p_me),
                  p.price_amount_minor),
         l.category_slug, max(c.confirmed_at)
    from proposals p
    join listings l on l.id = p.listing_id
    join completion_confirmations c on c.agreement_proposal_id = p.id
   where p.status = 'ACCEPTED' and p_me in (p.from_profile_id, p.to_profile_id)
   group by p.id, p.from_profile_id, p.to_profile_id, p.price_amount_minor, l.category_slug
  having count(*) >= 2
     and extract(year from max(c.confirmed_at) at time zone 'Europe/Oslo') = p_year;
$$;
revoke all on function finished_jobs(uuid, int) from public, anon, authenticated;

create or replace function my_agreed_sum(p_year int) returns jsonb
language sql stable security definer set search_path = public as $$
  with j as (select f.*, l.title
               from finished_jobs(auth.uid(), p_year) f
               join proposals p on p.id = f.proposal_id
               join listings l on l.id = p.listing_id
              where f.helper = auth.uid()),
       items as (select client, title, count(*)::int as n, sum(amount_minor)::bigint as minor from j group by client, title),
       per as (select client, sum(amount_minor)::bigint as minor, count(*)::int as jobs from j group by client)
  select jsonb_build_object(
    'year', p_year,
    'totalMinor', coalesce((select sum(minor) from per), 0),
    'jobs', coalesce((select sum(jobs) from per), 0),
    'people', coalesce((select jsonb_agg(jsonb_build_object(
                          'name', pr.display_name, 'minor', per.minor, 'jobs', per.jobs,
                          'items', (select coalesce(jsonb_agg(jsonb_build_object('title', i.title, 'count', i.n, 'minor', i.minor)
                                                              order by i.minor desc, i.title), '[]'::jsonb)
                                      from items i where i.client = per.client))
                        order by per.minor desc)
                          from per join profiles pr on pr.id = per.client), '[]'::jsonb));
$$;
revoke all on function my_agreed_sum(int) from public, anon;
grant execute on function my_agreed_sum(int) to authenticated;

create or replace function my_year_recap(p_year int) returns jsonb
language sql stable security definer set search_path = public as $$
  with j as (select * from finished_jobs(auth.uid(), p_year)),
       top as (select category, count(*)::int as n from j where helper = auth.uid()
                group by category order by count(*) desc, category limit 1)
  select jsonb_build_object(
    'year', p_year,
    'helped', (select count(*) from j where helper = auth.uid()),
    'gotHelp', (select count(*) from j where client = auth.uid()),
    'neighbours', (select count(distinct case when helper = auth.uid() then client else helper end) from j),
    'topCategory', (select category from top),
    'topCategoryJobs', (select n from top),
    'thanks', (select count(*) from thank_cards t where t.to_profile_id = auth.uid()
                 and extract(year from t.created_at at time zone 'Europe/Oslo') = p_year),
    'stars', (select round(avg(r.rating)::numeric, 1) from reviews r where r.to_profile_id = auth.uid()
                 and extract(year from r.created_at at time zone 'Europe/Oslo') = p_year));
$$;
revoke all on function my_year_recap(int) from public, anon;
grant execute on function my_year_recap(int) to authenticated;
