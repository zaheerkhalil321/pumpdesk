import { describe, expect, it } from 'vitest';

import { pumpDayOf } from '@/components/schedule/pump-day';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';

const job = (over: Partial<ScheduleBooking> = {}): ScheduleBooking => ({
  id: 'j1',
  orderNumber: 'ORD-1',
  pumpId: 'p1',
  customerName: 'Acme',
  jobSiteName: 'Main St',
  startHour: 7,
  durationHours: 4,
  pourHour: 8,
  pourHours: 2,
  travelMinutes: 30,
  linkedToPrevious: false,
  volumeYards: 40,
  status: 'travel',
  ...over,
});

describe('pumpDayOf', () => {
  it('adds up only the jobs on that pump', () => {
    const day = pumpDayOf('p1', [job(), job({ id: 'j2', volumeYards: 15 }), job({ id: 'j3', pumpId: 'p2' })]);
    expect(day).toEqual({ jobs: 2, volume: 55, isBusy: true, label: '2 jobs' });
  });

  it('says "1 job" for one', () => {
    expect(pumpDayOf('p1', [job()]).label).toBe('1 job');
  });

  it('is open with no jobs', () => {
    expect(pumpDayOf('p1', [])).toEqual({ jobs: 0, volume: 0, isBusy: false, label: 'No jobs' });
  });

  it('does not count the end of last night\'s order again', () => {
    const carried = job({ id: 'n1', continuesFromDay: '2026-12-25' });
    expect(pumpDayOf('p1', [carried])).toEqual({ jobs: 0, volume: 0, isBusy: true, label: 'Overnight job' });
    expect(pumpDayOf('p1', [carried, job()])).toMatchObject({ jobs: 1, volume: 40 });
  });
});
