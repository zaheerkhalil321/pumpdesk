'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';

import { authedAction } from '@/server/action';
import { getOrderConfirmation } from '@/features/confirmations/server/queries';
import { processNotificationDeliveries } from '@/features/notifications/server/process-deliveries';
import { errorFields, log } from '@/server/log';

/** Checks whether a confirmation text was already sent for this order, so dispatch is warned before resending. */
export const getOrderConfirmationStatus = authedAction({
  schema: z.object({ jobId: z.string().uuid() }),
  roles: ['owner', 'admin', 'dispatcher', 'office'],
  run: async ({ input }) => getOrderConfirmation(input.jobId),
});

/**
 * Dispatch's "Send confirmation request": for an order booked after 8 AM the day before, a same-day
 * order, or to send the link again. The database checks the order is still waiting.
 */
export const requestCustomerConfirmation = authedAction({
  schema: z.object({ jobId: z.string().uuid(), orderNumber: z.string().regex(/^ORD-\d+$/) }),
  roles: ['owner', 'admin', 'dispatcher', 'office'],
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase.rpc('request_customer_confirmation', { p_job_id: input.jobId });
    if (error) throw error;
    const queued = Boolean((data as { queued?: boolean } | null)?.queued);
    log('info', 'confirm_request', 'send_now', { jobId: input.jobId, queued });
    if (queued) {
      after(() =>
        processNotificationDeliveries().catch((e) => log('error', 'confirm_request', 'sender_failed', errorFields(e))),
      );
    }
    revalidatePath(`/orders/${input.orderNumber}`);
    return { queued };
  },
});
