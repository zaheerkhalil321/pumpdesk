import { describe, expect, it } from 'vitest';

import { keepsTravelPlacement, type TravelPlacement } from '@/features/orders/travel';
import { timezoneForState, timezoneName } from '@/lib/us-timezones';

const saved: TravelPlacement = {
  pumpId: 'p1',
  date: '2026-12-16',
  pour: '9:00 AM',
  site: '310 Main St, Warren, ME 04864',
  totalMinutes: 150,
};

describe('keepsTravelPlacement', () => {
  it('is true when only the yards or a note changed', () => {
    expect(keepsTravelPlacement(saved, { ...saved })).toBe(true);
    expect(keepsTravelPlacement(saved, { ...saved, totalMinutes: 90, site: ` ${saved.site} ` })).toBe(true);
  });

  it('is false once the job moves or gets longer', () => {
    expect(keepsTravelPlacement(saved, { ...saved, pumpId: 'p2' })).toBe(false);
    expect(keepsTravelPlacement(saved, { ...saved, date: '2026-12-17' })).toBe(false);
    expect(keepsTravelPlacement(saved, { ...saved, pour: '8:30 AM' })).toBe(false);
    expect(keepsTravelPlacement(saved, { ...saved, site: '12 Elm St, Camden, ME' })).toBe(false);
    expect(keepsTravelPlacement(saved, { ...saved, totalMinutes: 180 })).toBe(false);
  });
});

describe('timezoneForState', () => {
  it('gives the zone a state keeps', () => {
    expect(timezoneForState('ME')).toBe('America/New_York');
    expect(timezoneForState(' tx ')).toBe('America/Chicago');
    expect(timezoneForState('AZ')).toBe('America/Phoenix');
  });

  it('is null for an unknown or empty state', () => {
    expect(timezoneForState('ZZ')).toBeNull();
    expect(timezoneForState('')).toBeNull();
    expect(timezoneForState(null)).toBeNull();
  });

  it('names the zone in plain words', () => {
    expect(timezoneName('America/New_York')).toBe('Eastern Time');
    expect(timezoneName('Europe/London')).toBe('Europe/London');
  });
});
