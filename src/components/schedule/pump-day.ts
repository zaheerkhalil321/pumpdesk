import type { ScheduleBooking } from './schedule-types';

export interface PumpDay {
  /** Orders that start on this day. */
  jobs: number;
  /** Their volume together, in the company's unit. */
  volume: number;
  /** Whether the pump has any work on this day, the end of last night's order included. */
  isBusy: boolean;
  /** "2 jobs", "Overnight job" when only last night's order runs into this day, or "No jobs". */
  label: string;
}

/**
 * One pump's day in short. An order that runs past midnight counts on the day it starts, so its
 * volume is never counted twice.
 */
export function pumpDayOf(pumpId: string, bookings: ScheduleBooking[]): PumpDay {
  const onPump = bookings.filter((b) => b.pumpId === pumpId);
  const started = onPump.filter((b) => !b.continuesFromDay);
  const jobs = started.length;
  const isBusy = onPump.length > 0;

  return {
    jobs,
    volume: started.reduce((sum, b) => sum + Math.max(0, b.volumeYards), 0),
    isBusy,
    label: jobs > 0 ? `${jobs} ${jobs === 1 ? 'job' : 'jobs'}` : isBusy ? 'Overnight job' : 'No jobs',
  };
}
