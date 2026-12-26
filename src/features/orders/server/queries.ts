import 'server-only';

import { format, parseISO } from 'date-fns';

import { readAll, readByIds } from '@/server/read-all';
import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import { formatAddress } from '@/features/crm/mappers';
import { getPumpDisplayName } from '@/features/fleet/format';
import { todayIn } from '@/features/fleet/mappers';
import { listOperators, listPumps } from '@/features/fleet/server/queries';
import { listSuppliers } from '@/features/suppliers/server/queries';
import type { OrderFormSupplier } from '@/features/suppliers/types';
import { listInventoryItems } from '@/features/inventory/server/queries';
import type { OrderFormInventoryItem } from '@/features/inventory/types';
import { listPourTypes } from '@/features/pour-types/server/queries';
import { getTicketForJob } from '@/features/tickets/server/queries';
import { TICKET_STATE_LABEL } from '@/features/tickets/utils';
import { groupBy } from '@/lib/group-by';
import { formatE164 } from '@/lib/phone';
import {
  JOB_COLUMNS,
  shiftIsoDate,
  toBooking,
  toFullOrder,
  toOrderItem,
  type HydratedJob,
  type JobRow,
} from '@/features/orders/mappers';
import { comingFirst, JOB_SEARCH_LIMIT, toJobMatch, type JobSearchResult } from '@/features/orders/job-search';
import { orderListArgs, parseOrderList, type OrderListFilters, type OrderListPage } from '@/features/orders/order-list';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { dayPartsOf, onBranchBoard } from '@/features/orders/board-day';
import type {
  DayBlock,
  DayCounts,
  OperatorJob,
  FullOrderData,
  NavCounts,
  OrderFormCustomer,
  OrderFormOperator,
  OrderFormOptions,
  OrderFormPump,
  OrderFormBranch,
} from '@/features/orders/types';

// All reads go through the user-scoped client, so RLS applies.

/**
 * Active customers for the order pickers, plus any of `keepIds` that were made inactive since, so an order
 * already booked for them can still be edited and saved.
 */
async function loadCustomers(keepIds: readonly string[] = []): Promise<OrderFormCustomer[]> {
  const supabase = await createClient();
  const ids = [...new Set(keepIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const pickable = ['and(is_active.eq.true,status.eq.active)', ...(ids.length ? [`id.in.(${ids.join(',')})`] : [])].join(',');
  const [customers, links, contacts, sites] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from('customers')
        .select('id, business_name, is_active, status')
        .is('deleted_at', null)
        .or(pickable)
        .order('business_name')
        .order('id')
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from('customer_contact_links')
        .select('customer_id, contact_id, is_primary')
        .order('is_primary', { ascending: false })
        .order('id')
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from('contacts')
        .select('id, first_name, last_name, job_title, phone')
        .eq('is_active', true)
        .order('id')
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from('job_sites')
        .select('id, customer_id, name, address_line_1, city, state, postal_code')
        .eq('is_active', true)
        .order('name')
        .order('id')
        .range(from, to),
    ),
  ]);

  const contactsById = new Map(contacts.map((c) => [c.id, c]));
  const linksByCustomer = groupBy(links, (link) => link.customer_id);
  const sitesByCustomer = groupBy(sites, (site) => site.customer_id);

  return customers.map((customer) => {
    const customerLinks = linksByCustomer.get(customer.id) ?? [];

    return {
      id: customer.id,
      name: customer.business_name,
      ...(customer.is_active && customer.status === 'active' ? {} : { inactive: true }),
      contacts: customerLinks.flatMap((link) => {
        const contact = contactsById.get(link.contact_id);
        if (!contact) return [];
        return [
          {
            id: contact.id,
            name: [contact.first_name, contact.last_name].filter(Boolean).join(' '),
            role: contact.job_title ?? '',
            phone: formatE164(contact.phone),
          },
        ];
      }),
      sites: (sitesByCustomer.get(customer.id) ?? []).map((s) => {
        const address = formatAddress({
          line1: s.address_line_1,
          city: s.city,
          state: s.state,
          postalCode: s.postal_code,
        });
        return { id: s.id, label: s.name ? `${s.name} · ${address}` : address, address };
      }),
    };
  });
}

const activeOperators = (operators: Awaited<ReturnType<typeof listOperators>>): OrderFormOperator[] =>
  operators.filter((o) => o.status === 'Active').map((o) => ({ id: o.id, name: o.name, phone: o.phone }));

/** The operators a job can be given to. */
export async function listJobOperators(): Promise<OrderFormOperator[]> {
  return activeOperators(await listOperators());
}

/** Everything the order forms need to offer real customers, contacts, sites, pumps and operators. */
export async function getOrderFormOptions(keepCustomerIds: readonly string[] = []): Promise<OrderFormOptions> {
  await requireSession();
  const supabase = await createClient();
  const [customers, allPumps, allOperators, allSuppliers, allInventory, pourTypes, branchRows] = await Promise.all([
    loadCustomers(keepCustomerIds),
    listPumps(),
    listOperators(),
    listSuppliers(),
    listInventoryItems(),
    listPourTypes(),
    supabase
      .from('branches')
      .select('id, name')
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('is_hq', { ascending: false })
      .order('name'),
  ]);
  if (branchRows.error) throw branchRows.error;
  const branches: OrderFormBranch[] = branchRows.data ?? [];

  const pumps: OrderFormPump[] = allPumps
    .filter((p) => p.status === 'available')
    .map((p) => {
      const code = getPumpDisplayName(p);
      return {
        id: p.id,
        code,
        label: `${code} ${p.make}`.trim(),
        sizeLabel: p.type === 'line_pump' ? 'Line pump' : `${p.boomSize ?? ''} m`.trim(),
        model: `${p.make} ${p.model}`.trim(),
        boomLength: p.boomLength,
        hourlyRate: p.hourlyRate === '' ? '' : `$${Number(p.hourlyRate)} / hr`,
        defaultOperatorId: p.defaultOperator.id || null,
        defaultOperatorName: p.defaultOperator.name || '',
      };
    });

  const operators = activeOperators(allOperators);

  // Inactive suppliers and items come too: the dropdowns show them last, faded and not clickable.
  const suppliers: OrderFormSupplier[] = allSuppliers.map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone,
    isActive: s.isActive,
  }));

  const inventory: OrderFormInventoryItem[] = allInventory.map((item) => ({
    id: item.id,
    name: item.name,
    quantityKind: item.quantityKind,
    isActive: item.isActive,
  }));

  return { customers, pumps, operators, suppliers, inventory, pourTypes, branches };
}

// ── Orders ───────────────────────────────────────────────────────

/** Adds customer, contact, pump and operator names to a list of jobs. */
export async function hydrate(jobs: JobRow[]): Promise<HydratedJob[]> {
  if (jobs.length === 0) return [];
  const supabase = await createClient();
  const jobIds = jobs.map((j) => j.id);
  const customerIds = jobs.map((j) => j.customer_id);
  const siteIds = jobs.flatMap((j) => (j.job_site_id ? [j.job_site_id] : []));

  const [customers, contactLinks, equipment, employees, sites, pumps, operators, steps] = await Promise.all([
    readByIds(customerIds, (ids) => supabase.from('customers').select('id, business_name').in('id', ids)),
    readByIds(jobIds, (ids) =>
      supabase.from('job_contacts').select('job_id, contact:contacts(id, first_name, last_name, phone)').in('job_id', ids),
    ),
    readByIds(jobIds, (ids) =>
      supabase.from('job_equipment_assignments').select('job_id, equipment_id').in('job_id', ids).is('released_at', null),
    ),
    readByIds(jobIds, (ids) =>
      supabase
        .from('job_employee_assignments')
        .select('job_id, employee_id, assignment_type, acknowledged_at')
        .in('job_id', ids)
        .in('assignment_type', ['primary_operator', 'second_operator'])
        .is('released_at', null),
    ),
    readByIds(siteIds, (ids) =>
      supabase.from('job_sites').select('id, address_line_1, city, state, postal_code').in('id', ids),
    ),
    listPumps(),
    listOperators(),
    readByIds(jobIds, (ids) =>
      supabase.from('job_step_events').select('job_id, step, at').in('job_id', ids).is('undone_at', null),
    ),
  ]);

  const customerById = new Map(customers.map((c) => [c.id, c.business_name]));
  const contactByJob = new Map(contactLinks.map((l) => [l.job_id, l.contact]));
  const pumpByJob = new Map(equipment.map((a) => [a.job_id, a.equipment_id]));
  const operatorByJob = new Map(
    employees.filter((a) => a.assignment_type === 'primary_operator').map((a) => [a.job_id, a.employee_id]),
  );
  const acknowledgedByJob = new Map(
    employees.filter((a) => a.assignment_type === 'primary_operator').map((a) => [a.job_id, a.acknowledged_at]),
  );
  const secondByJob = new Map(
    employees.filter((a) => a.assignment_type === 'second_operator').map((a) => [a.job_id, a.employee_id]),
  );
  const siteById = new Map(sites.map((s) => [s.id, s]));
  const pumpById = new Map(pumps.map((p) => [p.id, p]));
  const operatorById = new Map(operators.map((o) => [o.id, o]));
  const lastStepByJob = new Map<string, { step: string; at: string }>();
  for (const step of steps) {
    const seen = lastStepByJob.get(step.job_id);
    if (!seen || new Date(step.at) > new Date(seen.at)) lastStepByJob.set(step.job_id, step);
  }

  return jobs.map((job) => {
    const contact = contactByJob.get(job.id);
    const pump = pumpById.get(pumpByJob.get(job.id) ?? '');
    const operator = operatorById.get(operatorByJob.get(job.id) ?? '');
    const second = operatorById.get(secondByJob.get(job.id) ?? '');
    const site = job.job_site_id ? siteById.get(job.job_site_id) : undefined;
    return {
      job,
      customerName: customerById.get(job.customer_id) ?? 'Customer',
      contact: contact
        ? {
            id: contact.id,
            name: [contact.first_name, contact.last_name].filter(Boolean).join(' '),
            phone: formatE164(contact.phone),
          }
        : null,
      pump: pump
        ? { id: pump.id, code: getPumpDisplayName(pump), model: `${pump.make} ${pump.model}`.trim() }
        : null,
      operator: operator ? { id: operator.id, name: operator.name, phone: operator.phone } : null,
      secondOperator: second ? { id: second.id, name: second.name } : null,
      siteAddress: site
        ? formatAddress({
            line1: site.address_line_1,
            city: site.city,
            state: site.state,
            postalCode: site.postal_code,
          })
        : '',
      lastStepAt: lastStepByJob.get(job.id)?.at ?? null,
      isAtShop: lastStepByJob.get(job.id)?.step === 'arrived_shop',
      acknowledgedAt: acknowledgedByJob.get(job.id) ?? null,
    };
  });
}

/** One page of the Orders list. The database searches and counts all orders, however old. */
export async function listOrders(filters: OrderListFilters): Promise<OrderListPage> {
  await requireSession();
  const supabase = await createClient();
  const { data: answer, error } = await supabase.rpc('list_orders', orderListArgs(filters));
  if (error) throw error;
  const { ids, ...counts } = parseOrderList(answer);
  if (ids.length === 0) return { orders: [], ...counts };

  const { data, error: jobsError } = await supabase.from('jobs').select(JOB_COLUMNS).in('id', ids);
  if (jobsError) throw jobsError;
  const place = new Map(ids.map((id, index) => [id, index]));
  const orders = (await hydrate((data ?? []) as JobRow[]))
    .map(toOrderItem)
    .sort((a, b) => (place.get(a.jobId) ?? 0) - (place.get(b.jobId) ?? 0));
  return { orders, ...counts };
}

/**
 * The schedule's search: jobs of any day, found by the same words as the Orders list. Cancelled ones are
 * left out, since the board does not show them. Coming jobs are first.
 */
export async function findJobs(query: string): Promise<JobSearchResult> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data: answer, error } = await supabase.rpc('list_orders', {
    ...orderListArgs({ tab: 'all', search: query, sort: 'desc', page: 1 }),
    // The latest hundred, to pick the coming ones from.
    p_limit: 100,
  });
  if (error) throw error;
  const { ids, found } = parseOrderList(answer);
  if (ids.length === 0) return { matches: [], hasMore: false };

  const { data, error: jobsError } = await supabase
    .from('jobs')
    .select(JOB_COLUMNS)
    .in('id', ids)
    .neq('booking_status', 'cancelled');
  if (jobsError) throw jobsError;
  const jobs = comingFirst((data ?? []) as JobRow[], todayIn(session.timezone));
  const shown = await hydrate(jobs.slice(0, JOB_SEARCH_LIMIT));
  return {
    matches: shown.map((job) => toJobMatch(toBooking(job))),
    hasMore: jobs.length > JOB_SEARCH_LIMIT || found > ids.length,
  };
}

/** One order by its number (ORD-1001), or null when it does not exist. */
/** A dashboard user's name, or '' when they have none on file. */
async function userName(userId: string | null): Promise<string> {
  if (!userId) return '';
  const supabase = await createClient();
  const { data } = await supabase.from('app_users').select('full_name').eq('id', userId).maybeSingle();
  return data?.full_name?.trim() ?? '';
}

export async function getOrder(jobNumber: string): Promise<FullOrderData | null> {
  if (!/^ORD-\d+$/.test(jobNumber)) return null;
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('jobs')
    .select(JOB_COLUMNS)
    .eq('job_number', jobNumber)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [hydrated] = await hydrate([data as JobRow]);
  const order = toFullOrder(hydrated);
  order.createdByName = await userName(data.created_by);
  order.ticket = await getTicketForJob(order.jobId);
  if (order.ticket) order.workTicketStatus = TICKET_STATE_LABEL[order.ticket.state];
  return order;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Every order from `from` to `to` (yyyy-MM-dd, both included) as board bookings, cancelled ones left out, soonest first. */
async function bookingsBetween(supabase: Supabase, from: string, to: string): Promise<ScheduleBooking[]> {
  const { data, error } = await supabase
    .from('jobs')
    .select(JOB_COLUMNS)
    .gte('service_date', from)
    .lte('service_date', to)
    .neq('booking_status', 'cancelled')
    .order('scheduled_start');
  if (error) throw error;
  return (await hydrate((data ?? []) as JobRow[])).map(toBooking);
}

/**
 * The orders the schedule board needs to show any day from `from` to `to` (yyyy-MM-dd), on every branch, with
 * or without a pump. One more day on each side: the night before's overnight orders and the next morning's.
 */
export async function listScheduleWindow({ from, to }: { from: string; to: string }): Promise<ScheduleBooking[]> {
  await requireSession();
  return bookingsBetween(await createClient(), shiftIsoDate(from, -1), shiftIsoDate(to, 1));
}

/** Upcoming orders that still need a pump. */
export async function listUnassignedJobs(): Promise<ScheduleBooking[]> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('jobs')
    .select(`${JOB_COLUMNS}, job_equipment_assignments!left(id)`)
    .is('job_equipment_assignments.released_at', null)
    // The database leaves out the orders that have a pump, so the limit counts only those still waiting for one.
    .is('job_equipment_assignments', null)
    .gte('service_date', todayIn(session.timezone))
    .neq('booking_status', 'cancelled')
    .order('scheduled_start')
    .limit(200);
  if (error) throw error;
  return (await hydrate((data ?? []) as unknown as JobRow[])).map(toBooking);
}

/**
 * The pours on pumps on one day (yyyy-MM-dd), for the overlap warning and drive time in the order
 * form: with the after-midnight part of the day before's overnight orders, and the next day's
 * pours on this day's hours past midnight (24+).
 */
export async function listDayBlocks(date: string): Promise<DayBlock[]> {
  await requireSession();
  const supabase = await createClient();
  const around = dayPartsOf(await bookingsBetween(supabase, shiftIsoDate(date, -1), shiftIsoDate(date, 1)), date);
  return [...around.carriedOver, ...around.day.filter((b) => b.pumpId), ...around.nextDay]
    .map((b) => ({
      id: b.id,
      pumpId: b.pumpId,
      startHour: b.startHour,
      durationHours: b.durationHours,
      travelMinutes: b.travelMinutes,
      linkedToPrevious: b.linkedToPrevious,
      siteAddress: b.address ?? b.jobSiteName,
      customerName: b.customerName,
      orderNumber: b.orderNumber,
      continuesFromDay: b.continuesFromDay,
      pourTimeLabel: b.pourTimeLabel,
    }));
}

/**
 * The jobs an operator is on that deleting them would change: today or later, not cancelled and
 * not finished. Past jobs keep the operator. Soonest first. Matches what the delete takes them off.
 */
export async function listOperatorJobs(employeeId: string): Promise<OperatorJob[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const { data: jobs, error } = await supabase
    .from('jobs')
    .select(`${JOB_COLUMNS}, job_employee_assignments!inner(assignment_type)`)
    .eq('job_employee_assignments.employee_id', employeeId)
    .is('job_employee_assignments.released_at', null)
    .gte('service_date', todayIn(session.timezone))
    .neq('booking_status', 'cancelled')
    .neq('field_status', 'done')
    .order('scheduled_start');
  if (error) throw error;

  const role = new Map((jobs ?? []).map((job) => [job.id, job.job_employee_assignments[0]?.assignment_type]));
  const hydrated = await hydrate((jobs ?? []) as unknown as JobRow[]);
  return hydrated.map((h) => {
    const booking = toBooking(h);
    return {
      id: h.job.id,
      jobNumber: h.job.job_number,
      customerName: booking.customerName,
      dateLabel: format(parseISO(booking.serviceDate ?? h.job.service_date), 'EEE, MMM d'),
      timeLabel: booking.pourTimeLabel ?? '',
      pumpCode: booking.pumpCode ?? '',
      dispatched: h.job.dispatch_status === 'dispatched' || h.job.dispatch_status === 'acknowledged',
      isAdditionalOperator: role.get(h.job.id) !== 'primary_operator',
    };
  });
}

/**
 * Orders on each day from `from` to `to` (yyyy-MM-dd, both included), cancelled ones left out.
 * With `branchId`, only the orders that branch's board shows: those for the branch, those on its
 * trucks, and those with neither a branch nor a truck.
 */
export async function listDayCounts(from: string, to: string, branchId?: string): Promise<DayCounts> {
  await requireSession();
  const supabase = await createClient();
  // Two weeks at a time, side by side, so a busy company never reaches the limits of one request.
  const parts: { from: string; to: string }[] = [];
  for (let start = from; start <= to; start = shiftIsoDate(start, COUNT_DAYS)) {
    const end = shiftIsoDate(start, COUNT_DAYS - 1);
    parts.push({ from: start, to: end < to ? end : to });
  }
  const counts = await Promise.all(parts.map((part) => countDays(supabase, part, branchId)));
  return Object.assign({}, ...counts);
}

const COUNT_DAYS = 14;

async function countDays(supabase: Supabase, { from, to }: { from: string; to: string }, branchId?: string): Promise<DayCounts> {
  const { data, error } = await supabase
    .from('jobs')
    .select('id, branch_id, service_date, booking_status')
    .gte('service_date', from)
    .lte('service_date', to)
    .neq('booking_status', 'cancelled');
  if (error) throw error;

  let jobs = data ?? [];
  if (branchId && jobs.length) {
    const [pumps, assignments] = await Promise.all([
      listPumps(),
      supabase
        .from('job_equipment_assignments')
        .select('job_id, equipment_id')
        .in('job_id', jobs.map((j) => j.id))
        .is('released_at', null),
    ]);
    if (assignments.error) throw assignments.error;
    const homePumpIds = new Set(pumps.filter((p) => p.branchId === branchId).map((p) => p.id));
    const pumpByJob = new Map((assignments.data ?? []).map((a) => [a.job_id, a.equipment_id]));
    const visible = new Set(
      onBranchBoard(
        jobs.map((job) => ({ id: job.id, branchId: job.branch_id, pumpId: pumpByJob.get(job.id) })),
        branchId,
        homePumpIds,
      ).map((job) => job.id),
    );
    jobs = jobs.filter((job) => visible.has(job.id));
  }

  const counts: DayCounts = {};
  for (const job of jobs) {
    const day = (counts[job.service_date] ??= { total: 0, pending: 0 });
    day.total += 1;
    if (job.booking_status === 'pending') day.pending += 1;
  }
  return counts;
}

/** The counts shown next to Schedule, Orders, and Tickets in the sidebar. */
export async function getNavCounts(): Promise<NavCounts> {
  const session = await requireSession();
  const supabase = await createClient();
  const today = todayIn(session.timezone);
  const [todayJobs, upcoming, pendingTickets] = await Promise.all([
    supabase
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .eq('service_date', today)
      .neq('booking_status', 'cancelled'),
    supabase
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .gte('service_date', today)
      .neq('booking_status', 'cancelled'),
    supabase
      .from('work_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'submitted'),
  ]);
  return {
    today: todayJobs.count ?? 0,
    orders: upcoming.count ?? 0,
    tickets: pendingTickets.count ?? 0,
  };
}
