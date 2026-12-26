import { describe, expect, it } from 'vitest';

import { isTimezone, otherZoneLabel, timezoneForState, timezoneName, timezoneShort, US_TIMEZONE_OPTIONS } from '@/lib/us-timezones';

describe('otherZoneLabel', () => {
  it('names a zone whose clock differs from the board’s', () => {
    expect(otherZoneLabel('America/Chicago', 'America/New_York')).toBe('CT');
    expect(otherZoneLabel('America/New_York', 'America/Chicago')).toBe('ET');
    // Arizona skips daylight saving, so it is not the same clock as Denver.
    expect(otherZoneLabel('America/Phoenix', 'America/Denver')).toBe('AZ');
  });

  it('stays quiet for the same clock, even under another name', () => {
    expect(otherZoneLabel('America/New_York', 'America/New_York')).toBeNull();
    expect(otherZoneLabel('America/Detroit', 'America/New_York')).toBeNull();
    expect(otherZoneLabel(null, 'America/New_York')).toBeNull();
    expect(otherZoneLabel(undefined, 'America/New_York')).toBeNull();
  });
});

describe('zone names', () => {
  it('has a real zone and a label for every state and every option', () => {
    const states = ['ME', 'MI', 'IN', 'TX', 'CO', 'ID', 'AZ', 'CA', 'AK', 'HI'].map((s) => timezoneForState(s) ?? '');
    for (const zone of [...states, ...US_TIMEZONE_OPTIONS.map((o) => o.value)]) {
      expect(isTimezone(zone)).toBe(true);
      expect(timezoneName(zone)).not.toBe(zone);
      expect(timezoneShort(zone)).not.toBe(zone);
    }
  });
});
