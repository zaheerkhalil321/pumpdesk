begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Migration 0038: the operator's job JSON carries powerLines, unfoldSide and equipment.
-- Rob (a1..01) is linked to the office user c..04 here, as the phone app does on first sign-in.

insert into public.jobs (id, company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone,
  service_date, estimated_yards, dispatch_status, lines_on_site, unfold_side, site_instructions, extra_items)
values
  ('10000000-0000-4000-8000-0000000000b1', 'a0000000-0000-4000-8000-000000000001', 'EX-B001',
   'e1000000-0000-4000-8000-000000000101', 'Camden', now() + interval '1 day', now() + interval '1 day 3 hours',
   'America/New_York', current_date, 10, 'dispatched', true, 'driver', 'Gate code 1234',
   '[{"itemId": null, "name": "4\" Hose", "quantity": 150, "unit": "ft"}, {"name": "Hose Saucers", "quantity": 3}, {"junk": true}]'::jsonb),
  ('10000000-0000-4000-8000-0000000000b2', 'a0000000-0000-4000-8000-000000000001', 'EX-B002',
   'e1000000-0000-4000-8000-000000000101', 'Rockland', now() + interval '2 days', now() + interval '2 days 3 hours',
   'America/New_York', current_date, 10, 'dispatched', false, null, null, '[]'::jsonb);
insert into public.job_employee_assignments (company_id, job_id, employee_id)
select 'a0000000-0000-4000-8000-000000000001', id, 'a1000000-0000-4000-8000-000000000001'
  from public.jobs where job_number in ('EX-B001', 'EX-B002');
update public.employees set user_id = 'c0000000-0000-4000-8000-000000000004' where id = 'a1000000-0000-4000-8000-000000000001';

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000004", "aal": "aal2", "role": "authenticated"}';

select is((public.operator_job('10000000-0000-4000-8000-0000000000b1') ->> 'powerLines')::boolean, true, 'power lines show');
select is(public.operator_job('10000000-0000-4000-8000-0000000000b1') ->> 'unfoldSide', 'Driver side', 'the unfold side reads as words');
select is(public.operator_job('10000000-0000-4000-8000-0000000000b1') -> 'equipment',
  '[{"name": "4\" Hose", "quantity": 150, "unit": "ft"}, {"name": "Hose Saucers", "quantity": 3, "unit": "count"}]'::jsonb,
  'equipment reads the new and the old shape, and drops junk');
select is(public.operator_job('10000000-0000-4000-8000-0000000000b1') ->> 'notesForOperator', 'Gate code 1234', 'jobsite instructions are still there');
select is(public.operator_job('10000000-0000-4000-8000-0000000000b2') -> 'equipment', '[]'::jsonb, 'no items: an empty list');
select is(public.operator_job('10000000-0000-4000-8000-0000000000b2') -> 'unfoldSide', 'null'::jsonb, 'no side: null');
select is((public.operator_job('10000000-0000-4000-8000-0000000000b2') ->> 'powerLines')::boolean, false, 'no power lines: false');
select is((select jsonb_array_length(jsonb_path_query_array(public.operator_jobs(), '$[*] ? (@.jobNumber == "EX-B001").equipment[*]'))), 2,
  'the jobs list carries the same fields');
select is(public.operator_job('10000000-0000-4000-8000-0000000000b1') ->> 'jobNumber', 'EX-B001', 'everything else is still returned');

select * from finish();
rollback;
