import type { ScheduleBooking } from '@/components/schedule/schedule-types';

/** Letters needed before the schedule's search looks through every day. */
export const JOB_SEARCH_MIN = 2;
/** Longer text is cut here, so a long paste still searches. */
export const JOB_SEARCH_MAX = 100;
/** Jobs shown under the search box. The Orders page has the rest. */
export const JOB_SEARCH_LIMIT = 8;

/** One job found by the schedule's search, on any day. */
export interface JobMatch {
  id: string;
  orderNumber: string;
  customerName: string;
  jobSiteName: string;
  /** The job's day (yyyy-MM-dd) and pour time, in the job's own timezone. */
  date: string;
  time: string;
  timezone?: string;
  /** Empty when the job has no pump yet. */
  pumpId: string;
  pumpCode: string;
  branchId: string | null;
}

export interface JobSearchResult {
  matches: JobMatch[];
  /** There are more than the list shows. */
  hasMore: boolean;
}

/** The jobs to list, today's and coming ones first (soonest on top), then the past ones (latest on top). */
export function comingFirst<T extends { service_date: string; scheduled_start: string }>(jobs: readonly T[], todayIso: string): T[] {
  const byStart = (a: T, b: T) => Date.parse(a.scheduled_start) - Date.parse(b.scheduled_start);
  return [
    ...jobs.filter((j) => j.service_date >= todayIso).sort(byStart),
    ...jobs.filter((j) => j.service_date < todayIso).sort((a, b) => byStart(b, a)),
  ];
}

export function toJobMatch(booking: ScheduleBooking): JobMatch {
  return {
    id: booking.id,
    orderNumber: booking.orderNumber,
    customerName: booking.customerName,
    jobSiteName: booking.jobSiteName,
    date: booking.serviceDate ?? '',
    time: booking.pourTimeLabel ?? '',
    timezone: booking.timezone,
    pumpId: booking.pumpId,
    pumpCode: booking.pumpCode ?? '',
    branchId: booking.branchId ?? null,
  };
}
