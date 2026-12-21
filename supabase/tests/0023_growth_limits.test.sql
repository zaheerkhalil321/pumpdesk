begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- Migration 0059. Midcoast a0..01: owner c0..01, dispatcher c0..03. Test Co b0..02: owner d0..01. Operator Rob a1..01.
insert into auth.users (instance_id, id, aud, role, phone, phone_confirmed_at, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
  reauthentication_token, phone_change, phone_change_token)
values ('00000000-0000-0000-0000-000000000000', 'c5000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  '12075550168', now(), now(), now(), '', '', '', '', '', '', '', '');

-- 1. Yards
select lives_ok($$ insert into public.work_tickets (company_id, job_id, employee_id, yards_pumped)
  select company_id, id, 'a1000000-0000-4000-8000-000000000001', 9999 from public.jobs where job_number = 'ORD-1534' $$, 'a ticket takes 9,999 yards');
select throws_ok($$ update public.work_tickets set yards_pumped = 10001 where yards_pumped = 9999 $$, '23514', null, 'and no more than an order');

-- 2. One main branch
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$ update public.branches set is_hq = true where code = 'POR' $$, 'the owner moves the main branch');
select is((select string_agg(code, ',') from public.branches where is_hq), 'POR', 'and the old one lets go');
select lives_ok($$ insert into public.branches (name, code, city, state, is_hq) values ('New main', 'NEW', 'Bath', 'ME', true) $$, 'a new branch can be the main one');
select is((select string_agg(code, ',') from public.branches where is_hq), 'NEW', 'again only one');
reset role;
select is((select count(*) from public.branches where is_hq and company_id = 'b0000000-0000-4000-8000-000000000002'), 1::bigint, 'the other company keeps its own');

-- 3. A broken Realtime never stops a save
alter table public.jobs disable trigger user;
alter table public.jobs enable trigger jobs_announce;
create or replace function pg_temp.noop() returns int language sql as 'select 1';
do $$ begin
  execute 'alter function realtime.send(jsonb, text, text, boolean) rename to send_moved';
exception when insufficient_privilege then null; end $$;
select set_config('pumpdesk.live_sent', '', true);
select lives_ok($$ update public.jobs set internal_note = 'x' where job_number = 'ORD-1534' $$, 'an order saves with Realtime gone');
alter table public.jobs enable trigger user;

-- 4. Google lookups
set local role authenticated;
select is(public.google_lookup_ok(), true, 'the office may look up an address');
reset role;
insert into public.confirmation_rate_hits (key) select 'google:c0000000-0000-4000-8000-000000000001' from generate_series(1, 299);
set local role authenticated;
select is(public.google_lookup_ok(), false, 'not more than 300 in ten minutes');
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select is(public.google_lookup_ok(), true, 'each person has their own count');
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal1", "role": "authenticated"}';
select is(public.google_lookup_ok(), false, 'nothing with the password alone');
set local request.jwt.claims = '{"sub": "c5000000-0000-4000-8000-000000000001", "aal": "aal1", "role": "authenticated"}';
select lives_ok($$ select public.link_operator_login() $$, 'Rob signs in');
select is(public.google_lookup_ok(), false, 'and an operator gets none');
select is(public.list_orders() -> 'ids', '[]'::jsonb, 'nor the Orders list');

-- 5. The Orders list
reset role;
insert into public.jobs (company_id, job_number, customer_id, site_label, scheduled_start, scheduled_end, timezone, estimated_yards, booking_status)
select 'a0000000-0000-4000-8000-000000000001', 'GL-' || lpad(n::text, 4, '0'), 'e1000000-0000-4000-8000-000000000101',
  case when n = 1 then 'Oldest Quarry Rd' else 'Bulk St' end, '2020-01-01'::timestamptz + n * interval '1 day',
  '2020-01-01'::timestamptz + n * interval '1 day' + interval '2 hours', 'America/New_York', 10, 'confirmed'
  from generate_series(1, 700) n;
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select is((public.list_orders() -> 'counts' ->> 'all')::int, (select count(*)::int from public.jobs), 'every order is counted');
select is(jsonb_array_length(public.list_orders() -> 'ids'), 20, 'a page has 20');
select is((public.list_orders(p_search => 'oldest quarry') ->> 'found')::int, 1, 'a search finds the oldest of 700');
select is((public.list_orders(p_search => '  gl-0700 ') ->> 'found')::int, 1, 'by number, in any case');
select is((select job_number from public.jobs where id = (public.list_orders(p_oldest_first => true) -> 'ids' ->> 0)::uuid), 'GL-0001', 'oldest first');
select is((select count(distinct x) from (
    select jsonb_array_elements_text(public.list_orders(p_search => 'GL-', p_limit => 100, p_offset => o) -> 'ids') x
      from generate_series(0, 600, 100) o) t), 700::bigint, 'the pages hold every order once');
select is((public.list_orders('confirmed') ->> 'found')::int, (public.list_orders() -> 'counts' ->> 'confirmed')::int, 'a status tab finds what its badge says');
select is((public.list_orders('needs_assignment') ->> 'found')::int, (public.list_orders() -> 'counts' ->> 'needs_assignment')::int, 'so does Needs assignment');
select ok((public.list_orders(p_search => 'Rob') ->> 'found')::int > 0, 'by operator');
select ok((public.list_orders(p_search => '02 · 28M') ->> 'found')::int > 0, 'by pump');
select is((public.list_orders(p_search => '100%') ->> 'found')::int, 0, 'signs are plain text');
select is(jsonb_array_length(public.list_orders(p_limit => 5000) -> 'ids'), 100, 'never more than 100 at once');
set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select is((public.list_orders(p_search => 'GL-') ->> 'found')::int, 0, 'another company finds none of them');

select * from finish();
rollback;
