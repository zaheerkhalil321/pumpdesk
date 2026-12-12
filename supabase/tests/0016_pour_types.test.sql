begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Migration 0039. Midcoast a0..01: owner c..01, admin c..02, dispatcher c..03. Test Co owner d..01.

select is((select string_agg(name, ', ' order by sort_order) from public.pour_types
            where company_id = 'a0000000-0000-4000-8000-000000000001'),
  'Foundation, Footings, House slab, Slab on grade, Cast-in-place wall, ICF wall, Commercial deck, Columns, Driveway',
  'Midcoast has the 9 starting pour types in order');
select is((select count(*) from public.pour_types
            where company_id = 'a0000000-0000-4000-8000-000000000001' and is_favorite),
  4::bigint, 'four of them start as favorites');

-- A company created later gets the list too.
insert into public.companies (id, legal_name, display_name, slug, timezone)
values ('b0000000-0000-4000-8000-0000000000f2', 'Fresh Co', 'Fresh Co', 'fresh-co-2', 'America/New_York');
select is((select count(*) from public.pour_types where company_id = 'b0000000-0000-4000-8000-0000000000f2'),
  9::bigint, 'a new company is seeded');

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is((select count(*) from public.pour_types), 9::bigint, 'a dispatcher reads the list (and only their company)');
select throws_ok($$insert into public.pour_types (name) values ('Retaining wall')$$,
  '42501', null, 'a dispatcher cannot add a pour type');
update public.pour_types set is_active = false where name = 'Columns';
select is((select is_active from public.pour_types where name = 'Columns'), true,
  'a dispatcher cannot change a pour type');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select lives_ok($$insert into public.pour_types (name, sort_order) values ('Retaining wall', 100)$$,
  'an admin can add a pour type');
select throws_ok($$insert into public.pour_types (name) values ('retaining WALL')$$,
  '23505', null, 'the same name in other letters is refused');
select lives_ok($$update public.pour_types set is_active = false, is_favorite = true where name = 'Columns'$$,
  'an admin can deactivate and favorite a pour type');
select throws_ok($$delete from public.pour_types where name = 'Columns'$$,
  '42501', null, 'nobody can delete a pour type');

set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is((select count(*) from public.pour_types where company_id = 'a0000000-0000-4000-8000-000000000001'),
  0::bigint, 'another company cannot read it');

select * from finish();
rollback;
