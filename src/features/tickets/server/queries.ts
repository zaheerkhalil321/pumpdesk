import 'server-only';

import { readAll, readByIds } from '@/server/read-all';
import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import { formatE164 } from '@/lib/phone';
import { JOB_COLUMNS, type JobRow } from '@/features/orders/mappers';
import { hydrate } from '@/features/orders/server/queries';
import { hoursBetween, onSiteStartOf, ticketStateOf } from '@/features/tickets/utils';
import type { TicketItem } from '@/features/tickets/types';

const TICKET_COLUMNS =
  'id, job_id, employee_id, status, arrived_on_site_at, started_pour_at, finished_pour_at, departed_site_at, yards_pumped, hose_3in_ft, hose_4in_ft, comments, payment_method, payment_amount, check_number, check_photo_path, signer_name, signature_path, signed_at, submitted_at, updated_at';

/** Signed links to check photos last 10 minutes, in seconds. */
const CHECK_PHOTO_LINK_SECONDS = 600;

/**
 * Work tickets with their order, customer, site, pump and operator. Newest turned-in first, drafts last.
 * Read through the user client, so RLS keeps it to the signed-in company.
 */
async function loadTickets(jobId?: string): Promise<TicketItem[]> {
  await requireSession();
  const supabase = await createClient();

  const tickets = await readAll((from, to) => {
    const query = supabase
      .from('work_tickets')
      .select(TICKET_COLUMNS)
      .order('submitted_at', { ascending: false, nullsFirst: false })
      .order('updated_at', { ascending: false })
      .order('id')
      .range(from, to);
    return jobId ? query.eq('job_id', jobId) : query;
  });
  if (!tickets.length) return [];

  const ticketIds = tickets.map((t) => t.id);
  const jobIds = tickets.map((t) => t.job_id);
  const employeeIds = tickets.map((t) => t.employee_id);

  const [jobs, employees, ticketExtras, extraLabels] = await Promise.all([
    // A deleted order's ticket goes with it.
    readByIds(jobIds, (ids) => supabase.from('jobs').select(JOB_COLUMNS).in('id', ids).is('deleted_at', null)),
    readByIds(employeeIds, (ids) => supabase.from('employees').select('id, first_name, last_name, phone').in('id', ids)),
    readByIds(ticketIds, (ids) => supabase.from('work_ticket_extras').select('ticket_id, extra_code').in('ticket_id', ids)),
    supabase.from('ticket_extras').select('code, label'),
  ]);
  if (extraLabels.error) throw extraLabels.error;

  const hydrated = await hydrate(jobs as JobRow[]);

  // Each pump's minimum hours, else the company default, for the "X hrs over minimum" tag.
  const pumpIds = hydrated.flatMap((h) => (h.pump ? [h.pump.id] : []));
  const customerIds = hydrated.map((h) => h.job.customer_id);
  const [pumpMinimums, settings, customerSignature] = await Promise.all([
    readByIds(pumpIds, (ids) => supabase.from('equipment').select('id, min_hours_override').in('id', ids)),
    supabase.from('company_settings').select('default_minimum_hours').maybeSingle(),
    // Whether each customer signs work tickets, so a missing signature is only flagged where one is needed.
    readByIds(customerIds, (ids) => supabase.from('customers').select('id, require_signature').in('id', ids)),
  ]);
  if (settings.error) throw settings.error;
  const signsTickets = new Map(customerSignature.map((c) => [c.id, c.require_signature]));
  const defaultMinimum = settings.data ? Number(settings.data.default_minimum_hours) : null;
  const minimumByPump = new Map(
    pumpMinimums.map((p) => [p.id, p.min_hours_override === null ? defaultMinimum : Number(p.min_hours_override)]),
  );
  const jobById = new Map(hydrated.map((h) => [h.job.id, h]));
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const labelByCode = new Map((extraLabels.data ?? []).map((x) => [x.code, x.label]));
  const extrasByTicket = new Map<string, string[]>();
  for (const row of ticketExtras) {
    const list = extrasByTicket.get(row.ticket_id) ?? [];
    list.push(labelByCode.get(row.extra_code) ?? row.extra_code);
    extrasByTicket.set(row.ticket_id, list);
  }

  const checkPhotoPaths = [
    ...new Set(tickets.flatMap((t) => (t.check_photo_path ? [t.check_photo_path] : []))),
  ];
  const checkPhotoUrlByPath = new Map<string, string>();
  if (checkPhotoPaths.length > 0) {
    const { data: signed } = await supabase.storage
      .from('check-photos')
      .createSignedUrls(checkPhotoPaths, CHECK_PHOTO_LINK_SECONDS);
    for (const entry of signed ?? []) {
      if (entry.path && entry.signedUrl) {
        checkPhotoUrlByPath.set(entry.path, entry.signedUrl);
      }
    }
  }

  return tickets.flatMap((t): TicketItem[] => {
    const h = jobById.get(t.job_id);
    if (!h) return [];
    const employee = employeeById.get(t.employee_id);
    const job = h.job;
    const onSiteStartAt = onSiteStartOf(t.arrived_on_site_at, job.arrive_by);
    return [
      {
        id: t.id,
        jobId: job.id,
        orderNumber: job.job_number,
        jobVersion: job.version,
        serviceDate: job.service_date,
        timezone: job.timezone,
        customerId: job.customer_id,
        customerName: h.customerName,
        siteAddress: h.siteAddress || job.site_label || '',
        pourType: job.pour_type ?? '',
        operatorId: t.employee_id,
        operatorName: employee ? `${employee.first_name} ${employee.last_name}`.trim() : 'Unknown operator',
        operatorPhone: formatE164(employee?.phone),
        pumpId: h.pump?.id ?? null,
        pumpCode: h.pump?.code ?? '',
        state: ticketStateOf(t.status, job.booking_status),
        orderCancelled: job.booking_status === 'cancelled',
        arrivedAt: t.arrived_on_site_at,
        startedPourAt: t.started_pour_at,
        finishedPourAt: t.finished_pour_at,
        departedAt: t.departed_site_at,
        pumpHours: hoursBetween(t.started_pour_at, t.finished_pour_at),
        onSiteStartAt,
        onSiteHours: hoursBetween(onSiteStartAt, t.departed_site_at),
        minimumHours: h.pump ? (minimumByPump.get(h.pump.id) ?? defaultMinimum) : null,
        estimatedYards: Number(job.estimated_yards ?? 0),
        yardsPumped: t.yards_pumped === null ? null : Number(t.yards_pumped),
        hose3inFt: t.hose_3in_ft === null ? null : Number(t.hose_3in_ft),
        hose4inFt: t.hose_4in_ft === null ? null : Number(t.hose_4in_ft),
        extras: extrasByTicket.get(t.id) ?? [],
        comments: t.comments,
        paymentMethod: t.payment_method ?? 'none',
        paymentAmount: t.payment_amount === null ? null : Number(t.payment_amount),
        checkNumber: t.check_number,
        hasCheckPhoto: Boolean(t.check_photo_path),
        checkPhotoUrl: t.check_photo_path ? (checkPhotoUrlByPath.get(t.check_photo_path) ?? null) : null,
        signerName: t.signer_name,
        hasSignature: Boolean(t.signature_path),
        signatureRequired: signsTickets.get(job.customer_id) ?? false,
        signedAt: t.signed_at,
        submittedAt: t.submitted_at,
        updatedAt: t.updated_at,
      },
    ];
  });
}

/** Every work ticket of the company, for the Tickets page. */
export function listTickets(): Promise<TicketItem[]> {
  return loadTickets();
}

/** The work ticket of one order, or null when the operator has not started one. */
export async function getTicketForJob(jobId: string): Promise<TicketItem | null> {
  const [ticket] = await loadTickets(jobId);
  return ticket ?? null;
}
