begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Migration 0037. Midcoast a0..01: owner c..01, admin c..02, dispatcher c..03. Test Co owner d..01.

select is((select count(*) from public.inventory_items where company_id = 'a0000000-0000-4000-8000-000000000001'),
  12::bigint, 'Midcoast has the 12 starting items');
select is((select string_agg(name, ', ' order by sort_order) from public.inventory_items
            where company_id = 'a0000000-0000-4000-8000-000000000001'),
  '5" Hose, 4.5" Hose, 4" Hose, 3.5" Hose, 3" Hose, 2.5" Hose, Hose Saucers, 2" Hose, 2" Pipe, 3" Pipe, 4" Pipe, 5" Pipe',
  'in Jessie''s order');
select is((select quantity_kind from public.inventory_items where name = 'Hose Saucers' and company_id = 'a0000000-0000-4000-8000-000000000001'),
  'count', 'Hose Saucers are counted');
select is((select count(*) from public.inventory_items
            where company_id = 'a0000000-0000-4000-8000-000000000001' and quantity_kind = 'length'),
  11::bigint, 'every hose and pipe is a length');

-- A company created later gets the list too.
insert into public.companies (id, legal_name, display_name, slug, timezone)
values ('b0000000-0000-4000-8000-0000000000f1', 'Fresh Co', 'Fresh Co', 'fresh-co', 'America/New_York');
select is((select count(*) from public.inventory_items where company_id = 'b0000000-0000-4000-8000-0000000000f1'),
  12::bigint, 'a new company is seeded');

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.inventory_items), 12::bigint, 'a dispatcher reads the list (and only their company)');
select throws_ok($$insert into public.inventory_items (name, quantity_kind) values ('Whip hose', 'length')$$,
  '42501', null, 'a dispatcher cannot add an item');
update public.inventory_items set is_active = false where name = '2" Pipe';
select is((select is_active from public.inventory_items where name = '2" Pipe'), true,
  'a dispatcher cannot change an item');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000002", "aal": "aal2", "role": "authenticated"}';
select lives_ok($$insert into public.inventory_items (name, quantity_kind, sort_order) values ('Whip hose', 'length', 130)$$,
  'an admin can add an item');
select throws_ok($$insert into public.inventory_items (name, quantity_kind) values ('whip HOSE', 'length')$$,
  '23505', null, 'the same name in other letters is refused');
select lives_ok($$update public.inventory_items set is_active = false where name = '2" Pipe'$$, 'an admin can deactivate an item');

set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select is((select count(*) from public.inventory_items where company_id = 'a0000000-0000-4000-8000-000000000001'),
  0::bigint, 'another company cannot read it');

select * from finish();
rollback;
