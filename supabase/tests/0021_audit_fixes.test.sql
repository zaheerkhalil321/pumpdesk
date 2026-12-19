begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Migration 0057. Midcoast a0..01: owner c..01, dispatcher c..03. Operator Rob a1..01 (+12075550168).
-- Customer e1..101 (phone), contact Alex f1..001 (phone).

insert into auth.users (instance_id, id, aud, role, phone, phone_confirmed_at, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
  reauthentication_token, phone_change, phone_change_token)
values ('00000000-0000-0000-0000-000000000000', 'c5000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  '12075550168', now(), now(), now(), '', '', '', '', '', '', '', '');

-- Three jobs on one pump with Rob: L1, then L2 straight from L1, then L3 from the shop.
insert into public.jobs (id, company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone,
  estimated_yards, booking_status, dispatch_status, linked_to_previous)
values
  ('30000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'AF-1', 'e1000000-0000-4000-8000-000000000101', 'One',
   now() + interval '1 minute', now() + interval '1 hour', 'America/New_York', 10, 'confirmed', 'dispatched', false),
  ('30000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'AF-2', 'e1000000-0000-4000-8000-000000000101', 'Two',
   now() + interval '2 hours', now() + interval '3 hours', 'America/New_York', 10, 'confirmed', 'dispatched', true),
  ('30000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'AF-3', 'e1000000-0000-4000-8000-000000000101', 'Three',
   now() + interval '4 hours', now() + interval '5 hours', 'America/New_York', 10, 'confirmed', 'dispatched', false);
insert into public.job_contacts (company_id, job_id, contact_id)
select company_id, id, 'f1000000-0000-4000-8000-000000000001' from public.jobs where job_number like 'AF-%';
insert into public.equipment (id, company_id, equipment_number, type, make, model)
values ('3e000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'AF', 'line_pump', 'Test', 'Pump');
insert into public.job_equipment_assignments (company_id, job_id, equipment_id)
select company_id, id, '3e000000-0000-4000-8000-000000000001' from public.jobs where job_number like 'AF-%';
insert into public.job_employee_assignments (company_id, job_id, employee_id)
select company_id, id, 'a1000000-0000-4000-8000-000000000001' from public.jobs where job_number like 'AF-%';
set constraints all immediate;
set constraints all deferred;

create function pg_temp.texts(p_number text) returns bigint language sql security definer as $$
  select count(*) from public.notification_deliveries d join public.jobs j on j.id = d.job_id
   where j.job_number = p_number and d.event = 'pump_en_route'
$$;

-- 1. A branch's timezone
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$ update public.branches set timezone = 'America/Chicago' where code = 'POR' $$, 'the owner saves a branch timezone');
select lives_ok($$ insert into public.branches (name, code, city, state, is_hq, timezone)
  values ('Audit Yard', 'AUD', 'Bath', 'ME', false, 'America/New_York') $$, 'and adds a branch with one');
select throws_ok($$ update public.branches set timezone = 'Mars/Base' where code = 'AUD' $$, 'P0001', null, 'a made-up timezone is refused');
select lives_ok($$ update public.branches set timezone = null where code = 'AUD' $$, 'no timezone is fine');

-- 2. The office still reads the tables closed to operators
select isnt_empty($$ select 1 from public.companies $$, 'the owner reads the company');
select isnt_empty($$ select 1 from public.app_users $$, 'and the users');
select isnt_empty($$ select 1 from public.company_memberships $$, 'and the roles');
select lives_ok($$ select public.list_item_use_counts('supplier') $$, 'and how often list items are used');

-- 3. Rob signs in on the phone
set local request.jwt.claims = '{"sub": "c5000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(public.link_operator_login() ->> 'firstName', 'Rob', 'Rob links');
select is_empty($$ select 1 from public.companies $$, 'an operator reads no company row');
select is_empty($$ select 1 from public.app_users $$, 'no users');
select is_empty($$ select 1 from public.company_memberships $$, 'no roles');
select is_empty($$ select 1 from public.notification_rules $$, 'no text rules');
select is_empty($$ select 1 from public.contact_notification_prefs $$, 'no contact choices');
select is_empty($$ select 1 from public.inventory_items $$, 'no inventory');
select is_empty($$ select 1 from public.pour_types $$, 'no pour types');
select is_empty($$ select 1 from public.tags $$, 'no tags');
select throws_ok($$ select public.list_item_use_counts('supplier') $$, '42501', null, 'and no use counts');
select is(public.operator_me() -> 'company' ->> 'name', 'Midcoast Concrete Pumping', 'the app still gets his company name');

-- 4. Leaving a site for a job that comes straight from it
select lives_ok($$ select public.record_job_step('30000000-0000-4000-8000-000000000001', 'departed_site', now()) $$, 'Rob leaves the first site');
select is(pg_temp.texts('AF-2'), 1::bigint, 'the next customer is told the pump is on the way');
select is(pg_temp.texts('AF-3'), 0::bigint, 'the job after that is not');
select public.undo_job_step('30000000-0000-4000-8000-000000000001', 'departed_site');
select public.record_job_step('30000000-0000-4000-8000-000000000001', 'departed_site', now());
select is(pg_temp.texts('AF-2'), 1::bigint, 'undo and tap again adds no second text');

-- 5. Another company adds Rob's number
reset role;
insert into public.employees (company_id, first_name, last_name, phone, is_operator)
values ('b0000000-0000-4000-8000-000000000002', 'Same', 'Phone', '+12075550168', true);
set local role authenticated;
set local request.jwt.claims = '{"sub": "c5000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(public.link_operator_login() ->> 'employeeId', 'a1000000-0000-4000-8000-000000000001', 'Rob can still sign in, to his own company');

-- 6. A deleted order cannot be cancelled
reset role;
update public.jobs set deleted_at = now() where job_number = 'AF-3';
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$ select public.cancel_job('30000000-0000-4000-8000-000000000003', 'x', 1) $$, 'P0002', null, 'a deleted order cannot be cancelled');
reset role;
select is((select booking_status::text from public.jobs where job_number = 'AF-3'), 'confirmed', 'and keeps its status');
select is((select count(*) from public.job_equipment_assignments a join public.jobs j on j.id = a.job_id
            where j.job_number = 'AF-3' and a.released_at is null), 1::bigint, 'and its pump');

select * from finish();
rollback;
