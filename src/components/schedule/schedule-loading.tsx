'use client';

import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';

import { useLastSchedule } from '@/components/schedule/last-schedule';
import { ScheduleDaysView } from '@/components/schedule/schedule-days';
import { HoldWhileLoading } from '@/components/skeletons/hold-while-loading';
import { ScheduleSkeleton } from '@/components/skeletons/schedule-skeleton';
import { SkeletonPage } from '@/components/skeletons/skeleton-page';
import { todayIn } from '@/features/fleet/mappers';
import { isInWindow } from '@/features/orders/board-day';
import { isIsoDay } from '@/lib/date';

/**
 * While the schedule loads: the board as it was last seen, or the grey boxes the first time. The old board can only
 * be looked at, so nobody books or moves a job on old data; the real one takes its place when it arrives.
 */
export function ScheduleLoading() {
  const params = useSearchParams();
  const last = useLastSchedule(params.get('branch') ?? 'all');
  const asked = params.get('date');
  const date = last && (asked && isIsoDay(asked) ? asked : todayIn(last.timezone));

  if (!last || !date || !isInWindow(last.loadedWindow, date)) {
    return (
      <SkeletonPage label="Loading schedule" className="space-y-4">
        <ScheduleSkeleton />
      </SkeletonPage>
    );
  }
  return (
    <div aria-busy="true" className="relative">
      <HoldWhileLoading />
      <div inert>
        <ScheduleDaysView {...last} date={date} />
      </div>
      <p
        role="status"
        className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
      >
        <Loader2 className="size-3.5 animate-spin" />
        Updating
      </p>
    </div>
  );
}
