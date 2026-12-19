-- 0049_stop_work_ticket_review_text: submitting a work ticket no longer texts the customer a pour summary
-- ("the pour for ORD-1024 is done: 15 yards pumped..."). Jessie asked to remove it.
--   * the work ticket trigger stops queueing work_ticket_review
--   * work_ticket_review is off by default
--   * texts of that kind still waiting to go out are closed as skipped (rule_off)

create or replace function private.notify_on_work_ticket() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  return null;
end
$$;

create or replace function private.notification_rule_enabled(p_company_id uuid, p_event text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.enabled from public.notification_rules r where r.company_id = p_company_id and r.event = p_event),
    p_event in ('order_confirmation', 'confirmation_request', 'pump_en_route'))
$$;

update public.notification_deliveries
   set status = 'skipped', skip_reason = 'rule_off', processed_at = now()
 where event = 'work_ticket_review' and status = 'pending';
