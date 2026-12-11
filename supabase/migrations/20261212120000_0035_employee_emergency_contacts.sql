-- 0035_employee_emergency_contacts: who to call if something happens to an operator on a job.
-- Personal data, so it is read only by the office staff who handle emergencies and by the
-- employee themselves. Rows are hard deleted: a removed contact is someone's private number,
-- not an audit record.

create table public.employee_emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) default private.company_id(),
  employee_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  relationship text check (relationship is null or char_length(relationship) <= 40),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (company_id, employee_id) references public.employees (company_id, id) on delete cascade
);
create index employee_emergency_contacts_employee_idx
  on public.employee_emergency_contacts (company_id, employee_id, sort_order);

create trigger employee_emergency_contacts_updated_at before update on public.employee_emergency_contacts
  for each row execute function private.set_updated_at();

alter table public.employee_emergency_contacts enable row level security;

revoke all on public.employee_emergency_contacts from anon;
revoke all on public.employee_emergency_contacts from authenticated;
grant select, delete on public.employee_emergency_contacts to authenticated;
grant insert (employee_id, name, relationship, phone, sort_order) on public.employee_emergency_contacts to authenticated;
grant update (name, relationship, phone, sort_order) on public.employee_emergency_contacts to authenticated;

-- Read: owner, admin and dispatcher (they make the call), or the employee whose contacts these are.
create policy employee_emergency_contacts_read on public.employee_emergency_contacts for select to authenticated
  using (company_id = (select private.company_id())
    and ((select private.has_role('{owner,admin,dispatcher}'))
      or exists (select 1 from public.employees e
                  where e.id = employee_id and e.user_id = (select auth.uid()))));

-- Write: the same people who edit crew records.
create policy employee_emergency_contacts_insert on public.employee_emergency_contacts for insert to authenticated
  with check (company_id = (select private.company_id())
    and (select private.has_role('{owner,admin,dispatcher}')));
create policy employee_emergency_contacts_update on public.employee_emergency_contacts for update to authenticated
  using (company_id = (select private.company_id())
    and (select private.has_role('{owner,admin,dispatcher}')))
  with check (company_id = (select private.company_id())
    and (select private.has_role('{owner,admin,dispatcher}')));
create policy employee_emergency_contacts_delete on public.employee_emergency_contacts for delete to authenticated
  using (company_id = (select private.company_id())
    and (select private.has_role('{owner,admin,dispatcher}')));
