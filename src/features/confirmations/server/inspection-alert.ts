import 'server-only';

import { z } from 'zod';

import { errorFields, log, maskPhone } from '@/server/log';
import type { createAdminClient } from '@/server/supabase-admin';
import { sendSms } from '@/features/sms/server/twilio';
import { renderInspectionAlert } from '@/features/confirmations/alert-text';

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const claimedAlertSchema = z.object({
  company_id: z.string().uuid(),
  job_id: z.string().uuid(),
  to_phone: z.string(),
  job_number: z.string(),
  customer_name: z.string(),
  contact_name: z.string().nullable(),
  site_label: z.string(),
  scheduled_start: z.string(),
  timezone: z.string(),
});

/**
 * Texts dispatch that a customer is waiting on inspection. The database hands out each answer's alert
 * once (claim_inspection_alert), and returns nothing when the alert is off or no phone is set.
 */
export async function sendInspectionAlert(admin: AdminClient, token: string, linkRef: string): Promise<void> {
  const { data, error } = await admin.rpc('claim_inspection_alert', { p_token: token });
  if (error) {
    log('error', 'inspection_alert', 'claim_failed', { link: linkRef, ...errorFields(error) });
    return;
  }
  if (!data) {
    log('info', 'inspection_alert', 'not_sent', { link: linkRef, reason: 'off_or_no_phone_or_already_sent' });
    return;
  }
  const parsed = claimedAlertSchema.safeParse(data);
  if (!parsed.success) {
    log('error', 'inspection_alert', 'bad_claim', { link: linkRef });
    return;
  }
  const alert = parsed.data;

  const body = renderInspectionAlert({
    customerName: alert.customer_name,
    contactName: alert.contact_name,
    jobNumber: alert.job_number,
    siteLabel: alert.site_label,
    scheduledStart: alert.scheduled_start,
    timezone: alert.timezone,
  });
  const outcome = await sendSms(alert.to_phone, body);
  log(outcome.status === 'failed' ? 'error' : 'info', 'inspection_alert', outcome.status, {
    link: linkRef,
    job: alert.job_number,
    to: maskPhone(alert.to_phone),
    error: outcome.errorMessage,
  });

  const { error: logError } = await admin.from('sms_messages').insert({
    company_id: alert.company_id,
    job_id: alert.job_id,
    recipient_kind: 'office',
    to_phone: alert.to_phone,
    body,
    status: outcome.status,
    provider_sid: outcome.providerSid,
    error_code: outcome.errorCode,
    error_message: outcome.errorMessage,
  });
  if (logError) log('error', 'inspection_alert', 'log_insert_failed', { link: linkRef, ...errorFields(logError) });
}
