import { CalendarDays, MapPin, Signpost } from 'lucide-react';

import { SiteMap } from '@/components/confirm/site-map';
import type { ConfirmationDetails } from '@/features/confirmations/types';

function Fact({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand">
        <Icon className="h-4 w-4" />
      </span>
      <span className="pt-1 text-[15px] font-semibold leading-snug text-slate-900">{children}</span>
    </li>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-sm font-medium text-slate-500">{label}</dt>
      <dd className="text-right text-[15px] font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

/** The pour the customer is confirming: where and when, the map, the times, and the extra details. */
export function PourDetails({ details }: { details: ConfirmationDetails }) {
  const hasMap = details.latitude !== null && details.longitude !== null;
  const extras = [details.supplier, details.pourType].filter((v): v is string => Boolean(v));
  return (
    <div className="space-y-5">
      <ul className="space-y-3">
        {details.jobName && <Fact icon={Signpost}>{details.jobName}</Fact>}
        <Fact icon={CalendarDays}>{details.whenLabel}</Fact>
        <Fact icon={MapPin}>{details.siteLabel}</Fact>
      </ul>

      {hasMap ? (
        <SiteMap latitude={details.latitude as number} longitude={details.longitude as number} address={details.siteLabel} />
      ) : (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(details.siteLabel)}`}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex text-sm font-semibold text-brand hover:underline"
        >
          Get directions
        </a>
      )}

      <dl className="divide-y divide-slate-100 border-y border-slate-100">
        <Row label="Pump" value={details.pumpSize} />
        <Row label="Pump on site by" value={details.arriveBy} />
        <Row label="Pour time" value={details.pourTime} />
        <Row label="Order" value={details.jobNumber} />
      </dl>

      {(extras.length > 0 || details.volume) && (
        <div className="flex items-start justify-between gap-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-100">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-bold text-slate-900">Additional details</p>
            {extras.map((line) => (
              <p key={line} className="text-sm text-slate-500">
                {line}
              </p>
            ))}
          </div>
          {details.volume && <p className="shrink-0 text-sm font-semibold text-slate-700">{details.volume}</p>}
        </div>
      )}
    </div>
  );
}
