-- 0030_customer_confirmation: the customer confirms their pour from a link in a text (Jessie #31, #41).
--   * a new automatic text, "confirmation_request": sent at 8 AM (company time) the day before the pour,
--     for a Pending order that was booked before that time. Later bookings wait for dispatch ("Send now").
--   * job_confirmation_links: one secret link per order. Only a SHA-256 hash of the token is stored; the
--     token itself lives only in the text. A link works until the pour starts, and a new one replaces it.
--   * get_confirmation / respond_to_confirmation: the only way the public page reads or changes anything.
--     service_role only, so nobody can call them with the browser key and skip the server's checks.
--   * confirmation_rate_ok: a small counter so one address cannot keep guessing links.
-- Opening a link changes nothing (message apps and scanners open links on their own); only the button does.

-- ── The new text: allowed in every place an event is named ─────────
alter table public.notification_rules drop constraint notification_rules_event_check;
alter table public.notification_rules add constraint notification_rules_event_check
  check (event in ('order_confirmation', 'confirmation_request', 'operator_details', 'pump_en_route', 'work_ticket_review', 'pre_work_authorization', 'missing_job_details'));
alter table public.customer_notification_prefs drop constraint customer_notification_prefs_event_check;
alter table public.customer_notification_prefs add constraint customer_notification_prefs_event_check
  check (event in ('order_confirmation', 'confirmation_request', 'operator_details', 'pump_en_route', 'work_ticket_review', 'pre_work_authorization', 'missing_job_details'));
alter table public.notification_deliveries drop constraint notification_deliveries_event_check;
alter table public.notification_deliveries add constraint notification_deliveries_event_check
  check (event in ('order_confirmation', 'confirmation_request', 'operator_details', 'pump_en_route', 'work_ticket_review', 'pre_work_authorization', 'missing_job_details'));
alter table public.sms_messages drop constraint sms_messages_notification_event_check;
alter table public.sms_messages add constraint sms_messages_notification_event_check
  check (notification_event is null or notification_event in ('order_confirmation', 'confirmation_request', 'operator_details', 'pump_en_route', 'work_ticket_review', 'pre_work_authorization', 'missing_job_details'));

-- On by default, like the other automatic texts.
create or replace function private.notification_rule_enabled(p_company_id uuid, p_event text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.enabled from public.notification_rules r where r.company_id = p_company_id and r.event = p_event),
    p_event in ('order_confirmation', 'confirmation_request', 'operator_details', 'pump_en_route', 'work_ticket_review'))
$$;

-- ── Links ───────────────────────────────────────────────────────
create table public.job_confirmation_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  job_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  responded_at timestamptz,
  response text check (response in ('confirmed', 'inspection')),
  response_ip text,
  response_user_agent text,
  -- The terms the customer agreed to, as they were at that moment.
  terms_url text,
  foreign key (company_id, job_id) references public.jobs (company_id, id)
);
create index job_confirmation_links_job_idx on public.job_confirmation_links (company_id, job_id, created_at desc);

alter table public.job_confirmation_links enable row level security;
revoke all on public.job_confirmation_links from anon, authenticated;
-- Office staff can see whether and when the customer answered. No one writes from the browser.
grant select (id, company_id, job_id, created_at, expires_at, revoked_at, responded_at, response)
  on public.job_confirmation_links to authenticated;
create policy job_confirmation_links_read on public.job_confirmation_links for select to authenticated
  using (company_id = (select private.company_id()) and (select private.has_role('{owner,admin,dispatcher,office}')));

-- ── Rate limit ──────────────────────────────────────────────────
create table public.confirmation_rate_hits (
  key text not null,
  at timestamptz not null default now()
);
create index confirmation_rate_hits_key_idx on public.confirmation_rate_hits (key, at);
alter table public.confirmation_rate_hits enable row level security;
revoke all on public.confirmation_rate_hits from anon, authenticated;

-- Counts one try for `p_key` and says whether it is still under `p_max` in the last `p_minutes`.
-- Keys are built on the server from the caller's address (hashed) or the token's hash, never from
-- anything the visitor can choose.
create function public.confirmation_rate_ok(p_key text, p_max integer, p_minutes integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  recent integer;
begin
  -- Old rows are cleared now and then, so the table stays small.
  if random() < 0.02 then
    delete from public.confirmation_rate_hits where at < now() - interval '1 day';
  end if;
  select count(*) into recent from public.confirmation_rate_hits
   where key = p_key and at > now() - make_interval(mins => p_minutes);
  if recent >= p_max then return false; end if;
  insert into public.confirmation_rate_hits (key) values (p_key);
  return true;
end
$$;

-- ── Making a link (the sender, when it texts) ───────────────────
-- Returns the raw token once. Any earlier open link for the order stops working.
create function public.issue_confirmation_link(p_job_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
  token text;
begin
  select * into j from public.jobs where id = p_job_id and deleted_at is null;
  if j.id is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  -- 32 random bytes, written URL-safe: about 43 characters, 256 bits.
  token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  update public.job_confirmation_links set revoked_at = now()
   where job_id = j.id and revoked_at is null and responded_at is null;
  insert into public.job_confirmation_links (company_id, job_id, token_hash, expires_at)
  values (j.company_id, j.id, encode(extensions.digest(token, 'sha256'), 'hex'), j.scheduled_start);
  return token;
end
$$;

-- ── Reading a link (the public page) ────────────────────────────
-- Only what the customer needs to check the pour. Never the dispatch note, rates, or other orders.
-- state: active | answered | expired | closed (cancelled, deleted, or no longer waiting) | invalid
create function public.get_confirmation(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.job_confirmation_links;
  j public.jobs;
  co public.companies;
  settings public.company_settings;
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

  -- A closed or replaced link only says who to call.
  if state in ('closed', 'expired') then
    return jsonb_build_object('state', state, 'company_name', co.display_name, 'company_phone', co.phone,
      'logo_path', co.logo_path);
  end if;

  select ct.first_name into first_name
    from public.job_contacts jc
    join public.contacts ct on ct.company_id = jc.company_id and ct.id = jc.contact_id
   where jc.job_id = j.id and jc.role = 'job_contact'
   limit 1;

  return jsonb_build_object(
    'state', state,
    'company_name', co.display_name,
    'company_phone', co.phone,
    'logo_path', co.logo_path,
    'terms_url', settings.terms_url,
    'volume_unit', coalesce(settings.volume_unit, 'yards'),
    'first_name', first_name,
    'job_number', j.job_number,
    'booking_status', j.booking_status,
    'timezone', j.timezone,
    'scheduled_start', j.scheduled_start,
    'arrive_by', j.arrive_by,
    'site_label', j.site_label,
    'pour_type', j.pour_type,
    'estimated_yards', j.estimated_yards,
    'min_pump_size', j.min_pump_size,
    'responded_at', l.responded_at,
    'response', l.response);
end
$$;

-- ── Answering (the button on the public page) ───────────────────
-- p_action: 'confirmed' or 'inspection'. Only an order still waiting (Pending / Inspection Pending) changes;
-- a second press just reports the first answer.
create function public.respond_to_confirmation(p_token text, p_action text, p_ip text, p_user_agent text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l public.job_confirmation_links;
  j public.jobs;
  settings public.company_settings;
  new_status public.booking_status;
begin
  if p_action not in ('confirmed', 'inspection') then
    raise exception 'invalid action' using errcode = 'P0001';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{40,64}$' then
    return jsonb_build_object('state', 'invalid');
  end if;
  select * into l from public.job_confirmation_links
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;
  if l.id is null then
    return jsonb_build_object('state', 'invalid');
  end if;
  if l.responded_at is not null then
    return jsonb_build_object('state', 'answered', 'response', l.response, 'responded_at', l.responded_at);
  end if;
  if l.revoked_at is not null then
    return jsonb_build_object('state', 'closed');
  end if;
  if l.expires_at <= now() then
    return jsonb_build_object('state', 'expired');
  end if;

  select * into j from public.jobs where id = l.job_id for update;
  -- Dispatch already confirmed it by hand: nothing to change, and the customer is told so.
  if j.deleted_at is null and j.booking_status = 'confirmed' then
    return jsonb_build_object('state', 'already_confirmed');
  end if;
  if j.deleted_at is not null or j.booking_status not in ('pending', 'inspection_pending') then
    return jsonb_build_object('state', 'closed');
  end if;
  select * into settings from public.company_settings where company_id = l.company_id;

  new_status := case when p_action = 'confirmed' then 'confirmed' else 'inspection_pending' end::public.booking_status;
  if new_status is distinct from j.booking_status then
    update public.jobs
       set booking_status = new_status,
           confirmed_at = case when new_status = 'confirmed' then now() else confirmed_at end,
           version = version + 1
     where id = j.id;
    insert into public.job_status_history (company_id, job_id, dimension, old_value, new_value, reason, changed_by)
    values (j.company_id, j.id, 'booking', j.booking_status::text, new_status::text,
            case when p_action = 'confirmed' then 'Confirmed by customer (link)'
                 else 'Customer: waiting on inspection (link)' end, null);
  end if;

  update public.job_confirmation_links
     set responded_at = now(), response = p_action, response_ip = left(p_ip, 64),
         response_user_agent = left(p_user_agent, 300), terms_url = settings.terms_url
   where id = l.id;

  return jsonb_build_object('state', 'answered', 'response', p_action, 'responded_at', now());
end
$$;

-- ── Dispatch: "Send confirmation now" ───────────────────────────
-- For an order booked after 8 AM the day before, a same-day order, or to send it again.
-- Clears an earlier attempt for the order so the text can go again, then queues it.
create function public.request_customer_confirmation(p_job_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.company_id();
  j public.jobs;
  queued boolean;
begin
  if cid is null or not private.has_role('{owner,admin,dispatcher,office}') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = p_job_id and company_id = cid and deleted_at is null;
  if j.id is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if j.booking_status not in ('pending', 'inspection_pending') or j.scheduled_start <= now() then
    raise exception 'order is not waiting for confirmation' using errcode = 'P0001';
  end if;

  delete from public.notification_deliveries
   where job_id = j.id and event = 'confirmation_request' and status in ('sent', 'failed', 'skipped');
  perform private.enqueue_customer_notification(j.id, 'confirmation_request');
  select exists (select 1 from public.notification_deliveries
                  where job_id = j.id and event = 'confirmation_request' and status = 'pending') into queued;
  return jsonb_build_object('queued', queued);
end
$$;

-- ── 8 AM the day before ─────────────────────────────────────────
-- Every 10 minutes: Pending orders whose pour is tomorrow (in the order's time zone), once it is 8 AM there,
-- and only orders booked before that 8 AM (Jessie: later bookings are confirmed with dispatch first).
create function private.queue_confirmation_requests() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    select j.id
      from public.jobs j
     where j.booking_status = 'pending'
       and j.deleted_at is null
       and j.scheduled_start > now()
       and now() >= ((j.service_date - 1) + time '08:00') at time zone j.timezone
       and j.created_at < ((j.service_date - 1) + time '08:00') at time zone j.timezone
       and not exists (select 1 from public.notification_deliveries d
                        where d.job_id = j.id and d.event = 'confirmation_request')
  loop
    begin
      perform private.enqueue_customer_notification(r.id, 'confirmation_request');
    exception when others then
      null;
    end;
  end loop;
end
$$;

revoke execute on function private.queue_confirmation_requests() from public, anon, authenticated;
revoke execute on function public.issue_confirmation_link(uuid), public.get_confirmation(text),
  public.respond_to_confirmation(text, text, text, text), public.confirmation_rate_ok(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.issue_confirmation_link(uuid), public.get_confirmation(text),
  public.respond_to_confirmation(text, text, text, text), public.confirmation_rate_ok(text, integer, integer)
  to service_role;
revoke execute on function public.request_customer_confirmation(uuid) from public, anon;
grant execute on function public.request_customer_confirmation(uuid) to authenticated;

select cron.schedule('customer-confirmation-requests', '*/10 * * * *', 'select private.queue_confirmation_requests()');
