-- Multi-branch timezone support: each branch keeps its own IANA timezone,
-- and operator_me returns the operator's branch timezone (falling back to company HQ timezone).

alter table public.branches
  add column if not exists timezone text;

-- Backfill existing branches from their company's timezone when unset.
update public.branches b
   set timezone = c.timezone
  from public.companies c
 where b.company_id = c.id
   and b.timezone is null;

-- Return the operator's branch timezone (from their home yard's branch, else company HQ timezone)
-- so the mobile app calculates "Today" and "Upcoming" in the branch's local timezone.
create or replace function private.operator_json(p_op public.employees) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'employeeId', p_op.id,
    'firstName', p_op.first_name,
    'lastName', p_op.last_name,
    'phone', p_op.phone,
    'timezone', coalesce(b.timezone, c.timezone),
    'company', jsonb_build_object(
      'id', c.id,
      'name', c.display_name,
      'town', nullif(concat_ws(', ', nullif(btrim(c.city), ''), nullif(btrim(c.state), '')), ''),
      'dispatchPhone', coalesce(c.phone, ''),
      'termsUrl', s.terms_url))
  from public.companies c
  left join public.company_settings s on s.company_id = c.id
  left join public.yards y on y.id = p_op.home_yard_id and y.company_id = c.id
  left join public.branches b on b.id = y.branch_id and b.company_id = c.id
  where c.id = p_op.company_id
$$;
