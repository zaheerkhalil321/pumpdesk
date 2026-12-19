'use client';

import { useState } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { CheckCircle2, ClipboardCheck, ShieldCheck } from 'lucide-react';

import { SendConfirmationButton } from '@/components/orders/send-confirmation-button';
import type { OrderConfirmationStatus } from '@/features/confirmations/server/queries';
import { toInstant } from '@/features/orders/mappers';

interface OrderConfirmationCardProps {
  jobId: string;
  orderNumber: string;
  /** The order's status as the order page shows it, e.g. "Pending". */
  status: string;
  /** Pour date as yyyy-MM-dd, used to hide the send button once the pour has passed. */
  serviceDateIso: string;
  /** Pour start clock time, e.g. "8:00 AM". */
  pourTime: string;
  timezone: string;
  confirmation: OrderConfirmationStatus;
}

/**
 * Customer confirmation on the order page: whether the link went out and what the customer answered,
 * plus "Send confirmation text" while the order is still waiting and upcoming.
 */
export function OrderConfirmationCard({
  jobId,
  orderNumber,
  status,
  serviceDateIso,
  pourTime,
  timezone,
  confirmation,
}: OrderConfirmationCardProps) {
  const [nowMs] = useState(() => Date.now());
  const waiting = status === 'Pending';
  const isUpcoming =
    !serviceDateIso || !pourTime || toInstant(serviceDateIso, pourTime, timezone).getTime() > nowMs;
  const at = (iso: string) => formatInTimeZone(iso, timezone, "MMM d 'at' h:mm a");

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
          {waiting && isUpcoming
            ? 'The link goes out automatically at 8 AM the day before, for orders booked before then.'
            : 'No confirmation link was sent for this order.'}
        </p>
      )}

      {waiting && isUpcoming && (
        <SendConfirmationButton
          jobId={jobId}
          orderNumber={orderNumber}
          timezone={timezone}
          sentAt={confirmation.sentAt}
        />
      )}
    </div>
  );
}
