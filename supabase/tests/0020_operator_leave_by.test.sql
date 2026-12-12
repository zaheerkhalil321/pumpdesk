begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Migration 0043: the phone app gets onSiteBy (jobs.arrive_by) and leaveBy (on-site time less the drive).
-- Operator Rob a1..01; customer e1..101.

insert into public.jobs (id, company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone,
  service_date, estimated_yards, booking_status, arrive_by, travel_minutes, linked_to_previous)
values ('10000000-0000-4000-8000-0000000000b1', 'a0000000-0000-4000-8000-000000000001', 'LB-0001',
  'e1000000-0000-4000-8000-000000000101', 'Rockland', '2027-01-05 14:00+00', '2027-01-05 17:00+00',
  'America/New_York', '2027-01-05', 10, 'confirmed', '2027-01-05 13:30+00', 25, false);
set constraints all immediate; set constraints all deferred;

create function pg_temp.job(p_id uuid) returns jsonb language sql as $$
  select private.operator_job_json(e, p_id) from public.employees e where e.id = 'a1000000-0000-4000-8000-000000000001'
$$;

select is(pg_temp.job('10000000-0000-4000-8000-0000000000b1') ->> 'onSiteBy', '2027-01-05T13:30:00.000Z',
  'onSiteBy is the order''s arrive-by');
select is(pg_temp.job('10000000-0000-4000-8000-0000000000b1') ->> 'leaveBy', '2027-01-05T13:05:00.000Z',
  'leaveBy is the on-site time less the 25 minute drive');
select is(pg_temp.job('10000000-0000-4000-8000-0000000000b1') ->> 'arriveShopBy', '2027-01-05T13:30:00.000Z',
  'arriveShopBy keeps its old value for apps installed before');

update public.jobs set linked_to_previous = true where id = '10000000-0000-4000-8000-0000000000b1';
select ok(pg_temp.job('10000000-0000-4000-8000-0000000000b1') -> 'leaveBy' = 'null'::jsonb,
  'no leaveBy when the crew drives straight from the job before');

update public.jobs set linked_to_previous = false, travel_minutes = 0 where id = '10000000-0000-4000-8000-0000000000b1';
select ok(pg_temp.job('10000000-0000-4000-8000-0000000000b1') -> 'leaveBy' = 'null'::jsonb,
  'no leaveBy without a drive time');

update public.jobs set travel_minutes = 25, arrive_by = null where id = '10000000-0000-4000-8000-0000000000b1';
select ok(pg_temp.job('10000000-0000-4000-8000-0000000000b1') -> 'leaveBy' = 'null'::jsonb,
  'no leaveBy without an on-site time');
select ok(pg_temp.job('10000000-0000-4000-8000-0000000000b1') -> 'onSiteBy' = 'null'::jsonb,
  'no onSiteBy without an on-site time');

select * from finish();
rollback;
