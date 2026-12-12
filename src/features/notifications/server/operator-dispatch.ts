import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { confirmationBaseUrl } from '@/features/confirmations/link';
import { leaveByTime, operatorDispatchText, operatorJobUrl } from '@/features/notifications/operator-dispatch-text';
import { sendSms } from '@/features/sms/server/twilio';
import { errorFields, log, maskPhone } from '@/server/log';
import type { Database } from '@/types/database.types';

/**
 * Texts the operator on a job that was just dispatched, with a link that opens it in the phone app.
 * Runs after the response (never makes the dispatcher wait). No operator phone, or no link domain, means
 * no text and a warning in the logs. With no Twilio keys the text is only logged, like every other text.
 * The text is recorded in sms_messages so it shows in the order's message history.
 */
export async function sendOperatorDispatchText(supabase: SupabaseClient<Database>, jobId: string): Promise<void> {
  try {
    const { data: job, error } = await supabase
      .from('jobs')
      .select('id, company_id, job_number, job_name, site_label, scheduled_start, arrive_by, travel_minutes, linked_to_previous, timezone, booking_status')
      .eq('id', jobId)
      .maybeSingle();
    if (error) throw error;
    if (!job || job.booking_status === 'cancelled') return;

    const { data: assignment, error: assignmentError } = await supabase
      .from('job_employee_assignments')
      .select('employee_id')
      .eq('job_id', jobId)
      .eq('assignment_type', 'primary_operator')
      .is('released_at', null)
      .limit(1)
      .maybeSingle();
    if (assignmentError) throw assignmentError;
    if (!assignment) {
      log('warn', 'operator_text', 'no_operator', { jobId });
      return;
    }

    const [operator, company] = await Promise.all([
      supabase.from('employees').select('id, phone').eq('id', assignment.employee_id).maybeSingle(),
      supabase.from('companies').select('display_name').eq('id', job.company_id).maybeSingle(),
    ]);
    if (operator.error) throw operator.error;
    if (company.error) throw company.error;
    if (!operator.data?.phone) {
      log('warn', 'operator_text', 'no_phone', { jobId, employeeId: assignment.employee_id });
      return;
    }

    const base = confirmationBaseUrl();
    if (!base) {
      log('warn', 'operator_text', 'no_link_domain', { jobId });
      return;
    }

    const body = operatorDispatchText({
      companyName: company.data?.display_name ?? 'PumpDesk',
      jobNumber: job.job_number,
      timezone: job.timezone,
      scheduledStart: job.scheduled_start,
      arriveBy: job.arrive_by,
      leaveBy: leaveByTime(job.arrive_by, job.travel_minutes, job.linked_to_previous),
      jobName: job.job_name,
      siteLabel: job.site_label,
      link: operatorJobUrl(base, job.id),
    });

    const to = operator.data.phone;
    const outcome = await sendSms(to, body);
    const { error: logError } = await supabase.from('sms_messages').insert({
      job_id: job.id,
      employee_id: operator.data.id,
      recipient_kind: 'operator',
      to_phone: to,
      body,
      status: outcome.status,
      provider_sid: outcome.providerSid,
      error_code: outcome.errorCode,
      error_message: outcome.errorMessage,
    });
    // The text has already gone; a log failure must not resend it, but it should be seen in the server logs.
    if (logError) log('error', 'operator_text', 'log_insert_failed', { jobId, ...errorFields(logError) });
    log(outcome.status === 'failed' ? 'error' : 'info', 'operator_text', 'sent', {
      jobId,
      status: outcome.status,
      to: maskPhone(to),
    });
  } catch (error) {
    log('error', 'operator_text', 'failed', { jobId, ...errorFields(error) });
  }
}
