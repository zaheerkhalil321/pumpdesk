'use client';

import { useEffect, useRef, useTransition, type ComponentProps } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { useKeepSchedule } from '@/components/schedule/last-schedule';
import { ScheduleBoard } from '@/components/schedule/schedule-board';
import type { PumpLane, ScheduleBooking, ScheduleViewMode } from '@/components/schedule/schedule-types';
import { boardDay, isInWindow, weekKey } from '@/features/orders/board-day';
import { isIsoDay } from '@/lib/date';

/** What the board gets worked out here from the loaded weeks; the rest passes straight through. */
type DerivedProps =
  | 'date'
  | 'view'
  | 'pumps'
  | 'bookablePumps'
  | 'bookings'
  | 'nextDayBookings'
  | 'allBookings'
  | 'allNextDayBookings'
  | 'weekBookings'
  | 'isLoading'
  | 'onNavigate';

interface ScheduleDaysProps extends Omit<ComponentProps<typeof ScheduleBoard>, DerivedProps> {
  /** The day the server loaded the weeks around (yyyy-MM-dd). */
  loadedDate: string;
  /** The days `bookings` covers in full. */
  loadedWindow: { from: string; to: string };
  /** Every order of those days, on every branch. */
  bookings: ScheduleBooking[];
  /** Every pump of the company. */
  pumps: PumpLane[];
  /** Every branch, inactive ones too, for the names on lanes. */
  allBranches: { id: string; name: string }[];
}

const isDate = (value: string | null): value is string => value !== null && isIsoDay(value);
const isView = (value: string | null): value is ScheduleViewMode => value === 'day' || value === 'week' || value === 'list';

/**
 * The schedule's days. The day and the view live in the address, and changing them only changes the address:
 * the orders are already here, so the board shows the day at once. Reaching another week loads the weeks
 * around it in the background, so the next click is instant too.
 */
export function ScheduleDays(props: ScheduleDaysProps) {
  const { loadedDate, ...shown } = props;
  useKeepSchedule(props);
  const router = useRouter();
  const params = useSearchParams();
  const [, startLoading] = useTransition();

  const addressDate = params.get('date');
  const date = isDate(addressDate) ? addressDate : loadedDate;
  const week = weekKey(date);
  const loadedWeek = weekKey(loadedDate);

  // The week being loaded, so a week is asked for once.
  const askedWeek = useRef(loadedWeek);
  useEffect(() => {
    if (week === loadedWeek) {
      askedWeek.current = week;
      return;
    }
    if (askedWeek.current === week) return;
    askedWeek.current = week;
    // Reads the address as it is now, so the answer is centred on the open day.
    startLoading(() => router.refresh());
  }, [week, loadedWeek, router]);

  return <ScheduleDaysView {...shown} date={date} />;
}

/** The board for one of the loaded days, in the view the address asks for. */
export function ScheduleDaysView({
  date,
  loadedWindow,
  bookings,
  pumps,
  allBranches,
  ...board
}: Omit<ScheduleDaysProps, 'loadedDate'> & { date: string }) {
  const addressView = useSearchParams().get('view');
  const view = isView(addressView) ? addressView : null;

  const day = boardDay({
    date,
    bookings,
    pumps,
    branches: allBranches,
    branchId: board.selectedBranchId && board.selectedBranchId !== 'all' ? board.selectedBranchId : null,
    isWeekView: view === 'week',
  });

  return (
    <ScheduleBoard
      {...board}
      date={date}
      view={view}
      pumps={day.lanes}
      bookablePumps={day.bookablePumps}
      bookings={day.bookings}
      nextDayBookings={day.nextDayBookings}
      allBookings={day.allBookings}
      allNextDayBookings={day.allNextDayBookings}
      weekBookings={day.weekBookings}
      isLoading={!isInWindow(loadedWindow, date)}
      onNavigate={(href, how) =>
        how === 'push' ? window.history.pushState(null, '', href) : window.history.replaceState(null, '', href)
      }
    />
  );
}
