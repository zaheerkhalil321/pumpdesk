'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Loader2, PenLine } from 'lucide-react';

import { getTicketSignatureUrl } from '@/features/tickets/server/actions';

interface TicketSignatureProps {
  ticketId: string;
  signerName: string | null;
  hasSignature: boolean;
  /** When it was signed, already formatted for the site's timezone. */
  signedLabel: string | null;
  /** Highlights missing signature in amber when the ticket awaits office review. */
  needsReview?: boolean;
  /** The customer signs work tickets. When they do not, no signature is expected, so none is flagged. */
  signatureRequired?: boolean;
}

/**
 * Who signed, and the signature itself on request. The image sits in a private bucket, so it is
 * fetched through a short-lived link only when someone wants to see it.
 */
export function TicketSignature({
  ticketId,
  signerName,
  hasSignature,
  signedLabel,
  needsReview = false,
  signatureRequired = true,
}: TicketSignatureProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!hasSignature) {
    if (!signatureRequired) {
      return <p className="text-xs text-slate-500">Not needed. This customer does not sign work tickets.</p>;
    }
    if (needsReview) {
      return (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="leading-relaxed">
            <span className="font-semibold">Not signed by customer</span> — confirm with operator or site contact before invoicing.
          </p>
        </div>
      );
    }
    return <p className="text-xs text-slate-500">Not signed by the customer.</p>;
  }

  const show = async () => {
    setLoading(true);
    setFailed(false);
    const result = await getTicketSignatureUrl({ ticketId });
    setLoading(false);
    if (result.ok) setUrl(result.data.url);
    else setFailed(true);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5">
        <div className="min-w-0 text-xs text-slate-600">
          Signed by <span className="font-semibold text-slate-900">{signerName ?? 'the customer'}</span>
          {signedLabel && <span className="text-slate-400"> · {signedLabel}</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <Check className="h-3.5 w-3.5" />
            Signed
          </span>
          {!url && (
            <button
              type="button"
              onClick={() => void show()}
              disabled={loading}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 print:hidden"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PenLine className="h-3.5 w-3.5" />}
              View
            </button>
          )}
        </div>
      </div>

      {url && (
        // A signed link to a private file, so it is not a static asset next/image could optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={`Signature of ${signerName ?? 'the customer'}`}
          onError={() => {
            setUrl(null);
            setFailed(true);
          }}
          className="h-28 w-full rounded-xl border border-slate-200 bg-white p-2 object-contain"
        />
      )}
      {failed && (
        <p className="text-xs font-medium text-red-600">
          Couldn&apos;t load the signature. Try again in a moment.
        </p>
      )}
    </div>
  );
}
