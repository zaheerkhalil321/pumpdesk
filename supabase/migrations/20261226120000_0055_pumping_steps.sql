-- 0055_pumping_steps: puts the 0054 steps to work and shows a crew driving to its next job.
--  - Order: at shop, left shop, at site, started pumping, finished pumping, left site.
--  - started_pumping sets the job to "pumping", finished_pumping to "washout".
--  - Leaving a site, when the pump's next job comes straight from this one (linked_to_previous),
--    sets that next job to "en route"; undoing "left site" takes it back.
--  - The phone app gets the two new step times and fromPreviousJob, so it can skip the shop steps.

create or replace function private.step_rank(s public.job_step) returns integer
language sql immutable set search_path = '' as $$
  select case s
    when 'arrived_shop' then 1
    when 'departed_shop' then 2
    when 'arrived_site' then 3
    when 'started_pumping' then 4
    when 'finished_pumping' then 5
    else 6 end
$$;

create or replace function private.step_field_status(s public.job_step) returns public.field_status
language sql immutable set search_path = '' as $$
  select case s
    when 'departed_shop' then 'en_route'::public.field_status
    when 'arrived_site' then 'on_site'::public.field_status
    when 'started_pumping' then 'pumping'::public.field_status
    when 'finished_pumping' then 'washout'::public.field_status
    when 'departed_site' then 'returning'::public.field_status
    else 'scheduled'::public.field_status end
$$;

-- The pump's next job after this one, within 12 hours of its end, when the crew drives to it straight
-- from this job. Null row when there is none.
create or replace function private.next_linked_job(p_job public.jobs) returns public.jobs
language sql stable set search_path = '' as $$
  select n.*
    from public.job_equipment_assignments a
    join public.job_equipment_assignments na
      on na.company_id = a.company_id and na.equipment_id = a.equipment_id
     and na.released_at is null and na.job_id <> a.job_id
    join public.jobs n on n.id = na.job_id
   where a.job_id = p_job.id and a.released_at is null
     and n.deleted_at is null and n.booking_status <> 'cancelled'
     and n.scheduled_start > p_job.scheduled_start
     and n.scheduled_start < p_job.scheduled_end + interval '12 hours'
   order by n.scheduled_start
   limit 1
$$;
revoke execute on function private.next_linked_job(public.jobs) from public, anon, authenticated;

-- next_linked_job gives the nearest next job; only one that comes straight from this one counts.

-- record_job_step: as in 0020/0021, plus the next job en route.
CREATE OR REPLACE FUNCTION public.record_job_step(p_job_id uuid, p_step job_step, p_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  op public.employees := private.require_operator();
  j public.jobs;
  submitted boolean;
  nxt public.jobs;
begin
  if p_at is null or p_step is null then
    raise exception 'invalid_time' using errcode = 'P0001';
  end if;
  j := private.lock_operator_job(op, p_job_id);

  -- already recorded: first tap wins
  if exists (select 1 from public.job_step_events
              where job_id = j.id and step = p_step and undone_at is null) then
    return private.operator_job_json(op, p_job_id);
  end if;
  submitted := private.ticket_is_submitted(j.id);
  if submitted and p_step <> 'departed_site' then
    raise exception 'ticket_locked' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.job_step_events where job_id = j.id and undone_at is null)
     and (now() at time zone j.timezone)::date < j.service_date then
    raise exception 'too_early' using errcode = 'P0001';
  end if;

  -- steps may be skipped, but never go backwards: no later step yet, no earlier step with a later time
  if exists (select 1 from public.job_step_events
              where job_id = j.id and undone_at is null
                and (private.step_rank(step) > private.step_rank(p_step)
                     or (private.step_rank(step) < private.step_rank(p_step) and at > p_at))) then
    raise exception 'step_out_of_order' using errcode = 'P0001';
  end if;

  insert into public.job_step_events (company_id, job_id, employee_id, step, at)
  values (j.company_id, j.id, op.id, p_step, p_at);

  if p_step <> 'arrived_shop' then
    perform private.set_field_status(j,
      case when submitted then 'done'::public.field_status else private.step_field_status(p_step) end,
      p_at,
      case when submitted then 'departed site, ticket already submitted' else p_step::text end);
  end if;

  -- Leaving the site for a job that comes straight from this one: that job is now en route.
  if p_step = 'departed_site' then
    nxt := private.next_linked_job(j);
    if nxt.id is not null and nxt.linked_to_previous and nxt.field_status = 'scheduled'
       and not exists (select 1 from public.job_step_events where job_id = nxt.id and undone_at is null) then
      perform private.set_field_status(nxt, 'en_route', p_at, 'left ' || j.job_number);
    end if;
  end if;
  return private.operator_job_json(op, p_job_id);
end
$function$;

-- undo_job_step: as in 0020/0021, plus taking that back.
CREATE OR REPLACE FUNCTION public.undo_job_step(p_job_id uuid, p_step job_step)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  op public.employees := private.require_operator();
  j public.jobs;
  prev public.job_step;
  nxt public.jobs;
begin
  j := private.lock_operator_job(op, p_job_id);

  if not exists (select 1 from public.job_step_events
                  where job_id = j.id and step = p_step and undone_at is null) then
    return private.operator_job_json(op, p_job_id); -- nothing to undo
  end if;
  if private.ticket_is_submitted(j.id) then
    raise exception 'ticket_locked' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.job_step_events
              where job_id = j.id and undone_at is null and private.step_rank(step) > private.step_rank(p_step)) then
    raise exception 'step_out_of_order' using errcode = 'P0001';
  end if;

  update public.job_step_events set undone_at = now()
   where job_id = j.id and step = p_step and undone_at is null;

  -- Back to what the step before it implies, but only if the status is still the one this step set.
  if j.field_status = private.step_field_status(p_step) and p_step <> 'arrived_shop' then
    select e.step into prev from public.job_step_events e
     where e.job_id = j.id and e.undone_at is null order by private.step_rank(e.step) desc limit 1;
    perform private.set_field_status(j,
      case when prev is null then 'scheduled'::public.field_status else private.step_field_status(prev) end,
      now(), 'undo ' || p_step::text);
  end if;

  -- Undoing "left site" also takes back the en route it gave the job that comes straight after.
  if p_step = 'departed_site' then
    nxt := private.next_linked_job(j);
    if nxt.id is not null and nxt.linked_to_previous and nxt.field_status = 'en_route'
       and not exists (select 1 from public.job_step_events where job_id = nxt.id and undone_at is null) then
      perform private.set_field_status(nxt, 'scheduled', now(), 'undo left ' || j.job_number);
    end if;
  end if;
  return private.operator_job_json(op, p_job_id);
end
$function$;

-- operator_job_json: as in 0053, plus the pumping step times and fromPreviousJob.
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
           'started_pumping', max(case when step = 'started_pumping' then private.iso(at) end),
           'finished_pumping', max(case when step = 'finished_pumping' then private.iso(at) end),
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
    'askForSignature', coalesce(ask_sig, false),
    -- 0055: the crew drives here straight from the pump's job before, so there is no shop stop.
    'fromPreviousJob', j.linked_to_previous);
end
$function$;
