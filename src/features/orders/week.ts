import { addDays, format, parseISO, startOfWeek } from 'date-fns';

import type { ScheduleBooking } from '@/components/schedule/schedule-types';

const ISO = 'yyyy-MM-dd';

/** The week that holds a day: Monday to Sunday, as yyyy-MM-dd. */
export function weekRange(date: string): { from: string; to: string; days: string[] } {
  const monday = startOfWeek(parseISO(date), { weekStartsOn: 1 });
  const days = Array.from({ length: 7 }, (_, i) => format(addDays(monday, i), ISO));
  return { from: days[0], to: days[6], days };
}

/** The bookings of each day, soonest pour first. Days with no jobs are present and empty. */
export function groupByDay(bookings: readonly ScheduleBooking[], days: readonly string[]): Record<string, ScheduleBooking[]> {
  const byDay: Record<string, ScheduleBooking[]> = Object.fromEntries(days.map((day) => [day, []]));
  for (const booking of bookings) {
    if (booking.serviceDate && booking.serviceDate in byDay) byDay[booking.serviceDate].push(booking);
  }
  for (const day of days) byDay[day].sort((a, b) => a.pourHour - b.pourHour || a.orderNumber.localeCompare(b.orderNumber));
  return byDay;
}

export interface BoardFilters {
  /** A pump id, or 'all'. A job with no pump is hidden when one pump is chosen. */
  pumpId: string;
  /** An operator's name, or 'all'. */
  operator: string;
  search: string;
}

/** The board's pump filter, operator filter and search box, applied to any list of bookings. */
export function filterBookings(bookings: readonly ScheduleBooking[], filters: BoardFilters): ScheduleBooking[] {
  const query = filters.search.trim().toLowerCase();
  return bookings.filter((b) => {
    if (filters.pumpId !== 'all' && b.pumpId !== filters.pumpId) return false;
    if (filters.operator !== 'all' && b.operator !== filters.operator) return false;
    if (!query) return true;
    return (
      b.customerName.toLowerCase().includes(query) ||
      b.jobSiteName.toLowerCase().includes(query) ||
      b.orderNumber.toLowerCase().includes(query)
    );
  });
}

/** "Rob Black" -> "Rob". */
export function firstName(name: string | null | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? '';
}
