import { CalendarDays, Clock, MapPin, Truck } from 'lucide-react';

import type { ConfirmationDetails } from '@/features/confirmations/types';

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-right text-sm font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

/** The pour the customer is confirming. Directions open in a new tab and pass no address on. */
export function PourDetails({ details }: { details: ConfirmationDetails }) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(details.siteLabel)}`;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-brand-light/60 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <CalendarDays className="h-3.5 w-3.5" /> Date
          </p>
          <p className="mt-1 text-sm font-bold text-slate-900">{details.dayLabel}</p>
        </div>
        <div className="rounded-xl bg-brand-light/60 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Clock className="h-3.5 w-3.5" /> Pour time
          </p>
          <p className="mt-1 text-sm font-bold text-slate-900">{details.pourTime}</p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">{details.siteLabel}</p>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-0.5 inline-block text-xs font-semibold text-brand hover:underline"
          >
            Directions
          </a>
        </div>
      </div>

      <dl className="divide-y divide-slate-100">
        <Row label="Order" value={details.jobNumber} />
        <Row label="Pump arrives by" value={details.arriveBy} />
        <Row label="Pour type" value={details.pourType} />
        <Row label="Volume" value={details.volume} />
        <Row label="Pump size" value={details.pumpSize} />
      </dl>

      {details.pumpSize && (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <Truck className="h-3.5 w-3.5" /> Please make sure the site is ready and accessible for the pump.
        </p>
      )}
    </div>
  );
}
