-- 0033_inspection_alert: when a customer taps "Waiting on inspection" on their confirmation link,
-- dispatch gets a text, so nobody has to keep checking PumpDesk.
--   * company_settings.dispatch_alert_phone: the phone that gets the text (Settings → Notifications →
--     Office alerts). No phone, no text. inspection_alert_enabled turns it off without losing the number.
--   * job_confirmation_links.dispatch_alerted_at: set when the alert is claimed, so one answer sends
--     one text, however often the page is pressed or the server retries.
--   * claim_inspection_alert: the server's only way to get what the text needs. service_role only.
--   * sms_messages: a new recipient kind, 'office', so the alert is in the text log like every other text.

alter table public.company_settings
  add column dispatch_alert_phone text check (dispatch_alert_phone is null or dispatch_alert_phone ~ '^\+[1-9][0-9]{6,14}$'),
  add column inspection_alert_enabled boolean not null default true;
grant update (dispatch_alert_phone, inspection_alert_enabled) on public.company_settings to authenticated;

alter table public.job_confirmation_links add column dispatch_alerted_at timestamptz;

alter table public.sms_messages drop constraint sms_messages_recipient_kind_check;
alter table public.sms_messages add constraint sms_messages_recipient_kind_check
  check (recipient_kind in ('contact', 'operator', 'customer', 'office'));

-- What the dispatch text needs, once per answer. Null when there is nothing to send: not an inspection
-- answer, already alerted, answered more than 15 minutes ago, the alert is off, or there is no phone.
create function public.claim_inspection_alert(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l public.job_confirmation_links;
  j public.jobs;
  settings public.company_settings;
  customer_name text;
  contact_name text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{40,64}$' then
    return null;
  end if;
  select * into l from public.job_confirmation_links
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;
  if l.id is null or l.response is distinct from 'inspection' or l.dispatch_alerted_at is not null
     or l.responded_at < now() - interval '15 minutes' then
    return null;
  end if;

  select * into settings from public.company_settings where company_id = l.company_id;
  if settings.dispatch_alert_phone is null or not settings.inspection_alert_enabled then
    return null;
  end if;

  update public.job_confirmation_links set dispatch_alerted_at = now() where id = l.id;

  select * into j from public.jobs where id = l.job_id;
  select c.business_name into customer_name from public.customers c where c.id = j.customer_id;
  select nullif(btrim(concat_ws(' ', ct.first_name, ct.last_name)), '') into contact_name
    from public.job_contacts jc join public.contacts ct on ct.id = jc.contact_id
   where jc.job_id = j.id
   order by jc.created_at
   limit 1;

  return jsonb_build_object(
    'company_id', j.company_id,
    'job_id', j.id,
    'to_phone', settings.dispatch_alert_phone,
    'job_number', j.job_number,
    'customer_name', coalesce(customer_name, 'The customer'),
    'contact_name', contact_name,
    'site_label', j.site_label,
    'scheduled_start', j.scheduled_start,
    'timezone', j.timezone
  );
end $$;
revoke execute on function public.claim_inspection_alert(text) from public, anon, authenticated;
grant execute on function public.claim_inspection_alert(text) to service_role;
