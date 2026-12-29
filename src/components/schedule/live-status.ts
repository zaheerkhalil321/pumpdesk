import { formatInTimeZone } from 'date-fns-tz';

import type { FieldStatus, ScheduleBooking } from '@/components/schedule/schedule-types';

/**
 * How a card looks right now on the board:
 *  - live: the crew is out on this job (at the shop, left it, on site, pumping, heading back)
 *  - late: pour time has come and the crew is not on site yet
 *  - done: the operator finished or turned in the ticket
 *  - idle: nothing is happening yet
 */
export type LiveState = 'idle' | 'live' | 'late' | 'done';

/**
 * The board's clock: the date (yyyy-MM-dd) and hour of day (10.5 = 10:30 AM) in `timezone`.
 * `at` is the moment itself, so the same moment can be read in another branch's zone.
 */
export type BoardNow = { date: string; hour: number; timezone?: string; at?: number };

/** The date and hour of a moment in a timezone. */
export function boardNowIn(timezone: string, at: number = Date.now()): BoardNow {
  const [date, hh, mm] = formatInTimeZone(at, timezone, 'yyyy-MM-dd|HH|mm').split('|');
  return { date, hour: Number(hh) + Number(mm) / 60, timezone, at };
}

/**
 * The board's clock read in the order's own zone. A card sits at its local time ("7:00 AM CT"), so it is
 * late or under way by that zone's clock, not the office's.
 */
export function nowForBooking(booking: ScheduleBooking, now: BoardNow | null): BoardNow | null {
  if (!now || !booking.timezone || !now.timezone || now.at === undefined || booking.timezone === now.timezone) return now;
  return boardNowIn(booking.timezone, now.at);
}

const OUT_IN_FIELD: ReadonlySet<FieldStatus> = new Set(['at_shop', 'en_route', 'on_site', 'pumping', 'washout', 'returning']);
const NOT_ON_SITE: ReadonlySet<FieldStatus> = new Set(['scheduled', 'at_shop', 'en_route']);

const STAGE_LABELS: Record<FieldStatus, string> = {
  scheduled: 'Scheduled',
  at_shop: 'At Shop',
  en_route: 'En Route',
  on_site: 'On Site',
  pumping: 'Pumping',
  washout: 'Washout',
  returning: 'Returning',
  done: 'Done',
};

export function liveStateOf(booking: ScheduleBooking, boardNow: BoardNow | null): LiveState {
  const now = nowForBooking(booking, boardNow);
  const status = booking.fieldStatus ?? 'scheduled';
  if (status === 'done' || booking.hasTicket) return 'done';

  const isToday = now !== null && booking.serviceDate === now.date;
  // Only a job with an operator can be late: an empty one already shows "No Operator" in red.
  if (isToday && booking.operator && NOT_ON_SITE.has(status) && now.hour >= booking.pourHour) return 'late';
  if (OUT_IN_FIELD.has(status)) return 'live';
  return 'idle';
}

/**
 * The badge colour group. Each stage has its own colour, separate from the company's brand colour:
 * at the shop (indigo), en route and to the next job (blue), on site (violet), pumping (green), heading back (orange),
 * late (rose), done (grey with a tick).
 */
export type StageTone = 'at_shop' | 'en_route' | 'on_site' | 'pumping' | 'returning' | 'late' | 'done';

export function stageToneOf(booking: ScheduleBooking, state: LiveState): StageTone {
  if (state === 'late') return 'late';
  if (state === 'done') return 'done';
  const status = booking.fieldStatus ?? 'scheduled';
  if (status === 'at_shop') return 'at_shop';
  if (status === 'en_route') return 'en_route';
  if (status === 'pumping') return 'pumping';
  if (status === 'returning') return booking.nextJobNumber ? 'en_route' : 'returning';
  return 'on_site';
}

/** The words on the card's live badge, e.g. "En Route", "Pumping" or "Late · Not On Site". */
export function stageLabelOf(booking: ScheduleBooking, state: LiveState): string {
  const status = booking.fieldStatus ?? 'scheduled';
  if (state === 'late') {
    return status === 'en_route' || status === 'at_shop' ? `Late · ${STAGE_LABELS[status]}` : 'Late · Not On Site';
  }
  if (status === 'returning' && booking.nextJobNumber) return 'To Next Job';
  return STAGE_LABELS[status];
}

/**
 * Marks the orders whose crew has left the site for the pump's next job: the next order on the same
 * pump, that day or the next morning, that the crew drives to straight from this one. `pool` is every
 * order the board knows on those days, whatever branch it shows.
 */
export function withNextLinkedJob(bookings: ScheduleBooking[], pool: ScheduleBooking[]): ScheduleBooking[] {
  return bookings.map((booking) => {
    if (booking.fieldStatus !== 'returning' || !booking.pumpId) return booking;
    const next = pool
      .filter(
        (other) =>
          other.id !== booking.id &&
          other.pumpId === booking.pumpId &&
          other.startHour > booking.startHour &&
          (other.serviceDate === booking.serviceDate || other.startHour >= 24),
      )
      .sort((a, b) => a.startHour - b.startHour)[0];
    return next?.linkedToPrevious ? { ...booking, nextJobNumber: next.orderNumber } : booking;
  });
}

/**
 * How far through the whole block (prep to clean-up) the job is, in steps of 5 (0 to 100).
 * Null when the card is not shown for today, so no progress bar.
 */
export function progressStepOf(booking: ScheduleBooking, boardNow: BoardNow | null): number | null {
  const now = nowForBooking(booking, boardNow);
  if (!now || booking.serviceDate !== now.date || booking.durationHours <= 0) return null;
  const share = (now.hour - booking.startHour) / booking.durationHours;
  return Math.round(Math.min(1, Math.max(0, share)) * 20) * 5;
}
