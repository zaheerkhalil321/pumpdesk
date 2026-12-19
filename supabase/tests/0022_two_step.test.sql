begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- Migration 0058: the database asks for the second sign-in step. Owner c0..01, dispatcher c0..03, operator Rob a1..01.

insert into auth.users (instance_id, id, aud, role, phone, phone_confirmed_at, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
  reauthentication_token, phone_change, phone_change_token)
values ('00000000-0000-0000-0000-000000000000', 'c5000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  '12075550168', now(), now(), now(), '', '', '', '', '', '', '', '');
insert into storage.objects (bucket_id, name) values
  ('signatures', 'a0000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001.png'),
  ('check-photos', 'a0000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001.jpg');

/** Every public table a signed-in user may ask for that gives the caller at least one row. */
create function pg_temp.readable() returns text language plpgsql as $$
declare t record; found_row boolean; names text[] := '{}';
begin
  for t in select c.oid, c.relname, (select string_agg(quote_ident(a.attname), ',') from pg_attribute a
                    where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                      and has_column_privilege('authenticated', c.oid, a.attnum, 'select')) cols
             from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 2 loop
    continue when t.cols is null;
    execute format('select exists (select %s from public.%I)', t.cols, t.relname) into found_row;
    if found_row then names := names || t.relname::text; end if;
  end loop;
  return array_to_string(names, ',');
end $$;

-- 1. Password only
set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal1", "amr": [{"method": "password", "timestamp": 1}]}';
select is(private.company_id(), null, 'password only: no company');
select is(private.has_role('{owner}'), false, 'and no role');
select is(pg_temp.readable(), 'company_memberships', 'of every table, only the membership gives a row');
select is((select count(*) from public.company_memberships), 1::bigint, 'just one');
select is((select user_id from public.company_memberships), 'c0000000-0000-4000-8000-000000000001'::uuid, 'their own');
select is_empty($$ select 1 from storage.objects where bucket_id in ('signatures', 'check-photos') $$, 'no signatures or check photos');
select is_empty($$ update public.app_users set phone = '+12075550199' returning id $$, 'cannot change their own phone');
select is_empty($$ update public.company_memberships set role = 'admin' returning id $$, 'cannot change roles');
select is_empty($$ update public.customers set business_name = 'x' returning id $$, 'cannot change customers');
select throws_ok($$ insert into public.customers (business_name) values ('x') $$, null, null, 'cannot add customers');
select throws_ok($$ select public.book_job('{}') $$, '42501', null, 'cannot book');
select throws_ok($$ select public.delete_customer('e1000000-0000-4000-8000-000000000101') $$, null, null, 'cannot delete a customer');
select throws_ok($$ select public.operator_me() $$, '42501', null, 'and the phone app functions stay closed');

-- 2. Tokens that only look right
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(private.company_id(), null, 'no level in the token: no company');
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal1", "amr": "passkey"}';
select is(private.company_id(), null, 'a method that is not a list does not count');
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal1", "amr": [{"method": "otp"}, {"method": "recovery"}, null, 5]}';
select is(private.company_id(), null, 'nor does an email link');
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal1", "user_metadata": {"aal": "aal2"}, "app_metadata": {"active_company_id": "a0000000-0000-4000-8000-000000000001"}}';
select is(private.company_id(), null, 'nor does anything the user can write');

-- 3. Password and code
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal2", "amr": [{"method": "totp", "timestamp": 2}, {"method": "password", "timestamp": 1}]}';
select is(private.company_id(), 'a0000000-0000-4000-8000-000000000001'::uuid, 'with the code: their company');
select is(private.has_role('{owner}'), true, 'and their role');
select isnt_empty($$ select 1 from public.customers $$, 'customers');
select isnt_empty($$ select 1 from storage.objects where bucket_id = 'signatures' $$, 'signatures');
select isnt_empty($$ update public.app_users set phone = '+12075550199' where id = 'c0000000-0000-4000-8000-000000000001' returning id $$, 'and their own phone');

-- 4. Passkey (aal1 with the passkey method)
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "role": "authenticated", "aal": "aal1", "amr": [{"method": "passkey", "timestamp": 1}]}';
select is(private.has_role('{dispatcher}'), true, 'a passkey counts as the second step');
select isnt_empty($$ select 1 from public.customers $$, 'and reads customers');
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "role": "authenticated", "aal": "aal1", "amr": ["webauthn"]}';
select is(private.has_role('{dispatcher}'), true, 'also when the token lists plain names');

-- 5. Operator: a texted code, no second step
set local request.jwt.claims = '{"sub": "c5000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal1", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.link_operator_login() ->> 'firstName', 'Rob', 'an operator signs in as before');
select isnt(public.operator_jobs(null, null), '[]'::jsonb, 'and sees his jobs');
select is(pg_temp.readable(), '', 'but no table directly');

select * from finish();
rollback;
