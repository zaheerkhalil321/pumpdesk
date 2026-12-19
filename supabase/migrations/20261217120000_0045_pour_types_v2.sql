-- 0045_pour_types_v2: Jessie's pour type list (16 Dec) and the Pipe Fitting Size for Pipe Fill orders.
--   * jobs.pipe_fitting_size: free text, asked for only when the pour type is Pipe Fill. book_job and
--     update_job (same as 0029) now save it.
--   * private.seed_pour_types: new companies start with Jessie's list, Footers, Wall and Slab as favorites.
--   * Companies that still have the old starting list get the new one: the new names are added, the old
--     starting names that are not on the new list are deleted if no order uses them, else turned off,
--     and only Footers, Wall and Slab stay favorites. Names a company added itself are left alone.

alter table public.jobs
  add column pipe_fitting_size text check (pipe_fitting_size is null or char_length(pipe_fitting_size) <= 60);

create or replace function public.book_job(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
    company_id, job_number, customer_id, job_site_id, site_label, site_latitude, site_longitude, job_name, pour_type, supplier_name,
    scheduled_start, scheduled_end, arrive_by, timezone, service_date,
    travel_minutes, linked_to_previous, prep_minutes, pump_minutes, cleanup_minutes, estimated_yards, min_pump_size,
    lines_on_site, purchase_order_number, collect_on_delivery, customer_notes, site_instructions,
    internal_note, billing_service, max_pump_size, unfold_side, pipe_fitting_size, extra_items, booking_status, confirmed_at, created_by, updated_by)
  values (
    cid, private.next_job_number(cid), (p ->> 'customer_id')::uuid, nullif(p ->> 'job_site_id', '')::uuid,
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
$$;

create or replace function public.update_job(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
    customer_id = case when p ? 'customer_id' then (p ->> 'customer_id')::uuid else customer_id end,
    job_site_id = case when p ? 'job_site_id' then nullif(p ->> 'job_site_id', '')::uuid else job_site_id end,
    site_label = case when p ? 'site_label' then p ->> 'site_label' else site_label end,
    site_latitude = case when p ? 'site_latitude' then (p ->> 'site_latitude')::numeric else site_latitude end,
    site_longitude = case when p ? 'site_longitude' then (p ->> 'site_longitude')::numeric else site_longitude end,
    job_name = case when p ? 'job_name' then nullif(p ->> 'job_name', '') else job_name end,
    pour_type = case when p ? 'pour_type' then nullif(p ->> 'pour_type', '') else pour_type end,
    supplier_name = case when p ? 'supplier_name' then nullif(p ->> 'supplier_name', '') else supplier_name end,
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
$$;


-- ── Pour types ───────────────────────────────────────────────────
create or replace function private.seed_pour_types(p_company uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.pour_types (company_id, name, is_favorite, sort_order)
  values (p_company, 'Footers', true, 10),
         (p_company, 'Wall', true, 20),
         (p_company, 'Slab', true, 30),
         (p_company, 'Post-Tension Slab', false, 40),
         (p_company, 'Slab on Deck', false, 50),
         (p_company, 'Slab on Grade', false, 60),
         (p_company, 'Topping Slab', false, 70),
         (p_company, 'Block Fill', false, 80),
         (p_company, 'ICF Wall', false, 90),
         (p_company, 'Retaining Wall', false, 100),
         (p_company, 'Sea Wall', false, 110),
         (p_company, 'Tilt-Wall Panels', false, 120),
         (p_company, 'Flowable Fill', false, 130),
         (p_company, 'Sidewalk', false, 140),
         (p_company, 'Stairs', false, 150),
         (p_company, 'Pipe Fill', false, 160)
  on conflict (company_id, lower(name)) do nothing
$$;
revoke execute on function private.seed_pour_types(uuid) from public, anon, authenticated;

-- Old starting names that match a new one only get the new spelling (Slab on grade -> Slab on Grade).
update public.pour_types p set name = n.name, is_active = true
  from (values ('Slab on Grade'), ('ICF Wall')) as n(name)
 where lower(p.name) = lower(n.name) and p.name <> n.name;

-- The rest of the old starting list: deleted when no order uses it (as Settings > Lists may, 0042), otherwise
-- turned off so it leaves new orders but past orders keep the name.
delete from public.pour_types p
 where p.name in ('Foundation', 'Footings', 'House slab', 'Cast-in-place wall', 'Commercial deck', 'Columns', 'Driveway')
   and private.list_item_uses('pour_type', p.company_id, p.id) = 0;
update public.pour_types set is_active = false, is_favorite = false
 where name in ('Foundation', 'Footings', 'House slab', 'Cast-in-place wall', 'Commercial deck', 'Columns', 'Driveway');
update public.pour_types set is_favorite = false where name in ('ICF Wall', 'Slab on Grade');

select private.seed_pour_types(id) from public.companies;

-- Jessie's order for the names on her list, also where a company already had them (Slab on Grade, ICF Wall).
update public.pour_types p set sort_order = n.sort_order
  from (values ('Footers', 10), ('Wall', 20), ('Slab', 30), ('Post-Tension Slab', 40), ('Slab on Deck', 50),
               ('Slab on Grade', 60), ('Topping Slab', 70), ('Block Fill', 80), ('ICF Wall', 90),
               ('Retaining Wall', 100), ('Sea Wall', 110), ('Tilt-Wall Panels', 120), ('Flowable Fill', 130),
               ('Sidewalk', 140), ('Stairs', 150), ('Pipe Fill', 160)) as n(name, sort_order)
 where p.name = n.name;
