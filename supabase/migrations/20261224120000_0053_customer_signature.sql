-- 0053_customer_signature: each customer says whether work tickets for its orders need the
-- customer's signature. Off (the default) the phone app skips the signature step; on, the operator
-- must get one before sending the ticket. This replaces company_settings.require_ticket_signature,
-- which had no screen and was off for every company; the column stays but nothing reads it.

alter table public.customers add column require_signature boolean not null default false;
grant insert (require_signature), update (require_signature) on public.customers to authenticated;

-- submit_work_ticket: as in 0048, but the signature rule comes from the order's customer.
CREATE OR REPLACE FUNCTION public.submit_work_ticket(p_job_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- 0053: each customer says whether its tickets need a signature (company_settings no longer decides).
  select c.require_signature into need_sig from public.customers c where c.company_id = j.company_id and c.id = j.customer_id;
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
$function$;

-- operator_job_json: as in 0050, plus askForSignature for the phone app.
CREATE OR REPLACE FUNCTION private.operator_job_json(p_op employees, p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  j public.jobs;
  a public.job_employee_assignments := private.operator_assignment(p_job, p_op);
  cust text;
  ask_sig boolean;
  js public.job_sites;
  site jsonb;
  shop jsonb;
  yard record;
  br record;
  comp public.companies;
  pump jsonb;
  contact jsonb;
  steps jsonb;
  tstatus text;
begin
  select * into j from public.jobs where company_id = p_op.company_id and id = p_job;
  select business_name, require_signature into cust, ask_sig
    from public.customers where company_id = j.company_id and id = j.customer_id;

  -- Site: the typed label always. A saved job site gives its street, town and point. With none, the
  -- order's own point (saved from Google when it was booked) and its typed address are used, so
  -- Navigate still works for an address that was never saved as a job site.
  select * into js from public.job_sites where company_id = j.company_id and id = j.job_site_id;
  site := jsonb_build_object(
    'label', j.site_label,
    'street', case when js.id is not null then js.address_line_1 else nullif(btrim(j.site_label), '') end,
    'town', js.city,
    'lat', case when js.latitude is not null and js.longitude is not null then js.latitude else j.site_latitude end,
    'lng', case when js.latitude is not null and js.longitude is not null then js.longitude else j.site_longitude end);

  -- Shop: where the operator starts the day, in the same order the dashboard uses for drive time:
  -- the operator's home yard, else the branch of the pump on the job, else the main branch (or another
  -- open branch), else the company address. A branch counts only with a street or a town.
  -- Each place sends its own map point (picked from Google), so maps open the exact spot; with no point
  -- the app navigates to the typed address.
  select y.name, y.address, y.latitude, y.longitude into yard
    from public.yards y
    left join public.branches b on b.company_id = y.company_id and b.id = y.branch_id
   where y.company_id = p_op.company_id and y.id = p_op.home_yard_id and y.is_active
     and (y.branch_id is null or (b.is_active and b.deleted_at is null))
     and nullif(btrim(y.address), '') is not null;

  if yard.name is null then
    select b.name, b.address_line_1, b.city, b.state, b.latitude, b.longitude into br
      from public.branches b
     where b.company_id = p_op.company_id and b.is_active and b.deleted_at is null
       and (nullif(btrim(b.address_line_1), '') is not null or nullif(btrim(b.city), '') is not null)
     order by b.id = (select e.branch_id
                        from public.job_equipment_assignments ea
                        join public.equipment e on e.company_id = ea.company_id and e.id = ea.equipment_id
                       where ea.company_id = j.company_id and ea.job_id = j.id and ea.released_at is null
                       order by ea.assigned_at, ea.id limit 1) desc nulls last,
              b.is_hq desc, b.created_at, b.id
     limit 1;
  end if;

  if yard.name is not null then
    shop := jsonb_build_object('name', yard.name, 'label', yard.name || ' · ' || yard.address,
      'street', yard.address, 'town', null, 'lat', yard.latitude, 'lng', yard.longitude);
  elsif br.name is not null then
    shop := jsonb_build_object('name', br.name,
      'label', concat_ws(' · ', br.name, nullif(concat_ws(', ', nullif(btrim(br.address_line_1), ''),
                                                          nullif(btrim(br.city), ''), br.state), '')),
      'street', nullif(btrim(br.address_line_1), ''),
      'town', nullif(concat_ws(', ', nullif(btrim(br.city), ''), br.state), ''),
      'lat', br.latitude, 'lng', br.longitude);
  else
    select * into comp from public.companies where id = p_op.company_id;
    shop := jsonb_build_object('name', comp.display_name,
      'label', concat_ws(' · ', comp.display_name, nullif(concat_ws(', ', comp.city, comp.state), '')),
      'street', comp.address_line_1, 'town', comp.city, 'lat', comp.latitude, 'lng', comp.longitude);
  end if;

  select jsonb_build_object('unit', e.equipment_number,
           'label', case
             when e.boom_length_m is not null then trim_scale(e.boom_length_m)::text || 'm boom'
             else initcap(replace(e.type::text, '_', ' ')) end)
    into pump
    from public.job_equipment_assignments ea
    join public.equipment e on e.company_id = ea.company_id and e.id = ea.equipment_id
   where ea.company_id = j.company_id and ea.job_id = j.id and ea.released_at is null;

  select jsonb_build_object(
           'name', btrim(concat_ws(' ', c.first_name, c.last_name)),
           'role', c.job_title,
           'phone', c.phone)
    into contact
    from public.job_contacts jc
    join public.contacts c on c.company_id = jc.company_id and c.id = jc.contact_id
   where jc.company_id = j.company_id and jc.job_id = j.id
   order by jc.created_at, jc.id
   limit 1;

  select jsonb_build_object(
           'arrived_shop', max(case when step = 'arrived_shop' then private.iso(at) end),
           'departed_shop', max(case when step = 'departed_shop' then private.iso(at) end),
           'arrived_site', max(case when step = 'arrived_site' then private.iso(at) end),
           'departed_site', max(case when step = 'departed_site' then private.iso(at) end))
    into steps
    from public.job_step_events
   where company_id = j.company_id and job_id = j.id and undone_at is null;

  select t.status::text into tstatus from public.work_tickets t where t.job_id = j.id;

  return jsonb_build_object(
    'id', j.id,
    'jobNumber', j.job_number,
    'jobName', nullif(btrim(j.job_name), ''),
    'customerName', coalesce(cust, ''),
    'site', site,
    'shop', shop,
    'timezone', j.timezone,
    -- Kept for phone apps installed before 0043; it always held the on-site time.
    'arriveShopBy', private.iso(j.arrive_by),
    'onSiteBy', private.iso(j.arrive_by),
    'leaveBy', case when j.arrive_by is not null and not j.linked_to_previous and j.travel_minutes > 0
                    then private.iso(j.arrive_by - make_interval(mins => j.travel_minutes)) end,
    'pourStartsAt', private.iso(j.scheduled_start),
    'pump', pump,
    'estimatedYards', j.estimated_yards,
    'notesForOperator', nullif(btrim(j.site_instructions), ''),
    'powerLines', j.lines_on_site,
    'unfoldSide', case j.unfold_side when 'driver' then 'Driver side' when 'passenger' then 'Passenger side' else null end,
    'equipment', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', x.item -> 'name',
               'quantity', x.item -> 'quantity',
               -- Orders saved before units existed have none: they were plain counts.
               'unit', case when x.item ->> 'unit' in ('ft', 'm', 'count') then x.item ->> 'unit' else 'count' end)
             order by x.ord)
        from jsonb_array_elements(j.extra_items) with ordinality as x(item, ord)
       where jsonb_typeof(x.item) = 'object'
         and jsonb_typeof(x.item -> 'name') = 'string'
         and jsonb_typeof(x.item -> 'quantity') = 'number'), '[]'::jsonb),
    'siteContact', contact,
    'isCancelled', j.booking_status = 'cancelled',
    'changedSinceSeen', (a.seen_at is not null and a.changed_at is not null and a.changed_at > a.seen_at),
    'acknowledgedAt', private.iso(a.acknowledged_at),
    'steps', steps,
    'ticketStatus', coalesce(tstatus, 'not_started'),
    -- 0053: false means this customer signs nothing, so the phone skips the signature step.
    'askForSignature', coalesce(ask_sig, false));
end
$function$;
