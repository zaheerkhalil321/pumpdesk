begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Midcoast a0..01: owner c..01, dispatcher c..03, accountant c..05. Test Co owner d..01.
-- Customer e1..101 (phone), contact Alex f1..001 (phone).

create function pg_temp.mkjob(p_id uuid, p_status text, p_start timestamptz, p_created timestamptz default now())
returns void language plpgsql as $$
begin
  insert into public.jobs (id, company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone,
    service_date, estimated_yards, booking_status, internal_note, created_at)
  values (p_id, 'a0000000-0000-4000-8000-000000000001', 'CF-' || right(p_id::text, 4), 'e1000000-0000-4000-8000-000000000101',
    'Rockland', p_start, p_start + interval '3 hours', 'America/New_York', current_date, 10,
    p_status::public.booking_status, 'SECRET-INTERNAL', p_created);
  insert into public.job_contacts (company_id, job_id, contact_id)
  values ('a0000000-0000-4000-8000-000000000001', p_id, 'f1000000-0000-4000-8000-000000000001');
  set constraints all immediate;
  set constraints all deferred;
end $$;

create function pg_temp.state(p_token text) returns text language sql as $$
  select public.get_confirmation(p_token) ->> 'state'
$$;

-- 1. The new text is on by default
select is(private.notification_rule_enabled('a0000000-0000-4000-8000-000000000001', 'confirmation_request'), true,
  'the confirmation request is on by default');

-- 2. Making links
select pg_temp.mkjob('20000000-0000-4000-8000-000000000001', 'pending', now() + interval '2 days');
select set_config('app.t1', public.issue_confirmation_link('20000000-0000-4000-8000-000000000001'), true);
select is(length(current_setting('app.t1')), 43, 'a token is 43 URL-safe characters (256 bits)');
select ok(current_setting('app.t1') ~ '^[A-Za-z0-9_-]+$', 'and only uses URL-safe characters');
select is((select count(*) from public.job_confirmation_links where token_hash = current_setting('app.t1')), 0::bigint,
  'the token itself is never stored');
select is((select expires_at from public.job_confirmation_links where job_id = '20000000-0000-4000-8000-000000000001'),
  (select scheduled_start from public.jobs where id = '20000000-0000-4000-8000-000000000001'),
  'a link works until the pour starts');
select set_config('app.t2', public.issue_confirmation_link('20000000-0000-4000-8000-000000000001'), true);
select is(pg_temp.state(current_setting('app.t1')), 'closed', 'a new link closes the old one');
select is(pg_temp.state(current_setting('app.t2')), 'active', 'the new link is active');

-- 3. What the page may see
select is(public.get_confirmation(current_setting('app.t2')) ->> 'job_number', 'CF-0001', 'it shows the order number');
select ok(public.get_confirmation(current_setting('app.t2'))::text !~ 'SECRET-INTERNAL', 'never the dispatch note');
select is(pg_temp.state('not-a-token'), 'invalid', 'a malformed token is invalid');
select is(pg_temp.state(repeat('A', 43)), 'invalid', 'an unknown token is invalid, with nothing else said');

-- 4. Only the server may call the public functions
set local role anon;
select throws_ok($$ select public.get_confirmation('x') $$, '42501', null, 'the browser key cannot read links');
select throws_ok($$ select public.respond_to_confirmation('x', 'confirmed', '', '') $$, '42501', null, 'or answer them');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$ select public.issue_confirmation_link('20000000-0000-4000-8000-000000000001') $$, '42501', null,
  'a signed-in user cannot make links');
reset role;

-- 5. Confirming
select is(public.respond_to_confirmation(current_setting('app.t2'), 'confirmed', '203.0.113.5', 'test') ->> 'state', 'answered',
  'the customer can confirm');
select is((select booking_status::text from public.jobs where id = '20000000-0000-4000-8000-000000000001'), 'confirmed',
  'which confirms the order');
select is((select reason from public.job_status_history where job_id = '20000000-0000-4000-8000-000000000001'
            and new_value = 'confirmed' order by changed_at desc limit 1), 'Confirmed by customer (link)',
  'and records who confirmed it');
select is((select response_ip from public.job_confirmation_links where job_id = '20000000-0000-4000-8000-000000000001'
            and responded_at is not null), '203.0.113.5', 'the answer keeps the caller''s address');
select is(public.respond_to_confirmation(current_setting('app.t2'), 'inspection', '', '') ->> 'response', 'confirmed',
  'a second press only reports the first answer');

-- 6. Waiting on inspection, already confirmed, expired
select pg_temp.mkjob('20000000-0000-4000-8000-000000000002', 'pending', now() + interval '2 days');
select set_config('app.t3', public.issue_confirmation_link('20000000-0000-4000-8000-000000000002'), true);
select public.respond_to_confirmation(current_setting('app.t3'), 'inspection', '', '');
select is((select booking_status::text from public.jobs where id = '20000000-0000-4000-8000-000000000002'), 'inspection_pending',
  'waiting on inspection moves the order to Inspection Pending');

select pg_temp.mkjob('20000000-0000-4000-8000-000000000003', 'pending', now() + interval '2 days');
select set_config('app.t4', public.issue_confirmation_link('20000000-0000-4000-8000-000000000003'), true);
update public.jobs set booking_status = 'confirmed' where id = '20000000-0000-4000-8000-000000000003';
select is(public.respond_to_confirmation(current_setting('app.t4'), 'confirmed', '', '') ->> 'state', 'already_confirmed',
  'an order dispatch confirmed by hand is reported as already confirmed');

update public.job_confirmation_links set expires_at = now() - interval '1 minute'
 where job_id = '20000000-0000-4000-8000-000000000002';
select pg_temp.mkjob('20000000-0000-4000-8000-000000000004', 'pending', now() + interval '2 days');
select set_config('app.t5', public.issue_confirmation_link('20000000-0000-4000-8000-000000000004'), true);
update public.job_confirmation_links set expires_at = now() - interval '1 minute'
 where job_id = '20000000-0000-4000-8000-000000000004';
select is(pg_temp.state(current_setting('app.t5')), 'expired', 'a link past the pour time is expired');

-- 7. The 8 AM queue: only orders booked before 8 AM the day before
select pg_temp.mkjob('20000000-0000-4000-8000-000000000005', 'pending', now() + interval '1 hour', now() - interval '3 days');
select pg_temp.mkjob('20000000-0000-4000-8000-000000000006', 'pending', now() + interval '1 hour', now());
select private.queue_confirmation_requests();
select is((select count(*) from public.notification_deliveries where job_id = '20000000-0000-4000-8000-000000000005'
            and event = 'confirmation_request'), 1::bigint, 'an order booked early gets the request');
select is((select count(*) from public.notification_deliveries where job_id = '20000000-0000-4000-8000-000000000006'
            and event = 'confirmation_request'), 0::bigint, 'a late booking waits for dispatch');

-- 8. "Send now" from the dashboard
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select is((public.request_customer_confirmation('20000000-0000-4000-8000-000000000006') ->> 'queued')::boolean, true,
  'a dispatcher can send the request now');
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000005", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$ select public.request_customer_confirmation('20000000-0000-4000-8000-000000000006') $$, '42501', null,
  'an accountant cannot');
set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$ select public.request_customer_confirmation('20000000-0000-4000-8000-000000000006') $$, 'P0002', null,
  'another company cannot touch the order');
reset role;

select * from finish();
rollback;
