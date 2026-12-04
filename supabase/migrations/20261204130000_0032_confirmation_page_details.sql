-- 0032_confirmation_page_details: the customer's confirmation page also shows the job name, the concrete
-- supplier and the site's map point (from the order, else its saved job site), like Jessie's reference page.
-- Same rules as before: service_role only, and never the dispatch note, rates or other orders.
create or replace function public.get_confirmation(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.job_confirmation_links;
  j public.jobs;
  co public.companies;
  settings public.company_settings;
  js public.job_sites;
  first_name text;
  state text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{40,64}$' then
    return jsonb_build_object('state', 'invalid');
  end if;
  select * into l from public.job_confirmation_links
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if l.id is null then
    return jsonb_build_object('state', 'invalid');
  end if;
  select * into j from public.jobs where id = l.job_id;
  select * into co from public.companies where id = l.company_id;
  select * into settings from public.company_settings where company_id = l.company_id;

  state := case
    when l.responded_at is not null then 'answered'
    when l.revoked_at is not null or j.deleted_at is not null
      or j.booking_status not in ('pending', 'inspection_pending', 'confirmed') then 'closed'
    when l.expires_at <= now() then 'expired'
    else 'active' end;

  if state in ('closed', 'expired') then
    return jsonb_build_object('state', state, 'company_name', co.display_name, 'company_phone', co.phone,
      'logo_path', co.logo_path);
  end if;

  select ct.first_name into first_name
    from public.job_contacts jc
    join public.contacts ct on ct.company_id = jc.company_id and ct.id = jc.contact_id
   where jc.job_id = j.id and jc.role = 'job_contact'
   limit 1;
  select * into js from public.job_sites where company_id = j.company_id and id = j.job_site_id;

  return jsonb_build_object(
    'state', state,
    'company_name', co.display_name,
    'company_phone', co.phone,
    'logo_path', co.logo_path,
    'terms_url', settings.terms_url,
    'volume_unit', coalesce(settings.volume_unit, 'yards'),
    'first_name', first_name,
    'job_number', j.job_number,
    'job_name', j.job_name,
    'supplier_name', j.supplier_name,
    'booking_status', j.booking_status,
    'timezone', j.timezone,
    'scheduled_start', j.scheduled_start,
    'arrive_by', j.arrive_by,
    'site_label', j.site_label,
    'site_latitude', coalesce(j.site_latitude, js.latitude),
    'site_longitude', coalesce(j.site_longitude, js.longitude),
    'pour_type', j.pour_type,
    'estimated_yards', j.estimated_yards,
    'min_pump_size', j.min_pump_size,
    'responded_at', l.responded_at,
    'response', l.response);
end
$$;

revoke execute on function public.get_confirmation(text) from public, anon, authenticated;
grant execute on function public.get_confirmation(text) to service_role;
