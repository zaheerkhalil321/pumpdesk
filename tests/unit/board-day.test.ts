import { describe, expect, it } from 'vitest';

import type { PumpLane, ScheduleBooking } from '@/components/schedule/schedule-types';
import { boardDay, isInWindow, scheduleWindowFor, weekKey, windowCountsRange } from '@/features/orders/board-day';

const order = (id: string, serviceDate: string, over: Partial<ScheduleBooking> = {}): ScheduleBooking => ({
  id,
  orderNumber: id,
  pumpId: 'p1',
  customerName: 'Acme',
  jobSiteName: 'Main St',
  startHour: 7,
  durationHours: 3,
  pourHour: 7.5,
  pourHours: 2,
  travelMinutes: 0,
  linkedToPrevious: false,
  volumeYards: 10,
  status: 'travel',
  serviceDate,
  ...over,
});
const pump = (id: string, branchId: string): PumpLane => ({
  id,
  code: id,
  name: id,
  boomLength: '34M',
  operator: null,
  branchId,
  status: 'active',
});
const pumps = [pump('p1', 'warren'), pump('p2', 'bangor')];
const branches = [
  { id: 'warren', name: 'Warren' },
  { id: 'bangor', name: 'Bangor' },
];
const show = (date: string, bookings: ScheduleBooking[], branchId: string | null = null, isWeekView = false) =>
  boardDay({ date, bookings, pumps, branches, branchId, isWeekView });
const ids = (list: { id: string }[]) => list.map((b) => b.id);

describe('the loaded weeks', () => {
  it('cover the open week and one on each side, from any day of it', () => {
    const weeks = { from: '2026-12-07', to: '2026-12-27' };
    expect(scheduleWindowFor('2026-12-14')).toEqual(weeks);
    expect(scheduleWindowFor('2026-12-20')).toEqual(weeks);
    expect(isInWindow(weeks, '2026-12-27')).toBe(true);
    expect(isInWindow(weeks, '2026-12-28')).toBe(false);
    expect(weekKey('2026-12-20')).toBe('2026-12-14');
  });

  it('bring the counts of every month the calendar can show from them', () => {
    const range = windowCountsRange({ from: '2026-12-21', to: '2027-01-10' });
    expect(range.from <= '2026-12-01').toBe(true);
    expect(range.to >= '2027-01-31').toBe(true);
  });
});

describe('boardDay', () => {
  it("shows only the open day's orders on pumps, and the next day's for overlap checks", () => {
    const all = [order('mon', '2026-12-14'), order('tue', '2026-12-15'), order('tue-no-pump', '2026-12-15', { pumpId: '' }), order('wed', '2026-12-16')];
    const tuesday = show('2026-12-15', all);
    expect(ids(tuesday.bookings)).toEqual(['tue']);
    expect(ids(tuesday.nextDayBookings)).toEqual(['wed']);
    expect(tuesday.nextDayBookings[0].startHour).toBe(31);
    expect(ids(tuesday.weekBookings)).toEqual(['mon', 'tue', 'tue-no-pump', 'wed']);
    expect(show('2026-12-18', all).bookings).toEqual([]);
  });

  it('carries an overnight order onto the next day', () => {
    const overnight = order('night', '2026-12-18', { startHour: 21.5, durationHours: 4.5, pourHour: 22, pourHours: 3.5 });
    const [card] = show('2026-12-19', [overnight]).bookings;
    expect(card.continuesFromDay).toBe('2026-12-18');
    expect(card.durationHours).toBe(2);
    expect(card.wholeOrder?.id).toBe('night');
  });

  it("gives another branch's truck a lane only while it carries one of this branch's jobs", () => {
    const borrowed = order('borrowed', '2026-12-15', { pumpId: 'p2', branchId: 'warren' });
    const withJob = show('2026-12-15', [borrowed], 'warren');
    expect(ids(withJob.lanes)).toEqual(['p1', 'p2']);
    expect(withJob.lanes[1].sharedFrom).toBe('Bangor');
    const dayAfter = show('2026-12-16', [borrowed], 'warren');
    expect(ids(dayAfter.lanes)).toEqual(['p1']);
    expect(ids(dayAfter.bookablePumps)).toEqual(['p1', 'p2']);
    // The week view shows the whole week, so the truck keeps its place in the filters.
    expect(ids(show('2026-12-16', [borrowed], 'warren', true).lanes)).toEqual(['p1', 'p2']);
  });

  it("hides other branches' jobs but still checks them for overlaps", () => {
    const theirs = order('theirs', '2026-12-15', { pumpId: 'p2', branchId: 'bangor' });
    const board = show('2026-12-15', [theirs], 'warren');
    expect(board.bookings).toEqual([]);
    expect(ids(board.allBookings)).toEqual(['theirs']);
  });

  describe('a Bangor job on a Warren truck', () => {
    const job = order('job', '2026-12-15', { pumpId: 'p1', branchId: 'bangor' });

    it('is on both boards: normal on Bangor, "Booked by Bangor" on Warren', () => {
      const bangor = show('2026-12-15', [job], 'bangor');
      expect(ids(bangor.bookings)).toEqual(['job']);
      expect(bangor.bookings[0].bookedByBranch).toBeUndefined();
      const warren = show('2026-12-15', [job], 'warren');
      expect(ids(warren.bookings)).toEqual(['job']);
      expect(warren.bookings[0].bookedByBranch).toBe('Bangor');
      expect(warren.weekBookings[0].bookedByBranch).toBe('Bangor');
    });

    it('says so on the board of all branches too', () => {
      expect(show('2026-12-15', [job]).bookings[0].bookedByBranch).toBe('Bangor');
    });

    it('says so after midnight as well, on the card and the whole order behind it', () => {
      const night = order('night', '2026-12-18', { branchId: 'bangor', startHour: 21.5, durationHours: 4.5, pourHour: 22, pourHours: 3.5 });
      const [card] = show('2026-12-19', [night], 'warren').bookings;
      expect(card.bookedByBranch).toBe('Bangor');
      expect(card.wholeOrder?.bookedByBranch).toBe('Bangor');
    });
  });

  it("names no branch on a truck's own jobs, or when the job or the truck has no branch", () => {
    const own = order('own', '2026-12-15', { branchId: 'warren' });
    const noBranch = order('none', '2026-12-15', { branchId: null });
    const onLoose = order('loose', '2026-12-15', { pumpId: 'gone', branchId: 'bangor' });
    expect(show('2026-12-15', [own, noBranch, onLoose]).bookings.map((b) => b.bookedByBranch)).toEqual([undefined, undefined, undefined]);
  });
});
