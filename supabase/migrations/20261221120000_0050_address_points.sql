-- 0050_address_points: every address that is used to drive somewhere is picked from Google and keeps its
-- map point (latitude/longitude), like branches and job sites already do.
--   * yards, companies and customers get latitude/longitude (both or neither), writable by the app
--   * the phone's "Navigate to shop" sends the yard's (or company's) own point, so maps open the exact spot
--     instead of searching the typed text ("address not found" for Randy's yard)
-- Old rows keep a null point until the address is picked again or scripts/backfill-address-points.ts runs.

alter table public.yards
  add column if not exists latitude numeric(10, 7),
  add column if not exists longitude numeric(10, 7),
  add constraint yards_point_pair check ((latitude is null) = (longitude is null));
alter table public.companies
  add column if not exists latitude numeric(10, 7),
  add column if not exists longitude numeric(10, 7),
  add constraint companies_point_pair check ((latitude is null) = (longitude is null));
alter table public.customers
  add column if not exists latitude numeric(10, 7),
  add column if not exists longitude numeric(10, 7),
  add constraint customers_point_pair check ((latitude is null) = (longitude is null));

grant insert (latitude, longitude) on public.yards to authenticated;
grant update (latitude, longitude) on public.yards to authenticated;
grant update (latitude, longitude) on public.companies to authenticated;
grant insert (latitude, longitude) on public.customers to authenticated;
grant update (latitude, longitude) on public.customers to authenticated;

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
  br record;
  comp public.companies;
  pump jsonb;
  contact jsonb;
  steps jsonb;
  tstatus text;
begin
  select * into j from public.jobs where company_id = p_op.company_id and id = p_job;
  select business_name into cust from public.customers where company_id = j.company_id and id = j.customer_id;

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
    'ticketStatus', coalesce(tstatus, 'not_started'));
end
$$;
