-- 0040_tags: the company's coloured labels (Needs follow-up, PO required, ...), kept in the database instead of the
-- browser. Settings > Lists > Tags edits this list. Putting tags on orders, customers and contacts comes later
-- (job_tags, customer_tags, contact_tags in the DBML). Tags are never deleted: is_active = false retires one.

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) default private.company_id(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  -- One of the 10 palette colors, or a custom one picked in the color picker, stored as lowercase #rrggbb.
  color text not null default 'slate'
    constraint tags_color_check
    check (color in ('slate', 'red', 'orange', 'amber', 'green', 'teal', 'sky', 'blue', 'violet', 'fuchsia')
           or color ~ '^#[0-9a-f]{6}$'),
  -- Where the tag can be used: orders (job), customers, contacts. At least one.
  applies_to text[] not null default '{job}'
    check (cardinality(applies_to) between 1 and 3 and applies_to <@ array['job', 'customer', 'contact']),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index tags_company_name_uidx on public.tags (company_id, lower(name));
create index tags_company_sort_idx on public.tags (company_id, sort_order, name);

create trigger tags_updated_at before update on public.tags
  for each row execute function private.set_updated_at();
create trigger tags_log_activity after insert or update on public.tags
  for each row execute function private.log_activity();

alter table public.tags enable row level security;
revoke all on public.tags from anon, authenticated;
grant select on public.tags to authenticated;
grant insert (name, color, applies_to, is_active, sort_order) on public.tags to authenticated;
grant update (name, color, applies_to, is_active, sort_order) on public.tags to authenticated;

-- Read: every signed-in member of the company. Write: owner and admin. No delete policy: soft delete only.
create policy tags_read on public.tags for select to authenticated
  using (company_id = (select private.company_id()));
create policy tags_insert on public.tags for insert to authenticated
  with check (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')));
create policy tags_update on public.tags for update to authenticated
  using (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')))
  with check (company_id = (select private.company_id()) and (select private.has_role('{owner,admin}')));

-- ── Starting list: the tags the settings screen showed until now ──
create function private.seed_tags(p_company uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.tags (company_id, name, color, applies_to, is_active, sort_order)
  values (p_company, 'Needs follow-up', 'amber', '{job,customer,contact}', true, 10),
         (p_company, 'Change requested', 'fuchsia', '{job}', true, 20),
         (p_company, 'PO required', 'blue', '{customer,job}', true, 30),
         (p_company, 'Extra hose needed', 'teal', '{job}', true, 40),
         (p_company, 'Call before arrival', 'slate', '{job}', false, 50)
  on conflict (company_id, lower(name)) do nothing
$$;

create function private.companies_seed_tags() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.seed_tags(new.id);
  return new;
end
$$;
create trigger companies_seed_tags after insert on public.companies
  for each row execute function private.companies_seed_tags();

revoke execute on function private.seed_tags(uuid), private.companies_seed_tags()
  from public, anon, authenticated;

select private.seed_tags(id) from public.companies;
