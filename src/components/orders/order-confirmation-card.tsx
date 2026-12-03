'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { formatInTimeZone } from 'date-fns-tz';
import { CheckCircle2, ClipboardCheck, Send, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { requestCustomerConfirmation } from '@/features/confirmations/server/dashboard-actions';
import type { OrderConfirmationStatus } from '@/features/confirmations/server/queries';
import { reportAction } from '@/lib/action-feedback';

interface OrderConfirmationCardProps {
  jobId: string;
  orderNumber: string;
  /** The order's status as the order page shows it, e.g. "Pending". */
  status: string;
  timezone: string;
  confirmation: OrderConfirmationStatus;
}

/**
 * Customer confirmation on the order page: whether the link went out and what the customer answered,
 * plus "Send confirmation request" while the order is still waiting.
 */
export function OrderConfirmationCard({ jobId, orderNumber, status, timezone, confirmation }: OrderConfirmationCardProps) {
  const router = useRouter();
  const [sending, startSending] = useTransition();
  const waiting = status === 'Pending' || status === 'Inspection Pending';
  const at = (iso: string) => formatInTimeZone(iso, timezone, "MMM d 'at' h:mm a");

  const send = () =>
    startSending(async () => {
      const result = await requestCustomerConfirmation({ jobId, orderNumber });
      if (!reportAction(result, { entity: 'order', refresh: () => router.refresh() })) return;
      if (result.data.queued) toast.success('Confirmation request sent', { description: 'The job contact gets a text with the link.' });
      else toast.error('Not sent', { description: 'The order has no phone number, or confirmation texts are turned off.' });
      router.refresh();
    });

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <ShieldCheck className="h-4 w-4 text-muted-foreground" />
        Customer confirmation
      </h2>

      {confirmation.answeredAt && confirmation.answer === 'confirmed' ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Confirmed by the customer {at(confirmation.answeredAt)}
        </p>
      ) : confirmation.answeredAt && confirmation.answer === 'inspection' ? (
        <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">
          <ClipboardCheck className="h-4 w-4 shrink-0" />
          Customer is waiting on inspection ({at(confirmation.answeredAt)})
        </p>
      ) : confirmation.sentAt ? (
        <p className="text-xs text-muted-foreground">Link sent {at(confirmation.sentAt)}. No answer yet.</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {waiting
            ? 'The link goes out automatically at 8 AM the day before, for orders booked before then.'
            : 'No confirmation link was sent for this order.'}
        </p>
      )}

      {waiting && (
        <Button
          type="button"
          variant="outline"
          disabled={sending}
          onClick={send}
          className="h-9 w-full gap-2 rounded-lg text-xs font-semibold"
        >
          <Send className="h-3.5 w-3.5" />
          {sending ? 'Sending...' : confirmation.sentAt ? 'Send the link again' : 'Send confirmation request now'}
        </Button>
      )}
    </div>
  );
}
