'use client';

import { useEffect, useState } from 'react';
import { Banknote, FileCheck, Loader2, Maximize2 } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getTicketCheckPhotoUrl } from '@/features/tickets/server/actions';
import type { TicketPaymentMethod } from '@/features/tickets/types';

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export function formatTicketPaymentLabel(
  method: TicketPaymentMethod,
  amount: number | null,
  checkNumber: string | null,
): string {
  if (method === 'none') return 'None';
  const amountText = amount !== null ? currencyFormatter.format(amount) : null;
  if (method === 'cash') {
    return amountText ? `Cash · ${amountText}` : 'Cash';
  }
  const checkHead = checkNumber ? `Check #${checkNumber}` : 'Check';
  return amountText ? `${checkHead} · ${amountText}` : checkHead;
}

interface TicketPaymentProps {
  ticketId: string;
  orderNumber: string;
  paymentMethod: TicketPaymentMethod;
  paymentAmount: number | null;
  checkNumber: string | null;
  hasCheckPhoto: boolean;
}

/**
 * Payment collected on site: "None", "Cash · $250.00", or "Check #1042 · $250.00" with a
 * clickable check photo thumbnail that opens full-size in a dialog.
 */
export function TicketPayment({
  ticketId,
  orderNumber,
  paymentMethod,
  paymentAmount,
  checkNumber,
  hasCheckPhoto,
}: TicketPaymentProps) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const needsPhoto = paymentMethod === 'check' && hasCheckPhoto;
  const [refreshing, setRefreshing] = useState(needsPhoto);
  const [failed, setFailed] = useState(false);

  // The link to the photo is made when the ticket is opened, not for every ticket in the list.
  useEffect(() => {
    if (!needsPhoto) return;
    let isGone = false;
    void getTicketCheckPhotoUrl({ ticketId }).then((result) => {
      if (isGone) return;
      setRefreshing(false);
      if (result.ok) setPhotoUrl(result.data.url);
      else setFailed(true);
    });
    return () => {
      isGone = true;
    };
  }, [needsPhoto, ticketId]);

  const label = formatTicketPaymentLabel(paymentMethod, paymentAmount, checkNumber);

  if (paymentMethod === 'none') {
    return <p className="text-xs text-slate-500">None</p>;
  }

  const refreshPhoto = async () => {
    setRefreshing(true);
    setFailed(false);
    const result = await getTicketCheckPhotoUrl({ ticketId });
    setRefreshing(false);
    if (result.ok) setPhotoUrl(result.data.url);
    else setFailed(true);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-900">
          {paymentMethod === 'cash' ? (
            <Banknote className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          ) : (
            <FileCheck className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          )}
          <span className="truncate tabular-nums">{label}</span>
        </div>

        {paymentMethod === 'check' && hasCheckPhoto && !photoUrl && (
          <button
            type="button"
            onClick={() => void refreshPhoto()}
            disabled={refreshing}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 print:hidden"
          >
            {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {refreshing ? 'Loading photo' : 'Load photo'}
          </button>
        )}
      </div>

      {paymentMethod === 'check' && hasCheckPhoto && photoUrl && (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="group relative block overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          aria-label={`View check photo for ${orderNumber}`}
        >
          {/* Signed link to a private file, so next/image optimization does not apply. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={`Check photo for ${orderNumber}`}
            onError={() => {
              setPhotoUrl(null);
              setFailed(true);
            }}
            className="h-28 w-44 object-cover"
          />
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/65 px-2 py-1 text-[11px] font-semibold text-white opacity-90 transition-opacity group-hover:opacity-100 print:hidden">
            <Maximize2 className="h-3 w-3" aria-hidden="true" />
            View check
          </span>
        </button>
      )}

      {failed && (
        <p className="text-xs font-medium text-red-600">
          Couldn&apos;t load the check photo. Try again in a moment.
        </p>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>Check photo attached to order {orderNumber}</DialogDescription>
          </DialogHeader>
          {photoUrl && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoUrl}
                alt={`Check photo for ${orderNumber}`}
                className="max-h-[75vh] w-full object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
