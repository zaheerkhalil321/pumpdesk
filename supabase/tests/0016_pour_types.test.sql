begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Migrations 0039 and 0045 (Jessie's list). Midcoast a0..01: owner c..01, admin c..02, dispatcher c..03. Test Co owner d..01.

select is((select string_agg(name, ', ' order by sort_order) from public.pour_types
            where company_id = 'a0000000-0000-4000-8000-000000000001'),
  'Footers, Wall, Slab, Post-Tension Slab, Slab on Deck, Slab on Grade, Topping Slab, Block Fill, ICF Wall, Retaining Wall, Sea Wall, Tilt-Wall Panels, Flowable Fill, Sidewalk, Stairs, Pipe Fill',
  'Midcoast has the 16 starting pour types in order');
select is((select count(*) from public.pour_types
            where company_id = 'a0000000-0000-4000-8000-000000000001' and is_favorite),
  3::bigint, 'Footers, Wall and Slab start as favorites');

-- A company created later gets the list too.
insert into public.companies (id, legal_name, display_name, slug, timezone)
values ('b0000000-0000-4000-8000-0000000000f2', 'Fresh Co', 'Fresh Co', 'fresh-co-2', 'America/New_York');
select is((select count(*) from public.pour_types where company_id = 'b0000000-0000-4000-8000-0000000000f2'),
  16::bigint, 'a new company is seeded');

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.pour_types), 16::bigint, 'a dispatcher reads the list (and only their company)');
select throws_ok($$insert into public.pour_types (name) values ('Shotcrete')$$,
  '42501', null, 'a dispatcher cannot add a pour type');
update public.pour_types set is_active = false where name = 'Stairs';
select is((select is_active from public.pour_types where name = 'Stairs'), true,
  'a dispatcher cannot change a pour type');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000002", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$insert into public.pour_types (name, sort_order) values ('Shotcrete', 200)$$,
  'an admin can add a pour type');
select throws_ok($$insert into public.pour_types (name) values ('shotCRETE')$$,
  '23505', null, 'the same name in other letters is refused');
select lives_ok($$update public.pour_types set is_active = false, is_favorite = true where name = 'Stairs'$$,
  'an admin can deactivate and favorite a pour type');
select throws_ok($$delete from public.pour_types where name = 'Stairs'$$,
  '42501', null, 'nobody can delete a pour type');

set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.pour_types where company_id = 'a0000000-0000-4000-8000-000000000001'),
  0::bigint, 'another company cannot read it');

select * from finish();
rollback;
