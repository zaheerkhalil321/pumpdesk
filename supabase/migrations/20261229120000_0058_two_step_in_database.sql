-- 0058_two_step_in_database: the database itself asks for the second sign-in step.
-- Until now only the dashboard did, so a stolen password could read a company's data by calling the API directly.
--
-- Office users: their company is found only in a session that passed the second step (the 6-digit code, or a
-- passkey). Every policy and function asks private.company_id() or private.has_role(), so without it they get nothing.
-- Operators: no change. They sign in on the phone with a texted code and reach only the app's own functions.
--
-- The same rule as hasFullSession() in src/lib/auth/guard.ts: change both together.

create function private.passed_two_step() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or exists (
        select 1
          from jsonb_array_elements(
                 case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) as m(entry)
         where case jsonb_typeof(m.entry) when 'string' then m.entry #>> '{}' else m.entry ->> 'method' end
               in ('passkey', 'webauthn', 'mfa/webauthn'))
$$;
revoke execute on function private.passed_two_step() from public, anon;
grant execute on function private.passed_two_step() to authenticated;

-- As in 0001, plus the second step for every role but operator.
create or replace function private.company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.company_id
  from public.company_memberships m
  where m.user_id = auth.uid()
    and m.status = 'active'
    and (m.role = 'operator' or private.passed_two_step())
  order by (m.company_id = nullif(auth.jwt() -> 'app_metadata' ->> 'active_company_id', '')::uuid) desc nulls last,
           m.joined_at
  limit 1
$$;

-- The sign-in form checks, between the password and the code, that the account is active in a company.
-- It may see that one row of its own and nothing else. (Operators stay closed out, see 0057.)
drop policy company_memberships_read on public.company_memberships;
create policy company_memberships_read on public.company_memberships for select to authenticated
  using (company_id = (select private.company_id()) or (user_id = (select auth.uid()) and status = 'active'));

-- A user's own row (name, phone) was open by user id alone.
create policy app_users_two_step on public.app_users as restrictive for all to authenticated
  using ((select private.passed_two_step()));
