'use client';

import { format, parseISO } from 'date-fns';
import { Check, CheckCheck, Clock, FileText, GripVertical, Moon, TriangleAlert, Zap } from 'lucide-react';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { clockFromHour } from '@/features/orders/mappers';
import { timezoneShort } from '@/lib/us-timezones';
import { cn } from '@/lib/utils';

import { BookedByBadge } from './booked-by-badge';
import { LiveBadge } from './live-badge';
import type { LiveState, StageTone } from './live-status';
import type { ScheduleBooking } from './schedule-types';

/**
 * What a pour card shows follows the card's real width in pixels (a CSS container query), not its hours,
 * so a 1-hour pour shows the same on every job and a wide screen simply gets the fuller card sooner.
 *
 *   under 88px   (a half-hour pour on a laptop): yards, operator dot, start time
 *   88px+        (1 to 1.5 hours): customer, short yards, operator "Jordan M.", "7:00–8:30"
 *   200px+       (about 2 hours): operator pill and a short status ("Late")
 *   280px+       (about 2.5 hours and up): everything: grip, ticket words, full yards, full status, site
 *
 * Whatever is hidden is still in the card's tooltip, and a late job keeps its red ring at every size.
 */
function withoutPeriod(clock: string): string {
  return clock.replace(/ (AM|PM)$/, '');
}

function shortName(name: string): string {
  const [first, second] = name.split(' ');
  return second ? `${first} ${second[0]}.` : first;
}

interface TimelineCardContentProps {
  booking: ScheduleBooking;
  overlap: ScheduleBooking | null;
  live: LiveState;
  stage: string;
  tone: StageTone;
  /** "20 yards" / "15 m³": shown on wide cards. */
  yardsLong: string;
  /** "20y" / "15m": shown on narrower cards. */
  yardsShort: string;
  /** "7:00 - 8:30 AM": the pour time on wider cards. */
  timeLabel: string;
  /** The schedule board's active timezone; when a job differs, a short TZ badge ("CT") is shown. */
  boardTimezone?: string;
}

export function TimelineCardContent({
  booking,
  overlap,
  live,
  stage,
  tone,
  yardsLong,
  yardsShort,
  timeLabel,
  boardTimezone,
}: TimelineCardContentProps) {
  const showTzBadge = Boolean(booking.timezone && boardTimezone && booking.timezone !== boardTimezone);
  const tzBadge = showTzBadge && booking.timezone ? timezoneShort(booking.timezone) : null;
  const start = withoutPeriod(clockFromHour(booking.pourHour));
  const end = withoutPeriod(clockFromHour(booking.pourHour + booking.pourHours));
  // The after-midnight card of an overnight order: it began the day before.
  const carriedFrom = booking.continuesFromDay ? format(parseISO(booking.continuesFromDay), 'EEE') : null;
  // An overnight order says its whole night in one chip: "10:00 PM → 1:30 AM Sat", or on the
  // next day's card "Fri 10:00 PM → 1:30 AM".
  const night = booking.endsNextDay ? overnightLabels(booking.endsNextDay, booking.pourTimeLabel ?? '', carriedFrom) : null;
  const dotClass = cn(
    'h-1.5 w-1.5 shrink-0 rounded-full',
    !booking.operator && 'bg-rose-500',
    booking.operator && booking.dispatchStatus === 'dispatched' && 'bg-emerald-500',
    booking.operator && booking.dispatchStatus !== 'dispatched' && 'bg-amber-500',
  );

  return (
    <div
      className={cn(
        'flex h-full w-full min-w-0 flex-col justify-between',
        'items-center px-0.5 py-1.5 @min-[88px]:items-stretch @min-[88px]:p-1.5 @min-[200px]:p-2 @min-[280px]:p-2.5',
      )}
    >
      {/* Row 1: customer and yards */}
      <div className="flex min-w-0 items-center justify-center gap-1 @min-[88px]:justify-between">
        <div className="flex min-w-0 items-center gap-1 @min-[88px]:flex-1">
          {!carriedFrom && (
            <GripVertical className="hidden h-3.5 w-3.5 shrink-0 opacity-60 hover:opacity-100 @min-[280px]:block" />
          )}
          <span className="hidden min-w-0 truncate text-xs font-bold leading-tight @min-[88px]:inline @min-[200px]:text-sm">
            {booking.customerName}
          </span>
          {booking.linesOnSite && <Zap className="h-3 w-3 shrink-0 text-red-600 @min-[200px]:h-3.5 @min-[200px]:w-3.5" aria-label="Power lines on site" />}
        </div>
        {overlap && (
          <Tooltip>
            <TooltipTrigger
              render={
                <span
                  aria-label={`Overlaps ${overlap.customerName}`}
                  className="inline-flex shrink-0 items-center gap-0.5 rounded bg-red-600 px-1 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
                />
              }
            >
              <TriangleAlert className="h-3.5 w-3.5" />
              <span className="hidden @min-[280px]:inline">Overlap</span>
            </TooltipTrigger>
            <TooltipContent side="top">
              Overlaps {overlap.customerName} ({overlap.orderNumber})
            </TooltipContent>
          </Tooltip>
        )}
        {booking.hasTicket && (
          <span
            className="hidden shrink-0 items-center gap-0.5 rounded border border-sky-300/80 bg-sky-100 px-1 py-0.2 text-[9px] font-bold text-sky-800 shadow-2xs @min-[200px]:inline-flex"
            title={booking.ticketStatus === 'Reviewed' ? 'Ticket reviewed' : 'Ticket submitted'}
          >
            <FileText className="h-2.5 w-2.5" />
            <span className="hidden @min-[280px]:inline">{booking.ticketStatus === 'Reviewed' ? 'Reviewed' : 'Ticket'}</span>
          </span>
        )}
        {booking.volumeYards > 0 && (
          <span className="shrink-0 rounded bg-white/90 px-1 py-0.2 text-[10px] font-bold uppercase tracking-wider text-slate-800 shadow-2xs @min-[280px]:px-1.5 @min-[280px]:py-0.5 @min-[280px]:text-xs">
            <span className="@min-[280px]:hidden">{yardsShort}</span>
            <span className="hidden @min-[280px]:inline">{yardsLong}</span>
          </span>
        )}
      </div>

      {/* Row 2: operator and live status */}
      <div className="flex min-w-0 items-center gap-1 text-[11px] @min-[200px]:hidden">
        <span className={cn(dotClass, booking.operator && booking.dispatchStatus !== 'dispatched' && 'animate-pulse')} />
        <span className="hidden min-w-0 truncate font-semibold text-slate-700 @min-[88px]:inline">
          {booking.operator ? shortName(booking.operator) : 'No op'}
        </span>
        <BookedByBadge branch={booking.bookedByBranch} fitCard className="hidden shrink-0 @min-[88px]:inline-flex @min-[200px]:hidden" />
      </div>
      <div className="hidden min-w-0 items-center gap-1.5 text-xs @min-[200px]:flex">
        <OperatorPill booking={booking} />
        {live !== 'idle' && (
          <>
            <span className="@min-[280px]:hidden">
              <LiveBadge tone={tone} label={live === 'late' ? 'Late' : stage} />
            </span>
            <span className="hidden @min-[280px]:inline">
              <LiveBadge tone={tone} label={stage} />
            </span>
          </>
        )}
      </div>

      {/* Row 3: pour time, another branch's name, then the site on the widest cards */}
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className={cn(
            'inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-bold @min-[88px]:rounded @min-[88px]:px-1 @min-[200px]:hidden',
            night ? 'text-slate-800 @min-[88px]:bg-slate-800 @min-[88px]:text-white' : 'text-slate-700 @min-[88px]:bg-white/80',
          )}
        >
          {night && <Moon className="h-2.5 w-2.5 shrink-0 text-amber-300" />}
          <span className="@min-[88px]:hidden">{night ? night.tiny : start}</span>
          <span className="hidden @min-[88px]:inline">{night ? night.short : `${start}–${end}`}</span>
          {/* Another branch's zone: say so on small cards too, so 7:00 is not read as the office's 7:00. */}
          {tzBadge && <span className="ml-0.5 hidden text-[9px] uppercase @min-[88px]:inline">{tzBadge}</span>}
        </span>
        <span
          className={cn(
            'hidden shrink-0 items-center gap-1 rounded px-1 text-[11px] font-semibold @min-[200px]:flex',
            night ? 'bg-slate-800 py-0.5 text-white shadow-2xs @min-[280px]:px-1.5' : 'bg-white/70 text-slate-700',
          )}
          title={night ? `Overnight: ends ${booking.endsNextDay}` : undefined}
        >
          {night ? <Moon className="inline h-3 w-3 text-amber-300" /> : <Clock className="inline h-3 w-3" />}
          {night ? night.full : timeLabel}
          {tzBadge && (
            <span className="ml-0.5 rounded bg-slate-200/80 px-1 text-[9px] font-bold uppercase text-slate-700">
              {tzBadge}
            </span>
          )}
        </span>
        <BookedByBadge branch={booking.bookedByBranch} fitCard className="hidden @min-[200px]:inline-flex" />
        <span className="hidden min-w-0 truncate text-xs font-medium text-slate-700 @min-[280px]:inline">{booking.jobSiteName}</span>
      </div>
    </div>
  );
}

/** The operator pill on wider cards: red with no operator, dashed amber while a draft, green once dispatched (a double check once acknowledged). */
function OperatorPill({ booking }: { booking: ScheduleBooking }) {
  if (!booking.operator) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.2 text-[11px] font-bold text-rose-700 shadow-2xs">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
        <span className="truncate">No Operator</span>
      </span>
    );
  }
  if (booking.dispatchStatus === 'dispatched') {
    return (
      <span className="inline-flex min-w-0 items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.2 text-[11px] font-bold text-emerald-800 shadow-2xs">
        {booking.acknowledgedAt ? (
          <CheckCheck className="h-3 w-3 shrink-0 text-emerald-600" aria-label="Acknowledged" />
        ) : (
          <Check className="h-2.5 w-2.5 shrink-0 text-emerald-600" aria-label="Dispatched" />
        )}
        <span className="truncate">{booking.operator}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-1 rounded border border-dashed border-amber-300 bg-amber-50 px-1.5 py-0.2 text-[11px] font-bold text-amber-900 shadow-2xs">
      <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-500" />
      <span className="truncate">{booking.operator}</span>
      <span className="text-[10px] font-normal opacity-75">Draft</span>
    </span>
  );
}

/**
 * The time labels of an overnight order, from where it ends ("Sat 1:30 AM") and its pour start
 * ("10:00 PM"). `fromDay` is set on the next day's card ("Fri"): that card names the start day instead.
 */
function overnightLabels(endsNextDay: string, pourTime: string, fromDay: string | null) {
  const [endDay, ...clock] = endsNextDay.split(' ');
  const endClock = clock.join(' ');
  if (fromDay) {
    return { tiny: fromDay, short: `Until ${endClock}`, full: `${fromDay} ${pourTime} → ${endClock}` };
  }
  return { tiny: endDay, short: `${pourTime} → ${endDay}`, full: `${pourTime} → ${endClock} ${endDay}` };
}
