begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Migration 0042. Midcoast: admin c..02, dispatcher c..03, customer e1..101. Test Co owner d..01.

set local role authenticated;
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000002", "aal": "aal2", "role": "authenticated"}';
with x as (insert into public.pour_types (name) values ('Zz Used pour') returning id) select set_config('app.used_pour', (select id::text from x), true);
with x as (insert into public.pour_types (name) values ('Zz Free pour') returning id) select set_config('app.free_pour', (select id::text from x), true);
with x as (insert into public.concrete_suppliers (name) values ('Zz Used mix') returning id) select set_config('app.used_sup', (select id::text from x), true);
with x as (insert into public.concrete_suppliers (name) values ('Zz Free mix') returning id) select set_config('app.free_sup', (select id::text from x), true);
with x as (insert into public.inventory_items (name, quantity_kind) values ('Zz Used hose', 'length') returning id) select set_config('app.used_inv', (select id::text from x), true);
with x as (insert into public.inventory_items (name, quantity_kind) values ('Zz Free hose', 'length') returning id) select set_config('app.free_inv', (select id::text from x), true);
with x as (insert into public.tags (name) values ('Zz Tag') returning id) select set_config('app.tag', (select id::text from x), true);
with x as (insert into public.pour_types (name) values ('Zz Later pour') returning id) select set_config('app.later_pour', (select id::text from x), true);

-- One order uses the "used" ones (names in other letters count too); another uses "later", then is deleted.
set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000003", "aal": "aal2", "role": "authenticated"}';
select public.book_job(jsonb_build_object(
  'customer_id', 'e1000000-0000-4000-8000-000000000101', 'site_label', 'Rockland', 'estimated_yards', 40,
  'scheduled_start', '2026-09-20T11:00:00Z', 'scheduled_end', '2026-09-20T15:00:00Z',
  'pour_type', 'zz used POUR', 'supplier_name', 'Zz Used mix',
  'extra_items', jsonb_build_array(jsonb_build_object('itemId', current_setting('app.used_inv'), 'name', 'Old name', 'quantity', 100, 'unit', 'ft'))));
select set_config('app.later_job', (public.book_job(jsonb_build_object(
  'customer_id', 'e1000000-0000-4000-8000-000000000101', 'site_label', 'Rockland', 'estimated_yards', 40,
  'scheduled_start', '2026-09-21T11:00:00Z', 'scheduled_end', '2026-09-21T15:00:00Z', 'pour_type', 'Zz Later pour')) ->> 'id'), true);

select is((select uses from public.list_item_use_counts('pour_type') where id = current_setting('app.used_pour')::uuid), 1,
  'a pour type on an order counts, whatever its letters');
select is((select uses from public.list_item_use_counts('inventory') where id = current_setting('app.used_inv')::uuid), 1,
  'an inventory item counts by its id even after the order kept an old name');
select is((select uses from public.list_item_use_counts('supplier') where id = current_setting('app.free_sup')::uuid), 0,
  'an unused supplier counts 0');

select throws_ok(format('select public.delete_list_item(%L, %L)', 'pour_type', current_setting('app.free_pour')), '42501', null,
  'a dispatcher cannot delete');

set local request.jwt.claims = '{"sub": "c0000000-0000-4000-8000-000000000002", "aal": "aal2", "role": "authenticated"}';
select throws_ok(format('select public.delete_list_item(%L, %L)', 'pour_type', current_setting('app.used_pour')), 'P0001', null,
  'a pour type in use cannot be deleted');
select throws_ok(format('select public.delete_list_item(%L, %L)', 'supplier', current_setting('app.used_sup')), 'P0001', null,
  'a supplier in use cannot be deleted');
select throws_ok(format('select public.delete_list_item(%L, %L)', 'inventory', current_setting('app.used_inv')), 'P0001', null,
  'an inventory item in use cannot be deleted');

select lives_ok(format('select public.delete_list_item(%L, %L)', 'pour_type', current_setting('app.free_pour')), 'an unused pour type is deleted');
select lives_ok(format('select public.delete_list_item(%L, %L)', 'supplier', current_setting('app.free_sup')), 'an unused supplier is deleted');
select lives_ok(format('select public.delete_list_item(%L, %L)', 'inventory', current_setting('app.free_inv')), 'an unused inventory item is deleted');
select lives_ok(format('select public.delete_list_item(%L, %L)', 'tag', current_setting('app.tag')), 'a tag is deleted');

-- An order that was deleted does not count.
reset role;
update public.jobs set deleted_at = now() where id = current_setting('app.later_job')::uuid;
set local role authenticated;
select lives_ok(format('select public.delete_list_item(%L, %L)', 'pour_type', current_setting('app.later_pour')),
  'a pour type only on a deleted order can be deleted');

reset role;
select is((select summary from public.activity_log where entity_id = current_setting('app.free_pour')::uuid and action = 'removed'),
  'Removed pour type "Zz Free pour"', 'the delete is in the activity log');

set local role authenticated;
set local request.jwt.claims = '{"sub": "d0000000-0000-4000-8000-000000000001", "aal": "aal2", "role": "authenticated"}';
select throws_ok(format('select public.delete_list_item(%L, %L)', 'pour_type', current_setting('app.used_pour')), 'P0002', null,
  'another company cannot delete it');

select * from finish();
rollback;
