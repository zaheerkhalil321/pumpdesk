'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertTriangle, Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  getOrderConfirmationStatus,
  requestCustomerConfirmation,
} from '@/features/confirmations/server/dashboard-actions';
import { reportAction } from '@/lib/action-feedback';
import { cn } from '@/lib/utils';

interface SendConfirmationButtonProps {
  jobId: string;
  orderNumber: string;
  timezone: string;
  /** When known from the page load; if omitted or null, the server is checked before sending. */
  sentAt?: string | null;
  className?: string;
}

/**
 * Manually texts the job contact asking them to confirm the pour.
 * Always checks whether a confirmation text was already sent and alerts dispatch BEFORE resending.
 */
export function SendConfirmationButton({
  jobId,
  orderNumber,
  timezone,
  sentAt,
  className,
}: SendConfirmationButtonProps) {
  const router = useRouter();
  const [busy, startBusy] = useTransition();
  const [confirmSentAt, setConfirmSentAt] = useState<string | null>(null);

  const sendNow = () =>
    startBusy(async () => {
      const result = await requestCustomerConfirmation({ jobId, orderNumber });
      if (!reportAction(result, { entity: 'order', refresh: () => router.refresh() })) return;
      setConfirmSentAt(null);
      if (result.data.queued) {
        toast.success('Confirmation request sent', {
          description: 'The job contact gets a text with the link.',
        });
      } else {
        toast.error('Not sent', {
          description: 'The order has no phone number, or confirmation texts are turned off.',
        });
      }
      router.refresh();
    });

  const handleClick = () => {
    if (sentAt) {
      setConfirmSentAt(sentAt);
      return;
    }
    startBusy(async () => {
      const statusResult = await getOrderConfirmationStatus({ jobId });
      if (!reportAction(statusResult, { entity: 'order', refresh: () => router.refresh() })) return;
      if (statusResult.data.sentAt) {
        setConfirmSentAt(statusResult.data.sentAt);
        return;
      }
      const result = await requestCustomerConfirmation({ jobId, orderNumber });
      if (!reportAction(result, { entity: 'order', refresh: () => router.refresh() })) return;
      if (result.data.queued) {
        toast.success('Confirmation request sent', {
          description: 'The job contact gets a text with the link.',
        });
      } else {
        toast.error('Not sent', {
          description: 'The order has no phone number, or confirmation texts are turned off.',
        });
      }
      router.refresh();
    });
  };

  const formattedSentAt = confirmSentAt
    ? formatInTimeZone(confirmSentAt, timezone, "MMM d 'at' h:mm a")
    : null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={handleClick}
        className={cn('h-9 w-full gap-2 rounded-lg text-xs font-semibold', className)}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
        {busy ? 'Sending...' : sentAt ? 'Send confirmation text again' : 'Send confirmation text'}
      </Button>

      <AlertDialog open={Boolean(confirmSentAt)} onOpenChange={(open) => !busy && !open && setConfirmSentAt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-orange-50 text-orange-600">
              <AlertTriangle />
            </AlertDialogMedia>
            <AlertDialogTitle>Confirmation text already sent</AlertDialogTitle>
            <AlertDialogDescription>
              A confirmation text for {orderNumber} was already sent
              {formattedSentAt ? ` on ${formattedSentAt}` : ''}. Do you want to send another one?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={sendNow} disabled={busy}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Send again
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
