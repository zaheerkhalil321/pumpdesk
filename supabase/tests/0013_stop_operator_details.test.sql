begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Migration 0036: dispatching no longer queues "operator_details"; leaving the shop still queues "pump_en_route".
-- Customer e1..101 (phone), contact Alex f1..001 (phone), operator Rob a1..01.

create function pg_temp.cnt(p_job uuid, p_event text) returns bigint language sql as $$
  select count(*) from public.notification_deliveries where job_id = p_job and event = p_event
$$;

insert into public.jobs (id, company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone,
  service_date, estimated_yards, booking_status)
values ('10000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-000000000001', 'NT-A001',
  'e1000000-0000-4000-8000-000000000101', 'Rockland', now() + interval '1 day', now() + interval '1 day 3 hours',
  'America/New_York', current_date, 10, 'confirmed');
insert into public.job_contacts (company_id, job_id, contact_id)
values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-0000000000a1', 'f1000000-0000-4000-8000-000000000001');
set constraints all immediate; set constraints all deferred;

select is(private.notification_rule_enabled('a0000000-0000-4000-8000-000000000001', 'operator_details'), false,
  'operator details is off by default');
select is(private.notification_rule_enabled('a0000000-0000-4000-8000-000000000001', 'pump_en_route'), true,
  'pump en route is still on by default');

update public.jobs set dispatch_status = 'dispatched' where id = '10000000-0000-4000-8000-0000000000a1';
set constraints all immediate; set constraints all deferred;
select is(pg_temp.cnt('10000000-0000-4000-8000-0000000000a1', 'operator_details'), 0::bigint,
  'dispatching no longer queues operator details');

-- Even a company that switched the rule on gets nothing from the trigger.
insert into public.notification_rules (company_id, event, enabled)
values ('a0000000-0000-4000-8000-000000000001', 'operator_details', true);
update public.jobs set dispatch_status = 'assigned' where id = '10000000-0000-4000-8000-0000000000a1';
update public.jobs set dispatch_status = 'dispatched' where id = '10000000-0000-4000-8000-0000000000a1';
set constraints all immediate; set constraints all deferred;
select is(pg_temp.cnt('10000000-0000-4000-8000-0000000000a1', 'operator_details'), 0::bigint,
  'a saved "on" rule does not bring the text back');
delete from public.notification_rules;

insert into public.job_step_events (company_id, job_id, employee_id, step, at)
values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-000000000001', 'departed_shop', now());
select is(pg_temp.cnt('10000000-0000-4000-8000-0000000000a1', 'pump_en_route'), 1::bigint,
  'leaving the shop still queues pump en route');
select is((select to_phone from public.notification_deliveries
            where job_id = '10000000-0000-4000-8000-0000000000a1' and event = 'pump_en_route'),
  '+12075550110', 'it goes to the job contact');

-- Texts of the old kind that were waiting are closed by the migration's update; the same statement, re-run here.
insert into public.notification_deliveries (company_id, job_id, event, contact_id, to_phone)
values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-0000000000a1', 'operator_details',
  'f1000000-0000-4000-8000-000000000001', '+12075550110');
update public.notification_deliveries
   set status = 'skipped', skip_reason = 'rule_off', processed_at = now()
 where event = 'operator_details' and status = 'pending';
select is((select status || '/' || skip_reason from public.notification_deliveries
            where job_id = '10000000-0000-4000-8000-0000000000a1' and event = 'operator_details'),
  'skipped/rule_off', 'a waiting operator details text is skipped (rule_off)');

select * from finish();
rollback;
