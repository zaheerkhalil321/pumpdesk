-- 0037_inventory_items: the equipment and supplies a company lists on orders (hose, pipe, saucers).
-- Settings > Lists > Inventory edits this list; the order form picks from it. An order keeps the item's name
-- and unit inside jobs.extra_items, so renaming or deactivating an item never rewrites past orders.
-- Items are never deleted: is_active = false hides them from the order form.

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) default private.company_id(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  quantity_kind text not null check (quantity_kind in ('length', 'count')),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index inventory_items_company_name_uidx on public.inventory_items (company_id, lower(name));
create index inventory_items_company_sort_idx on public.inventory_items (company_id, sort_order, name);

create trigger inventory_items_updated_at before update on public.inventory_items
  for each row execute function private.set_updated_at();
create trigger inventory_items_log_activity after insert or update on public.inventory_items
  for each row execute function private.log_activity();

alter table public.inventory_items enable row level security;
revoke all on public.inventory_items from anon, authenticated;
grant select on public.inventory_items to authenticated;
grant insert (name, quantity_kind, is_active, sort_order) on public.inventory_items to authenticated;
grant update (name, quantity_kind, is_active, sort_order) on public.inventory_items to authenticated;

-- Read: every signed-in member of the company. Write: owner and admin. No delete policy: soft delete only.
create policy inventory_items_read on public.inventory_items for select to authenticated
  using (company_id = (select private.company_id()));
create policy inventory_items_insert on public.inventory_items for insert to authenticated
  with check (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')));
create policy inventory_items_update on public.inventory_items for update to authenticated
  using (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')))
  with check (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')));

-- ── Starting list ───────────────────────────────────────────────
create function private.seed_inventory_items(p_company uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.inventory_items (company_id, name, quantity_kind, sort_order)
  values (p_company, '5" Hose', 'length', 10),
         (p_company, '4.5" Hose', 'length', 20),
         (p_company, '4" Hose', 'length', 30),
         (p_company, '3.5" Hose', 'length', 40),
         (p_company, '3" Hose', 'length', 50),
         (p_company, '2.5" Hose', 'length', 60),
         (p_company, 'Hose Saucers', 'count', 70),
         (p_company, '2" Hose', 'length', 80),
         (p_company, '2" Pipe', 'length', 90),
         (p_company, '3" Pipe', 'length', 100),
         (p_company, '4" Pipe', 'length', 110),
         (p_company, '5" Pipe', 'length', 120)
  on conflict (company_id, lower(name)) do nothing
$$;

create function private.companies_seed_inventory_items() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.seed_inventory_items(new.id);
  return new;
end
$$;
create trigger companies_seed_inventory_items after insert on public.companies
  for each row execute function private.companies_seed_inventory_items();

revoke execute on function private.seed_inventory_items(uuid), private.companies_seed_inventory_items()
  from public, anon, authenticated;

select private.seed_inventory_items(id) from public.companies;
