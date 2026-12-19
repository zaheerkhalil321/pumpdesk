-- 0056_live_updates: open dashboards hear about order changes as they happen (backend-architecture.md, section 9).
-- Any write to an order, its crew, its steps, its ticket or its customer texts sends one small signal to
-- the company's private channel. The signal carries no business data: the dashboard re-reads the page under RLS.

create function private.announce_change()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_company uuid;
  v_sent text := coalesce(pg_catalog.current_setting('pumpdesk.live_sent', true), '');
begin
  if tg_op = 'DELETE' then
    v_company := old.company_id;
  else
    v_company := new.company_id;
  end if;
  -- One signal per company per transaction: turning in a ticket writes several rows but is one change.
  -- Realtime delivers it only after the commit, so it always covers the whole change.
  if pg_catalog.strpos(v_sent, v_company::text) = 0 then
    perform pg_catalog.set_config('pumpdesk.live_sent', v_sent || v_company::text || ',', true);
    -- realtime.send never raises, so a realtime problem can't block an operator or a dispatcher.
    perform realtime.send(
      pg_catalog.jsonb_build_object('table', tg_table_name),
      'changed',
      'company:' || v_company::text || ':live',
      true
    );
  end if;
  return null;
end
$function$;

revoke all on function private.announce_change() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'jobs', 'job_employee_assignments', 'job_equipment_assignments', 'job_step_events',
    'work_tickets', 'work_ticket_extras', 'job_confirmation_links', 'notification_deliveries'
  ] loop
    execute pg_catalog.format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.announce_change()',
      t || '_announce', t);
  end loop;
end
$$;

-- Office staff may listen to their own company's channel only. Operators use the phone app's functions and
-- get nothing here. There is no insert policy, so nobody can send a signal from a browser.
create policy "office listens to own company" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'company:' || (select private.company_id())::text || ':live'
    and not (select private.has_role('{operator}'::public.membership_role[]))
  );
