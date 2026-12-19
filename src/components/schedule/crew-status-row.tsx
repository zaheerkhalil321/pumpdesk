'use client';

import { Radio } from 'lucide-react';

import { LiveBadge } from '@/components/schedule/live-badge';
import { liveStateOf, stageLabelOf, stageToneOf } from '@/components/schedule/live-status';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { useBoardClock } from '@/components/schedule/use-board-clock';

/** What the crew is doing now, in the order's quick view: one line under the header. */
function crewSentence(booking: ScheduleBooking): string {
  switch (booking.fieldStatus) {
    case 'at_shop':
      return 'At the shop, not left yet';
    case 'en_route':
      return 'Driving to the job site';
    case 'on_site':
      return 'On site, not pumping yet';
    case 'pumping':
      return 'Pumping now';
    case 'washout':
      return 'Finished pumping, cleaning up';
    case 'returning':
      return booking.nextJobNumber ? `Driving to the next job, ${booking.nextJobNumber}` : 'Left the site';
    case 'done':
      return 'Finished';
    default:
      return 'Not on site yet';
  }
}

/**
 * The crew's live stage in the order's quick view, with when it started, e.g.
 * "Pumping · Pumping now since 9:40 AM". Nothing before the crew has moved, unless they are late.
 */
export function CrewStatusRow({ booking, timezone }: { booking: ScheduleBooking; timezone: string }) {
  const now = useBoardClock(timezone);
  const live = liveStateOf(booking, now);
  if (live === 'idle') return null;

  const since = booking.fieldStatusSince && live !== 'late' ? ` since ${booking.fieldStatusSince}` : '';
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
      <Radio className="h-4 w-4 shrink-0 text-slate-400" />
      <LiveBadge tone={stageToneOf(booking, live)} label={stageLabelOf(booking, live)} />
      <span className="min-w-0 truncate font-medium text-slate-700">
        {crewSentence(booking)}
        {since}
      </span>
    </div>
  );
}
