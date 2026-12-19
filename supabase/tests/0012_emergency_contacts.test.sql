begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Midcoast a0..01: owner c..01, dispatcher c..03, office c..04. Test Co owner d..01.
-- Rob (a1..01) is a Midcoast operator; Dave (a1..02) another one.

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$
  insert into public.employee_emergency_contacts (employee_id, name, relationship, phone, sort_order)
  values ('a1000000-0000-4000-8000-000000000001', 'Sarah Black', 'Spouse', '+12075550190', 0)
$$, 'a dispatcher can add an emergency contact');

select is((select company_id from public.employee_emergency_contacts where name = 'Sarah Black'),
  'a0000000-0000-4000-8000-000000000001'::uuid, 'the contact gets the dispatcher''s company');

select throws_ok($$
  insert into public.employee_emergency_contacts (employee_id, name, phone)
  values ('a1000000-0000-4000-8000-000000000001', 'Bad Phone', '207-555-0190')
$$, '23514', null, 'a phone that is not E.164 is refused');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000004", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.employee_emergency_contacts), 0::bigint,
  'office staff cannot see emergency contacts');
select throws_ok($$
  insert into public.employee_emergency_contacts (employee_id, name, phone)
  values ('a1000000-0000-4000-8000-000000000002', 'Someone', '+12075550191')
$$, '42501', null, 'office staff cannot add one');

set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.employee_emergency_contacts), 0::bigint,
  'another company cannot see them');

-- Link Rob's employee record to the office user, as the operator app does on first sign-in.
reset role;
update public.employees set user_id = 'c0000000-0000-4000-8000-000000000004' where id = 'a1000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000004", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.employee_emergency_contacts where name = 'Sarah Black'), 1::bigint,
  'an employee can see their own emergency contacts');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$
  update public.employee_emergency_contacts set phone = '+12075550192' where name = 'Sarah Black'
$$, 'a dispatcher can edit one');
delete from public.employee_emergency_contacts where name = 'Sarah Black';
reset role;
select is((select count(*) from public.employee_emergency_contacts where name = 'Sarah Black'),
  0::bigint, 'a dispatcher can remove one (hard delete)');

select * from finish();
rollback;
