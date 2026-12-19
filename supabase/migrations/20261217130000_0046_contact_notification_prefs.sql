-- 0046_contact_notification_prefs: text alerts are turned on or off per contact (Jessie, 16 Dec), not per
-- customer: some people on a customer want every text, some want none.
--   * contact_notification_prefs: a contact's own on / off per message. No row = the company rule.
--   * Choices already saved per customer that turned a text off are copied to that customer's contacts,
--     so nobody starts getting texts they had turned off. customer_notification_prefs stays (no deletes)
--     but nothing reads it any more.
--   * enqueue_customer_notification and claim_notification_deliveries (same as 0026) check the contact.
--     A contact who turned a text off gets a skipped row, so the text does not go to the customer's
--     main phone instead.

create table public.contact_notification_prefs (
  company_id uuid not null references public.companies (id) default private.company_id(),
  contact_id uuid not null,
  event text not null check (event in ('order_confirmation', 'confirmation_request', 'operator_details', 'pump_en_route', 'work_ticket_review', 'pre_work_authorization', 'missing_job_details')),
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (contact_id, event),
  foreign key (company_id, contact_id) references public.contacts (company_id, id)
);
create index contact_notification_prefs_company_idx on public.contact_notification_prefs (company_id);
create trigger contact_notification_prefs_updated_at before update on public.contact_notification_prefs
  for each row execute function private.set_updated_at();

alter table public.contact_notification_prefs enable row level security;
revoke all on public.contact_notification_prefs from anon, authenticated;
grant select on public.contact_notification_prefs to authenticated;
grant insert (company_id, contact_id, event, enabled), update (enabled) on public.contact_notification_prefs to authenticated;

create policy contact_notification_prefs_read on public.contact_notification_prefs for select to authenticated
  using (company_id = (select private.company_id()));
create policy contact_notification_prefs_insert on public.contact_notification_prefs for insert to authenticated
  with check (company_id = (select private.company_id())
    and (select private.has_role('{owner,admin,dispatcher,office}')));
create policy contact_notification_prefs_update on public.contact_notification_prefs for update to authenticated
  using (company_id = (select private.company_id()) and (select private.has_role('{owner,admin,dispatcher,office}')))
  with check (company_id = (select private.company_id()) and (select private.has_role('{owner,admin,dispatcher,office}')));

-- Keep every "off" a customer had, now on each of its contacts.
insert into public.contact_notification_prefs (company_id, contact_id, event, enabled)
select distinct l.company_id, l.contact_id, p.event, false
  from public.customer_notification_prefs p
  join public.customer_contact_links l on l.company_id = p.company_id and l.customer_id = p.customer_id
 where not p.enabled
on conflict do nothing;

create or replace function private.enqueue_customer_notification(p_job_id uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
  customer_phone text;
begin
  select * into j from public.jobs where id = p_job_id;
  if j.id is null or j.booking_status = 'cancelled' then return; end if;
  if not private.notification_rule_enabled(j.company_id, p_event) then return; end if;
  -- Each job contact: queued, or recorded as skipped when that contact turned this text off. A contact
  -- with no choice of their own follows the company rule. A contact who turned it off is never replaced
  -- by the customer's main phone (the check below finds their skipped row).
  insert into public.notification_deliveries (company_id, job_id, event, contact_id, to_phone, status, skip_reason, processed_at)
  select j.company_id, j.id, p_event, c.id, c.phone,
         case when off.contact_id is null then 'pending' else 'skipped' end,
         case when off.contact_id is null then null else 'contact_off' end,
         case when off.contact_id is null then null else now() end
    from public.job_contacts jc
    join public.contacts c on c.company_id = jc.company_id and c.id = jc.contact_id
    left join public.contact_notification_prefs off
      on off.contact_id = c.id and off.event = p_event and not off.enabled
   where jc.job_id = j.id and jc.role = 'job_contact' and c.is_active and c.phone is not null
  on conflict do nothing;
  if exists (select 1 from public.notification_deliveries d
              where d.job_id = j.id and d.event = p_event and d.contact_id is not null) then
    return;
  end if;

  -- No job contact with a phone: the customer's main phone, or a recorded skip.
  select cu.phone into customer_phone from public.customers cu where cu.id = j.customer_id;
  if customer_phone is not null then
    insert into public.notification_deliveries (company_id, job_id, event, customer_id, to_phone)
    values (j.company_id, j.id, p_event, j.customer_id, customer_phone)
    on conflict do nothing;
  else
    insert into public.notification_deliveries (company_id, job_id, event, customer_id, status, skip_reason, processed_at)
    values (j.company_id, j.id, p_event, j.customer_id, 'skipped', 'no_phone', now())
    on conflict do nothing;
  end if;
end
$$;

create or replace function public.claim_notification_deliveries(p_limit integer default 25) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  -- A row stuck in "sending" that has used up its tries is a failure.
  update public.notification_deliveries
     set status = 'failed', processed_at = now(), skip_reason = 'stuck'
   where status = 'sending' and claimed_at < now() - interval '10 minutes' and attempts >= 3;

  with due as (
    select d.id from public.notification_deliveries d
     where ((d.status = 'pending' and d.next_attempt_at <= now())
         or (d.status = 'sending' and d.claimed_at < now() - interval '10 minutes'))
       and d.attempts < 3
     order by d.next_attempt_at
     limit greatest(coalesce(p_limit, 25), 1)
     for update skip locked
  ), claimed as (
    update public.notification_deliveries d
       set status = 'sending', attempts = d.attempts + 1, claimed_at = now()
      from due where d.id = due.id
    returning d.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id,
      'event', c.event,
      'company_id', c.company_id,
      'job_id', c.job_id,
      'contact_id', c.contact_id,
      'customer_id', c.customer_id,
      'to_phone', c.to_phone,
      'attempts', c.attempts,
      'company_name', co.display_name,
      'job_number', j.job_number,
      'booking_status', j.booking_status,
      'dispatch_status', j.dispatch_status,
      'timezone', j.timezone,
      'service_date', j.service_date,
      'scheduled_start', j.scheduled_start,
      'site_label', j.site_label,
      'customer_name', cu.business_name,
      'recipient_name', coalesce(ct.first_name, cu.business_name),
      'current_phone', coalesce(ct.phone, case when c.contact_id is null then cu.phone end),
      'rule_enabled', private.notification_rule_enabled(c.company_id, c.event),
      'pref_enabled', c.contact_id is null or coalesce((select p.enabled from public.contact_notification_prefs p
                                 where p.contact_id = c.contact_id and p.event = c.event), true),
      'operator_name', op.name,
      'operator_phone', op.phone,
      'pump_code', pump.equipment_number,
      'yards_pumped', wt.yards_pumped,
      'pump_hours', case when wt.started_pour_at is not null and wt.finished_pour_at > wt.started_pour_at
                         then round((extract(epoch from wt.finished_pour_at - wt.started_pour_at) / 3600)::numeric, 1) end
    )), '[]'::jsonb)
    into result
    from claimed c
    join public.jobs j on j.company_id = c.company_id and j.id = c.job_id
    join public.companies co on co.id = c.company_id
    join public.customers cu on cu.company_id = j.company_id and cu.id = j.customer_id
    left join public.contacts ct on ct.company_id = c.company_id and ct.id = c.contact_id
    left join lateral (
      select btrim(coalesce(e.preferred_name, e.first_name) || ' ' || e.last_name) as name, e.phone
        from public.job_employee_assignments a
        join public.employees e on e.company_id = a.company_id and e.id = a.employee_id
       where a.job_id = j.id and a.assignment_type = 'primary_operator' and a.released_at is null
       limit 1) op on true
    left join lateral (
      select q.equipment_number
        from public.job_equipment_assignments a
        join public.equipment q on q.company_id = a.company_id and q.id = a.equipment_id
       where a.job_id = j.id and a.released_at is null
       limit 1) pump on true
    left join public.work_tickets wt on wt.job_id = j.id;
  return result;
end
$$;
