'use client';

import { useCompanyTimezone } from '@/components/providers/timezone-provider';
import { LiveBadge } from '@/components/schedule/live-badge';
import { liveStateOf, stageLabelOf, stageToneOf } from '@/components/schedule/live-status';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { useBoardClock } from '@/components/schedule/use-board-clock';

/**
 * The crew's live stage for one order ("En Route", "Pumping", "To Next Job"), or nothing while idle.
 * `timezone` is the board's; left out, the company's.
 */
export function BookingLiveBadge({ booking, timezone }: { booking: ScheduleBooking; timezone?: string }) {
  const companyTimezone = useCompanyTimezone();
  const now = useBoardClock(timezone ?? companyTimezone);
  const live = liveStateOf(booking, now);
  if (live === 'idle') return null;
  return <LiveBadge tone={stageToneOf(booking, live)} label={stageLabelOf(booking, live)} />;
}
