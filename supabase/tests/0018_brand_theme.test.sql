begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- Migration 0041. Midcoast a0..01: admin c..02, dispatcher c..03. Test Co owner d..01.

select is((select brand_theme from public.company_settings where company_id = 'a0000000-0000-4000-8000-000000000001'),
  'teal', 'a company starts on the teal theme');

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000002", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$update public.company_settings set brand_theme = 'orange'$$, 'an admin can change the theme');
select throws_ok($$update public.company_settings set brand_theme = 'pink'$$, '23514', null, 'an unknown theme is refused');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select throws_ok($$update public.company_settings set brand_theme = 'blue'$$, '42501', null,
  'a dispatcher cannot change the theme');

set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
update public.company_settings set brand_theme = 'slate' where company_id = 'a0000000-0000-4000-8000-000000000001';
reset role;
select is((select brand_theme from public.company_settings where company_id = 'a0000000-0000-4000-8000-000000000001'),
  'orange', 'another company cannot change it');

select * from finish();
rollback;
