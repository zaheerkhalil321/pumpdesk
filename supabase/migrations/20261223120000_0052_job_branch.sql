-- 0052_job_branch: an order now records the branch it is for.
-- Trucks and operators are one company list with a default branch each, and any branch can book
-- any truck. A job shows on the board of the branch it is for and on the board of its truck's
-- default branch. Without a branch given, a new order takes its truck's default branch; an order
-- with neither shows on every board.

alter table public.jobs add column branch_id uuid;
alter table public.jobs
  add constraint jobs_company_id_branch_id_fkey
  foreign key (company_id, branch_id) references public.branches (company_id, id);
create index jobs_branch_idx on public.jobs (company_id, branch_id, service_date);

-- Existing orders: the branch of the truck they are on. Done with the job triggers off, so the
-- backfill does not bump versions, log activity or notify crews.
alter table public.jobs disable trigger user;
update public.jobs j
   set branch_id = e.branch_id
  from public.job_equipment_assignments a
  join public.equipment e on e.id = a.equipment_id
 where a.job_id = j.id
   and a.released_at is null
   and j.branch_id is null
   and e.branch_id is not null;
alter table public.jobs enable trigger user;

-- book_job and update_job: as in 0045 and 0051, plus branch_id.
CREATE OR REPLACE FUNCTION public.book_job(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cid uuid := private.require_booking_role();
  tz text := coalesce(nullif(p ->> 'timezone', ''), (select c.timezone from public.companies c where c.id = cid));
  j public.jobs;
  status_value public.booking_status := coalesce(nullif(p ->> 'booking_status', ''), 'pending')::public.booking_status;
begin
  if status_value not in ('pending', 'inspection_pending', 'confirmed', 'turned_in', 'reviewed') then
    raise exception 'use cancel_job to cancel' using errcode = 'P0001';
  end if;

  insert into public.jobs (
    company_id, branch_id, job_number, customer_id, job_site_id, site_label, site_latitude, site_longitude, job_name, pour_type, supplier_name,
    scheduled_start, scheduled_end, arrive_by, timezone, service_date,
    travel_minutes, linked_to_previous, prep_minutes, pump_minutes, cleanup_minutes, estimated_yards, min_pump_size,
    lines_on_site, purchase_order_number, collect_on_delivery, customer_notes, site_instructions,
    internal_note, billing_service, max_pump_size, unfold_side, pipe_fitting_size, extra_items, booking_status, confirmed_at, created_by, updated_by)
  values (
    cid,
    coalesce(
      nullif(p ->> 'branch_id', '')::uuid,
      (select e.branch_id from public.equipment e where e.id = nullif(p ->> 'equipment_id', '')::uuid and e.company_id = cid)),
    private.next_job_number(cid), (p ->> 'customer_id')::uuid, nullif(p ->> 'job_site_id', '')::uuid,
    p ->> 'site_label', (p ->> 'site_latitude')::numeric, (p ->> 'site_longitude')::numeric, nullif(p ->> 'job_name', ''), nullif(p ->> 'pour_type', ''), nullif(p ->> 'supplier_name', ''),
    (p ->> 'scheduled_start')::timestamptz, (p ->> 'scheduled_end')::timestamptz,
    nullif(p ->> 'arrive_by', '')::timestamptz, tz, current_date,
    coalesce((p ->> 'travel_minutes')::int, 0), coalesce((p ->> 'linked_to_previous')::boolean, false),
    coalesce((p ->> 'prep_minutes')::int, 30),
    coalesce((p ->> 'pump_minutes')::int, 120), coalesce((p ->> 'cleanup_minutes')::int, 30),
    coalesce((p ->> 'estimated_yards')::numeric, 0), nullif(p ->> 'min_pump_size', ''),
    coalesce((p ->> 'lines_on_site')::boolean, false), nullif(p ->> 'purchase_order_number', ''),
    coalesce((p ->> 'collect_on_delivery')::boolean, false), nullif(p ->> 'customer_notes', ''),
    nullif(p ->> 'site_instructions', ''), nullif(p ->> 'internal_note', ''), nullif(p ->> 'billing_service', ''),
    nullif(p ->> 'max_pump_size', ''), nullif(p ->> 'unfold_side', ''),
    nullif(btrim(p ->> 'pipe_fitting_size'), ''), coalesce(p -> 'extra_items', '[]'::jsonb),
    status_value, case when status_value = 'confirmed' then now() end, auth.uid(), auth.uid())
  returning * into j;

  if nullif(p ->> 'contact_id', '') is not null then
    insert into public.job_contacts (company_id, job_id, contact_id)
    values (cid, j.id, (p ->> 'contact_id')::uuid);
  end if;

  insert into public.job_status_history (company_id, job_id, dimension, old_value, new_value, changed_by)
  values (cid, j.id, 'booking', null, status_value::text, auth.uid());

  perform private.apply_job_assignments(j, jsonb_build_object(
    'equipment_id', p -> 'equipment_id', 'employee_id', p -> 'employee_id',
    'second_employee_id', p -> 'second_employee_id'));

  return jsonb_build_object('id', j.id, 'job_number', j.job_number, 'version', j.version);
end
$function$;

CREATE OR REPLACE FUNCTION public.update_job(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cid uuid := private.require_booking_role();
  j public.jobs;
  expected int := (p ->> 'version')::int;
  new_booking public.booking_status;
  new_start timestamptz;
  new_end timestamptz;
begin
  select * into j from public.jobs where id = (p ->> 'id')::uuid and company_id = cid and deleted_at is null for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if j.version <> expected then
    raise exception 'order changed' using errcode = 'P0409';
  end if;
  if j.booking_status = 'cancelled' then
    raise exception 'a cancelled order cannot be changed' using errcode = 'P0001';
  end if;

  new_booking := case when p ? 'booking_status' then (p ->> 'booking_status')::public.booking_status else j.booking_status end;
  if new_booking not in ('pending', 'inspection_pending', 'confirmed', 'turned_in', 'reviewed') then
    raise exception 'use cancel_job to cancel' using errcode = 'P0001';
  end if;
  new_start := case when p ? 'scheduled_start' then (p ->> 'scheduled_start')::timestamptz else j.scheduled_start end;
  new_end := case when p ? 'scheduled_end' then (p ->> 'scheduled_end')::timestamptz else j.scheduled_end end;

  update public.jobs set
    branch_id = case
      when p ? 'branch_id' then nullif(p ->> 'branch_id', '')::uuid
      else coalesce(branch_id,
        (select e.branch_id from public.equipment e where e.id = nullif(p ->> 'equipment_id', '')::uuid and e.company_id = cid))
    end,
    customer_id = case when p ? 'customer_id' then (p ->> 'customer_id')::uuid else customer_id end,
    job_site_id = case when p ? 'job_site_id' then nullif(p ->> 'job_site_id', '')::uuid else job_site_id end,
    site_label = case when p ? 'site_label' then p ->> 'site_label' else site_label end,
    site_latitude = case when p ? 'site_latitude' then (p ->> 'site_latitude')::numeric else site_latitude end,
    site_longitude = case when p ? 'site_longitude' then (p ->> 'site_longitude')::numeric else site_longitude end,
    job_name = case when p ? 'job_name' then nullif(p ->> 'job_name', '') else job_name end,
    pour_type = case when p ? 'pour_type' then nullif(p ->> 'pour_type', '') else pour_type end,
    supplier_name = case when p ? 'supplier_name' then nullif(p ->> 'supplier_name', '') else supplier_name end,
    timezone = case when p ? 'timezone' then coalesce(nullif(btrim(p ->> 'timezone'), ''), timezone) else timezone end,
    scheduled_start = new_start,
    scheduled_end = new_end,
    arrive_by = case when p ? 'arrive_by' then nullif(p ->> 'arrive_by', '')::timestamptz else arrive_by end,
    travel_minutes = case when p ? 'travel_minutes' then (p ->> 'travel_minutes')::int else travel_minutes end,
    linked_to_previous = case when p ? 'linked_to_previous' then (p ->> 'linked_to_previous')::boolean else linked_to_previous end,
    prep_minutes = case when p ? 'prep_minutes' then (p ->> 'prep_minutes')::int else prep_minutes end,
    pump_minutes = case when p ? 'pump_minutes' then (p ->> 'pump_minutes')::int else pump_minutes end,
    cleanup_minutes = case when p ? 'cleanup_minutes' then (p ->> 'cleanup_minutes')::int else cleanup_minutes end,
    estimated_yards = case when p ? 'estimated_yards' then (p ->> 'estimated_yards')::numeric else estimated_yards end,
    min_pump_size = case when p ? 'min_pump_size' then nullif(p ->> 'min_pump_size', '') else min_pump_size end,
    lines_on_site = case when p ? 'lines_on_site' then (p ->> 'lines_on_site')::boolean else lines_on_site end,
    purchase_order_number = case when p ? 'purchase_order_number' then nullif(p ->> 'purchase_order_number', '') else purchase_order_number end,
    collect_on_delivery = case when p ? 'collect_on_delivery' then (p ->> 'collect_on_delivery')::boolean else collect_on_delivery end,
    customer_notes = case when p ? 'customer_notes' then nullif(p ->> 'customer_notes', '') else customer_notes end,
    site_instructions = case when p ? 'site_instructions' then nullif(p ->> 'site_instructions', '') else site_instructions end,
    internal_note = case when p ? 'internal_note' then nullif(p ->> 'internal_note', '') else internal_note end,
    billing_service = case when p ? 'billing_service' then nullif(p ->> 'billing_service', '') else billing_service end,
    max_pump_size = case when p ? 'max_pump_size' then nullif(p ->> 'max_pump_size', '') else max_pump_size end,
    unfold_side = case when p ? 'unfold_side' then nullif(p ->> 'unfold_side', '') else unfold_side end,
    pipe_fitting_size = case when p ? 'pipe_fitting_size' then nullif(btrim(p ->> 'pipe_fitting_size'), '') else pipe_fitting_size end,
    extra_items = case when p ? 'extra_items' then coalesce(p -> 'extra_items', '[]'::jsonb) else extra_items end,
    booking_status = new_booking,
    confirmed_at = case when new_booking = 'confirmed' and booking_status <> 'confirmed' then now() else confirmed_at end,
    updated_by = auth.uid()
  where id = j.id
  returning * into j;

  -- booking status history: compare with the last recorded booking value
  if p ? 'booking_status' and new_booking::text is distinct from (
       select h.new_value from public.job_status_history h
        where h.job_id = j.id and h.dimension = 'booking' order by h.changed_at desc, h.id desc limit 1) then
    insert into public.job_status_history (company_id, job_id, dimension, old_value, new_value, changed_by)
    values (cid, j.id, 'booking',
      (select h.new_value from public.job_status_history h
        where h.job_id = j.id and h.dimension = 'booking' order by h.changed_at desc, h.id desc limit 1),
      new_booking::text, auth.uid());
  end if;

  -- contact: replace the job contact when given (null clears it)
  if p ? 'contact_id' then
    delete from public.job_contacts where job_id = j.id and role = 'job_contact';
    if nullif(p ->> 'contact_id', '') is not null then
      insert into public.job_contacts (company_id, job_id, contact_id)
      values (cid, j.id, (p ->> 'contact_id')::uuid);
    end if;
  end if;

  perform private.apply_job_assignments(j, p);

  -- dispatch: tell the assigned operator
  if p ->> 'dispatch' = 'true' then
    if not exists (select 1 from public.job_employee_assignments
                    where job_id = j.id and assignment_type = 'primary_operator' and released_at is null) then
      raise exception 'assign an operator before dispatching' using errcode = 'P0001';
    end if;
    update public.jobs set dispatch_status = 'dispatched', dispatched_at = now()
     where id = j.id and dispatch_status <> 'dispatched';
    insert into public.job_status_history (company_id, job_id, dimension, old_value, new_value, changed_by)
    select cid, j.id, 'dispatch', 'assigned', 'dispatched', auth.uid()
     where (select dispatch_status from public.jobs where id = j.id) = 'dispatched'
       and j.dispatch_status <> 'dispatched';
  end if;

  select * into j from public.jobs where id = j.id;
  return jsonb_build_object('id', j.id, 'job_number', j.job_number, 'version', j.version);
end
$function$;
