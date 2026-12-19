begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Migration 0040. Midcoast a0..01: owner c..01, admin c..02, dispatcher c..03. Test Co owner d..01.

select is((select string_agg(name, ', ' order by sort_order) from public.tags
            where company_id = 'a0000000-0000-4000-8000-000000000001' and sort_order <= 50),
  'Needs follow-up, Change requested, PO required, Extra hose needed, Call before arrival',
  'Midcoast has the 5 starting tags in order');
select is((select applies_to from public.tags
            where company_id = 'a0000000-0000-4000-8000-000000000001' and name = 'PO required'),
  array['customer', 'job'], 'a tag keeps where it is used');

insert into public.companies (id, legal_name, display_name, slug, timezone)
values ('b0000000-0000-4000-8000-0000000000f3', 'Fresh Co', 'Fresh Co', 'fresh-co-3', 'America/New_York');
select is((select count(*) from public.tags where company_id = 'b0000000-0000-4000-8000-0000000000f3'),
  5::bigint, 'a new company is seeded');

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select is((select array_agg(distinct company_id) from public.tags), array['a0000000-0000-4000-8000-000000000001'::uuid],
  'a dispatcher reads the list (and only their company)');
select throws_ok($$insert into public.tags (name) values ('Rush')$$, '42501', null, 'a dispatcher cannot add a tag');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000002", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$insert into public.tags (name, color, applies_to) values ('Rush', 'red', '{job}')$$,
  'an admin can add a tag');
select throws_ok($$insert into public.tags (name) values ('RUSH')$$, '23505', null, 'the same name in other letters is refused');
select throws_ok($$insert into public.tags (name, color) values ('Pink', 'pink')$$, '23514', null, 'an unknown color is refused');
select lives_ok($$insert into public.tags (name, color) values ('Brand', '#0f766e')$$, 'a custom #rrggbb color is allowed');
select throws_ok($$insert into public.tags (name, color) values ('Shout', '#0F766E')$$, '23514', null,
  'a custom color must be lowercase #rrggbb');
select throws_ok($$insert into public.tags (name, applies_to) values ('Nowhere', '{}')$$, '23514', null,
  'a tag must be used somewhere');
select throws_ok($$insert into public.tags (name, applies_to) values ('Pumps', '{pump}')$$, '23514', null,
  'a tag can only be used on orders, customers or contacts');
select throws_ok($$delete from public.tags where name = 'Rush'$$, '42501', null, 'nobody can delete a tag');

set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.tags where company_id = 'a0000000-0000-4000-8000-000000000001'),
  0::bigint, 'another company cannot read it');

select * from finish();
rollback;
