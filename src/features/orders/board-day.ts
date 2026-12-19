import { parseISO } from 'date-fns';

import { withNextLinkedJob } from '@/components/schedule/live-status';
import type { PumpLane, ScheduleBooking } from '@/components/schedule/schedule-types';
import { countsRangeFor } from '@/features/orders/day-counts-range';
import { afterMidnightPart, asLaterThanMidnight, shiftIsoDate } from '@/features/orders/mappers';
import { weekRange } from '@/features/orders/week';

/**
 * The days one load of the schedule covers: the open day's week with the week before and after. Moving
 * between them needs nothing from the server, so a click on a day shows it at once.
 */
export function scheduleWindowFor(date: string): { from: string; to: string } {
  const { from, to } = weekRange(date);
  return { from: shiftIsoDate(from, -7), to: shiftIsoDate(to, 7) };
}

export function isInWindow(window: { from: string; to: string }, date: string): boolean {
  return window.from <= date && date <= window.to;
}

/** The days whose job counts come with a window: every month the calendar can show from inside it. */
export function windowCountsRange(window: { from: string; to: string }): { from: string; to: string } {
  return { from: countsRangeFor(parseISO(window.from)).from, to: countsRangeFor(parseISO(window.to)).to };
}

/**
 * One day out of a list of orders that also holds the days around it. `day` has the orders without a pump
 * too; `carriedOver` is the after-midnight part of the night before; `nextDay` is the next day's orders on
 * this day's hours past midnight (24+), for overlap checks only.
 */
export function dayPartsOf(bookings: readonly ScheduleBooking[], date: string) {
  const before = shiftIsoDate(date, -1);
  const after = shiftIsoDate(date, 1);
  return {
    day: bookings.filter((b) => b.serviceDate === date),
    carriedOver: bookings
      .filter((b) => b.pumpId && b.serviceDate === before)
      .flatMap((b) => afterMidnightPart(b, date) ?? []),
    nextDay: bookings.filter((b) => b.pumpId && b.serviceDate === after).map(asLaterThanMidnight),
  };
}

/**
 * Choosing a branch only narrows the view. A job shows on the board of the branch it is for and on the
 * board of its truck's default branch; a job with neither shows on every board.
 */
export function onBranchBoard<T extends { pumpId?: string | null; branchId?: string | null }>(
  list: readonly T[],
  branchId: string | null,
  homePumpIds: ReadonlySet<string>,
): T[] {
  if (!branchId) return [...list];
  return list.filter((b) => b.branchId === branchId || (b.pumpId ? homePumpIds.has(b.pumpId) : !b.branchId));
}

/**
 * The branch to name on a job as "Booked by": the one it is for, when its truck's default branch is another.
 * Not on that branch's own board, where it is simply one of its jobs.
 */
export function bookedByBranchId(
  booking: { pumpId?: string | null; branchId?: string | null },
  homeBranchByPump: ReadonlyMap<string, string | null | undefined>,
  boardBranchId: string | null,
): string | null {
  const home = booking.pumpId ? homeBranchByPump.get(booking.pumpId) : null;
  if (!booking.branchId || !home || booking.branchId === home || booking.branchId === boardBranchId) return null;
  return booking.branchId;
}

interface BoardDayInput {
  date: string;
  /** Every order of the loaded days, on every branch. */
  bookings: readonly ScheduleBooking[];
  /** Every pump of the company. */
  pumps: readonly PumpLane[];
  branches: readonly { id: string; name: string }[];
  /** The branch the board is narrowed to, or null for all. */
  branchId: string | null;
  isWeekView: boolean;
}

/** Everything the board shows for one day, worked out from orders that are already loaded. */
export function boardDay({ date, bookings: loaded, pumps, branches, branchId, isWeekView }: BoardDayInput) {
  const homeBranchByPump = new Map(pumps.map((pump) => [pump.id, pump.branchId]));
  const nameOf = new Map(branches.map((branch) => [branch.id, branch.name]));
  const bookings = loaded.map((booking) => {
    const bookedBy = nameOf.get(bookedByBranchId(booking, homeBranchByPump, branchId) ?? '');
    return bookedBy ? { ...booking, bookedByBranch: bookedBy } : booking;
  });
  const parts = dayPartsOf(bookings, date);
  const onPumps = [...parts.carriedOver, ...parts.day.filter((b) => b.pumpId)];
  // A crew that left a site for the pump's next job shows "To Next Job" instead of heading back.
  const allBookings = withNextLinkedJob(onPumps, [...onPumps, ...parts.nextDay]);
  const week = weekRange(date);
  const weekOrders = bookings.filter((b) => b.serviceDate && week.from <= b.serviceDate && b.serviceDate <= week.to);

  const homePumps = branchId ? pumps.filter((pump) => pump.branchId === branchId) : [...pumps];
  const homePumpIds = new Set(homePumps.map((p) => p.id));
  const visibleBookings = onBranchBoard(allBookings, branchId, homePumpIds);
  const weekBookings = onBranchBoard(withNextLinkedJob(weekOrders, weekOrders), branchId, homePumpIds);

  // Another branch's truck gets a lane here while it carries one of this branch's jobs.
  const guestPumpIds = new Set(
    [...visibleBookings, ...(isWeekView ? weekBookings : [])].flatMap((b) =>
      b.pumpId && !homePumpIds.has(b.pumpId) ? [b.pumpId] : [],
    ),
  );
  const branchName = (pump: PumpLane) => nameOf.get(pump.branchId ?? '') ?? 'No branch';
  const toLane = (pump: PumpLane): PumpLane => ({
    ...pump,
    branchName: branchId && pump.branchId !== branchId ? branchName(pump) : undefined,
    sharedFrom: guestPumpIds.has(pump.id) ? branchName(pump) : undefined,
  });
  const lanes = [...homePumps, ...pumps.filter((p) => guestPumpIds.has(p.id))].map(toLane);
  const laneIds = new Set(lanes.map((p) => p.id));

  return {
    bookings: visibleBookings,
    nextDayBookings: onBranchBoard(parts.nextDay, branchId, homePumpIds),
    allBookings,
    allNextDayBookings: parts.nextDay,
    weekBookings,
    lanes,
    // Any branch can book any truck: the form offers them all, this board's first.
    bookablePumps: [...lanes, ...pumps.filter((p) => !laneIds.has(p.id)).map(toLane)],
  };
}

/** The Monday of a day's week, to tell whether two days share one load. */
export function weekKey(date: string): string {
  return weekRange(date).from;
}
