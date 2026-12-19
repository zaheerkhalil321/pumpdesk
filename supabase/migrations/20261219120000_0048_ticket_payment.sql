-- Ticket on-site payment collection (none, cash, or check with required check photo).

-- ── Enum & columns on work_tickets ──────────────────────────────
create type public.ticket_payment_method as enum ('none', 'cash', 'check');

alter table public.work_tickets
  add column payment_method public.ticket_payment_method not null default 'none',
  add column payment_amount numeric(12,2)
    check (payment_amount is null or (payment_amount >= 0 and payment_amount <= 100000)),
  add column check_number text
    check (check_number is null or char_length(check_number) <= 40),
  add column check_photo_path text
    check (check_photo_path is null or check_photo_path = company_id::text || '/' || job_id::text || '.jpg'),
  add constraint work_tickets_check_photo_only_for_check
    check (payment_method = 'check' or check_photo_path is null);

-- ── Check photos bucket ─────────────────────────────────────────
-- Private bucket, JPEG only, 5 MB. Path: <company_id>/<job_id>.jpg.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('check-photos', 'check-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- An operator may write (and read back) only <their company>/<a job they are on>.jpg, and not after the
-- ticket is submitted. Lives in public because the storage policy runs as the caller (like operator_can_use_signature).
create function public.operator_can_use_check_photo(p_name text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  m text[] := regexp_match(coalesce(p_name, ''),
    '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$');
  emp public.employees;
begin
  if m is null then
    return false;
  end if;
  select e.* into emp
    from public.employees e
    join public.company_memberships cm
      on cm.company_id = e.company_id and cm.user_id = e.user_id and cm.status = 'active'
   where e.user_id = auth.uid() and e.is_operator and e.status = 'active' and e.company_id = m[1]::uuid;
  if emp.id is null then
    return false;
  end if;
  if not exists (
       select 1 from public.job_employee_assignments a
         join public.jobs j on j.company_id = a.company_id and j.id = a.job_id
        where a.company_id = emp.company_id and a.employee_id = emp.id and a.job_id = m[2]::uuid
          and a.released_at is null and j.booking_status <> 'cancelled') then
    return false;
  end if;
  if p_write and exists (
       select 1 from public.work_tickets t
        where t.company_id = emp.company_id and t.job_id = m[2]::uuid and t.status = 'submitted') then
    return false;
  end if;
  return true;
end
$$;

revoke execute on function public.operator_can_use_check_photo(text, boolean) from public, anon;
grant execute on function public.operator_can_use_check_photo(text, boolean) to authenticated;

create policy check_photos_operator_read on storage.objects for select to authenticated
  using (bucket_id = 'check-photos' and (select public.operator_can_use_check_photo(name, false)));
create policy check_photos_operator_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'check-photos' and (select public.operator_can_use_check_photo(name, true)));
create policy check_photos_operator_update on storage.objects for update to authenticated
  using (bucket_id = 'check-photos' and (select public.operator_can_use_check_photo(name, true)))
  with check (bucket_id = 'check-photos' and (select public.operator_can_use_check_photo(name, true)));
-- Office roles read check photos of their own company.
create policy check_photos_office_read on storage.objects for select to authenticated
  using (bucket_id = 'check-photos'
    and (storage.foldername(name))[1] = (select private.company_id())::text
    and not (select private.has_role('{operator}')));

-- ── Ticket RPCs ─────────────────────────────────────────────────
create or replace function private.ticket_json(t public.work_tickets) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'jobId', t.job_id,
    'arrivedOnSiteAt', private.iso(t.arrived_on_site_at),
    'startedPourAt', private.iso(t.started_pour_at),
    'finishedPourAt', private.iso(t.finished_pour_at),
    'departedSiteAt', private.iso(t.departed_site_at),
    'yardsPumped', t.yards_pumped,
    'hose3inFt', t.hose_3in_ft,
    'hose4inFt', t.hose_4in_ft,
    'extras', coalesce((select jsonb_agg(x.extra_code order by x.extra_code)
                          from public.work_ticket_extras x where x.ticket_id = t.id), '[]'::jsonb),
    'comments', t.comments,
    'paymentMethod', t.payment_method,
    'paymentAmount', t.payment_amount,
    'checkNumber', t.check_number,
    'checkPhotoPath', t.check_photo_path,
    'signerName', t.signer_name,
    -- The image itself is in the private bucket; the phone downloads it from signaturePath.
    'signaturePng', null,
    'signaturePath', t.signature_path,
    'signedAt', private.iso(t.signed_at),
    'updatedAt', private.iso(t.updated_at))
$$;

create or replace function public.save_work_ticket(p_draft jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  op public.employees := private.require_operator();
  j public.jobs;
  jid uuid;
  t public.work_tickets;
  bad text[] := '{}';
  v_arrived timestamptz; v_started timestamptz; v_finished timestamptz; v_departed timestamptz; v_signed timestamptz;
  v_yards numeric; v_h3 numeric; v_h4 numeric;
  v_comments text; v_signer text; v_sigpath text;
  v_payment_method_text text;
  v_payment_method public.ticket_payment_method := 'none';
  v_payment_amount numeric;
  v_check_number text;
  v_check_photo_path text;
  v_extras text[];
  v_code text;
begin
  if jsonb_typeof(p_draft) is distinct from 'object' then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'draft must be an object';
  end if;
  begin
    jid := (p_draft ->> 'jobId')::uuid;
  exception when data_exception then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'jobId is not valid';
  end;
  j := private.lock_operator_job(op, jid);

  select * into t from public.work_tickets where job_id = j.id;
  if t.status = 'submitted' then
    raise exception 'ticket_locked' using errcode = 'P0001';
  end if;

  begin
    v_arrived := nullif(p_draft ->> 'arrivedOnSiteAt', '')::timestamptz;
    v_started := nullif(p_draft ->> 'startedPourAt', '')::timestamptz;
    v_finished := nullif(p_draft ->> 'finishedPourAt', '')::timestamptz;
    v_departed := nullif(p_draft ->> 'departedSiteAt', '')::timestamptz;
    v_signed := nullif(p_draft ->> 'signedAt', '')::timestamptz;
  exception when data_exception then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'a time is not valid';
  end;
  begin
    v_yards := nullif(p_draft ->> 'yardsPumped', '')::numeric;
    v_h3 := nullif(p_draft ->> 'hose3inFt', '')::numeric;
    v_h4 := nullif(p_draft ->> 'hose4inFt', '')::numeric;
    v_payment_amount := nullif(p_draft ->> 'paymentAmount', '')::numeric;
  exception when data_exception then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'a number is not valid';
  end;

  if v_yards is not null and (v_yards < 0 or v_yards > 1000) then bad := array_append(bad, 'yardsPumped'); end if;
  if v_h3 is not null and (v_h3 < 0 or v_h3 > 2000) then bad := array_append(bad, 'hose3inFt'); end if;
  if v_h4 is not null and (v_h4 < 0 or v_h4 > 2000) then bad := array_append(bad, 'hose4inFt'); end if;
  if v_payment_amount is not null and (v_payment_amount < 0 or v_payment_amount > 100000) then
    bad := array_append(bad, 'paymentAmount');
  end if;

  v_payment_method_text := coalesce(nullif(btrim(p_draft ->> 'paymentMethod'), ''), 'none');
  if v_payment_method_text in ('none', 'cash', 'check') then
    v_payment_method := v_payment_method_text::public.ticket_payment_method;
  else
    bad := array_append(bad, 'paymentMethod');
  end if;

  if v_payment_method = 'none' then
    v_payment_amount := null;
    v_check_number := null;
    v_check_photo_path := null;
  elsif v_payment_method = 'cash' then
    v_check_number := null;
    v_check_photo_path := null;
  else
    v_check_number := nullif(btrim(p_draft ->> 'checkNumber'), '');
    if v_check_number is not null and char_length(v_check_number) > 40 then
      bad := array_append(bad, 'checkNumber');
    end if;
    v_check_photo_path := nullif(p_draft ->> 'checkPhotoPath', '');
    if v_check_photo_path is not null and v_check_photo_path <> j.company_id::text || '/' || j.id::text || '.jpg' then
      bad := array_append(bad, 'checkPhotoPath');
    end if;
  end if;

  v_comments := coalesce(p_draft ->> 'comments', '');
  if char_length(v_comments) > 5000 then bad := array_append(bad, 'comments'); end if;
  v_signer := nullif(btrim(p_draft ->> 'signerName'), '');
  if v_signer is not null and char_length(v_signer) > 120 then bad := array_append(bad, 'signerName'); end if;
  v_sigpath := nullif(p_draft ->> 'signaturePath', '');
  if v_sigpath is not null and v_sigpath <> j.company_id::text || '/' || j.id::text || '.png' then
    bad := array_append(bad, 'signaturePath');
  end if;

  if jsonb_typeof(coalesce(p_draft -> 'extras', '[]'::jsonb)) <> 'array' then
    bad := array_append(bad, 'extras');
    v_extras := '{}';
  else
    select coalesce(array_agg(distinct x), '{}') into v_extras
      from jsonb_array_elements_text(coalesce(p_draft -> 'extras', '[]'::jsonb)) x;
    foreach v_code in array v_extras loop
      if not exists (select 1 from public.ticket_extras e where e.company_id = j.company_id and e.code = v_code) then
        bad := array_append(bad, ('extras:' || v_code));
      end if;
    end loop;
  end if;

  if array_length(bad, 1) > 0 then
    raise exception 'invalid_ticket' using errcode = 'P0001',
      detail = 'invalid: ' || array_to_string(bad, ', '), hint = array_to_string(bad, ',');
  end if;

  insert into public.work_tickets as w (company_id, job_id, employee_id, arrived_on_site_at, started_pour_at,
    finished_pour_at, departed_site_at, yards_pumped, hose_3in_ft, hose_4in_ft, comments,
    payment_method, payment_amount, check_number, check_photo_path,
    signer_name, signature_path, signed_at)
  values (j.company_id, j.id, op.id, v_arrived, v_started, v_finished, v_departed, v_yards, v_h3, v_h4,
    v_comments, v_payment_method, v_payment_amount, v_check_number, v_check_photo_path,
    v_signer, v_sigpath, v_signed)
  on conflict (job_id) do update
    set arrived_on_site_at = excluded.arrived_on_site_at,
        started_pour_at = excluded.started_pour_at,
        finished_pour_at = excluded.finished_pour_at,
        departed_site_at = excluded.departed_site_at,
        yards_pumped = excluded.yards_pumped,
        hose_3in_ft = excluded.hose_3in_ft,
        hose_4in_ft = excluded.hose_4in_ft,
        comments = excluded.comments,
        payment_method = excluded.payment_method,
        payment_amount = excluded.payment_amount,
        check_number = excluded.check_number,
        check_photo_path = excluded.check_photo_path,
        signer_name = excluded.signer_name,
        signature_path = excluded.signature_path,
        signed_at = excluded.signed_at
    where w.status = 'draft'
  returning * into t;

  delete from public.work_ticket_extras where ticket_id = t.id;
  insert into public.work_ticket_extras (company_id, ticket_id, extra_code)
  select t.company_id, t.id, x from unnest(v_extras) x;

  select * into t from public.work_tickets where id = t.id;
  return private.ticket_json(t);
end
$$;

create or replace function public.submit_work_ticket(p_job_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  op public.employees := private.require_operator();
  j public.jobs;
  t public.work_tickets;
  msgs text[] := '{}';
  fields text[] := '{}';
  need_sig boolean;
begin
  j := private.lock_operator_job(op, p_job_id);
  select * into t from public.work_tickets where job_id = j.id for update;
  if t.id is null then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'There is no ticket to submit.';
  end if;
  if t.status = 'submitted' then
    return private.operator_job_json(op, p_job_id); -- already done: retry is a no-op
  end if;

  if t.started_pour_at is null then
    msgs := array_append(msgs, 'Started pour time is required to submit.'); fields := array_append(fields, 'startedPourAt');
  end if;
  if t.finished_pour_at is null then
    msgs := array_append(msgs, 'Finished pour time is required to submit.'); fields := array_append(fields, 'finishedPourAt');
  end if;
  if t.started_pour_at is not null and t.finished_pour_at is not null and t.finished_pour_at <= t.started_pour_at then
    msgs := array_append(msgs, 'Finished pour must be after Started pour.'); fields := array_append(fields, 'finishedPourAt');
  end if;
  if t.yards_pumped is null then
    msgs := array_append(msgs, 'Yards pumped is required to submit.'); fields := array_append(fields, 'yardsPumped');
  end if;
  -- Cash has no photo, so the amount is dispatch's only record of the money: required for cash and check.
  if t.payment_method in ('cash', 'check') and (t.payment_amount is null or t.payment_amount <= 0) then
    msgs := array_append(msgs, 'Enter the amount collected.'); fields := array_append(fields, 'paymentAmount');
  end if;
  if t.payment_method = 'check' and t.check_photo_path is null then
    msgs := array_append(msgs, 'Take a photo of the check before sending the ticket.'); fields := array_append(fields, 'checkPhotoPath');
  end if;
  select s.require_ticket_signature into need_sig from public.company_settings s where s.company_id = j.company_id;
  if coalesce(need_sig, false) and (t.signature_path is null or t.signer_name is null) then
    msgs := array_append(msgs, 'A customer signature is required to submit.'); fields := array_append(fields, 'signaturePath');
  end if;
  if array_length(msgs, 1) > 0 then
    raise exception 'invalid_ticket' using errcode = 'P0001',
      detail = array_to_string(msgs, ' '), hint = array_to_string(fields, ',');
  end if;

  update public.work_tickets
     set status = 'submitted', submitted_at = now(), submitted_by = auth.uid()
   where id = t.id;

  if exists (select 1 from public.job_step_events where job_id = j.id and step = 'departed_site' and undone_at is null) then
    perform private.set_field_status(j, 'done', now(), 'ticket submitted');
  end if;
  return private.operator_job_json(op, p_job_id);
end
$$;
