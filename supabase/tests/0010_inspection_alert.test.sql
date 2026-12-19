begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Midcoast a0..01, customer e1..101, contact Alex f1..001 (see 0009).
create function pg_temp.mkjob(p_id uuid) returns void language plpgsql as $$
begin
  insert into public.jobs (id, company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone,
    service_date, estimated_yards, booking_status)
  values (p_id, 'a0000000-0000-4000-8000-000000000001', 'IA-' || right(p_id::text, 4), 'e1000000-0000-4000-8000-000000000101',
    'Rockland', now() + interval '2 days', now() + interval '2 days 3 hours', 'America/New_York', current_date, 10, 'pending');
  insert into public.job_contacts (company_id, job_id, contact_id)
  values ('a0000000-0000-4000-8000-000000000001', p_id, 'f1000000-0000-4000-8000-000000000001');
  set constraints all immediate;
  set constraints all deferred;
end $$;

-- 1. Off until a phone is set
select pg_temp.mkjob('30000000-0000-4000-8000-000000000001');
select set_config('app.t1', public.issue_confirmation_link('30000000-0000-4000-8000-000000000001'), true);
select public.respond_to_confirmation(current_setting('app.t1'), 'inspection', '', '');
update public.company_settings set dispatch_alert_phone = null where company_id = 'a0000000-0000-4000-8000-000000000001';
select is(public.claim_inspection_alert(current_setting('app.t1')), null, 'no phone set: no text');

-- 2. With a phone: one text per answer
update public.company_settings set dispatch_alert_phone = '+12075550199', inspection_alert_enabled = true
 where company_id = 'a0000000-0000-4000-8000-000000000001';
select set_config('app.a1', public.claim_inspection_alert(current_setting('app.t1'))::text, true);
select is(current_setting('app.a1')::jsonb ->> 'to_phone', '+12075550199', 'the text goes to the dispatch phone');
select is(current_setting('app.a1')::jsonb ->> 'job_number', 'IA-0001', 'it names the order');
select ok(current_setting('app.a1')::jsonb ->> 'customer_name' <> '', 'and the customer');
select is(public.claim_inspection_alert(current_setting('app.t1')), null, 'a second press does not text again');

-- 3. Only for "Waiting on inspection"
select pg_temp.mkjob('30000000-0000-4000-8000-000000000002');
select set_config('app.t2', public.issue_confirmation_link('30000000-0000-4000-8000-000000000002'), true);
select public.respond_to_confirmation(current_setting('app.t2'), 'confirmed', '', '');
select is(public.claim_inspection_alert(current_setting('app.t2')), null, 'a confirmed answer sends no dispatch text');

-- 4. Turned off
select pg_temp.mkjob('30000000-0000-4000-8000-000000000003');
select set_config('app.t3', public.issue_confirmation_link('30000000-0000-4000-8000-000000000003'), true);
select public.respond_to_confirmation(current_setting('app.t3'), 'inspection', '', '');
update public.company_settings set inspection_alert_enabled = false where company_id = 'a0000000-0000-4000-8000-000000000001';
select is(public.claim_inspection_alert(current_setting('app.t3')), null, 'switched off: no text');
update public.company_settings set inspection_alert_enabled = true where company_id = 'a0000000-0000-4000-8000-000000000001';

-- 5. An unanswered link or a bad token gives nothing
select pg_temp.mkjob('30000000-0000-4000-8000-000000000004');
select set_config('app.t4', public.issue_confirmation_link('30000000-0000-4000-8000-000000000004'), true);
select is(public.claim_inspection_alert(current_setting('app.t4')), null, 'no answer yet: no text');
select is(public.claim_inspection_alert('not-a-token'), null, 'a bad token: no text');

-- 6. Only the server may call it; only owners and admins may set the phone
set local role anon;
select throws_ok($$ select public.claim_inspection_alert('x') $$, '42501', null, 'the browser key cannot claim alerts');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$ update public.company_settings set dispatch_alert_phone = '+12075550100'
                    where company_id = 'a0000000-0000-4000-8000-000000000001' $$, '42501', null,
  'a dispatcher cannot change the dispatch phone');
reset role;

select * from finish();
rollback;
