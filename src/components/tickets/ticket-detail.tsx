'use client';

import Link from 'next/link';
import { formatInTimeZone } from 'date-fns-tz';
import { ArrowUpRight, Printer } from 'lucide-react';

import { TicketPayment } from '@/components/tickets/ticket-payment';
import { TicketReviewButton } from '@/components/tickets/ticket-review-button';
import { TicketSignature } from '@/components/tickets/ticket-signature';
import { TicketStatusBadge } from '@/components/tickets/ticket-status-badge';
import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import type { TicketItem } from '@/features/tickets/types';
import { hoursOverMinimum, setupMinutes } from '@/features/tickets/utils';
import { cn } from '@/lib/utils';

/** "7:05 AM" in the order's timezone, or a dash when the step was not recorded. */
function clock(iso: string | null, timezone: string): string {
  return iso ? formatInTimeZone(iso, timezone, 'h:mm a') : '—';
}

/** Minutes between two ISO timestamps, or null if missing/invalid. */
function minutesBetween(startIso: string | null, endIso: string | null): number | null {
  if (!startIso || !endIso) return null;
  const diff = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(diff) || diff <= 0) return null;
  return Math.round(diff / 60_000);
}

/** 75 -> "1h 15m", 14 -> "14m". */
function shortDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

interface TicketDetailProps {
  ticket: TicketItem;
  /** "modal" renders flush sections for the centered modal; "card" includes top status + actions for /orders/[id]. */
  variant?: 'modal' | 'card';
  /** Shows the link to the order page in card mode; off when already on it. */
  showOrderLink?: boolean;
}

/** Unified work ticket document body: visual pour timeline, volume & hose, extras, notes, and customer signature. */
export function TicketDetail({
  ticket,
  variant = 'card',
  showOrderLink = true,
}: TicketDetailProps) {
  const volume = useVolumeUnit();
  const tz = ticket.timezone;

  const yardsDiff =
    ticket.yardsPumped === null
      ? null
      : Math.round((ticket.yardsPumped - ticket.estimatedYards) * 10) / 10;

  const pumpMinutes = minutesBetween(ticket.startedPourAt, ticket.finishedPourAt);
  const onSiteMinutes = minutesBetween(ticket.onSiteStartAt, ticket.departedAt);
  const overMinimum = hoursOverMinimum(ticket.onSiteHours, ticket.minimumHours);
  // An early operator's time before the arrive-by time is left out of Total on site and Setup / wait.
  const countedFromArriveBy = Boolean(ticket.arrivedAt && ticket.onSiteStartAt !== ticket.arrivedAt);
  const waitMinutes = setupMinutes(ticket.arrivedAt, ticket.onSiteStartAt, ticket.startedPourAt);
  const isLongWait = waitMinutes !== null && waitMinutes >= 45;

  const hasHose =
    (ticket.hose3inFt !== null && ticket.hose3inFt > 0) ||
    (ticket.hose4inFt !== null && ticket.hose4inFt > 0);

  const sectionPad = variant === 'modal' ? 'px-5 py-4 sm:px-6' : 'py-4';
  const leftColPad = variant === 'modal' ? 'px-5 py-4 sm:px-6' : 'py-4 sm:pr-5';
  const rightColPad = variant === 'modal' ? 'px-5 py-4 sm:px-6' : 'py-4 sm:pl-5';

  const steps = [
    { label: 'Arrived', value: clock(ticket.arrivedAt, tz), active: false, recorded: Boolean(ticket.arrivedAt) },
    { label: 'Pour started', value: clock(ticket.startedPourAt, tz), active: true, recorded: Boolean(ticket.startedPourAt) },
    { label: 'Pour finished', value: clock(ticket.finishedPourAt, tz), active: true, recorded: Boolean(ticket.finishedPourAt) },
    { label: 'Left site', value: clock(ticket.departedAt, tz), active: false, recorded: Boolean(ticket.departedAt) },
  ];

  return (
    <div className={cn('divide-y divide-slate-100', variant === 'card' && 'space-y-0')}>
      {/* Card-mode status & actions bar (Modal mode renders these in its header & sticky footer) */}
      {variant === 'card' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <TicketStatusBadge state={ticket.state} cancelled={ticket.orderCancelled} />
            {ticket.submittedAt && (
              <span className="text-xs text-slate-500">
                Turned in {formatInTimeZone(ticket.submittedAt, tz, 'MMM d, h:mm a')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 print:hidden">
            {showOrderLink && (
              <Link
                href={`/orders/${ticket.orderNumber}`}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
              >
                Open order
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" />
              Print
            </button>
            <TicketReviewButton ticket={ticket} className="h-8 gap-1.5 px-3 text-xs font-semibold" />
          </div>
        </div>
      )}

      {/* In-progress notice */}
      {ticket.state === 'in_progress' && (
        <div className={sectionPad}>
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">{ticket.operatorName}</span> is still filling in this ticket.
            It can be reviewed once it is turned in.
          </p>
        </div>
      )}

      {/* Section 1: Times on site */}
      <section className={sectionPad}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-500">Times on site</h3>
          {isLongWait && (
            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
              Long wait ({shortDuration(waitMinutes)})
            </span>
          )}
        </div>

        {/* Desktop & Tablet: Horizontal 4-step timeline with exact edge-to-edge connectors */}
        <div className="hidden grid-cols-4 sm:grid">
          {steps.map((step, i) => (
            <div key={step.label} className="flex min-w-0 flex-col items-start">
              <div className="mb-1.5 flex w-full items-center">
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 bg-white',
                    step.active
                      ? 'border-brand bg-brand-light'
                      : step.recorded
                        ? 'border-slate-400'
                        : 'border-slate-200',
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      step.active
                        ? 'bg-brand'
                        : step.recorded
                          ? 'bg-slate-400'
                          : 'bg-slate-200',
                    )}
                  />
                </span>
                {i < steps.length - 1 && (
                  <div
                    className={cn(
                      'h-0.5 flex-1',
                      i === 1 ? 'bg-brand' : 'bg-slate-200',
                    )}
                    aria-hidden="true"
                  />
                )}
              </div>
              <span className="whitespace-nowrap pr-2 text-xs text-slate-500">{step.label}</span>
              <span className="mt-0.5 whitespace-nowrap pr-2 text-sm font-bold tabular-nums text-slate-900">
                {step.value}
              </span>
            </div>
          ))}
        </div>

        {/* Mobile: Compact vertical timeline so times never collide */}
        <div className="space-y-2.5 sm:hidden">
          {steps.map((step) => (
            <div key={step.label} className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-slate-600">
                <span
                  className={cn(
                    'h-2.5 w-2.5 rounded-full border-2',
                    step.active
                      ? 'border-brand bg-brand'
                      : step.recorded
                        ? 'border-slate-400 bg-white'
                        : 'border-slate-200 bg-white',
                  )}
                />
                {step.label}
              </span>
              <span className="text-sm font-bold tabular-nums text-slate-900">{step.value}</span>
            </div>
          ))}
        </div>

        {/* Duration KPI Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50 p-3">
          <div className="min-w-0">
            <span className="block text-xs text-slate-500">Pump hours</span>
            <span className="mt-0.5 block text-sm font-bold tabular-nums text-slate-900">
              {ticket.pumpHours === null ? '—' : `${ticket.pumpHours} h`}
              {pumpMinutes !== null && (
                <span className="ml-1 text-xs font-normal text-slate-400">
                  ({shortDuration(pumpMinutes)})
                </span>
              )}
            </span>
          </div>
          <div className="min-w-0">
            <span className="block text-xs text-slate-500">Total on site</span>
            <span className="mt-0.5 block text-sm font-bold tabular-nums text-slate-900">
              {ticket.onSiteHours === null ? '—' : `${ticket.onSiteHours} h`}
              {onSiteMinutes !== null && (
                <span className="ml-1 text-xs font-normal text-slate-400">
                  ({shortDuration(onSiteMinutes)})
                </span>
              )}
            </span>
            {overMinimum !== null && (
              <span className="mt-1 inline-flex rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-600 ring-1 ring-orange-200">
                {overMinimum} {overMinimum === 1 ? 'hr' : 'hrs'} over minimum
              </span>
            )}
            {countedFromArriveBy && (
              <span className="mt-1 block text-[11px] text-slate-400">From the arrive-by time</span>
            )}
          </div>
          <div className="min-w-0">
            <span className="block text-xs text-slate-500">Setup / wait</span>
            <span
              className={cn(
                'mt-0.5 block text-sm font-bold tabular-nums',
                isLongWait ? 'text-amber-700' : 'text-slate-900',
              )}
            >
              {waitMinutes === null ? '—' : shortDuration(waitMinutes)}
            </span>
            {countedFromArriveBy && waitMinutes !== null && (
              <span className="mt-1 block text-[11px] text-slate-400">From the arrive-by time</span>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Volume & hose | Extras & Operator notes */}
      <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {/* Left column: Volume & hose */}
        <section className={cn(leftColPad, 'space-y-3')}>
          <h3 className="text-xs font-semibold text-slate-500">Volume & hose</h3>

          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="block text-xs text-slate-500">Pumped</span>
              <span className="text-lg font-bold tabular-nums text-slate-900">
                {ticket.yardsPumped === null ? '—' : volume.format(ticket.yardsPumped)}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-xs text-slate-500">Estimated</span>
              <span className="text-sm font-semibold tabular-nums text-slate-600">
                {ticket.estimatedYards ? volume.format(ticket.estimatedYards) : '—'}
              </span>
            </div>
          </div>

          {yardsDiff !== null && ticket.estimatedYards > 0 && yardsDiff !== 0 && (
            <p
              className={cn(
                'inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold',
                yardsDiff > 0
                  ? 'border-amber-200/80 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600',
              )}
            >
              {yardsDiff > 0
                ? `+${volume.format(yardsDiff)} over estimate`
                : `${volume.format(Math.abs(yardsDiff))} under estimate`}
            </p>
          )}

          <div className="border-t border-slate-100 pt-2.5">
            {hasHose ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs text-slate-500">3&quot; hose</span>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">
                    {ticket.hose3inFt ? `${ticket.hose3inFt} ft` : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">4&quot; hose</span>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">
                    {ticket.hose4inFt ? `${ticket.hose4inFt} ft` : '—'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No extra hose recorded.</p>
            )}
          </div>
        </section>

        {/* Right column: Extras & Operator notes */}
        <section className={cn(rightColPad, 'space-y-3')}>
          <div>
            <h3 className="mb-2 text-xs font-semibold text-slate-500">Extras</h3>
            {ticket.extras.length ? (
              <div className="flex flex-wrap gap-1.5">
                {ticket.extras.map((extra) => (
                  <span
                    key={extra}
                    className="rounded-md border border-brand/20 bg-brand-light px-2.5 py-1 text-xs font-semibold text-brand"
                  >
                    {extra}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No extras added.</p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-2.5">
            <h3 className="mb-1.5 text-xs font-semibold text-slate-500">Operator notes</h3>
            <p className={cn('whitespace-pre-line text-sm leading-relaxed', ticket.comments ? 'text-slate-700' : 'text-xs text-slate-400')}>
              {ticket.comments || 'No notes from operator.'}
            </p>
          </div>
        </section>
      </div>

      {/* Section 3: Payment */}
      <section className={sectionPad}>
        <h3 className="mb-2 text-xs font-semibold text-slate-500">Payment</h3>
        <TicketPayment
          key={`${ticket.id}-payment`}
          ticketId={ticket.id}
          orderNumber={ticket.orderNumber}
          paymentMethod={ticket.paymentMethod}
          paymentAmount={ticket.paymentAmount}
          checkNumber={ticket.checkNumber}
          hasCheckPhoto={ticket.hasCheckPhoto}
          initialCheckPhotoUrl={ticket.checkPhotoUrl}
        />
      </section>

      {/* Section 4: Customer signature */}
      <section className={sectionPad}>
        <h3 className="mb-2 text-xs font-semibold text-slate-500">Customer signature</h3>
        <TicketSignature
          key={ticket.id}
          ticketId={ticket.id}
          signerName={ticket.signerName}
          hasSignature={ticket.hasSignature}
          signedLabel={ticket.signedAt ? formatInTimeZone(ticket.signedAt, tz, 'MMM d, h:mm a') : null}
          needsReview={ticket.state === 'needs_review'}
          signatureRequired={ticket.signatureRequired}
        />
      </section>
    </div>
  );
}
