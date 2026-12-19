-- 0057_audit_fixes: problems found in the December review.
--  1. Branches: the dashboard may save a branch's timezone (0049 added the column without the permission, so
--     adding or editing a branch failed), and only a real timezone is accepted.
--  2. Operators: nine tables were still readable with an operator's phone login. Closed, as 0019 does for the rest.
--  3. Linked jobs: leaving one site for the next now queues the next customer's "pump is on the way" text (0055 lost it).
--  4. Sign-in: an operator already linked is not locked out when another company adds the same phone number.
--  5. cancel_job ignores deleted orders. list_item_use_counts is closed to operators.
--  6. Indexes for the ten-minute confirmation run and for looking up an order's past crew and pump.

-- 1. Branch timezone
grant insert (timezone), update (timezone) on public.branches to authenticated;
create trigger branches_check_timezone before insert or update of timezone on public.branches
  for each row when (new.timezone is not null) execute function private.check_timezone();

-- 2. Operators never read or write business tables directly (see 0019)
do $$
declare
  t text;
begin
  foreach t in array array[
    'companies', 'app_users', 'company_memberships', 'notification_rules', 'customer_notification_prefs',
    'contact_notification_prefs', 'inventory_items', 'pour_types', 'tags']
  loop
    execute format(
      'create policy operator_no_direct_access on public.%I as restrictive for all to authenticated '
      'using (not (select private.has_role(''{operator}'')))', t);
  end loop;
end
$$;

-- 3. record_job_step: as in 0055, plus the text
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
      -- No "left shop" tap comes for that job, so its customer's "pump is on the way" text is queued here.
      begin
        perform private.enqueue_customer_notification(nxt.id, 'pump_en_route');
      exception when others then
        null; -- a text must never undo the operator's step
      end;
    end if;
  end if;
  return private.operator_job_json(op, p_job_id);
end
$function$;

-- 4. link_operator_login: as in 0020, plus the already linked row first
CREATE OR REPLACE FUNCTION public.link_operator_login()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  digits text;
  hits public.employees[];
  emp public.employees;
  mem public.company_memberships;
begin
  if uid is null then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select private.phone_digits(u.phone) into digits from auth.users u where u.id = uid;
  if coalesce(digits, '') = '' then
    raise exception 'phone_not_found' using errcode = 'P0001';
  end if;

  select array_agg(e order by e.created_at) into hits
    from public.employees e
   where e.is_operator and e.status = 'active' and e.phone = '+' || digits;
  if hits is null then
    raise exception 'phone_not_found' using errcode = 'P0001';
  end if;
  -- A phone that is already linked keeps working when another company adds the same number later.
  select h.* into emp from unnest(hits) h where h.user_id = uid order by h.created_at limit 1;
  if emp.id is not null then
    hits := array[emp];
  end if;
  if array_length(hits, 1) > 1 then
    raise exception 'ambiguous_phone' using errcode = 'P0001';
  end if;
  emp := hits[1];
  if emp.user_id is not null and emp.user_id <> uid then
    raise exception 'phone_already_linked' using errcode = 'P0001';
  end if;

  select * into mem from public.company_memberships where company_id = emp.company_id and user_id = uid;
  if mem.id is null then
    insert into public.company_memberships (company_id, user_id, role, status, joined_at)
    values (emp.company_id, uid, 'operator', 'active', now());
  elsif mem.status <> 'active' then
    -- suspended or still invited: an admin decides, not the phone
    raise exception 'membership_inactive' using errcode = 'P0001';
  end if;

  if emp.user_id is null then
    update public.employees set user_id = uid where id = emp.id returning * into emp;
  end if;

  update public.app_users
     set phone = coalesce(phone, emp.phone),
         full_name = coalesce(full_name, btrim(emp.first_name || ' ' || emp.last_name))
   where id = uid;

  return private.operator_json(emp);
end
$function$;

-- 5. cancel_job as in 0006, list_item_use_counts as in 0042
CREATE OR REPLACE FUNCTION public.cancel_job(p_job uuid, p_reason text, p_version integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cid uuid := private.require_booking_role();
  j public.jobs;
  old_status text;
begin
  select * into j from public.jobs where id = p_job and company_id = cid and deleted_at is null for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if j.version <> p_version then
    raise exception 'order changed' using errcode = 'P0409';
  end if;
  if j.booking_status = 'cancelled' then
    raise exception 'already cancelled' using errcode = 'P0001';
  end if;
  old_status := j.booking_status::text;

  update public.job_equipment_assignments set released_at = now() where job_id = j.id and released_at is null;
  update public.job_employee_assignments set released_at = now() where job_id = j.id and released_at is null;

  update public.jobs
     set booking_status = 'cancelled', cancelled_at = now(), cancellation_reason = nullif(btrim(p_reason), ''),
         dispatch_status = 'unassigned', dispatched_at = null, updated_by = auth.uid()
   where id = j.id
  returning * into j;

  insert into public.job_status_history (company_id, job_id, dimension, old_value, new_value, reason, changed_by)
  values (cid, j.id, 'booking', old_status, 'cancelled', nullif(btrim(p_reason), ''), auth.uid());

  return jsonb_build_object('id', j.id, 'job_number', j.job_number, 'version', j.version);
end
$function$;

CREATE OR REPLACE FUNCTION public.list_item_use_counts(p_kind text)
 RETURNS TABLE(id uuid, uses integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cid uuid := private.company_id();
begin
  if cid is null or private.has_role('{operator}') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  case p_kind
    when 'supplier' then
      return query select s.id, private.list_item_uses(p_kind, cid, s.id) from public.concrete_suppliers s where s.company_id = cid;
    when 'pour_type' then
      return query select p.id, private.list_item_uses(p_kind, cid, p.id) from public.pour_types p where p.company_id = cid;
    when 'inventory' then
      return query select i.id, private.list_item_uses(p_kind, cid, i.id) from public.inventory_items i where i.company_id = cid;
    when 'tag' then
      return query select t.id, 0 from public.tags t where t.company_id = cid;
    else
      raise exception 'unknown list' using errcode = '22023';
  end case;
end
$function$;

-- 6. Indexes
create index jobs_waiting_confirmation_idx on public.jobs (scheduled_start)
  where booking_status = 'pending' and deleted_at is null;
create index job_equipment_assignments_job_all_idx on public.job_equipment_assignments (job_id);
create index job_employee_assignments_job_all_idx on public.job_employee_assignments (job_id);
