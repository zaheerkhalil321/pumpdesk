import { describe, expect, it } from 'vitest';

import { boardNowIn } from '@/components/schedule/live-status';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { truckPlaceOf } from '@/components/schedule/truck-place';

const ZONE = 'America/New_York';
/** Tuesday 10:00 AM in Maine. */
const NOW = boardNowIn(ZONE, Date.parse('2026-12-29T15:00:00Z'));

const job = (over: Partial<ScheduleBooking> = {}): ScheduleBooking => ({
  id: 'j1',
  orderNumber: 'ORD-1',
  pumpId: 'p1',
  customerName: 'Acme',
  jobSiteName: '12 Knox Street, Thomaston, ME 04861',
  serviceDate: '2026-12-29',
  timezone: ZONE,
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
const labelOf = (...jobs: ScheduleBooking[]) => truckPlaceOf('p1', jobs, NOW)?.label;

describe('truckPlaceOf', () => {
  it.each([
    ['at_shop', 'At the shop'],
    ['en_route', 'Driving to Thomaston'],
    ['on_site', 'On site in Thomaston'],
    ['pumping', 'Pumping in Thomaston'],
    ['washout', 'Cleaning up in Thomaston'],
    ['returning', 'Left Thomaston'],
    ['done', 'Left Thomaston'],
  ] as const)('%s reads "%s"', (fieldStatus, label) => {
    expect(labelOf(job({ fieldStatus }))).toBe(label);
  });

  it('says nothing before the first step, on another truck, or before the clock is known', () => {
    expect(labelOf(job(), job({ id: 'j2', fieldStatus: 'scheduled' }))).toBeUndefined();
    expect(labelOf(job({ pumpId: 'p2', fieldStatus: 'pumping' }))).toBeUndefined();
    expect(truckPlaceOf('p1', [job({ fieldStatus: 'pumping' })], null)).toBeNull();
  });

  it('says nothing on any day but today', () => {
    expect(labelOf(job({ serviceDate: '2026-12-28', fieldStatus: 'pumping' }))).toBeUndefined();
    expect(labelOf(job({ serviceDate: '2026-12-30', fieldStatus: 'at_shop' }))).toBeUndefined();
  });

  it('goes by the last job that has started moving', () => {
    const first = job({ fieldStatus: 'done' });
    const second = job({ id: 'j2', startHour: 13, jobSiteName: 'Camden, ME', orderNumber: 'ORD-2' });
    expect(labelOf(second, first)).toBe('Left Thomaston');
    expect(truckPlaceOf('p1', [{ ...second, fieldStatus: 'en_route', fieldStatusSince: '9:40 AM' }, first], NOW)).toMatchObject({
      label: 'Driving to Camden',
      since: '9:40 AM',
      orderNumber: 'ORD-2',
    });
  });

  it('keeps last night’s job only while the truck is still on it', () => {
    const carried = job({ continuesFromDay: '2026-12-28', startHour: 0 });
    expect(labelOf({ ...carried, fieldStatus: 'pumping' })).toBe('Pumping in Thomaston');
    expect(labelOf({ ...carried, fieldStatus: 'done' })).toBeUndefined();
  });

  it('reads the saved site’s town, or shows what was typed when there is none', () => {
    expect(labelOf(job({ jobSiteName: 'Medical Plaza', address: '5 Main St, Rockland, ME 04841, USA', fieldStatus: 'on_site' }))).toBe('On site in Rockland');
    expect(labelOf(job({ jobSiteName: 'Route 1 and Elm', fieldStatus: 'on_site' }))).toBe('On site at Route 1 and Elm');
  });

  it('names no town when the next job is after midnight', () => {
    expect(labelOf(job({ fieldStatus: 'returning', nextJobNumber: 'ORD-9' }))).toBe('Driving to next job');
  });

  it('says where on the map only while the truck is at a known place or driving to one', () => {
    const spotOf = (over: Partial<ScheduleBooking>) => truckPlaceOf('p1', [job(over)], NOW)?.spot;
    expect(spotOf({ fieldStatus: 'at_shop' })).toBe('shop');
    expect(spotOf({ fieldStatus: 'en_route' })).toBe('site');
    expect(spotOf({ fieldStatus: 'pumping' })).toBe('site');
    expect(spotOf({ fieldStatus: 'returning' })).toBe('unknown');
    expect(spotOf({ fieldStatus: 'done' })).toBe('unknown');
  });
});
