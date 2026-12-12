-- 0038_operator_job_extras: the job JSON the phone app reads (operator_job, operator_jobs and every action
-- that returns a job) gains three fields for the operator's "Special instructions" block:
--   powerLines  boolean            jobs.lines_on_site
--   unfoldSide  text or null       "Driver side" / "Passenger side" (jobs.unfold_side)
--   equipment   [{name, quantity, unit}]  jobs.extra_items; unit is ft, m or count. Older rows without a
--                                  unit read as count. Anything not shaped like {name, quantity} is left out.
-- notesForOperator (the jobsite instructions) already exists. public.operator_job and public.operator_jobs
-- build their answer with this function, so replacing it is enough; their grants are unchanged.

create or replace function private.operator_job_json(p_op public.employees, p_job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  j public.jobs;
  a public.job_employee_assignments := private.operator_assignment(p_job, p_op);
  cust text;
  js public.job_sites;
  site jsonb;
  shop jsonb;
  yard record;
  comp public.companies;
  pump jsonb;
  contact jsonb;
  steps jsonb;
  tstatus text;
begin
  select * into j from public.jobs where company_id = p_op.company_id and id = p_job;
  select business_name into cust from public.customers where company_id = j.company_id and id = j.customer_id;

  -- Site: the typed label always; street, town and coordinates when a saved job site is linked.
  select * into js from public.job_sites where company_id = j.company_id and id = j.job_site_id;
  site := jsonb_build_object(
    'label', j.site_label,
    'street', js.address_line_1,
    'town', js.city,
    'lat', js.latitude,
    'lng', js.longitude);

  -- Shop: the operator's branch yard, else the company's first yard, else the company address.
  select y.name, y.address, b.latitude, b.longitude into yard
    from public.yards y
    left join public.branches b on b.company_id = y.company_id and b.id = y.branch_id
   where y.company_id = p_op.company_id and y.is_active
   order by (p_op.branch_id is not null and y.branch_id = p_op.branch_id) desc, y.created_at, y.id
   limit 1;
  if yard.name is not null then
    shop := jsonb_build_object('name', yard.name, 'label', yard.name || ' · ' || yard.address,
      'street', yard.address, 'town', null, 'lat', yard.latitude, 'lng', yard.longitude);
  else
    select * into comp from public.companies where id = p_op.company_id;
    shop := jsonb_build_object('name', comp.display_name,
      'label', concat_ws(' · ', comp.display_name, nullif(concat_ws(', ', comp.city, comp.state), '')),
      'street', comp.address_line_1, 'town', comp.city, 'lat', null, 'lng', null);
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
    'arriveShopBy', private.iso(j.arrive_by),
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
    'ticketStatus', coalesce(tstatus, 'not_started'));
end
$$;
