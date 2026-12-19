import { describe, expect, it } from 'vitest';

import { boardNowIn, liveStateOf, progressStepOf, stageLabelOf, stageToneOf, withNextLinkedJob } from '@/components/schedule/live-status';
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
  operator: 'Rob Black',
  serviceDate: '2026-11-24',
  fieldStatus: 'scheduled',
  ...over,
});

const today = (hour: number) => ({ date: '2026-11-24', hour });

describe('liveStateOf', () => {
  it('is idle before anything happens', () => {
    expect(liveStateOf(job(), today(6))).toBe('idle');
  });

  it('is live once the crew leaves the shop, and while on site', () => {
    expect(liveStateOf(job({ fieldStatus: 'en_route' }), today(7.5))).toBe('live');
    expect(liveStateOf(job({ fieldStatus: 'on_site' }), today(9))).toBe('live');
    expect(liveStateOf(job({ fieldStatus: 'returning' }), today(11))).toBe('live');
  });

  it('is late when pour time comes and the crew is not on site', () => {
    expect(liveStateOf(job(), today(8))).toBe('late');
    expect(liveStateOf(job({ fieldStatus: 'en_route' }), today(8.25))).toBe('late');
  });

  it('is never late once on site, on another day, or with no operator', () => {
    expect(liveStateOf(job({ fieldStatus: 'on_site' }), today(10))).toBe('live');
    expect(liveStateOf(job({ serviceDate: '2026-11-23' }), today(10))).toBe('idle');
    expect(liveStateOf(job({ operator: null }), today(10))).toBe('idle');
  });

  it('is done when finished or the ticket is in', () => {
    expect(liveStateOf(job({ fieldStatus: 'done' }), today(12))).toBe('done');
    expect(liveStateOf(job({ hasTicket: true, fieldStatus: 'returning' }), today(12))).toBe('done');
  });

  it('shows no live state before the clock is known (server render)', () => {
    expect(liveStateOf(job(), null)).toBe('idle');
    expect(liveStateOf(job({ fieldStatus: 'on_site' }), null)).toBe('live');
  });
});

describe('stageLabelOf', () => {
  it('names the stage and says why a job is late', () => {
    expect(stageLabelOf(job({ fieldStatus: 'on_site' }), 'live')).toBe('On Site');
    expect(stageLabelOf(job(), 'late')).toBe('Late · Not On Site');
    expect(stageLabelOf(job({ fieldStatus: 'en_route' }), 'late')).toBe('Late · En Route');
  });
});

describe('at the shop', () => {
  it('shows At Shop before the pour, and why it is late after it', () => {
    const atShop = job({ fieldStatus: 'at_shop' });
    expect(liveStateOf(atShop, today(6.5))).toBe('live');
    expect(stageLabelOf(atShop, 'live')).toBe('At Shop');
    expect(stageToneOf(atShop, 'live')).toBe('at_shop');
    expect(liveStateOf(atShop, today(8))).toBe('late');
    expect(stageLabelOf(atShop, 'late')).toBe('Late · At Shop');
  });
});

describe('progressStepOf', () => {
  it('rounds the share of the block gone by to steps of 5', () => {
    expect(progressStepOf(job(), today(6))).toBe(0);
    expect(progressStepOf(job(), today(9))).toBe(50);
    expect(progressStepOf(job(), today(8.2))).toBe(30);
    expect(progressStepOf(job(), today(13))).toBe(100);
  });

  it('has no progress on another day or without a clock', () => {
    expect(progressStepOf(job({ serviceDate: '2026-11-25' }), today(9))).toBeNull();
    expect(progressStepOf(job(), null)).toBeNull();
  });
});

describe('stageToneOf', () => {
  it('gives each stage its own colour group', () => {
    expect(stageToneOf(job({ fieldStatus: 'en_route' }), 'live')).toBe('en_route');
    expect(stageToneOf(job({ fieldStatus: 'on_site' }), 'live')).toBe('on_site');
    expect(stageToneOf(job({ fieldStatus: 'pumping' }), 'live')).toBe('pumping');
    expect(stageToneOf(job({ fieldStatus: 'returning' }), 'live')).toBe('returning');
    expect(stageToneOf(job({ fieldStatus: 'en_route' }), 'late')).toBe('late');
    expect(stageToneOf(job({ fieldStatus: 'done' }), 'done')).toBe('done');
  });
});

describe('cards in another branch timezone', () => {
  // 8:30 AM in Maine is 7:30 AM in Chicago.
  const at = Date.parse('2026-11-24T13:30:00Z');
  const boardNow = boardNowIn('America/New_York', at);

  it('reads the board clock in the zone it was made for', () => {
    expect(boardNow).toMatchObject({ date: '2026-11-24', hour: 8.5, timezone: 'America/New_York' });
    expect(boardNowIn('America/Chicago', at)).toMatchObject({ date: '2026-11-24', hour: 7.5 });
  });

  it('an 8:00 AM CT pour is not late at 8:30 AM ET', () => {
    expect(liveStateOf(job({ timezone: 'America/Chicago' }), boardNow)).toBe('idle');
    expect(liveStateOf(job({ timezone: 'America/New_York' }), boardNow)).toBe('late');
  });

  it("shows progress by the card's own clock", () => {
    // Block starts 7:00 local and runs 4 hours: half an hour in, in Chicago.
    expect(progressStepOf(job({ timezone: 'America/Chicago', fieldStatus: 'en_route' }), boardNow)).toBe(15);
  });

  it('a clock without a zone (older callers) is used as is', () => {
    expect(liveStateOf(job({ timezone: 'America/Chicago' }), today(8))).toBe('late');
  });
});

describe('pumping and the next job', () => {
  it('shows Pumping in green while the crew pumps', () => {
    const pumping = job({ fieldStatus: 'pumping' });
    expect(stageLabelOf(pumping, 'live')).toBe('Pumping');
    expect(stageToneOf(pumping, 'live')).toBe('pumping');
  });

  it('shows To Next Job when the crew left for a job that comes straight from this one', () => {
    const first = job({ fieldStatus: 'returning' });
    const second = job({ id: 'j2', orderNumber: 'ORD-2', startHour: 12, linkedToPrevious: true });
    const [marked] = withNextLinkedJob([first], [first, second]);
    expect(marked.nextJobNumber).toBe('ORD-2');
    expect(stageLabelOf(marked, 'live')).toBe('To Next Job');
    expect(stageToneOf(marked, 'live')).toBe('en_route');
  });

  it('keeps Returning when the next job starts from the yard, is on another pump, or there is none', () => {
    const first = job({ fieldStatus: 'returning' });
    const fromYard = job({ id: 'j2', orderNumber: 'ORD-2', startHour: 12, linkedToPrevious: false });
    const otherPump = job({ id: 'j3', orderNumber: 'ORD-3', pumpId: 'p2', startHour: 12, linkedToPrevious: true });
    expect(withNextLinkedJob([first], [first, fromYard])[0].nextJobNumber).toBeUndefined();
    expect(withNextLinkedJob([first], [first, otherPump])[0].nextJobNumber).toBeUndefined();
    expect(stageLabelOf(withNextLinkedJob([first], [first])[0], 'live')).toBe('Returning');
  });

  it("looks only at the pump's very next job", () => {
    const first = job({ fieldStatus: 'returning' });
    const fromYard = job({ id: 'j2', orderNumber: 'ORD-2', startHour: 12, linkedToPrevious: false });
    const later = job({ id: 'j3', orderNumber: 'ORD-3', startHour: 16, linkedToPrevious: true });
    expect(withNextLinkedJob([first], [first, later, fromYard])[0].nextJobNumber).toBeUndefined();
  });
});
