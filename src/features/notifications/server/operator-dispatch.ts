import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { confirmationBaseUrl } from '@/features/confirmations/link';
import {
  leaveByTime,
  operatorCancelledText,
  operatorChangedText,
  operatorDispatchText,
  operatorJobUrl,
  operatorTakenOffText,
  type OperatorJobSnapshot,
  type TakenOffReason,
} from '@/features/notifications/operator-dispatch-text';
import { sendSms } from '@/features/sms/server/twilio';
import { errorFields, log, maskPhone } from '@/server/log';
import type { Database } from '@/types/database.types';

type Supabase = SupabaseClient<Database>;

/** Which operator text: the job was just sent to them, it changed after that, it was cancelled, or it was taken off them. */
export type OperatorTextKind = 'dispatched' | 'changed' | 'cancelled' | 'taken_off';

/** The job as that operator knew it: the same save may have moved it, and a deleted order can't be read again. */
export interface TakenOffJob {
  scheduledStart: string;
  timezone: string;
  reason: TakenOffReason;
}

/** The job's current operator, or null when nobody is on it. */
async function currentOperatorId(supabase: Supabase, jobId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('job_employee_assignments')
    .select('employee_id')
    .eq('job_id', jobId)
    .eq('assignment_type', 'primary_operator')
    .is('released_at', null)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.employee_id ?? null;
}

/**
 * What the operator sees of a job, to tell whether a save changed it (see operatorJobChanged). Null when
 * the job is not out with an operator yet (not dispatched), so no "Order changed" text is due.
 */
export async function readOperatorJob(
  supabase: Supabase,
  jobId: string,
): Promise<(OperatorJobSnapshot & { operatorId: string | null }) | null> {
  const [job, pump, operatorId] = await Promise.all([
    supabase
      .from('jobs')
      .select(
        'scheduled_start, arrive_by, site_label, estimated_yards, site_instructions, lines_on_site, pour_type, pipe_fitting_size, min_pump_size, max_pump_size, unfold_side, supplier_name, extra_items, dispatch_status, booking_status',
      )
      .eq('id', jobId)
      .maybeSingle(),
    supabase.from('job_equipment_assignments').select('equipment_id').eq('job_id', jobId).is('released_at', null).limit(1).maybeSingle(),
    currentOperatorId(supabase, jobId),
  ]);
  if (job.error) throw job.error;
  if (pump.error) throw pump.error;
  const j = job.data;
  if (!j || j.booking_status === 'cancelled') return null;
  if (j.dispatch_status !== 'dispatched' && j.dispatch_status !== 'acknowledged') return null;
  return {
    operatorId,
    pumpId: pump.data?.equipment_id ?? null,
    scheduledStart: j.scheduled_start,
    arriveBy: j.arrive_by,
    siteLabel: j.site_label,
    estimatedYards: Number(j.estimated_yards),
    siteInstructions: j.site_instructions,
    linesOnSite: j.lines_on_site,
    pourType: j.pour_type,
    pipeFittingSize: j.pipe_fitting_size,
    minPumpSize: j.min_pump_size,
    maxPumpSize: j.max_pump_size,
    unfoldSide: j.unfold_side,
    supplierName: j.supplier_name,
    extraItems: j.extra_items,
  };
}

/** Sends one text to an operator's phone and records it in the order's message history. */
async function deliverOperatorText(
  supabase: Supabase,
  { jobId, kind, operatorId, body }: { jobId: string; kind: OperatorTextKind; operatorId: string; body: string },
): Promise<void> {
  const { data: operator, error } = await supabase.from('employees').select('id, phone').eq('id', operatorId).maybeSingle();
  if (error) throw error;
  const to = operator?.phone;
  if (!to) {
    log('warn', 'operator_text', 'no_phone', { jobId, kind, employeeId: operatorId });
    return;
  }

  const outcome = await sendSms(to, body);
  const { error: logError } = await supabase.from('sms_messages').insert({
    job_id: jobId,
    employee_id: operator.id,
    recipient_kind: 'operator',
    to_phone: to,
    body,
    status: outcome.status,
    provider_sid: outcome.providerSid,
    error_code: outcome.errorCode,
    error_message: outcome.errorMessage,
  });
  // The text has already gone; a log failure must not resend it, but it should be seen in the server logs.
  if (logError) log('error', 'operator_text', 'log_insert_failed', { jobId, kind, ...errorFields(logError) });
  log(outcome.status === 'failed' ? 'error' : 'info', 'operator_text', 'sent', {
    jobId,
    kind,
    status: outcome.status,
    to: maskPhone(to),
  });
}

/**
 * Texts the operator about a job, with a link that opens it in the phone app: when it is dispatched to
 * them, when it changes after that, or when it is cancelled. Runs after the response (never makes the
 * dispatcher wait). A cancelled job has no operator left on it, so the caller passes who had it. No
 * operator phone, or no link domain, means no text and a warning in the logs. With no Twilio keys the
 * text is only logged, like every other text. The text is recorded in sms_messages so it shows in the
 * order's message history.
 */
export async function sendOperatorText(
  supabase: Supabase,
  jobId: string,
  kind: Exclude<OperatorTextKind, 'taken_off'>,
  employeeId?: string | null,
): Promise<void> {
  try {
    const { data: job, error } = await supabase
      .from('jobs')
      .select('id, company_id, job_number, job_name, site_label, scheduled_start, arrive_by, travel_minutes, linked_to_previous, timezone, booking_status')
      .eq('id', jobId)
      .maybeSingle();
    if (error) throw error;
    if (!job) return;
    if (kind !== 'cancelled' && job.booking_status === 'cancelled') return;

    const operatorId = employeeId ?? (await currentOperatorId(supabase, jobId));
    if (!operatorId) {
      log('warn', 'operator_text', 'no_operator', { jobId, kind });
      return;
    }

    const company = await supabase.from('companies').select('display_name').eq('id', job.company_id).maybeSingle();
    if (company.error) throw company.error;

    const base = confirmationBaseUrl();
    if (!base) {
      log('warn', 'operator_text', 'no_link_domain', { jobId, kind });
      return;
    }

    const link = operatorJobUrl(base, job.id);
    const change = { timezone: job.timezone, scheduledStart: job.scheduled_start, link };
    const body =
      kind === 'changed'
        ? operatorChangedText(change)
        : kind === 'cancelled'
          ? operatorCancelledText(change)
          : operatorDispatchText({
              companyName: company.data?.display_name ?? 'PumpDesk',
              jobNumber: job.job_number,
              timezone: job.timezone,
              scheduledStart: job.scheduled_start,
              arriveBy: job.arrive_by,
              leaveBy: leaveByTime(job.arrive_by, job.travel_minutes, job.linked_to_previous),
              jobName: job.job_name,
              siteLabel: job.site_label,
              link,
            });

    await deliverOperatorText(supabase, { jobId, kind, operatorId, body });
  } catch (error) {
    log('error', 'operator_text', 'failed', { jobId, kind, ...errorFields(error) });
  }
}

/**
 * Tells an operator who already had a job that it is no longer theirs. Everything it says is passed in,
 * so it also works for an order that was just deleted and can't be read any more.
 */
export async function sendOperatorTakenOffText(
  supabase: Supabase,
  jobId: string,
  operatorId: string,
  job: TakenOffJob,
): Promise<void> {
  const kind = 'taken_off';
  try {
    await deliverOperatorText(supabase, { jobId, kind, operatorId, body: operatorTakenOffText(job, job.reason) });
  } catch (error) {
    log('error', 'operator_text', 'failed', { jobId, kind, ...errorFields(error) });
  }
}

/** The text an operator gets when a job is dispatched to them. */
export function sendOperatorDispatchText(supabase: Supabase, jobId: string): Promise<void> {
  return sendOperatorText(supabase, jobId, 'dispatched');
}
