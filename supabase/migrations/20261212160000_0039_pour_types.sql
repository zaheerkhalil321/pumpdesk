-- 0039_pour_types: the company's pour types (Foundation, Footings, ...), kept in the database instead of the browser.
-- Settings > Lists > Pour types edits this list; the order forms offer the active ones and show inactive ones
-- greyed out at the end. An order keeps the pour type's name in jobs.pour_type, so renaming or deactivating one
-- never rewrites past orders. Pour types are never deleted: is_active = false takes them off new orders.

create table public.pour_types (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) default private.company_id(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  is_active boolean not null default true,
  is_favorite boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index pour_types_company_name_uidx on public.pour_types (company_id, lower(name));
create index pour_types_company_sort_idx on public.pour_types (company_id, sort_order, name);

create trigger pour_types_updated_at before update on public.pour_types
  for each row execute function private.set_updated_at();
create trigger pour_types_log_activity after insert or update on public.pour_types
  for each row execute function private.log_activity();

alter table public.pour_types enable row level security;
revoke all on public.pour_types from anon, authenticated;
grant select on public.pour_types to authenticated;
grant insert (name, is_active, is_favorite, sort_order) on public.pour_types to authenticated;
grant update (name, is_active, is_favorite, sort_order) on public.pour_types to authenticated;

-- Read: every signed-in member of the company. Write: owner and admin. No delete policy: soft delete only.
create policy pour_types_read on public.pour_types for select to authenticated
  using (company_id = (select private.company_id()));
create policy pour_types_insert on public.pour_types for insert to authenticated
  with check (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')));
create policy pour_types_update on public.pour_types for update to authenticated
  using (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')))
  with check (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')));

-- ── Starting list: the pour types the order forms offered until now ──
create function private.seed_pour_types(p_company uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.pour_types (company_id, name, is_favorite, sort_order)
  values (p_company, 'Foundation', false, 10),
         (p_company, 'Footings', true, 20),
         (p_company, 'House slab', true, 30),
         (p_company, 'Slab on grade', false, 40),
         (p_company, 'Cast-in-place wall', true, 50),
         (p_company, 'ICF wall', true, 60),
         (p_company, 'Commercial deck', false, 70),
         (p_company, 'Columns', false, 80),
         (p_company, 'Driveway', false, 90)
  on conflict (company_id, lower(name)) do nothing
$$;

create function private.companies_seed_pour_types() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.seed_pour_types(new.id);
  return new;
end
$$;
create trigger companies_seed_pour_types after insert on public.companies
  for each row execute function private.companies_seed_pour_types();

revoke execute on function private.seed_pour_types(uuid), private.companies_seed_pour_types()
  from public, anon, authenticated;

select private.seed_pour_types(id) from public.companies;
