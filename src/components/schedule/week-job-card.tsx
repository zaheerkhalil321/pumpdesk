'use client';

import { CheckCheck, HardHat, Truck, Zap } from 'lucide-react';

import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import { BookedByBadge } from '@/components/schedule/booked-by-badge';
import { BookingLiveBadge } from '@/components/schedule/booking-live-badge';
import { firstName } from '@/features/orders/week';
import { cn } from '@/lib/utils';
import type { DispatchStatus, ScheduleBooking } from '@/components/schedule/schedule-types';

/** Each dispatch state tints the whole card lightly, and its time pill a step stronger. */
const STATUS_LOOK: Record<DispatchStatus, { label: string; card: string; pill: string }> = {
  dispatched: {
    label: 'Dispatched',
    card: 'border-emerald-200 bg-emerald-50/70 hover:border-emerald-300 hover:bg-emerald-50',
    pill: 'bg-emerald-100 text-emerald-800',
  },
  draft: {
    label: 'Draft',
    card: 'border-amber-200 bg-amber-50/70 hover:border-amber-300 hover:bg-amber-50',
    pill: 'bg-amber-100 text-amber-800',
  },
  unassigned: {
    label: 'Needs operator',
    card: 'border-rose-200 bg-rose-50/70 hover:border-rose-300 hover:bg-rose-50',
    pill: 'bg-rose-100 text-rose-800',
  },
};

/**
 * One job in the week view. The card's light tint says where dispatch stands; the time sits in a pill of the same
 * color with the yards; then customer, site, and a bottom row with the pump and operator.
 */
export function WeekJobCard({ booking, onClick }: { booking: ScheduleBooking; onClick: (booking: ScheduleBooking) => void }) {
  const volume = useVolumeUnit();
  const operator = firstName(booking.operator);
  const status = booking.dispatchStatus ?? 'unassigned';
  const look = STATUS_LOOK[status];
  const site = booking.jobName || booking.jobSiteName;

  return (
    <button
      type="button"
      onClick={() => onClick(booking)}
      title={`${booking.pourTimeLabel ?? ''} ${booking.customerName} - ${site} (${booking.acknowledgedAt ? `Acknowledged ${booking.acknowledgedAt}` : look.label})`}
      className={cn(
        'w-full cursor-pointer rounded-xl border px-2.5 py-2 text-left transition-all hover:-translate-y-px hover:shadow-sm active:translate-y-0',
        look.card,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className={cn('whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums', look.pill)}>
          {booking.pourTimeLabel}
        </span>
        {status === 'draft' && <span className="text-[10.5px] font-semibold text-amber-700">Draft</span>}
        {booking.linesOnSite && <Zap aria-label="Power lines on site" className="h-3.5 w-3.5 shrink-0 text-red-600" />}
        {booking.volumeYards > 0 && (
          <span className="ml-auto shrink-0 whitespace-nowrap text-[11px] font-bold text-foreground">
            {volume.short(booking.volumeYards)}
          </span>
        )}
      </div>

      <p className="mt-1.5 truncate text-[13px] font-bold leading-snug text-foreground">{booking.customerName}</p>
      <p className="truncate text-xs text-muted-foreground">{site}</p>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold',
            booking.pumpCode ? 'bg-brand-light text-brand' : 'bg-rose-100 text-rose-700',
          )}
        >
          <Truck className="h-3 w-3 shrink-0" />
          {booking.pumpCode || 'No pump'}
        </span>
        <span className={cn('inline-flex items-center gap-1 whitespace-nowrap', operator ? 'text-foreground' : 'font-semibold text-rose-700')}>
          <HardHat className={cn('h-3 w-3 shrink-0', operator ? 'text-orange-500' : 'text-rose-600')} />
          {operator || 'No operator'}
          {booking.acknowledgedAt && <CheckCheck className="h-3 w-3 shrink-0 text-emerald-600" aria-label="Acknowledged" />}
        </span>
        <BookingLiveBadge booking={booking} />
        <BookedByBadge branch={booking.bookedByBranch} />
      </div>
    </button>
  );
}
