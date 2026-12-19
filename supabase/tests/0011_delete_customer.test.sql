begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Midcoast a0..01: owner c..01, dispatcher c..03.
insert into public.customers (id, company_id, business_name, status)
values ('e9000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Delete Me Builders', 'active');
insert into public.jobs (id, company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone,
  service_date, estimated_yards, booking_status)
values ('39000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'DC-0001',
  'e9000000-0000-4000-8000-000000000001', 'Rockland', now() + interval '2 days', now() + interval '2 days 3 hours',
  'America/New_York', current_date, 10, 'pending');

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$ select public.delete_customer('e9000000-0000-4000-8000-000000000001') $$, '42501', null,
  'a dispatcher cannot delete a customer');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$ select public.delete_customer('e9000000-0000-4000-8000-000000000001') $$, 'P0001', 'customer has orders',
  'a customer with an order cannot be deleted');

select public.delete_job('39000000-0000-4000-8000-000000000001',
  (select version from public.jobs where id = '39000000-0000-4000-8000-000000000001'));
select lives_ok($$ select public.delete_customer('e9000000-0000-4000-8000-000000000001') $$,
  'once its orders are deleted, the customer can be deleted');
reset role;

select ok((select deleted_at is not null and not is_active from public.customers where id = 'e9000000-0000-4000-8000-000000000001'),
  'the customer is hidden (soft delete)');
select is((select count(*) from public.customers where id = 'e9000000-0000-4000-8000-000000000001'), 1::bigint,
  'and still kept in the background');
select is((select customer_id from public.jobs where id = '39000000-0000-4000-8000-000000000001'),
  'e9000000-0000-4000-8000-000000000001'::uuid, 'the deleted order still points at its customer');

select * from finish();
rollback;
