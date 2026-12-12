import { describe, expect, it } from 'vitest';

import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { filterBookings, firstName, groupByDay, weekRange } from '@/features/orders/week';

const booking = (id: string, over: Partial<ScheduleBooking> = {}): ScheduleBooking => ({
  id,
  orderNumber: `ORD-${id}`,
  pumpId: 'p1',
  customerName: 'Acme Builders',
  jobSiteName: '24 Main St, Rockland',
  startHour: 6.5,
  durationHours: 4,
  pourHour: 7,
  pourHours: 3,
  travelMinutes: 30,
  linkedToPrevious: false,
  volumeYards: 10,
  status: 'travel',
  serviceDate: '2026-12-09',
  operator: 'Rob Black',
  ...over,
});

describe('weekRange', () => {
  it('runs Monday to Sunday around a mid-week day', () => {
    const week = weekRange('2026-12-09');
    expect(week.from).toBe('2026-12-07');
    expect(week.to).toBe('2026-12-13');
    expect(week.days).toHaveLength(7);
  });

  it('keeps a Sunday in the week that ends on it', () => {
    expect(weekRange('2026-12-13').from).toBe('2026-12-07');
  });

  it('starts a new week on Monday', () => {
    expect(weekRange('2026-12-14').days[0]).toBe('2026-12-14');
  });

  it('crosses a month and a year', () => {
    const week = weekRange('2026-12-31');
    expect(week.from).toBe('2026-12-28');
    expect(week.to).toBe('2027-01-03');
  });

  it('is not thrown off by the clocks changing', () => {
    expect(weekRange('2026-11-01').days).toEqual([
      '2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01',
    ]);
  });
});

describe('groupByDay', () => {
  const days = weekRange('2026-12-09').days;

  it('puts every day in, empty or not', () => {
    const grouped = groupByDay([], days);
    expect(Object.keys(grouped)).toEqual(days);
    expect(grouped['2026-12-07']).toEqual([]);
  });

  it('sorts a day by pour time', () => {
    const grouped = groupByDay([booking('b', { pourHour: 13 }), booking('a', { pourHour: 7.5 }), booking('c', { pourHour: 9 })], days);
    expect(grouped['2026-12-09'].map((b) => b.id)).toEqual(['a', 'c', 'b']);
  });

  it('leaves out a job from another week', () => {
    const grouped = groupByDay([booking('a', { serviceDate: '2026-12-20' })], days);
    expect(Object.values(grouped).flat()).toHaveLength(0);
  });
});

describe('filterBookings', () => {
  const all = [
    booking('1'),
    booking('2', { pumpId: '', operator: null, customerName: 'Dunn Homes' }),
    booking('3', { pumpId: 'p2', operator: 'Dave Cole', jobSiteName: 'Camden Harbor' }),
  ];
  const none = { pumpId: 'all', operator: 'all', search: '' };

  it('keeps everything with no filter', () => {
    expect(filterBookings(all, none)).toHaveLength(3);
  });

  it('filters by pump, hiding jobs with no pump', () => {
    expect(filterBookings(all, { ...none, pumpId: 'p1' }).map((b) => b.id)).toEqual(['1']);
  });

  it('filters by operator', () => {
    expect(filterBookings(all, { ...none, operator: 'Dave Cole' }).map((b) => b.id)).toEqual(['3']);
  });

  it('searches customer, site and order number', () => {
    expect(filterBookings(all, { ...none, search: 'dunn' }).map((b) => b.id)).toEqual(['2']);
    expect(filterBookings(all, { ...none, search: 'camden' }).map((b) => b.id)).toEqual(['3']);
    expect(filterBookings(all, { ...none, search: 'ord-1' }).map((b) => b.id)).toEqual(['1']);
  });
});

describe('firstName', () => {
  it('takes the first word', () => {
    expect(firstName('Rob Black')).toBe('Rob');
    expect(firstName('  Dave  ')).toBe('Dave');
    expect(firstName(null)).toBe('');
  });
});
