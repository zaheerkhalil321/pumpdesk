-- 0059_growth_limits: room to grow, and limits where money is spent.
--  1. A work ticket takes as many yards as an order may have (10,000; it stopped at 1,000).
--  2. A company has one main branch at most, kept by the database.
--  3. The live signal can never stop a save, whatever Realtime does.
--  4. google_lookup_ok: how many address and drive time lookups one person may make.
--  5. list_orders: the Orders list a page at a time, searched in the database, so old orders are found too.

-- 1. Yards
alter table public.work_tickets drop constraint work_tickets_yards_pumped_check;
alter table public.work_tickets add constraint work_tickets_yards_pumped_check
  check (yards_pumped is null or (yards_pumped >= 0 and yards_pumped <= 10000));

CREATE OR REPLACE FUNCTION public.save_work_ticket(p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  op public.employees := private.require_operator();
  j public.jobs;
  jid uuid;
  t public.work_tickets;
  bad text[] := '{}';
  v_arrived timestamptz; v_started timestamptz; v_finished timestamptz; v_departed timestamptz; v_signed timestamptz;
  v_yards numeric; v_h3 numeric; v_h4 numeric;
  v_comments text; v_signer text; v_sigpath text;
  v_payment_method_text text;
  v_payment_method public.ticket_payment_method := 'none';
  v_payment_amount numeric;
  v_check_number text;
  v_check_photo_path text;
  v_extras text[];
  v_code text;
begin
  if jsonb_typeof(p_draft) is distinct from 'object' then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'draft must be an object';
  end if;
  begin
    jid := (p_draft ->> 'jobId')::uuid;
  exception when data_exception then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'jobId is not valid';
  end;
  j := private.lock_operator_job(op, jid);

  select * into t from public.work_tickets where job_id = j.id;
  if t.status = 'submitted' then
    raise exception 'ticket_locked' using errcode = 'P0001';
  end if;

  begin
    v_arrived := nullif(p_draft ->> 'arrivedOnSiteAt', '')::timestamptz;
    v_started := nullif(p_draft ->> 'startedPourAt', '')::timestamptz;
    v_finished := nullif(p_draft ->> 'finishedPourAt', '')::timestamptz;
    v_departed := nullif(p_draft ->> 'departedSiteAt', '')::timestamptz;
    v_signed := nullif(p_draft ->> 'signedAt', '')::timestamptz;
  exception when data_exception then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'a time is not valid';
  end;
  begin
    v_yards := nullif(p_draft ->> 'yardsPumped', '')::numeric;
    v_h3 := nullif(p_draft ->> 'hose3inFt', '')::numeric;
    v_h4 := nullif(p_draft ->> 'hose4inFt', '')::numeric;
    v_payment_amount := nullif(p_draft ->> 'paymentAmount', '')::numeric;
  exception when data_exception then
    raise exception 'invalid_ticket' using errcode = 'P0001', detail = 'a number is not valid';
  end;

  if v_yards is not null and (v_yards < 0 or v_yards > 10000) then bad := array_append(bad, 'yardsPumped'); end if;
  if v_h3 is not null and (v_h3 < 0 or v_h3 > 2000) then bad := array_append(bad, 'hose3inFt'); end if;
  if v_h4 is not null and (v_h4 < 0 or v_h4 > 2000) then bad := array_append(bad, 'hose4inFt'); end if;
  if v_payment_amount is not null and (v_payment_amount < 0 or v_payment_amount > 100000) then
    bad := array_append(bad, 'paymentAmount');
  end if;

  v_payment_method_text := coalesce(nullif(btrim(p_draft ->> 'paymentMethod'), ''), 'none');
  if v_payment_method_text in ('none', 'cash', 'check') then
    v_payment_method := v_payment_method_text::public.ticket_payment_method;
  else
    bad := array_append(bad, 'paymentMethod');
  end if;

  if v_payment_method = 'none' then
    v_payment_amount := null;
    v_check_number := null;
    v_check_photo_path := null;
  elsif v_payment_method = 'cash' then
    v_check_number := null;
    v_check_photo_path := null;
  else
    v_check_number := nullif(btrim(p_draft ->> 'checkNumber'), '');
    if v_check_number is not null and char_length(v_check_number) > 40 then
      bad := array_append(bad, 'checkNumber');
    end if;
    v_check_photo_path := nullif(p_draft ->> 'checkPhotoPath', '');
    if v_check_photo_path is not null and v_check_photo_path <> j.company_id::text || '/' || j.id::text || '.jpg' then
      bad := array_append(bad, 'checkPhotoPath');
    end if;
  end if;

  v_comments := coalesce(p_draft ->> 'comments', '');
  if char_length(v_comments) > 5000 then bad := array_append(bad, 'comments'); end if;
  v_signer := nullif(btrim(p_draft ->> 'signerName'), '');
  if v_signer is not null and char_length(v_signer) > 120 then bad := array_append(bad, 'signerName'); end if;
  v_sigpath := nullif(p_draft ->> 'signaturePath', '');
  if v_sigpath is not null and v_sigpath <> j.company_id::text || '/' || j.id::text || '.png' then
    bad := array_append(bad, 'signaturePath');
  end if;

  if jsonb_typeof(coalesce(p_draft -> 'extras', '[]'::jsonb)) <> 'array' then
    bad := array_append(bad, 'extras');
    v_extras := '{}';
  else
    select coalesce(array_agg(distinct x), '{}') into v_extras
      from jsonb_array_elements_text(coalesce(p_draft -> 'extras', '[]'::jsonb)) x;
    foreach v_code in array v_extras loop
      if not exists (select 1 from public.ticket_extras e where e.company_id = j.company_id and e.code = v_code) then
        bad := array_append(bad, ('extras:' || v_code));
      end if;
    end loop;
  end if;

  if array_length(bad, 1) > 0 then
    raise exception 'invalid_ticket' using errcode = 'P0001',
      detail = 'invalid: ' || array_to_string(bad, ', '), hint = array_to_string(bad, ',');
  end if;

  insert into public.work_tickets as w (company_id, job_id, employee_id, arrived_on_site_at, started_pour_at,
    finished_pour_at, departed_site_at, yards_pumped, hose_3in_ft, hose_4in_ft, comments,
    payment_method, payment_amount, check_number, check_photo_path,
    signer_name, signature_path, signed_at)
  values (j.company_id, j.id, op.id, v_arrived, v_started, v_finished, v_departed, v_yards, v_h3, v_h4,
    v_comments, v_payment_method, v_payment_amount, v_check_number, v_check_photo_path,
    v_signer, v_sigpath, v_signed)
  on conflict (job_id) do update
    set arrived_on_site_at = excluded.arrived_on_site_at,
        started_pour_at = excluded.started_pour_at,
        finished_pour_at = excluded.finished_pour_at,
        departed_site_at = excluded.departed_site_at,
        yards_pumped = excluded.yards_pumped,
        hose_3in_ft = excluded.hose_3in_ft,
        hose_4in_ft = excluded.hose_4in_ft,
        comments = excluded.comments,
        payment_method = excluded.payment_method,
        payment_amount = excluded.payment_amount,
        check_number = excluded.check_number,
        check_photo_path = excluded.check_photo_path,
        signer_name = excluded.signer_name,
        signature_path = excluded.signature_path,
        signed_at = excluded.signed_at
    where w.status = 'draft'
  returning * into t;

  delete from public.work_ticket_extras where ticket_id = t.id;
  insert into public.work_ticket_extras (company_id, ticket_id, extra_code)
  select t.company_id, t.id, x from unnest(v_extras) x;

  select * into t from public.work_tickets where id = t.id;
  return private.ticket_json(t);
end
$function$;

-- 2. One main branch. Making a branch the main one takes the mark off the one that had it, in the same save.
create function private.keep_one_main_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.branches set is_hq = false
   where company_id = new.company_id and id <> new.id and is_hq;
  return new;
end
$$;
revoke execute on function private.keep_one_main_branch() from public, anon, authenticated;
create trigger branches_one_main before insert or update of is_hq on public.branches
  for each row when (new.is_hq) execute function private.keep_one_main_branch();
create unique index branches_one_main_idx on public.branches (company_id) where is_hq;

-- 3. announce_change: as in 0056
CREATE OR REPLACE FUNCTION private.announce_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- realtime.send catches its own errors today. Caught here too, so no version of it can ever block an
    -- operator or a dispatcher.
    begin
      perform realtime.send(
        pg_catalog.jsonb_build_object('table', tg_table_name),
        'changed',
        'company:' || v_company::text || ':live',
        true
      );
    exception when others then
      null;
    end;
  end if;
  return null;
end
$function$;

-- 4. Google charges per lookup. Counted per person in the table the confirmation page uses, for ten minutes.
create function public.google_lookup_ok() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if private.company_id() is null or private.has_role('{operator}') then
    return false;
  end if;
  return public.confirmation_rate_ok('google:' || auth.uid()::text, 300, 10);
end
$$;
revoke execute on function public.google_lookup_ok() from public, anon;
grant execute on function public.google_lookup_ok() to authenticated;

-- 5. The Orders list. Runs as the caller, so row level security decides what is seen.
--    p_tab: all, needs_assignment, or a status. p_search: order number, customer, site, pump or operator.
create function public.list_orders(
  p_tab text default 'all', p_search text default '', p_oldest_first boolean default false,
  p_limit integer default 20, p_offset integer default 0) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with orders as (
    select j.id, j.scheduled_start, j.job_number,
           -- The five statuses people see (toOrderStatus in src/features/orders/statuses.ts).
           case when j.booking_status in ('confirmed', 'turned_in', 'reviewed', 'cancelled')
                then j.booking_status::text else 'pending' end as status,
           j.booking_status <> 'cancelled' and a.equipment_id is null as needs_assignment,
           concat_ws(E'\n', j.job_number, c.business_name, j.site_label,
             coalesce(e.equipment_number || ' · ' ||
               case when e.boom_length_m > 0 then trim_scale(e.boom_length_m)::text || 'M' else 'Line' end, 'Unassigned'),
             coalesce(btrim(concat_ws(' ', o.first_name, o.last_name)), 'Operator needed')) as words
      from public.jobs j
      left join public.customers c on c.company_id = j.company_id and c.id = j.customer_id
      left join lateral (select x.equipment_id from public.job_equipment_assignments x
                          where x.job_id = j.id and x.released_at is null limit 1) a on true
      left join public.equipment e on e.company_id = j.company_id and e.id = a.equipment_id
      left join lateral (select x.employee_id from public.job_employee_assignments x
                          where x.job_id = j.id and x.released_at is null
                            and x.assignment_type = 'primary_operator' limit 1) w on true
      left join public.employees o on o.company_id = j.company_id and o.id = w.employee_id
     where j.deleted_at is null
  ), found as (
    select id, scheduled_start, job_number from orders
     where (p_tab = 'all' or (p_tab = 'needs_assignment' and needs_assignment) or status = p_tab)
       and (btrim(coalesce(p_search, '')) = '' or strpos(lower(words), lower(btrim(p_search))) > 0)
  ), page as (
    select row_number() over (order by case when p_oldest_first then scheduled_start end asc,
                                       case when not p_oldest_first then scheduled_start end desc, job_number) as place, id
      from found
     order by place
     limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'ids', coalesce((select jsonb_agg(id order by place) from page), '[]'::jsonb),
    'found', (select count(*) from found),
    'counts', (select jsonb_build_object(
      'all', count(*),
      'pending', count(*) filter (where status = 'pending'),
      'confirmed', count(*) filter (where status = 'confirmed'),
      'turned_in', count(*) filter (where status = 'turned_in'),
      'reviewed', count(*) filter (where status = 'reviewed'),
      'cancelled', count(*) filter (where status = 'cancelled'),
      'needs_assignment', count(*) filter (where needs_assignment)) from orders))
$$;
revoke execute on function public.list_orders(text, text, boolean, integer, integer) from public, anon;
grant execute on function public.list_orders(text, text, boolean, integer, integer) to authenticated;
