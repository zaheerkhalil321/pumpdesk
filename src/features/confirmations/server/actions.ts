'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';

import { createAdminClient } from '@/server/supabase-admin';
import { errorFields, log } from '@/server/log';
import { CONFIRMATION_TOKEN_PATTERN } from '@/features/confirmations/link';
import {
  ANSWER_LIMIT,
  ANSWER_PER_LINK_LIMIT,
  callerAddress,
  hashKey,
  underLimit,
} from '@/features/confirmations/server/public';
import { processNotificationDeliveries } from '@/features/notifications/server/process-deliveries';
import { sendInspectionAlert } from '@/features/confirmations/server/inspection-alert';
import type { ConfirmationActionResult } from '@/features/confirmations/types';

const answerSchema = z.object({
  token: z.string().regex(CONFIRMATION_TOKEN_PATTERN),
  answer: z.enum(['confirmed', 'inspection']),
  // The terms box: required to confirm when the company has terms.
  termsAccepted: z.boolean(),
  termsRequired: z.boolean(),
});

/**
 * The customer's answer from the public page. Not signed in: the secret link is the only key, and the
 * database checks it again. Limited per address and per link so nobody can keep guessing.
 */
export async function answerConfirmation(input: z.input<typeof answerSchema>): Promise<ConfirmationActionResult> {
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) {
    log('warn', 'confirm_answer', 'bad_input');
    return { ok: false, reason: 'invalid' };
  }
  const { token, answer, termsAccepted, termsRequired } = parsed.data;
  if (answer === 'confirmed' && termsRequired && !termsAccepted) return { ok: false, reason: 'terms' };

  const admin = createAdminClient();
  if (!admin) {
    log('error', 'confirm_answer', 'no_service_key');
    return { ok: false, reason: 'error' };
  }

  try {
    const { ip, userAgent } = await callerAddress();
    const ipOk = await underLimit(admin, `answer:${hashKey(ip)}`, ANSWER_LIMIT);
    const linkOk = await underLimit(admin, `answer-link:${hashKey(token)}`, ANSWER_PER_LINK_LIMIT);
    if (!ipOk || !linkOk) {
      log('warn', 'confirm_answer', 'rate_limited', { link: hashKey(token).slice(0, 12), ipLimited: !ipOk });
      return { ok: false, reason: 'busy' };
    }

    const { data, error } = await admin.rpc('respond_to_confirmation', {
      p_token: token,
      p_action: answer,
      p_ip: ip,
      p_user_agent: userAgent,
    });
    if (error) throw error;
    const row = (data ?? {}) as { state?: string; response?: string; responded_at?: string };
    log('info', 'confirm_answer', 'answer', { link: hashKey(token).slice(0, 12), asked: answer, state: row.state ?? 'none' });

    if (row.state === 'answered') {
      // The dashboard shows the new status at once, and the "confirmed" text goes out if it is on.
      revalidatePath('/schedule');
      revalidatePath('/orders');
      after(() =>
        processNotificationDeliveries().catch((e) => log('error', 'confirm_answer', 'sender_failed', errorFields(e))),
      );
      // Dispatch hears about it by text (once per answer; off or no phone set means no text).
      if (row.response === 'inspection') {
        const linkRef = hashKey(token).slice(0, 12);
        after(() =>
          sendInspectionAlert(admin, token, linkRef).catch((e) =>
            log('error', 'inspection_alert', 'failed', { link: linkRef, ...errorFields(e) }),
          ),
        );
      }
      return {
        ok: true,
        answer: row.response === 'inspection' ? 'inspection' : 'confirmed',
        answeredAt: row.responded_at ?? new Date().toISOString(),
      };
    }
    if (row.state === 'already_confirmed' || row.state === 'closed' || row.state === 'expired') {
      return { ok: false, reason: row.state };
    }
    return { ok: false, reason: 'invalid' };
  } catch (error) {
    log('error', 'confirm_answer', 'failed', { link: hashKey(token).slice(0, 12), ...errorFields(error) });
    return { ok: false, reason: 'error' };
  }
}
