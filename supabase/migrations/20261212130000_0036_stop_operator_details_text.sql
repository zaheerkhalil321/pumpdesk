-- 0036_stop_operator_details_text: dispatching a job no longer texts the customer "<operator> will run your pump".
-- The customer hears from us when the operator is on the way (pump_en_route, queued when the phone app records
-- the step departed_shop), which is unchanged.
--   * the job trigger stops queueing operator_details
--   * operator_details is off by default
--   * texts of that kind still waiting to go out are closed as skipped (rule_off)

create or replace function private.notify_on_job_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if tg_op = 'INSERT' then
      if new.booking_status = 'confirmed' then
        perform private.enqueue_customer_notification(new.id, 'order_confirmation');
      end if;
    else
      if new.booking_status = 'confirmed' and old.booking_status is distinct from 'confirmed' then
        perform private.enqueue_customer_notification(new.id, 'order_confirmation');
      end if;
    end if;
  exception when others then
    null;
  end;
  return null;
end
$$;

create or replace function private.notification_rule_enabled(p_company_id uuid, p_event text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.enabled from public.notification_rules r where r.company_id = p_company_id and r.event = p_event),
    p_event in ('order_confirmation', 'confirmation_request', 'pump_en_route', 'work_ticket_review'))
$$;

update public.notification_deliveries
   set status = 'skipped', skip_reason = 'rule_off', processed_at = now()
 where event = 'operator_details' and status = 'pending';
