import 'server-only';

import { format, parseISO } from 'date-fns';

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
import { formatE164 } from '@/lib/phone';
import {
  JOB_COLUMNS,
  toBooking,
  toFullOrder,
  toOrderItem,
  type HydratedJob,
  type JobRow,
} from '@/features/orders/mappers';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { weekRange } from '@/features/orders/week';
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
  OrderItem,
} from '@/features/orders/types';

// All reads go through the user-scoped client, so RLS applies.

/**
 * Active customers for the order pickers, plus any of `keepIds` that were made inactive since, so an order
 * already booked for them can still be edited and saved.
 */
async function loadCustomers(keepIds: readonly string[] = []): Promise<OrderFormCustomer[]> {
  const supabase = await createClient();
  const ids = [...new Set(keepIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  let customerQuery = supabase
    .from('customers')
    .select('id, business_name, is_active, status')
    .is('deleted_at', null)
    .order('business_name');
  customerQuery = ids.length
    ? customerQuery.or(`and(is_active.eq.true,status.eq.active),id.in.(${ids.join(',')})`)
    : customerQuery.eq('is_active', true).eq('status', 'active');
  const [customers, links, contacts, sites] = await Promise.all([
    customerQuery,
    supabase.from('customer_contact_links').select('customer_id, contact_id, is_primary'),
    supabase
      .from('contacts')
      .select('id, first_name, last_name, job_title, phone')
      .eq('is_active', true),
    supabase
      .from('job_sites')
      .select('id, customer_id, name, address_line_1, city, state, postal_code')
      .eq('is_active', true)
      .order('name'),
  ]);
  for (const result of [customers, links, contacts, sites]) {
    if (result.error) throw result.error;
  }

  const contactsById = new Map((contacts.data ?? []).map((c) => [c.id, c]));

  return (customers.data ?? []).map((customer) => {
    const customerLinks = (links.data ?? [])
      .filter((l) => l.customer_id === customer.id)
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary));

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
      sites: (sites.data ?? [])
        .filter((s) => s.customer_id === customer.id)
        .map((s) => {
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

/** Everything the order forms need to offer real customers, contacts, sites, pumps and operators. */
export async function getOrderFormOptions(keepCustomerIds: readonly string[] = []): Promise<OrderFormOptions> {
  await requireSession();
  const [customers, allPumps, allOperators, allSuppliers, allInventory, pourTypes] = await Promise.all([
    loadCustomers(keepCustomerIds),
    listPumps(),
    listOperators(),
    listSuppliers(),
    listInventoryItems(),
    listPourTypes(),
  ]);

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

  const operators: OrderFormOperator[] = allOperators
    .filter((o) => o.status === 'Active')
    .map((o) => ({ id: o.id, name: o.name, phone: o.phone }));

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

  return { customers, pumps, operators, suppliers, inventory, pourTypes };
}

// ── Orders ───────────────────────────────────────────────────────

const unique = <T,>(values: T[]) => [...new Set(values)];

/** Adds customer, contact, pump and operator names to a list of jobs. */
export async function hydrate(jobs: JobRow[]): Promise<HydratedJob[]> {
  if (jobs.length === 0) return [];
  const supabase = await createClient();
  const jobIds = jobs.map((j) => j.id);
  const siteIds = unique(jobs.map((j) => j.job_site_id).filter((id): id is string => Boolean(id)));

  const [customers, contactLinks, equipment, employees, sites, pumps, operators] = await Promise.all([
    supabase.from('customers').select('id, business_name').in('id', unique(jobs.map((j) => j.customer_id))),
    supabase.from('job_contacts').select('job_id, contact_id').in('job_id', jobIds),
    supabase
      .from('job_equipment_assignments')
      .select('job_id, equipment_id')
      .in('job_id', jobIds)
      .is('released_at', null),
    supabase
      .from('job_employee_assignments')
      .select('job_id, employee_id, assignment_type')
      .in('job_id', jobIds)
      .in('assignment_type', ['primary_operator', 'second_operator'])
      .is('released_at', null),
    siteIds.length
      ? supabase
          .from('job_sites')
          .select('id, address_line_1, city, state, postal_code')
          .in('id', siteIds)
      : Promise.resolve({ data: [], error: null }),
    listPumps(),
    listOperators(),
  ]);
  for (const result of [customers, contactLinks, equipment, employees, sites]) {
    if (result.error) throw result.error;
  }

  const contactIds = unique((contactLinks.data ?? []).map((l) => l.contact_id));
  const contacts = contactIds.length
    ? await supabase.from('contacts').select('id, first_name, last_name, phone').in('id', contactIds)
    : { data: [], error: null };
  if (contacts.error) throw contacts.error;

  const customerById = new Map((customers.data ?? []).map((c) => [c.id, c.business_name]));
  const contactById = new Map((contacts.data ?? []).map((c) => [c.id, c]));
  const contactByJob = new Map((contactLinks.data ?? []).map((l) => [l.job_id, l.contact_id]));
  const pumpByJob = new Map((equipment.data ?? []).map((a) => [a.job_id, a.equipment_id]));
  const operatorByJob = new Map(
    (employees.data ?? []).filter((a) => a.assignment_type === 'primary_operator').map((a) => [a.job_id, a.employee_id]),
  );
  const secondByJob = new Map(
    (employees.data ?? []).filter((a) => a.assignment_type === 'second_operator').map((a) => [a.job_id, a.employee_id]),
  );
  const siteById = new Map((sites.data ?? []).map((s) => [s.id, s]));
  const pumpById = new Map(pumps.map((p) => [p.id, p]));
  const operatorById = new Map(operators.map((o) => [o.id, o]));

  return jobs.map((job) => {
    const contact = contactById.get(contactByJob.get(job.id) ?? '');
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
    };
  });
}

/** All orders, newest first, for the Orders list. */
export async function listOrders(): Promise<OrderItem[]> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('jobs')
    .select(JOB_COLUMNS)
    .order('scheduled_start', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (await hydrate((data ?? []) as JobRow[])).map(toOrderItem);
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

/**
 * What the schedule board shows: the pours on one day (yyyy-MM-dd) and the upcoming orders
 * that still need a pump.
 */
export async function listSchedule(
  date: string,
): Promise<{ bookings: ScheduleBooking[]; unassigned: ScheduleBooking[] }> {
  const session = await requireSession();
  const supabase = await createClient();
  const today = todayIn(session.timezone);

  const [day, upcoming] = await Promise.all([
    supabase
      .from('jobs')
      .select(JOB_COLUMNS)
      .eq('service_date', date)
      .neq('booking_status', 'cancelled')
      .order('scheduled_start'),
    supabase
      .from('jobs')
      .select(JOB_COLUMNS)
      .gte('service_date', today)
      .neq('booking_status', 'cancelled')
      .order('scheduled_start')
      .limit(200),
  ]);
  if (day.error) throw day.error;
  if (upcoming.error) throw upcoming.error;

  const dayJobs = await hydrate((day.data ?? []) as JobRow[]);
  const upcomingJobs = await hydrate((upcoming.data ?? []) as JobRow[]);

  return {
    bookings: dayJobs.filter((h) => h.pump).map(toBooking),
    unassigned: upcomingJobs.filter((h) => !h.pump).map(toBooking),
  };
}

/**
 * Every order in the week that holds a day (Monday to Sunday, yyyy-MM-dd), cancelled ones left out, on a
 * pump or not, soonest first. For the schedule's week view.
 */
export async function listWeekSchedule(date: string): Promise<ScheduleBooking[]> {
  await requireSession();
  const supabase = await createClient();
  const { from, to } = weekRange(date);
  const { data, error } = await supabase
    .from('jobs')
    .select(JOB_COLUMNS)
    .gte('service_date', from)
    .lte('service_date', to)
    .neq('booking_status', 'cancelled')
    .order('scheduled_start')
    .limit(500);
  if (error) throw error;
  return (await hydrate((data ?? []) as JobRow[])).map(toBooking);
}

/** The pours on pumps on one day (yyyy-MM-dd), for the overlap warning in the order form. */
export async function listDayBlocks(date: string): Promise<DayBlock[]> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('jobs')
    .select(JOB_COLUMNS)
    .eq('service_date', date)
    .neq('booking_status', 'cancelled')
    .order('scheduled_start');
  if (error) throw error;
  const jobs = await hydrate((data ?? []) as JobRow[]);
  return jobs
    .filter((h) => h.pump)
    .map(toBooking)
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
    }));
}

/**
 * The jobs an operator is on that deleting them would change: today or later, not cancelled and
 * not finished. Past jobs keep the operator. Soonest first. Matches what the delete takes them off.
 */
export async function listOperatorJobs(employeeId: string): Promise<OperatorJob[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const { data: assignments, error: assignmentError } = await supabase
    .from('job_employee_assignments')
    .select('job_id, assignment_type')
    .eq('employee_id', employeeId)
    .is('released_at', null);
  if (assignmentError) throw assignmentError;
  if (!assignments?.length) return [];

  const { data: jobs, error } = await supabase
    .from('jobs')
    .select(JOB_COLUMNS)
    .in('id', assignments.map((a) => a.job_id))
    .gte('service_date', todayIn(session.timezone))
    .neq('booking_status', 'cancelled')
    .neq('field_status', 'done')
    .order('scheduled_start');
  if (error) throw error;

  const role = new Map(assignments.map((a) => [a.job_id, a.assignment_type]));
  const hydrated = await hydrate((jobs ?? []) as JobRow[]);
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

/** Orders on each day from `from` to `to` (yyyy-MM-dd, both included), cancelled ones left out. */
export async function listDayCounts(from: string, to: string): Promise<DayCounts> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('jobs')
    .select('service_date, booking_status')
    .gte('service_date', from)
    .lte('service_date', to)
    .neq('booking_status', 'cancelled');
  if (error) throw error;

  const counts: DayCounts = {};
  for (const job of data ?? []) {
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
