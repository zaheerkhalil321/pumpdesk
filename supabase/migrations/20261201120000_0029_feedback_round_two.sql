-- 0029: Midcoast feedback, round two (Jessie's list of 29 Nov).
--   * jobs.unfold_side: which side of the truck the boom unfolds (passenger / driver), optional.
--   * jobs.deleted_at / deleted_by: Delete order (owners and admins only). A deleted order is hidden
--     from every list (the jobs_read policy leaves it out); the row stays for the audit trail.
--     An upcoming order is also cancelled, so its pump and operator are freed and the operator
--     app shows it as cancelled. A finished order keeps its status and crew.
--   * customers: a physical address next to the billing address, "billing same as physical",
--     extra email addresses, and Delete customer (owners and admins, only with no orders).
--   * branches.deleted_at: Delete branch (owners and admins). Inactive stays is_active = false.
--   * company_settings.volume_unit: yards or meters, used for every volume label.

-- ── Orders ───────────────────────────────────────────────────────
alter table public.jobs
  add column unfold_side text check (unfold_side in ('passenger', 'driver')),
  add column deleted_at timestamptz,
  add column deleted_by uuid references public.app_users (id);

drop policy jobs_read on public.jobs;
create policy jobs_read on public.jobs for select to authenticated
  using (company_id = (select private.company_id()) and deleted_at is null);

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
    internal_note, billing_service, max_pump_size, unfold_side, extra_items, booking_status, confirmed_at, created_by, updated_by)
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
    nullif(p ->> 'max_pump_size', ''), nullif(p ->> 'unfold_side', ''), coalesce(p -> 'extra_items', '[]'::jsonb),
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

-- Delete order: owners and admins only. Hidden everywhere; the row stays.
create function public.delete_job(p_job uuid, p_version integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.company_id();
  j public.jobs;
  upcoming boolean;
begin
  if cid is null or not private.has_role('{owner,admin}') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = p_job and company_id = cid and deleted_at is null for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if j.version <> p_version then
    raise exception 'order changed' using errcode = 'P0409';
  end if;

  upcoming := j.booking_status in ('pending', 'inspection_pending', 'confirmed');
  if upcoming then
    update public.job_equipment_assignments set released_at = now() where job_id = j.id and released_at is null;
    update public.job_employee_assignments set released_at = now() where job_id = j.id and released_at is null;
    insert into public.job_status_history (company_id, job_id, dimension, old_value, new_value, reason, changed_by)
    values (cid, j.id, 'booking', j.booking_status::text, 'cancelled', 'Order deleted', auth.uid());
  end if;

  update public.jobs set
    booking_status = case when upcoming then 'cancelled' else booking_status end,
    cancelled_at = case when upcoming then now() else cancelled_at end,
    cancellation_reason = case when upcoming then 'Order deleted' else cancellation_reason end,
    dispatch_status = case when upcoming then 'unassigned' else dispatch_status end,
    dispatched_at = case when upcoming then null else dispatched_at end,
    deleted_at = now(),
    deleted_by = auth.uid(),
    updated_by = auth.uid()
  where id = j.id
  returning * into j;

  return jsonb_build_object('id', j.id, 'job_number', j.job_number, 'version', j.version);
end
$$;
revoke execute on function public.delete_job(uuid, integer) from public, anon;
grant execute on function public.delete_job(uuid, integer) to authenticated;

-- ── Customers ────────────────────────────────────────────────────
alter table public.customers
  add column address_line_1 text,
  add column city text,
  add column state text,
  add column postal_code text,
  add column billing_same_as_address boolean not null default true,
  add column extra_emails text[] not null default '{}',
  add column deleted_at timestamptz;

-- Until now the one address on a customer was saved as the billing address. It is their address too.
update public.customers
   set address_line_1 = billing_address_line_1, city = billing_city, state = billing_state,
       postal_code = billing_postal_code, billing_same_as_address = true;

alter table public.customers add constraint customers_extra_emails_check check (cardinality(extra_emails) <= 10);

grant insert (address_line_1, city, state, postal_code, billing_same_as_address, extra_emails)
  on public.customers to authenticated;
grant update (address_line_1, city, state, postal_code, billing_same_as_address, extra_emails)
  on public.customers to authenticated;

create index customers_company_not_deleted_idx on public.customers (company_id) where deleted_at is null;

-- Delete customer: owners and admins, and only when the customer has no orders (deleted orders count,
-- so their history keeps a customer). Otherwise the office marks the customer Inactive.
create function public.delete_customer(p_customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.company_id();
  c public.customers;
begin
  if cid is null or not private.has_role('{owner,admin}') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into c from public.customers where id = p_customer and company_id = cid and deleted_at is null for update;
  if not found then
    raise exception 'customer not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.jobs where company_id = cid and customer_id = c.id) then
    raise exception 'customer has orders' using errcode = 'P0001';
  end if;

  update public.customers set deleted_at = now(), is_active = false, status = 'inactive' where id = c.id;
  update public.job_sites set is_active = false where company_id = cid and customer_id = c.id;
  return jsonb_build_object('id', c.id);
end
$$;
revoke execute on function public.delete_customer(uuid) from public, anon;
grant execute on function public.delete_customer(uuid) to authenticated;

-- ── Branches ─────────────────────────────────────────────────────
alter table public.branches add column deleted_at timestamptz;
grant update (deleted_at) on public.branches to authenticated;

-- ── Company settings ─────────────────────────────────────────────
alter table public.company_settings
  add column volume_unit text not null default 'yards' check (volume_unit in ('yards', 'meters'));
grant update (volume_unit) on public.company_settings to authenticated;
