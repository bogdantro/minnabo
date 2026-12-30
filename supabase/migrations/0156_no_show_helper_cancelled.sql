-- 0156: «Avlyste selv» on «Noe gikk galt» (design/final-2027 Ny-Uteblitt)
--
-- The oppdragsgiver can now also pick «Avlyste selv – {navn} avlyste nær jobben». It counts half, like «Kom for
-- sent» («Slik teller det»: «Kom for sent · avlyste nær jobben – Teller halvt»). Everything else is 0074's
-- report_helper_no_show unchanged: the avtale is off, the oppdrag opens again, the helper has 48 hours to explain.

create or replace function report_helper_no_show(p_proposal_id uuid, p_reason text, p_make_urgent boolean default true)
returns json language plpgsql security definer set search_path = public as $$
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
  if p_reason not in ('NO_SHOW', 'NO_REPLY', 'LATE', 'HELPER_CANCELLED') then raise exception 'Velg hva som skjedde.'; end if;
  if s.scheduled_at is not null and now() < job_day_start(s.scheduled_at) then
    raise exception 'Du kan melde fra fra morgenen på jobbdagen.';
  end if;

  v_label := case p_reason when 'NO_SHOW' then 'Hjelperen kom ikke'
                           when 'NO_REPLY' then 'Hjelperen svarte ikke'
                           when 'HELPER_CANCELLED' then 'Hjelperen avlyste nær jobben'
                           else 'Hjelperen kom for sent' end;

  insert into no_show_reports (agreement_proposal_id, reporter_id, reported_id, reason, weight, status, counts_at)
    values (p.id, v_me, p.from_profile_id, p_reason,
            case when p_reason in ('LATE', 'HELPER_CANCELLED') then 0.5 else 1 end,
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
revoke all on function report_helper_no_show(uuid, text, boolean) from public, anon;
grant execute on function report_helper_no_show(uuid, text, boolean) to authenticated;
